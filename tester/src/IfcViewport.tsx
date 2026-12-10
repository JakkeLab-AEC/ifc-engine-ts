import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { PreviewMesh } from "./preview";

interface Props {
  meshes: PreviewMesh[];
  selectedRecordId: number | null;
  onSelectRecord: (id: number) => void;
}

export function IfcViewport({ meshes, selectedRecordId, onSelectRecord }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneGroupRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const onSelectRef = useRef(onSelectRecord);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => { onSelectRef.current = onSelectRecord; }, [onSelectRecord]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setWebglError(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor("#101b29");
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, 1, 0.01, 10000);
    camera.up.set(0, 0, 1);
    camera.position.set(8, -10, 7);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(5, -7, 12);
    scene.add(light);
    const grid = new THREE.GridHelper(20, 20, 0x3a5268, 0x263b4e);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);
    gridRef.current = grid;
    scene.add(new THREE.AxesHelper(2));
    const group = new THREE.Group();
    scene.add(group);
    sceneGroupRef.current = group;

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerStart: { id: number; x: number; y: number } | null = null;
    const startSelection = (event: PointerEvent) => {
      pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const cancelSelection = () => { pointerStart = null; };
    const selectAt = (event: PointerEvent) => {
      const start = pointerStart;
      pointerStart = null;
      if (!start || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(group.children, false)[0];
      if (hit) onSelectRef.current((hit.object.userData.productId ?? hit.object.userData.recordId) as number);
    };
    renderer.domElement.addEventListener("pointerdown", startSelection);
    renderer.domElement.addEventListener("pointerup", selectAt);
    renderer.domElement.addEventListener("pointercancel", cancelSelection);

    let frame = 0;
    const render = () => {
      frame = requestAnimationFrame(render);
      controls.update();
      renderer.render(scene, camera);
    };
    render();
    return () => {
      cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener("pointerdown", startSelection);
      renderer.domElement.removeEventListener("pointerup", selectAt);
      renderer.domElement.removeEventListener("pointercancel", cancelSelection);
      observer.disconnect();
      controls.dispose();
      for (const child of group.children) {
        const mesh = child as THREE.Mesh;
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      renderer.dispose();
      renderer.domElement.remove();
      sceneGroupRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      gridRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = sceneGroupRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!group || !camera || !controls) return;
    for (const child of [...group.children]) {
      const mesh = child as THREE.Mesh;
      group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    if (meshes.length === 0) return;

    const bounds = new THREE.Box3();
    for (const mesh of meshes) {
      for (let index = 0; index < mesh.positions.length; index += 3) {
        bounds.expandByPoint(new THREE.Vector3(
          mesh.positions[index], mesh.positions[index + 1], mesh.positions[index + 2],
        ));
      }
    }
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z, 1);
    if (gridRef.current) {
      gridRef.current.scale.setScalar(Math.max(size.x, size.y, 1) / 10);
      gridRef.current.position.z = bounds.min.z - center.z - radius * 0.02;
    }
    for (const preview of meshes) {
      const selected = preview.recordId === selectedRecordId || preview.productId === selectedRecordId;
      const positions = new Float32Array(preview.positions.length);
      for (let index = 0; index < positions.length; index += 3) {
        positions[index] = preview.positions[index] - center.x;
        positions[index + 1] = preview.positions[index + 1] - center.y;
        positions[index + 2] = preview.positions[index + 2] - center.z;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(preview.indices);
      const hasVertexColors = preview.vertexColors?.length === preview.positions.length;
      if (hasVertexColors) {
        const colors = new Float32Array(preview.vertexColors!.length);
        for (let index = 0; index < colors.length; index += 3) {
          const color = new THREE.Color().setRGB(preview.vertexColors![index],
            preview.vertexColors![index + 1], preview.vertexColors![index + 2], THREE.SRGBColorSpace);
          colors[index] = color.r; colors[index + 1] = color.g; colors[index + 2] = color.b;
        }
        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      }
      geometry.computeVertexNormals();
      const baseColor = hasVertexColors ? new THREE.Color("#ffffff") : preview.color ? new THREE.Color().setRGB(
        preview.color[0], preview.color[1], preview.color[2], THREE.SRGBColorSpace) : new THREE.Color("#53b9b5");
      const material = new THREE.MeshStandardMaterial({
        color: selected ? new THREE.Color("#f4bd65") : baseColor,
        vertexColors: hasVertexColors && !selected,
        metalness: 0.08,
        roughness: 0.62,
        side: THREE.DoubleSide,
        flatShading: true,
        opacity: preview.opacity ?? 1,
        transparent: preview.opacity !== undefined && preview.opacity < 1,
        depthWrite: preview.opacity === undefined || preview.opacity >= 1,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.recordId = preview.recordId;
      mesh.userData.productId = preview.productId;
      mesh.userData.baseColor = baseColor;
      mesh.userData.hasVertexColors = hasVertexColors;
      group.add(mesh);
    }
    camera.near = Math.max(radius / 10000, 0.001);
    camera.far = Math.max(radius * 100, 100);
    camera.position.set(radius * 1.45, -radius * 1.75, radius * 1.1);
    camera.updateProjectionMatrix();
    controls.target.set(0, 0, 0);
    controls.update();
  }, [meshes]);

  useEffect(() => {
    const group = sceneGroupRef.current;
    if (!group) return;
    for (const child of group.children) {
      const mesh = child as THREE.Mesh;
      const material = mesh.material as THREE.MeshStandardMaterial;
      const selected = mesh.userData.recordId === selectedRecordId || mesh.userData.productId === selectedRecordId;
      material.color.copy(selected ?
        new THREE.Color("#f4bd65") : mesh.userData.baseColor as THREE.Color);
      const vertexColors = mesh.userData.hasVertexColors && !selected;
      if (material.vertexColors !== vertexColors) { material.vertexColors = vertexColors; material.needsUpdate = true; }
    }
  }, [selectedRecordId, meshes]);

  return (
    <div className="viewport-canvas" ref={hostRef}>
      {webglError && <div className="viewport-error">WebGL을 시작하지 못했습니다. 레코드 검사는 계속 사용할 수 있습니다.</div>}
    </div>
  );
}
