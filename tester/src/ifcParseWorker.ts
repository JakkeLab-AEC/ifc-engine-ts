import { inspectIfc, type IfcInspection } from "@jakkelab-aec/ifc-step-inspect/source";
import { buildRawTessellationPreview, type PreviewResult } from "./preview";

interface ParseRequest {
  id: number;
  file: File;
}

export type ParseResponse =
  | { id: number; type: "progress"; progress: number; message: string }
  | { id: number; type: "result"; inspection: IfcInspection; preview: PreviewResult }
  | { id: number; type: "error"; message: string };

const MAX_FILE_BYTES = 32 * 1024 * 1024;

self.addEventListener("message", (event: MessageEvent<ParseRequest>) => {
  void parseFile(event.data);
});

async function parseFile(request: ParseRequest): Promise<void> {
  const send = (message: ParseResponse) => self.postMessage(message);
  try {
    if (request.file.size > MAX_FILE_BYTES) {
      throw new Error("This tester currently accepts IFC files up to 32 MiB.");
    }
    send({ id: request.id, type: "progress", progress: 15, message: "Reading IFC text" });
    const source = await request.file.text();
    send({ id: request.id, type: "progress", progress: 45, message: "Inspecting STEP sections and references" });
    const inspection = inspectIfc(source, { maxRecords: 50_000 });
    send({ id: request.id, type: "progress", progress: 80, message: "Preparing tessellation preview" });
    let preview: PreviewResult;
    if (!inspection.truncated && inspection.schemaIdentifiers.includes("IFC4")) {
      try {
        const { buildWorldTessellationPreview } = await import("./worldPreview");
        preview = buildWorldTessellationPreview(source);
        if (!preview.meshes.length) {
          const raw = buildRawTessellationPreview(inspection.records);
          raw.notes.unshift(...preview.notes);
          raw.geometryIssues = preview.geometryIssues;
          raw.valueValidation = preview.valueValidation;
          preview = raw;
        }
      } catch (error) {
        preview = buildRawTessellationPreview(inspection.records);
        preview.notes.unshift("World placement preview unavailable: " + (error instanceof Error ? error.message : String(error)));
      }
    } else {
      preview = buildRawTessellationPreview(inspection.records);
    }
    send({ id: request.id, type: "result", inspection, preview });
  } catch (error) {
    send({
      id: request.id,
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
