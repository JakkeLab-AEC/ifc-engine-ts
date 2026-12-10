import { createHash } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { writeStepFile } from "../packages/step-writer/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { inspectIfc } from "../packages/step-inspect/dist/index.js";
import { createTriangulatedRepresentation, transformTessellation } from "../packages/geometry/dist/index.js";

const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const en = (value) => ({ kind: "enum", value });
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const list = (values) => ({ kind: "aggregate", values });
const entity = (id, type, attributes) => ({ id, type, attributes });
const rootEntity = (id, type, attributes) => entity(id, type, {
  GlobalId: str(id.toString(36).padStart(22, "0")), ...attributes,
});

function requireIndex(items, index, label) {
  if (!Number.isSafeInteger(index) || index < 0 || !items?.[index]) throw new Error(`Missing ${label} ${index}`);
  return items[index];
}

/** Parse glTF 2.0 binary container; unknown extension chunks remain ignorable. */
export function parseGlb(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 20 || bytes.readUInt32LE(0) !== 0x46546c67 ||
      bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
    throw new Error("Invalid GLB header");
  }
  let offset = 12;
  let json;
  let binChunk;
  let chunkIndex = 0;
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) throw new Error("Truncated GLB chunk header");
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    offset += 8;
    if (length % 4 !== 0 || offset + length > bytes.length) throw new Error("Invalid GLB chunk length");
    const chunk = bytes.subarray(offset, offset + length);
    if (chunkIndex === 0) {
      if (type !== 0x4e4f534a) throw new Error("GLB JSON chunk must be first");
      json = JSON.parse(chunk.toString("utf8"));
    } else if (type === 0x004e4942) {
      if (chunkIndex !== 1 || binChunk) throw new Error("GLB BIN chunk must be second and unique");
      binChunk = chunk;
    }
    offset += length;
    chunkIndex++;
  }
  if (!json) throw new Error("Missing GLB JSON chunk");
  return { document: json, binChunk };
}

function loadBuffers(document, binChunk, externalBuffers) {
  return (document.buffers ?? []).map((buffer, index) => {
    if (!Number.isSafeInteger(buffer.byteLength) || buffer.byteLength < 0) throw new Error("Invalid glTF buffer length");
    if (buffer.uri === undefined && index === 0 && binChunk) {
      if (binChunk.length < buffer.byteLength || binChunk.length - buffer.byteLength > 3) throw new Error("GLB BIN length mismatch");
      return binChunk;
    }
    const match = /^data:application\/(?:octet-stream|gltf-buffer);base64,([A-Za-z0-9+/=]+)$/.exec(buffer.uri ?? "");
    const data = match ? Buffer.from(match[1], "base64") : externalBuffers?.get(buffer.uri);
    if (!data) throw new Error("Only embedded base64 or resolved local glTF buffers are supported");
    if (data.length < buffer.byteLength) throw new Error("Short glTF buffer");
    return data;
  });
}

/** Load a JSON glTF or GLB and resolve relative BIN files inside the input directory. */
export async function loadGltfInput(input) {
  const inputPath = resolve(input);
  const bytes = await readFile(inputPath);
  const { document, binChunk } = inputPath.toLowerCase().endsWith(".glb") ? parseGlb(bytes) :
    { document: JSON.parse(bytes.toString("utf8")), binChunk: undefined };
  const externalBuffers = new Map();
  const base = await realpath(dirname(inputPath));
  for (const buffer of document.buffers ?? []) {
    const uri = buffer.uri;
    if (typeof uri !== "string" || uri.startsWith("data:")) continue;
    if (!uri || /[?#]/.test(uri) || /^[a-z][a-z0-9+.-]*:/i.test(uri)) throw new Error("Unsupported glTF buffer URI");
    let decoded;
    try { decoded = decodeURIComponent(uri); } catch { throw new Error("Invalid glTF buffer URI encoding"); }
    if (isAbsolute(decoded) || decoded.startsWith("\\")) throw new Error("glTF buffer path escapes input directory");
    const candidate = resolve(base, decoded);
    const candidateRelative = relative(base, candidate);
    if (candidateRelative === ".." || candidateRelative.startsWith(".." + sep) || isAbsolute(candidateRelative)) {
      throw new Error("glTF buffer path escapes input directory");
    }
    const resolvedFile = await realpath(candidate);
    const resolvedRelative = relative(base, resolvedFile);
    if (resolvedRelative === ".." || resolvedRelative.startsWith(".." + sep) || isAbsolute(resolvedRelative)) {
      throw new Error("glTF buffer path escapes input directory");
    }
    externalBuffers.set(uri, await readFile(resolvedFile));
  }
  return { document, binChunk, externalBuffers };
}

function readAccessor(document, buffers, index, kind) {
  const accessor = requireIndex(document.accessors, index, "accessor");
  const components = kind === "POSITION" ? 3 : 1;
  if (accessor.type !== (components === 3 ? "VEC3" : "SCALAR")) throw new Error(`Invalid ${kind} accessor type`);
  const byteSize = accessor.componentType === 5126 || accessor.componentType === 5125 ? 4 :
    accessor.componentType === 5123 ? 2 : accessor.componentType === 5121 ? 1 : 0;
  if (!byteSize || (kind === "POSITION" && accessor.componentType !== 5126) ||
      (kind === "INDEX" && accessor.componentType === 5126)) throw new Error(`Unsupported ${kind} component type`);
  if (!Number.isSafeInteger(accessor.count) || accessor.count < 0) throw new Error("Invalid accessor count");
  const readValues = (viewIndex, offset, count, componentType, componentCount, sparse = false) => {
    const view = requireIndex(document.bufferViews, viewIndex, "bufferView");
    const size = componentType === 5126 || componentType === 5125 ? 4 : componentType === 5123 ? 2 : 1;
    if (sparse && (view.byteStride !== undefined || view.target !== undefined)) {
      throw new Error("Sparse bufferView must be tightly packed and have no target");
    }
    const stride = view.byteStride ?? componentCount * size;
    if (!Number.isSafeInteger(stride) || stride < componentCount * size ||
        !Number.isSafeInteger(offset) || offset < 0 ||
        !Number.isSafeInteger(view.byteOffset ?? 0) || (view.byteOffset ?? 0) < 0 ||
        !Number.isSafeInteger(view.byteLength) || view.byteLength < 0) {
      throw new Error("Invalid accessor bufferView layout");
    }
    const bytes = requireIndex(buffers, view.buffer, "buffer");
    const start = (view.byteOffset ?? 0) + offset;
    const end = (view.byteOffset ?? 0) + view.byteLength;
    if (end > bytes.length || start < (view.byteOffset ?? 0) ||
        (count > 0 && start + (count - 1) * stride + componentCount * size > end)) {
      throw new Error("Accessor exceeds bufferView");
    }
    const out = [];
    for (let i = 0; i < count; i++) for (let c = 0; c < componentCount; c++) {
      const at = start + i * stride + c * size;
      const value = componentType === 5126 ? bytes.readFloatLE(at) :
        componentType === 5125 ? bytes.readUInt32LE(at) :
        componentType === 5123 ? bytes.readUInt16LE(at) : bytes.readUInt8(at);
      if (!Number.isFinite(value)) throw new Error("Non-finite glTF coordinate");
      out.push(value);
    }
    return out;
  };
  if (accessor.bufferView === undefined && !accessor.sparse) throw new Error("Missing accessor bufferView");
  const values = accessor.bufferView === undefined ? Array(accessor.count * components).fill(0) :
    readValues(accessor.bufferView, accessor.byteOffset ?? 0, accessor.count,
      accessor.componentType, components);
  if (accessor.sparse) {
    const sparse = accessor.sparse;
    if (!Number.isSafeInteger(sparse.count) || sparse.count < 1 || sparse.count > accessor.count ||
        ![5121, 5123, 5125].includes(sparse.indices?.componentType)) {
      throw new Error("Invalid sparse accessor count or index type");
    }
    const indices = readValues(sparse.indices.bufferView, sparse.indices.byteOffset ?? 0,
      sparse.count, sparse.indices.componentType, 1, true);
    const replacements = readValues(sparse.values?.bufferView, sparse.values?.byteOffset ?? 0,
      sparse.count, accessor.componentType, components, true);
    for (let i = 0; i < sparse.count; i++) {
      if (indices[i] >= accessor.count || (i > 0 && indices[i] <= indices[i - 1])) {
        throw new Error("Invalid sparse accessor indices");
      }
      for (let component = 0; component < components; component++) {
        values[indices[i] * components + component] = replacements[i * components + component];
      }
    }
  }
  return values;
}

const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const linearToSrgb = (value) => value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
function primitiveAppearance(document, primitive) {
  if (primitive.attributes?.COLOR_0 !== undefined) throw new Error("glTF vertex colors are unsupported");
  if (primitive.material === undefined) return {};
  const material = requireIndex(document.materials, primitive.material, "material");
  const pbr = material.pbrMetallicRoughness ?? {};
  if (pbr.baseColorTexture) throw new Error("glTF base color textures are unsupported");
  const factor = pbr.baseColorFactor ?? [1, 1, 1, 1];
  if (!Array.isArray(factor) || factor.length !== 4 ||
      factor.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error("Invalid glTF baseColorFactor");
  }
  const alphaMode = material.alphaMode ?? "OPAQUE";
  if (!["OPAQUE", "BLEND"].includes(alphaMode)) throw new Error(`Unsupported glTF alphaMode ${alphaMode}`);
  return { color: factor.slice(0, 3).map(linearToSrgb),
    ...(alphaMode === "BLEND" && factor[3] < 1 ? { opacity: factor[3] } : {}) };
}
function triangulateIndices(indices, mode) {
  if (mode === 4) {
    if (indices.length % 3 !== 0) throw new Error("Invalid triangle indices");
    return Array.from({ length: indices.length / 3 }, (_, i) => indices.slice(i * 3, i * 3 + 3));
  }
  const triangles = [];
  for (let index = 2; index < indices.length; index++) {
    const triangle = mode === 5 ? index % 2 === 0 ?
      [indices[index - 2], indices[index - 1], indices[index]] :
      [indices[index - 1], indices[index - 2], indices[index]] :
      [indices[0], indices[index - 1], indices[index]];
    if (new Set(triangle).size === 3) triangles.push(triangle);
  }
  return triangles;
}
function multiply(a, b) {
  const out = Array(16).fill(0);
  for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++)
    for (let k = 0; k < 4; k++) out[col * 4 + row] += a[k * 4 + row] * b[col * 4 + k];
  return out;
}
function nodeMatrix(node) {
  if (node.matrix) {
    if (node.matrix.length !== 16 || node.matrix.some((n) => !Number.isFinite(n))) throw new Error("Invalid node matrix");
    return node.matrix;
  }
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  if ([x, y, z, w, sx, sy, sz, tx, ty, tz].some((n) => !Number.isFinite(n))) throw new Error("Invalid node transform");
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
/** Static triangle meshes only. World transforms are baked into metre coordinates. */
export function extractGltfMeshes(document, { scale = 1, upAxis = "Z", binChunk, externalBuffers } = {}) {
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("Scale must be positive");
  if (!["Y", "Z"].includes(upAxis)) throw new Error("upAxis must be Y or Z");
  if (document.asset?.version !== "2.0") throw new Error("glTF 2.0 is required");
  const buffers = loadBuffers(document, binChunk, externalBuffers);
  const scene = requireIndex(document.scenes, document.scene ?? 0, "scene");
  const meshes = [];
  const axisTransform = upAxis === "Y" ?
    [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1] : identity();
  const visiting = new Set();
  function walk(nodeIndex, parent) {
    if (visiting.has(nodeIndex)) throw new Error("Cyclic glTF node graph");
    const node = requireIndex(document.nodes, nodeIndex, "node");
    visiting.add(nodeIndex);
    const world = multiply(parent, nodeMatrix(node));
    if (node.mesh !== undefined) {
      const mesh = requireIndex(document.meshes, node.mesh, "mesh");
      for (const [primitiveIndex, primitive] of (mesh.primitives ?? []).entries()) {
        const mode = primitive.mode ?? 4;
        if (![4, 5, 6].includes(mode)) continue;
        const positionIndex = primitive.attributes?.POSITION;
        if (positionIndex === undefined) throw new Error("Triangle primitive has no POSITION");
        const positions = readAccessor(document, buffers, positionIndex, "POSITION");
        const targets = primitive.targets ?? [];
        const weights = node.weights ?? mesh.weights ?? Array(targets.length).fill(0);
        if (!Array.isArray(weights) || weights.length !== targets.length ||
            weights.some((weight) => !Number.isFinite(weight))) {
          throw new Error("Invalid glTF morph weights");
        }
        for (const [targetIndex, target] of targets.entries()) {
          if (target.POSITION === undefined) continue;
          const delta = readAccessor(document, buffers, target.POSITION, "POSITION");
          if (delta.length !== positions.length) throw new Error("Morph POSITION count mismatch");
          if (weights[targetIndex] === 0) continue;
          for (let value = 0; value < positions.length; value++) positions[value] += weights[targetIndex] * delta[value];
        }
        const indices = primitive.indices === undefined ? Array.from({ length: positions.length / 3 }, (_, i) => i) :
          readAccessor(document, buffers, primitive.indices, "INDEX");
        if (indices.some((i) => i >= positions.length / 3))
          throw new Error("Invalid triangle indices");
        const triangles = triangulateIndices(indices, mode);
        if (triangles.length === 0) continue;
        const appearance = primitiveAppearance(document, primitive);
        const geometry = transformTessellation({
          points: Array.from({ length: positions.length / 3 }, (_, i) => positions.slice(i * 3, i * 3 + 3)),
          triangles: triangles.map((triangle) => triangle.map((v) => v + 1)),
        }, { matrix: multiply(axisTransform, world), unitScale: scale });
        meshes.push({ name: node.name || mesh.name || `Mesh ${nodeIndex + 1}.${primitiveIndex + 1}`, ...geometry, ...appearance });
      }
    }
    for (const child of node.children ?? []) walk(child, world);
    visiting.delete(nodeIndex);
  }
  for (const root of scene.nodes ?? []) walk(root, identity());
  if (meshes.length === 0) throw new Error("No triangle meshes in glTF scene");
  if (meshes.length > 1000) throw new Error("Too many meshes");
  return meshes;
}

/** Set IFC Closed only when the geometric edge graph bounds a nonzero volume. */
export function isClosedGltfMesh(mesh) {
  if (!mesh.triangles.length) return false;
  const vertexIds = new Map();
  const welded = mesh.points.map((point) => {
    const key = JSON.stringify(point);
    if (!vertexIds.has(key)) vertexIds.set(key, vertexIds.size + 1);
    return vertexIds.get(key);
  });
  const edges = new Map();
  const origin = mesh.points[0];
  let volume6 = 0;
  for (const triangle of mesh.triangles) {
    const [a, b, c] = triangle.map((index) => welded[index - 1]);
    if (new Set([a, b, c]).size !== 3) return false;
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const key = `${Math.min(from, to)}:${Math.max(from, to)}`;
      const edge = edges.get(key) ?? { count: 0, orientation: 0 };
      edge.count++;
      edge.orientation += from < to ? 1 : -1;
      edges.set(key, edge);
    }
    const [p, q, r] = triangle.map((index) => mesh.points[index - 1].map((value, axis) => value - origin[axis]));
    volume6 += p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
  }
  if ([...edges.values()].some((edge) => edge.count !== 2 || edge.orientation !== 0)) return false;
  const minimum = [...mesh.points[0]], maximum = [...mesh.points[0]];
  for (const point of mesh.points) for (let axis = 0; axis < 3; axis++) {
    minimum[axis] = Math.min(minimum[axis], point[axis]);
    maximum[axis] = Math.max(maximum[axis], point[axis]);
  }
  const extent = maximum.map((value, axis) => value - minimum[axis]);
  const diagonal = Math.hypot(...extent);
  return Math.abs(volume6) > 1e-12 * diagonal ** 3;
}

export function writeGltfIfc(document, model, options = {}) {
  const meshes = extractGltfMeshes(document, options);
  const entities = [
    entity(1, "IfcCartesianPoint", { Coordinates: list([real(0), real(0), real(0)]) }),
    entity(2, "IfcAxis2Placement3D", { Location: ref(1) }),
    entity(3, "IfcGeometricRepresentationContext", { ContextType: str("Model"), CoordinateSpaceDimension: integer(3), Precision: real(0.00001), WorldCoordinateSystem: ref(2) }),
    entity(4, "IfcSIUnit", { UnitType: en("LENGTHUNIT"), Name: en("METRE") }),
    entity(5, "IfcUnitAssignment", { Units: list([ref(4)]) }),
    rootEntity(6, "IfcProject", { Name: str("glTF geometry transfer"), RepresentationContexts: list([ref(3)]), UnitsInContext: ref(5) }),
    entity(7, "IfcLocalPlacement", { RelativePlacement: ref(2) }),
    rootEntity(8, "IfcSite", { Name: str("Site"), ObjectPlacement: ref(7), CompositionType: en("ELEMENT") }),
    entity(9, "IfcLocalPlacement", { PlacementRelTo: ref(7), RelativePlacement: ref(2) }),
    rootEntity(10, "IfcBuilding", { Name: str("Building"), ObjectPlacement: ref(9), CompositionType: en("ELEMENT") }),
    entity(11, "IfcLocalPlacement", { PlacementRelTo: ref(9), RelativePlacement: ref(2) }),
    rootEntity(12, "IfcBuildingStorey", { Name: str("Storey"), ObjectPlacement: ref(11), CompositionType: en("ELEMENT"), Elevation: real(0) }),
    rootEntity(13, "IfcRelAggregates", { RelatingObject: ref(6), RelatedObjects: list([ref(8)]) }),
    rootEntity(14, "IfcRelAggregates", { RelatingObject: ref(8), RelatedObjects: list([ref(10)]) }),
    rootEntity(15, "IfcRelAggregates", { RelatingObject: ref(10), RelatedObjects: list([ref(12)]) }),
    entity(16, "IfcLocalPlacement", { PlacementRelTo: ref(11), RelativePlacement: ref(2) }),
  ];
  const products = [];
  for (const [index, mesh] of meshes.entries()) {
    const base = 17 + index * 5;
    entities.push(...createTriangulatedRepresentation(mesh, { baseId: base, contextId: 3,
      closed: isClosedGltfMesh(mesh) }));
    entities.push(rootEntity(base + 4, "IfcBuildingElementProxy", { Name: str(mesh.name), ObjectPlacement: ref(16), Representation: ref(base + 3), PredefinedType: en("NOTDEFINED") }));
    products.push(base + 4);
  }
  entities.push(rootEntity(17 + meshes.length * 5, "IfcRelContainedInSpatialStructure", { RelatedElements: list(products.map(ref)), RelatingStructure: ref(12) }));
  let styleId = 18 + meshes.length * 5;
  for (const [index, mesh] of meshes.entries()) {
    if (!mesh.color) continue;
    const name = `${mesh.name} base color`;
    entities.push(entity(styleId, "IfcColourRgb", { Name: str(name), Red: real(mesh.color[0]),
      Green: real(mesh.color[1]), Blue: real(mesh.color[2]) }));
    entities.push(entity(styleId + 1, "IfcSurfaceStyleShading", { SurfaceColour: ref(styleId),
      ...(mesh.opacity !== undefined ? { Transparency: real(1 - mesh.opacity) } : {}) }));
    entities.push(entity(styleId + 2, "IfcSurfaceStyle", { Name: str(name), Side: en("BOTH"),
      Styles: list([ref(styleId + 1)]) }));
    entities.push(entity(styleId + 3, "IfcStyledItem", { Item: ref(18 + index * 5), Styles: list([ref(styleId + 2)]) }));
    styleId += 4;
  }
  const header = { fileName: options.fileName ?? "gltf-transfer.ifc", timestamp: options.timestamp ?? "2026-12-11T00:00:00", descriptions: ["Static glTF triangle mesh transfer"] };
  const content = writeStepFile(model, entities, header);
  const inspection = inspectIfc(content);
  if (inspection.issues.length || inspection.records.length !== entities.length) throw new Error("Generated IFC structure is invalid");
  if (writeStepFile(model, readStepFile(content, model).entities, header) !== content) throw new Error("IFC round trip failed");
  return { content, meshes: meshes.length, triangles: meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, output, scaleArgument, upAxisArgument] = process.argv.slice(2);
  if (!input || !output) throw new Error("Usage: node scripts/gltf-to-ifc.mjs input.gltf|input.glb output.ifc [metres-per-source-unit] [Y|Z]");
  const root = resolve(import.meta.dirname, "..");
  const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
  const source = await readFile(resolve(root, manifest.localPath), "utf8");
  if (createHash("sha256").update(source).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
  const model = compileSchema(parseSchema(source));
  const { document, binChunk, externalBuffers } = await loadGltfInput(input);
  const result = writeGltfIfc(document, model, { scale: scaleArgument === undefined ? 0.001 : Number(scaleArgument),
    upAxis: upAxisArgument ?? "Z", fileName: output.split(/[\\/]/).at(-1), binChunk, externalBuffers });
  await mkdir(dirname(resolve(output)), { recursive: true });
  await writeFile(resolve(output), result.content, "utf8");
  console.log(JSON.stringify({ output: resolve(output), meshes: result.meshes, triangles: result.triangles,
    sha256: createHash("sha256").update(result.content).digest("hex") }, null, 2));
}
