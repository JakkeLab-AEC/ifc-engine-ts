import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { IfcInspection, StepRecord } from "@jakkelab-aec/ifc-step-inspect/source";
import { IfcViewport } from "./IfcViewport";
import type { ParseResponse } from "./ifcParseWorker";
import type { PreviewResult } from "./preview";
import type { IfcProductClassifications, IfcProductDocuments, IfcProductMaterials, IfcProductProperties, IfcPropertyEntry } from "@jakkelab-aec/ifc-properties";
import type { IfcControlAssignment, IfcElementConnection, IfcGroupConnection, IfcOpeningConnection, IfcPortConnection, IfcProcessAssignment, IfcProcessSequence, IfcProductAssignment, IfcResourceAssignment, IfcSpatialConnection, IfcStructuralActivityConnection, IfcStructuralConnection, IfcSystemNetwork, IfcSystemService, IfcTaskSchedule, IfcTypeConnection } from "@jakkelab-aec/ifc-step-reader";
import "./styles.css";

type Tab = "records" | "issues" | "header";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KiB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MiB";
}

function flattenPropertyEntries(entries: readonly IfcPropertyEntry[], depth = 0): { entry: IfcPropertyEntry; depth: number }[] {
  return entries.flatMap((entry) => [{ entry, depth }, ...flattenPropertyEntries(entry.children ?? [], depth + 1)]);
}

function App() {
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [inspection, setInspection] = useState<IfcInspection | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("records");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const worker = new Worker(new URL("./ifcParseWorker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<ParseResponse>) => {
      const message = event.data;
      if (message.id !== requestRef.current) return;
      if (message.type === "progress") {
        setProgress(message.progress);
        setProgressMessage(message.message);
      } else if (message.type === "result") {
        setInspection(message.inspection);
        setPreview(message.preview);
        setProgress(100);
        setBusy(false);
        setTab("records");
      } else {
        setError(message.message);
        setBusy(false);
      }
    };
    worker.onerror = () => {
      setError("분석 워커를 실행하지 못했습니다.");
      setBusy(false);
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  function openFile(next: File) {
    if (!/\.(ifc|stp|step)$/i.test(next.name)) {
      setError("STEP Physical File 형식의 .ifc, .stp 또는 .step 파일을 선택하세요.");
      return;
    }
    setFile(next);
    setInspection(null);
    setPreview(null);
    setSelectedId(null);
    setQuery("");
    setError(null);
    setBusy(true);
    setProgress(0);
    setProgressMessage("파일을 준비하는 중");
    const id = ++requestRef.current;
    workerRef.current?.postMessage({ id, file: next });
  }

  async function openSample(name: string) {
    try {
      setError(null);
      const response = await fetch("/" + name);
      if (!response.ok) throw new Error("샘플을 불러오지 못했습니다.");
      const blob = await response.blob();
      openFile(new File([blob], name, { type: "text/plain" }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function saveReport() {
    if (!inspection || !file) return;
    const report = {
      kind: "ifc-engine-ts structural inspection",
      generatedAt: new Date().toISOString(),
      source: { name: file.name, sizeBytes: file.size, lastModified: new Date(file.lastModified).toISOString() },
      schemaIdentifiers: inspection.schemaIdentifiers,
      header: inspection.header,
      recordCount: inspection.typeCounts.reduce((total, item) => total + item.count, 0),
      recordsExported: Math.min(inspection.records.length, 2000),
      records: inspection.records.slice(0, 2000),
      typeCounts: inspection.typeCounts,
      referenceCount: inspection.referenceCount,
      issues: inspection.issues,
      truncated: inspection.truncated || inspection.records.length > 2000,
      preview: {
        coordinates: preview?.coordinates ?? null,
        meshCount: preview?.meshes.length ?? 0,
        triangleCount: preview?.triangleCount ?? 0,
        skippedCount: preview?.skippedCount ?? 0,
        notes: preview?.notes ?? [],
        geometryIssues: preview?.geometryIssues ?? [],
        valueValidation: preview?.valueValidation ?? null,
        relationshipIssues: preview?.relationshipIssues ?? [],
        openingConnections: preview?.openingConnections ?? [],
        spatialConnections: preview?.spatialConnections ?? [],
        typeConnections: preview?.typeConnections ?? [],
        groupConnections: preview?.groupConnections ?? [],
        propertiesByProduct: preview?.propertiesByProduct ?? {},
        materialsByProduct: preview?.materialsByProduct ?? {},
        classificationsByProduct: preview?.classificationsByProduct ?? {},
        documentsByProduct: preview?.documentsByProduct ?? {},
      },
      note: "This report includes partial IFC4 STEP value and relationship checks, not full IFC schema or WHERE/UNIQUE validation. Attach the original IFC separately for full analysis.",
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name.replace(/\.[^.]+$/, "") + "-inspection.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  const selected = useMemo(
    () => inspection?.records.find((record) => record.id === selectedId) ?? null,
    [inspection, selectedId],
  );
  const incomingById = useMemo(() => {
    const index = new Map<number, StepRecord[]>();
    for (const source of inspection?.records ?? []) {
      for (const targetId of new Set(source.references)) {
        const incoming = index.get(targetId) ?? [];
        incoming.push(source);
        index.set(targetId, incoming);
      }
    }
    return index;
  }, [inspection]);
  const selectedIncoming = selectedId === null ? [] : incomingById.get(selectedId) ?? [];
  const selectedProductId = preview?.meshes.find((mesh) => mesh.recordId === selectedId)?.productId ?? selectedId;
  const selectedProperties = selectedProductId ? preview?.propertiesByProduct?.[selectedProductId] : undefined;
  const selectedMaterials = selectedProductId ? preview?.materialsByProduct?.[selectedProductId] : undefined;
  const selectedClassifications = selectedProductId ? preview?.classificationsByProduct?.[selectedProductId] : undefined;
  const selectedDocuments = selectedProductId ? preview?.documentsByProduct?.[selectedProductId] : undefined;
  const selectedOpenings = selectedProductId ? preview?.openingConnections?.filter((connection) =>
    connection.openingId === selectedProductId || connection.voids.some(({ elementId }) => elementId === selectedProductId) ||
    connection.fills.some(({ elementId }) => elementId === selectedProductId)) : undefined;
  const selectedSpatial = selectedProductId ? preview?.spatialConnections?.filter((connection) =>
    connection.parentId === selectedProductId || connection.childId === selectedProductId) : undefined;
  const selectedTypes = selectedProductId ? preview?.typeConnections?.filter((connection) =>
    connection.typeId === selectedProductId || connection.productIds.includes(selectedProductId)) : undefined;
  const selectedGroups = selectedProductId ? preview?.groupConnections?.filter((connection) =>
    connection.groupId === selectedProductId || connection.memberIds.includes(selectedProductId)) : undefined;
  const selectedAssignments = selectedProductId ? preview?.productAssignments?.filter((assignment) =>
    assignment.relatingProductId === selectedProductId || assignment.relatedObjectIds.includes(selectedProductId)) : undefined;
  const selectedControls = selectedProductId ? preview?.controlAssignments?.filter((assignment) =>
    assignment.controlId === selectedProductId || assignment.relatedObjectIds.includes(selectedProductId)) : undefined;
  const selectedProcesses = selectedProductId ? preview?.processAssignments?.filter((assignment) =>
    assignment.processId === selectedProductId || assignment.relatedObjectIds.includes(selectedProductId) ||
    assignment.quantityInProcessId === selectedProductId) : undefined;
  const selectedSequences = selectedProductId ? preview?.processSequences?.filter((sequence) =>
    sequence.predecessorId === selectedProductId || sequence.successorId === selectedProductId ||
    sequence.timeLagId === selectedProductId) : undefined;
  const selectedResources = selectedProductId ? preview?.resourceAssignments?.filter((assignment) =>
    assignment.resourceId === selectedProductId || assignment.relatedObjectIds.includes(selectedProductId)) : undefined;
  const selectedSchedules = selectedProductId ? preview?.taskSchedules?.filter((schedule) =>
    schedule.taskId === selectedProductId || schedule.timeId === selectedProductId) : undefined;
  const selectedServices = selectedProductId ? preview?.systemServices?.filter((service) =>
    service.systemId === selectedProductId || service.spatialElementIds.includes(selectedProductId)) : undefined;
  const selectedNetworks = selectedProductId ? preview?.systemNetworks?.filter((network) =>
    network.systemId === selectedProductId || network.memberIds.includes(selectedProductId) ||
    network.portIds.includes(selectedProductId) || network.portConnectionIds.includes(selectedProductId)) : undefined;
  const selectedConnections = selectedProductId ? preview?.elementConnections?.filter((connection) =>
    connection.relatingElementId === selectedProductId || connection.relatedElementId === selectedProductId ||
    connection.realizingElementIds?.includes(selectedProductId)) : undefined;
  const selectedPorts = selectedProductId ? preview?.portConnections?.filter((connection) =>
    connection.relatingPortId === selectedProductId || connection.relatedPortId === selectedProductId ||
    connection.relatedElementId === selectedProductId || connection.realizingElementId === selectedProductId) : undefined;
  const selectedStructural = selectedProductId ? preview?.structuralConnections?.filter((connection) =>
    connection.memberId === selectedProductId || connection.connectionId === selectedProductId) : undefined;
  const selectedStructuralActivities = selectedProductId ? preview?.structuralActivities?.filter((connection) =>
    connection.elementId === selectedProductId || connection.activityId === selectedProductId ||
    connection.loadId === selectedProductId) : undefined;
  const filtered = useMemo(() => {
    if (!inspection) return [];
    const term = query.trim().toUpperCase();
    if (!term) return inspection.records;
    return inspection.records.filter((record) =>
      record.type.includes(term) || ("#" + record.id).includes(term) || String(record.id) === term,
    );
  }, [inspection, query]);
  const visibleRecords = filtered.slice(0, 500);
  const errorCount = inspection?.issues.filter((issue) => issue.severity === "error").length ?? 0;
  const valueErrorCount = preview?.valueValidation?.issues.length ?? 0;
  const diagnosticCount = (inspection?.issues.length ?? 0) + (preview?.geometryIssues.length ?? 0) +
    (preview?.valueValidation?.issues.length ?? 0) + (preview?.relationshipIssues?.length ?? 0);
  const recordCount = inspection?.typeCounts.reduce((total, item) => total + item.count, 0) ?? 0;
  const status = busy ? "분석 중" : error ? "열기 실패" : inspection
    ? errorCount > 0 ? "구조 오류 발견" : valueErrorCount > 0 ? "값 오류 발견" :
      preview?.geometryIssues.length ? "형상 진단 있음" : "검사 완료"
    : "파일 대기";

  function selectRecord(id: number) {
    setSelectedId(id);
    setTab("records");
  }

  return (
    <main className="app-shell"
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const next = event.dataTransfer.files[0];
        if (next) openFile(next);
      }}
    >
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark">I<span>F</span>C</div>
          <div><strong>ifc-engine-ts</strong><small>IFC FILE TESTER <span>·</span> DEVELOPMENT</small></div>
        </div>
        <div className="header-center">
          <span className={"status-dot" + (busy ? " active" : errorCount || valueErrorCount || error ? " danger" : inspection ? " ready" : "")} />
          <span>{status}</span>
          {file && <span className="file-chip" title={file.name}>{file.name} · {formatBytes(file.size)}</span>}
        </div>
        <div className="header-actions">
          <div className="sample-actions" aria-label="IFC 샘플 목록">
          <button type="button" className="button secondary" onClick={() => void openSample("small-building.ifc")} disabled={busy}>건물 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("semantic-building.ifc")} disabled={busy}>벽·슬래브·문 건물</button>
          <button type="button" className="button secondary" onClick={() => void openSample("opening-building.ifc")} disabled={busy}>문 개구부 관계 건물</button>
          <button type="button" className="button secondary" onClick={() => void openSample("window-building.ifc")} disabled={busy}>창문 건물</button>
          <button type="button" className="button secondary" onClick={() => void openSample("group-building.ifc")} disabled={busy}>외피 그룹 건물</button>
          <button type="button" className="button secondary" onClick={() => void openSample("box-building.ifc")} disabled={busy}>Box 대체 형상</button>
          <button type="button" className="button secondary" onClick={() => void openSample("rectangle-extrusion.ifc")} disabled={busy}>압출 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("revolved-ring-building.ifc")} disabled={busy}>회전체 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("circular-revolved-building.ifc")} disabled={busy}>원형 회전체</button>
          <button type="button" className="button secondary" onClick={() => void openSample("elliptical-revolved-building.ifc")} disabled={busy}>타원 회전체</button>
          <button type="button" className="button secondary" onClick={() => void openSample("arbitrary-revolved-building.ifc")} disabled={busy}>다각 회전체</button>
          <button type="button" className="button secondary" onClick={() => void openSample("indexed-revolved-building.ifc")} disabled={busy}>인덱스 회전체</button>
          <button type="button" className="button secondary" onClick={() => void openSample("segmented-revolved-building.ifc")} disabled={busy}>분할선 회전체</button>
          <button type="button" className="button secondary" onClick={() => void openSample("arc-revolved-building.ifc")} disabled={busy}>호 단면 회전체</button>
            <button type="button" className="button secondary" onClick={() => void openSample("block-building.ifc")} disabled={busy}>Block 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("round-column-building.ifc")} disabled={busy}>기둥 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("tapered-column-building.ifc")} disabled={busy}>테이퍼 기둥</button>
          <button type="button" className="button secondary" onClick={() => void openSample("round-tapered-column-building.ifc")} disabled={busy}>원형 테이퍼 기둥</button>
          <button type="button" className="button secondary" onClick={() => void openSample("product-assignment-building.ifc")} disabled={busy}>제품 할당 건물</button>
          <button type="button" className="button secondary" onClick={() => void openSample("element-connection-building.ifc")} disabled={busy}>부재 연결 건물</button>
          <button type="button" className="button secondary" onClick={() => void openSample("path-connection-building.ifc")} disabled={busy}>벽 경로 연결</button>
          <button type="button" className="button secondary" onClick={() => void openSample("port-connection-building.ifc")} disabled={busy}>설비 포트 연결</button>
          <button type="button" className="button secondary" onClick={() => void openSample("structural-connection-building.ifc")} disabled={busy}>구조 부재 접점</button>
          <button type="button" className="button secondary" onClick={() => void openSample("structural-load-building.ifc")} disabled={busy}>구조 하중 연결</button>
          <button type="button" className="button secondary" onClick={() => void openSample("control-assignment-building.ifc")} disabled={busy}>비용 제어 할당</button>
          <button type="button" className="button secondary" onClick={() => void openSample("process-assignment-building.ifc")} disabled={busy}>공정 작업 할당</button>
          <button type="button" className="button secondary" onClick={() => void openSample("process-sequence-building.ifc")} disabled={busy}>공정 선후행</button>
          <button type="button" className="button secondary" onClick={() => void openSample("resource-assignment-building.ifc")} disabled={busy}>작업 자원 할당</button>
          <button type="button" className="button secondary" onClick={() => void openSample("task-schedule-building.ifc")} disabled={busy}>작업 일정</button>
          <button type="button" className="button secondary" onClick={() => void openSample("system-service-building.ifc")} disabled={busy}>설비 서비스 공간</button>
          <button type="button" className="button secondary" onClick={() => void openSample("system-network-building.ifc")} disabled={busy}>급수 네트워크</button>
          <button type="button" className="button secondary" onClick={() => void openSample("hollow-column-building.ifc")} disabled={busy}>중공 기둥</button>
            <button type="button" className="button secondary" onClick={() => void openSample("csg-cylinder-building.ifc")} disabled={busy}>CSG 원기둥</button>
            <button type="button" className="button secondary" onClick={() => void openSample("csg-cone-building.ifc")} disabled={busy}>CSG 원뿔</button>
            <button type="button" className="button secondary" onClick={() => void openSample("csg-sphere-building.ifc")} disabled={busy}>CSG 구</button>
            <button type="button" className="button secondary" onClick={() => void openSample("csg-pyramid-building.ifc")} disabled={busy}>CSG 직사각뿔</button>
          <button type="button" className="button secondary" onClick={() => void openSample("mapped-column-building.ifc")} disabled={busy}>맵핑 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("polygon-column-building.ifc")} disabled={busy}>다각형 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("void-profile-building.ifc")} disabled={busy}>다중 구멍 단면</button>
          <button type="button" className="button secondary" onClick={() => void openSample("ellipse-column-building.ifc")} disabled={busy}>타원 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("concave-face-building.ifc")} disabled={busy}>오목 면 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("roof-hole-building.ifc")} disabled={busy}>지붕 구멍</button>
          <button type="button" className="button secondary" onClick={() => void openSample("i-column-building.ifc")} disabled={busy}>I형강 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("t-column-building.ifc")} disabled={busy}>T형강 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("l-column-building.ifc")} disabled={busy}>L형강 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("u-column-building.ifc")} disabled={busy}>U형강 샘플</button>
            <button type="button" className="button secondary" onClick={() => void openSample("z-column-building.ifc")} disabled={busy}>Z형강 샘플</button>
            <button type="button" className="button secondary" onClick={() => void openSample("c-column-building.ifc")} disabled={busy}>C형강 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("trapezium-column-building.ifc")} disabled={busy}>사다리꼴 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("rounded-rectangle-building.ifc")} disabled={busy}>둥근 사각 단면</button>
          <button type="button" className="button secondary" onClick={() => void openSample("faceted-brep-building.ifc")} disabled={busy}>BRep 샘플</button>
            <button type="button" className="button secondary" onClick={() => void openSample("brep-void-building.ifc")} disabled={busy}>빈 BRep 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("face-surface-building.ifc")} disabled={busy}>열린 면 샘플</button>
            <button type="button" className="button secondary" onClick={() => void openSample("shell-surface-building.ifc")} disabled={busy}>다중 셸 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("building-properties.ifc")} disabled={busy}>속성 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("property-values-building.ifc")} disabled={busy}>목록·열거 속성</button>
          <button type="button" className="button secondary" onClick={() => void openSample("reference-property-building.ifc")} disabled={busy}>참조 속성</button>
          <button type="button" className="button secondary" onClick={() => void openSample("reference-property-writer-building.ifc")} disabled={busy}>참조 속성 Writer</button>
          <button type="button" className="button secondary" onClick={() => void openSample("complex-property-building.ifc")} disabled={busy}>중첩 속성</button>
          <button type="button" className="button secondary" onClick={() => void openSample("complex-property-writer-building.ifc")} disabled={busy}>중첩 속성 Writer</button>
          <button type="button" className="button secondary" onClick={() => void openSample("complex-quantity-building.ifc")} disabled={busy}>중첩 수량</button>
          <button type="button" className="button secondary" onClick={() => void openSample("complex-quantity-writer-building.ifc")} disabled={busy}>중첩 수량 Writer</button>
          <button type="button" className="button secondary" onClick={() => void openSample("quantity-mix-building.ifc")} disabled={busy}>개수·중량·시간 Qto</button>
          <button type="button" className="button secondary" onClick={() => void openSample("bounded-property-building.ifc")} disabled={busy}>범위 속성</button>
          <button type="button" className="button secondary" onClick={() => void openSample("table-property-building.ifc")} disabled={busy}>표 속성</button>
          <button type="button" className="button secondary" onClick={() => void openSample("typed-properties-building.ifc")} disabled={busy}>타입속성 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("material-building.ifc")} disabled={busy}>재료 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("material-writer-building.ifc")} disabled={busy}>재료 Writer</button>
          <button type="button" className="button secondary" onClick={() => void openSample("material-layer-writer-building.ifc")} disabled={busy}>벽 재료층 Writer</button>
          <button type="button" className="button secondary" onClick={() => void openSample("material-list-building.ifc")} disabled={busy}>재료 목록</button>
          <button type="button" className="button secondary" onClick={() => void openSample("classification-building.ifc")} disabled={busy}>분류 정보</button>
          <button type="button" className="button secondary" onClick={() => void openSample("classification-writer-building.ifc")} disabled={busy}>분류 Writer</button>
          <button type="button" className="button secondary" onClick={() => void openSample("document-building.ifc")} disabled={busy}>문서 참조</button>
          <button type="button" className="button secondary" onClick={() => void openSample("document-writer-building.ifc")} disabled={busy}>문서 Writer</button>
          <button type="button" className="button secondary" onClick={() => void openSample("material-profile-building.ifc")} disabled={busy}>단면재료 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("invalid-relationships-building.ifc")} disabled={busy}>관계 오류 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("invalid-opening-relations-building.ifc")} disabled={busy}>개구부 관계 오류</button>
          <button type="button" className="button secondary" onClick={() => void openSample("duplicate-globalid-building.ifc")} disabled={busy}>GlobalId 중복</button>
          <button type="button" className="button secondary" onClick={() => void openSample("material-constituent-building.ifc")} disabled={busy}>구성재료 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("styled-building.ifc")} disabled={busy}>표면색 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("indexed-colour-building.ifc")} disabled={busy}>면별 색상</button>
          <button type="button" className="button secondary" onClick={() => void openSample("polygon-colour-building.ifc")} disabled={busy}>다각형 면색</button>
          <button type="button" className="button secondary" onClick={() => void openSample("swept-disk-building.ifc")} disabled={busy}>중공 배관</button>
          <button type="button" className="button secondary" onClick={() => void openSample("bent-pipe-building.ifc")} disabled={busy}>꺾인 배관</button>
          <button type="button" className="button secondary" onClick={() => void openSample("transparent-building.ifc")} disabled={busy}>투명도 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("feet-building.ifc")} disabled={busy}>피트 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("2d-placement-building.ifc")} disabled={busy}>2D 배치 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("project-tessellation.ifc")} disabled={busy}>프로젝트 샘플</button>
          <button type="button" className="button secondary" onClick={() => void openSample("minimal-tessellation.ifc")} disabled={busy}>메시 샘플</button>
          </div>
          <button type="button" className="button secondary" onClick={saveReport} disabled={!inspection || busy}>JSON 저장</button>
          <button type="button" className="button primary" onClick={() => fileInputRef.current?.click()} disabled={busy}>IFC 열기</button>
          <input ref={fileInputRef} className="visually-hidden" type="file" accept=".ifc,.stp,.step"
            onChange={(event) => {
              const next = event.target.files?.[0];
              if (next) openFile(next);
              event.target.value = "";
            }} />
        </div>
      </header>

      <div className="app-body">
        <section className="scene-panel" aria-label="IFC tessellation preview">
          <IfcViewport meshes={preview?.meshes ?? []} selectedRecordId={selectedId} onSelectRecord={selectRecord} />
          <div className="scene-top">
            <span className="eyebrow">PREVIEW / {preview?.coordinates === "world-metres" ? "WORLD METRES" : "RAW TESSELLATION"}</span>
            <strong>{preview?.meshes.length ? preview.meshes.length + " mesh · " + preview.triangleCount.toLocaleString() + " triangles" : "형상 미리보기"}</strong>
          </div>
          {!preview?.meshes.length && (
            <div className="scene-empty">
              <div className="empty-icon">◇</div>
              <h1>{inspection ? "표시 가능한 삼각 메시가 없습니다" : "IFC 모델을 열어 검사하세요"}</h1>
              <p>{inspection
                ? "레코드와 진단 결과는 오른쪽에서 확인할 수 있습니다."
                : "STEP 구조와 Entity 참조를 살펴보고, 지원되는 IFC 형상을 미리봅니다."}</p>
              <div className="empty-actions">
                <button className="button primary" onClick={() => fileInputRef.current?.click()} disabled={busy}>IFC 파일 선택</button>
                <button className="button ghost" onClick={() => void openSample("project-tessellation.ifc")} disabled={busy}>프로젝트 샘플로 시작</button>
              </div>
            </div>
          )}
          <div className="scene-bottom">
            <span>IFC Z-UP · 회전: 드래그 · 확대: 휠</span>
            <span>{preview?.coordinates === "world-metres" ? "배치·프로젝트 길이 단위 적용" : "배치·단위 변환 미적용"}</span>
          </div>
        </section>

        <aside className="inspector" aria-label="IFC inspection results">
          <div className="inspector-head">
            <div><span className="eyebrow">FILE INSPECTION</span><h2>구조 검사</h2></div>
            <span className="version-pill">{inspection?.schemaIdentifiers.join(", ") || "NO SCHEMA"}</span>
          </div>
          {busy && (
            <div className="progress-block" role="status" aria-live="polite">
              <div><strong>{progressMessage}</strong><span>{progress}%</span></div>
              <div className="progress-track"><div style={{ width: progress + "%" }} /></div>
            </div>
          )}
          {error && <div className="error-banner" role="alert">{error}</div>}
          <div className="stats">
            <div><span>DATA 레코드</span><strong>{recordCount.toLocaleString()}</strong></div>
            <div><span>Entity 종류</span><strong>{inspection?.typeCounts.length ?? 0}</strong></div>
            <div><span>참조</span><strong>{inspection?.referenceCount.toLocaleString() ?? "0"}</strong></div>
            <div><span>구조 오류</span><strong className={errorCount ? "text-danger" : ""}>{errorCount}</strong></div>
          </div>
          {inspection && (
            <div className="coverage-note">
              <strong>검사 범위</strong>
              <p>파일 경계, HEADER, DATA 레코드와 참조를 확인합니다. IFC4 기본 STEP 값, GlobalId 중복, 공간 분해·포함·타입·개구부 관계의 중복 및 순환을 부분 검사합니다. WHERE·UNIQUE 규칙 전체는 검사하지 않습니다. 지원되는 IFC4 형상의 배치·프로젝트 길이 단위를 미리보기에 적용합니다.</p>
              {preview?.valueValidation && <p>IFC4 값 검사: 속성 {preview.valueValidation.checkedAttributes.toLocaleString()}개 확인, 오류 {preview.valueValidation.issues.length}개, 미검사 {preview.valueValidation.uncheckedAttributes.length}개.</p>}
              {inspection.truncated && <p className="text-danger">레코드 검사가 중단되어 목록이 일부만 표시됩니다.</p>}
              {preview?.notes.map((note) => <p key={note}>{note}</p>)}
            </div>
          )}
          <div className="tabs" role="tablist" aria-label="Inspection sections">
            <button className={tab === "records" ? "selected" : ""} onClick={() => setTab("records")} role="tab" aria-selected={tab === "records"}>레코드</button>
            <button className={tab === "issues" ? "selected" : ""} onClick={() => setTab("issues")} role="tab" aria-selected={tab === "issues"}>진단 <em>{diagnosticCount}</em></button>
            <button className={tab === "header" ? "selected" : ""} onClick={() => setTab("header")} role="tab" aria-selected={tab === "header"}>헤더</button>
          </div>
          <div className="tab-content">
            {tab === "records" && (
              <>
                <div className="search-row">
                  <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                    placeholder="Entity 이름 또는 #ID 검색" aria-label="Search IFC records" disabled={!inspection} />
                  <span>{filtered.length.toLocaleString()}개</span>
                </div>
                {inspection && <div className="type-strip">
                  {inspection.typeCounts.slice(0, 8).map((item) =>
                    <button key={item.type} onClick={() => setQuery(item.type)} title={item.type}>
                      {item.type.replace(/^IFC/, "")}<span>{item.count}</span>
                    </button>)}
                </div>}
                <div className="record-list">
                  {visibleRecords.map((record) =>
                    <button key={record.id} className={"record-row" + (record.id === selectedId ? " selected" : "")}
                      onClick={() => selectRecord(record.id)}>
                      <span className="record-id">#{record.id}</span>
                      <span className="record-type">{record.type}</span>
                      <span className="record-ref">{record.references.length} refs</span>
                    </button>)}
                  {filtered.length > visibleRecords.length && <p className="list-note">처음 500개 표시 중입니다. 검색어로 범위를 좁히세요.</p>}
                  {inspection && filtered.length === 0 && <p className="list-note">일치하는 레코드가 없습니다.</p>}
                  {!inspection && <p className="list-note">파일을 열면 Entity 레코드가 여기에 나타납니다.</p>}
                </div>
                {selected && <RecordDetail record={selected} onSelect={selectRecord} incoming={selectedIncoming} properties={selectedProperties}
                  materials={selectedMaterials} classifications={selectedClassifications} documents={selectedDocuments}
                  openingConnections={selectedOpenings} spatialConnections={selectedSpatial} typeConnections={selectedTypes}
                  groupConnections={selectedGroups} productAssignments={selectedAssignments}
                  controlAssignments={selectedControls} processAssignments={selectedProcesses} processSequences={selectedSequences}
                  resourceAssignments={selectedResources} taskSchedules={selectedSchedules} systemServices={selectedServices}
                  systemNetworks={selectedNetworks}
                  elementConnections={selectedConnections} portConnections={selectedPorts} structuralConnections={selectedStructural}
                  structuralActivities={selectedStructuralActivities}
                  focusId={selectedProductId ?? selected.id} />}
              </>
            )}
            {tab === "issues" && (
              <div className="issue-list">
                {inspection?.issues.map((issue, index) =>
                  <div className={"issue-card " + issue.severity} key={index}>
                    <div><strong>{issue.code}</strong><span>{issue.severity.toUpperCase()}</span></div>
                    <p>{issue.message}</p>
                    {issue.line && <small>line {issue.line}{issue.recordId ? " · #" + issue.recordId : ""}</small>}
                  </div>)}
                {preview?.geometryIssues.map((issue, index) =>
                  <div className="issue-card warning" key={"geometry-" + index}>
                    <div><strong>{issue.code}</strong><span>GEOMETRY</span></div>
                    <p>{issue.message}</p>
                    <small>product #{issue.productId}{issue.itemId ? " · item #" + issue.itemId : ""}</small>
                  </div>)}
                {preview?.valueValidation?.issues.map((issue, index) =>
                  <div className="issue-card warning" key={"value-" + index}>
                    <div><strong>{issue.code}</strong><span>IFC4 VALUE</span></div>
                    <p>{issue.message}</p>
                    <small>entity #{issue.entityId} · {issue.path}</small>
                  </div>)}
                {preview?.relationshipIssues?.map((issue, index) =>
                  <div className="issue-card warning" key={"relationship-" + index}>
                    <div><strong>{issue.code}</strong><span>IFC4 RELATION</span></div>
                    <p>{issue.message}</p>
                    <small>relation #{issue.entityId}</small>
                  </div>)}
                {diagnosticCount === 0 && <p className="list-note">구조·지원 형상·기본 값·일부 관계 검사에서 진단 항목이 없습니다. IFC 전체 적합성 검증 결과는 아닙니다.</p>}
              </div>
            )}
            {tab === "header" && (
              <div className="header-list">
                {inspection?.header.map((item, index) =>
                  <div className="header-item" key={index}>
                    <div><strong>{item.name}</strong><small>line {item.line}</small></div>
                    <pre>{item.raw}</pre>
                  </div>) ?? <p className="list-note">파일의 HEADER 절을 표시합니다.</p>}
              </div>
            )}
          </div>
        </aside>
      </div>
      {dragging && <div className="drop-overlay">여기에 IFC 파일을 놓으세요</div>}
    </main>
  );
}

function RecordDetail({ record, onSelect, incoming, properties, materials, classifications, documents, openingConnections, spatialConnections, typeConnections, groupConnections, productAssignments, controlAssignments, processAssignments, processSequences, resourceAssignments, taskSchedules, systemServices, systemNetworks, elementConnections, portConnections, structuralConnections, structuralActivities, focusId }: { record: StepRecord; onSelect: (id: number) => void; incoming: StepRecord[];
  properties?: IfcProductProperties; materials?: IfcProductMaterials; classifications?: IfcProductClassifications;
  documents?: IfcProductDocuments; openingConnections?: IfcOpeningConnection[]; spatialConnections?: IfcSpatialConnection[];
  typeConnections?: IfcTypeConnection[]; groupConnections?: IfcGroupConnection[];
  productAssignments?: IfcProductAssignment[]; controlAssignments?: IfcControlAssignment[];
  processAssignments?: IfcProcessAssignment[];
  processSequences?: IfcProcessSequence[];
  resourceAssignments?: IfcResourceAssignment[];
  taskSchedules?: IfcTaskSchedule[];
  systemServices?: IfcSystemService[];
  systemNetworks?: IfcSystemNetwork[];
  elementConnections?: IfcElementConnection[];
  portConnections?: IfcPortConnection[]; structuralConnections?: IfcStructuralConnection[];
  structuralActivities?: IfcStructuralActivityConnection[]; focusId: number }) {
  return (
    <section className="record-detail">
      <div className="detail-title"><div><small>SELECTED ENTITY</small><h3>#{record.id} <span>{record.type}</span></h3></div><small>line {record.line}</small></div>
      <pre>{record.raw}</pre>
      <div className="reference-list">
        <strong>참조 {record.references.length}개</strong>
        {record.references.slice(0, 40).map((id, index) =>
          <button key={index} onClick={() => onSelect(id)}>#{id}</button>)}
        {record.references.length > 40 && <span>+{record.references.length - 40}</span>}
      </div>
      <div className="reference-list incoming-list">
        <strong>이 레코드를 참조 {incoming.length}개</strong>
        {incoming.slice(0, 40).map((source) =>
          <button key={source.id} onClick={() => onSelect(source.id)} title={source.type}>#{source.id} {source.type}</button>)}
        {incoming.length > 40 && <span>+{incoming.length - 40}</span>}
      </div>
      {!!typeConnections?.length && <div className="property-groups">
        {typeConnections.map((connection) => <section className="property-set" key={connection.relationId}>
          <h4>타입 할당 <span>relation #{connection.relationId}</span></h4>
          <div className="property-entry"><span>타입 객체</span><button onClick={() => onSelect(connection.typeId)}>#{connection.typeId}</button></div>
          {connection.productIds.map((id, index) => <div className="property-entry" key={`${id}-${index}`}>
            <span>할당 부재</span><button onClick={() => onSelect(id)}>#{id}</button>
          </div>)}
        </section>)}
      </div>}
      {!!groupConnections?.length && <div className="property-groups">
        {groupConnections.map((connection) => <section className="property-set" key={connection.relationId}>
          <h4>그룹 할당 <span>relation #{connection.relationId}{connection.factor !== undefined ? ` · factor ${connection.factor}` : ""}</span></h4>
          <div className="property-entry"><span>그룹</span><button onClick={() => onSelect(connection.groupId)}>#{connection.groupId}</button></div>
          {connection.memberIds.map((id, index) => <div className="property-entry" key={`${id}-${index}`}>
            <span>구성 부재</span><button onClick={() => onSelect(id)}>#{id}</button>
          </div>)}
        </section>)}
      </div>}
      {!!productAssignments?.length && <div className="property-groups">
        {productAssignments.map((assignment) => <section className="property-set" key={assignment.relationId}>
          <h4>제품 할당 <span>relation #{assignment.relationId}</span></h4>
          <div className="property-entry"><span>기준 제품</span><button onClick={() => onSelect(assignment.relatingProductId)}>#{assignment.relatingProductId}</button></div>
          {assignment.relatedObjectIds.map((id, index) => <div className="property-entry" key={`${id}-${index}`}>
            <span>할당 객체</span><button onClick={() => onSelect(id)}>#{id}</button>
          </div>)}
        </section>)}
      </div>}
      {!!controlAssignments?.length && <div className="property-groups">
        {controlAssignments.map((assignment) => <section className="property-set" key={assignment.relationId}>
          <h4>제어 객체 할당 <span>relation #{assignment.relationId}</span></h4>
          <div className="property-entry"><span>제어 객체</span><button onClick={() => onSelect(assignment.controlId)}>#{assignment.controlId}</button></div>
          {assignment.relatedObjectIds.map((id, index) => <div className="property-entry" key={`${id}-${index}`}>
            <span>할당 객체</span><button onClick={() => onSelect(id)}>#{id}</button>
          </div>)}
        </section>)}
      </div>}
      {!!processAssignments?.length && <div className="property-groups">
        {processAssignments.map((assignment) => <section className="property-set" key={assignment.relationId}>
          <h4>공정 작업 할당 <span>relation #{assignment.relationId}</span></h4>
          <div className="property-entry"><span>기준 작업</span><button onClick={() => onSelect(assignment.processId)}>#{assignment.processId}</button></div>
          {assignment.relatedObjectIds.map((id, index) => <div className="property-entry" key={`${id}-${index}`}>
            <span>할당 객체</span><button onClick={() => onSelect(id)}>#{id}</button>
          </div>)}
          {assignment.quantityInProcessId !== undefined && <div className="property-entry"><span>작업 수량</span><button onClick={() => onSelect(assignment.quantityInProcessId!)}>#{assignment.quantityInProcessId}</button></div>}
        </section>)}
      </div>}
      {!!processSequences?.length && <div className="property-groups">
        {processSequences.map((sequence) => <section className="property-set" key={sequence.relationId}>
          <h4>공정 선후행 <span>relation #{sequence.relationId}{sequence.sequenceType ? ` · ${sequence.sequenceType}` : ""}</span></h4>
          <div className="property-entry"><span>선행 작업</span><button onClick={() => onSelect(sequence.predecessorId)}>#{sequence.predecessorId}</button></div>
          <div className="property-entry"><span>후행 작업</span><button onClick={() => onSelect(sequence.successorId)}>#{sequence.successorId}</button></div>
          {sequence.timeLagId !== undefined && <div className="property-entry"><span>지연 시간</span><button onClick={() => onSelect(sequence.timeLagId!)}>#{sequence.timeLagId}</button></div>}
        </section>)}
      </div>}
      {!!resourceAssignments?.length && <div className="property-groups">
        {resourceAssignments.map((assignment) => <section className="property-set" key={assignment.relationId}>
          <h4>작업 자원 할당 <span>relation #{assignment.relationId}</span></h4>
          <div className="property-entry"><span>자원</span><button onClick={() => onSelect(assignment.resourceId)}>#{assignment.resourceId}</button></div>
          {assignment.relatedObjectIds.map((id, index) => <div className="property-entry" key={`${id}-${index}`}>
            <span>할당 작업·객체</span><button onClick={() => onSelect(id)}>#{id}</button>
          </div>)}
        </section>)}
      </div>}
      {!!taskSchedules?.length && <div className="property-groups">
        {taskSchedules.map((schedule) => <section className="property-set" key={schedule.taskId}>
          <h4>작업 일정 <span>time #{schedule.timeId}</span></h4>
          <div className="property-entry"><span>작업</span><button onClick={() => onSelect(schedule.taskId)}>#{schedule.taskId}</button></div>
          <div className="property-entry"><span>일정 레코드</span><button onClick={() => onSelect(schedule.timeId)}>#{schedule.timeId}</button></div>
          {(["scheduleStart", "scheduleFinish", "scheduleDuration", "actualStart", "actualFinish"] as const)
            .filter((key) => schedule[key] !== undefined).map((key) => <div className="property-entry" key={key}>
              <span>{key}</span><strong>{schedule[key]}</strong>
            </div>)}
          {schedule.completion !== undefined && <div className="property-entry"><span>completion</span><strong>{schedule.completion}</strong></div>}
        </section>)}
      </div>}
      {!!systemServices?.length && <div className="property-groups">
        {systemServices.map((service) => <section className="property-set" key={service.relationId}>
          <h4>설비 서비스 공간 <span>relation #{service.relationId}</span></h4>
          <div className="property-entry"><span>설비 시스템</span><button onClick={() => onSelect(service.systemId)}>#{service.systemId}</button></div>
          {service.spatialElementIds.map((id, index) => <div className="property-entry" key={`${id}-${index}`}>
            <span>서비스 공간</span><button onClick={() => onSelect(id)}>#{id}</button>
          </div>)}
        </section>)}
      </div>}
      {!!systemNetworks?.length && <div className="property-groups">
        {systemNetworks.map((network) => <section className="property-set" key={network.systemId}>
          <h4>설비 네트워크 <span>system #{network.systemId}</span></h4>
          {([["시스템", [network.systemId]], ["서비스 공간", network.spatialElementIds],
            ["구성 부재", network.memberIds], ["포트", network.portIds],
            ["포트 연결 관계", network.portConnectionIds]] as Array<[string, number[]]>).flatMap(([label, ids]) =>
            ids.map((id, index) => <div className="property-entry" key={`${label}-${id}-${index}`}>
              <span>{label}{label === "포트" && network.portFlows.some((flow) => flow.portId === id)
                ? ` · ${network.portFlows.find((flow) => flow.portId === id)!.direction}` : ""}</span>
              <button onClick={() => onSelect(id)}>#{id}</button>
            </div>))}
        </section>)}
      </div>}
      {!!elementConnections?.length && <div className="property-groups">
        {elementConnections.map((connection) => <section className="property-set" key={connection.relationId}>
          <h4>{connection.connectionType === "path" ? "경로 연결" : connection.connectionType === "realizing" ? "실현 부재 연결" : "부재 연결"}
            <span>relation #{connection.relationId}{connection.connectionLabel ? ` · ${connection.connectionLabel}` : ""}</span></h4>
          <div className="property-entry"><span>기준 부재 <small>{[connection.relatingConnectionType,
            connection.relatingPriorities?.length ? `priority ${connection.relatingPriorities.join(", ")}` : ""].filter(Boolean).join(" · ")}</small></span>
            <button onClick={() => onSelect(connection.relatingElementId)}>#{connection.relatingElementId}</button></div>
          <div className="property-entry"><span>연결 부재 <small>{[connection.relatedConnectionType,
            connection.relatedPriorities?.length ? `priority ${connection.relatedPriorities.join(", ")}` : ""].filter(Boolean).join(" · ")}</small></span>
            <button onClick={() => onSelect(connection.relatedElementId)}>#{connection.relatedElementId}</button></div>
          {connection.realizingElementIds?.map((id, index) => <div className="property-entry" key={`${id}-${index}`}>
            <span>실현 부재</span><button onClick={() => onSelect(id)}>#{id}</button>
          </div>)}
        </section>)}
      </div>}
      {!!portConnections?.length && <div className="property-groups">
        {portConnections.map((connection) => <section className="property-set" key={connection.relationId}>
          <h4>{connection.kind === "ports" ? "포트 연결" : "포트·부재 연결"} <span>relation #{connection.relationId}</span></h4>
          <div className="property-entry"><span>기준 포트</span><button onClick={() => onSelect(connection.relatingPortId)}>#{connection.relatingPortId}</button></div>
          {connection.relatedPortId !== undefined && <div className="property-entry"><span>연결 포트</span><button onClick={() => onSelect(connection.relatedPortId!)}>#{connection.relatedPortId}</button></div>}
          {connection.relatedElementId !== undefined && <div className="property-entry"><span>소속 부재</span><button onClick={() => onSelect(connection.relatedElementId!)}>#{connection.relatedElementId}</button></div>}
          {connection.realizingElementId !== undefined && <div className="property-entry"><span>실현 부재</span><button onClick={() => onSelect(connection.realizingElementId!)}>#{connection.realizingElementId}</button></div>}
        </section>)}
      </div>}
      {!!structuralConnections?.length && <div className="property-groups">
        {structuralConnections.map((connection) => <section className="property-set" key={connection.relationId}>
          <h4>구조 부재 접점 <span>relation #{connection.relationId}{connection.supportedLength !== undefined ? ` · 길이 ${connection.supportedLength}` : ""}</span></h4>
          <div className="property-entry"><span>구조 부재</span><button onClick={() => onSelect(connection.memberId)}>#{connection.memberId}</button></div>
          <div className="property-entry"><span>구조 접점</span><button onClick={() => onSelect(connection.connectionId)}>#{connection.connectionId}</button></div>
          {connection.conditionCoordinateSystemId !== undefined && <div className="property-entry"><span>조건 좌표계</span><button onClick={() => onSelect(connection.conditionCoordinateSystemId!)}>#{connection.conditionCoordinateSystemId}</button></div>}
          {connection.connectionConstraintId !== undefined && <div className="property-entry"><span>편심 구속</span><button onClick={() => onSelect(connection.connectionConstraintId!)}>#{connection.connectionConstraintId}</button></div>}
        </section>)}
      </div>}
      {!!structuralActivities?.length && <div className="property-groups">
        {structuralActivities.map((connection) => <section className="property-set" key={connection.relationId}>
          <h4>구조 하중·반력 연결 <span>relation #{connection.relationId}</span></h4>
          <div className="property-entry"><span>대상 부재·접점</span><button onClick={() => onSelect(connection.elementId)}>#{connection.elementId}</button></div>
          <div className="property-entry"><span>구조 활동</span><button onClick={() => onSelect(connection.activityId)}>#{connection.activityId}</button></div>
          {connection.loadId !== undefined && <div className="property-entry"><span>적용 하중</span><button onClick={() => onSelect(connection.loadId!)}>#{connection.loadId}</button></div>}
          {connection.loadComponents?.map(({ name, value }) => <div className="property-entry" key={name}>
            <span>{name} <small>IFC 원본 단위</small></span><strong>{value}</strong>
          </div>)}
        </section>)}
      </div>}
      {!!spatialConnections?.length && <div className="property-groups">
        <section className="property-set">
          <h4>공간·분해 계층 <span>{spatialConnections.length} links</span></h4>
          {spatialConnections.map((connection) => {
            const isChild = connection.childId === focusId;
            const targetId = isChild ? connection.parentId : connection.childId;
            const label = connection.kind === "containment" ? "층 포함" : connection.kind === "nesting" ? "중첩" : "분해";
            return <div className="property-entry" key={`${connection.relationId}-${connection.childId}`}>
              <span>{isChild ? "상위" : "하위"} · {label} <small>relation #{connection.relationId}</small></span>
              <button onClick={() => onSelect(targetId)}>#{targetId}</button>
            </div>;
          })}
        </section>
      </div>}
      {!!openingConnections?.length && <div className="property-groups">
        {openingConnections.map((connection) => <section className="property-set" key={connection.openingId}>
          <h4>개구부 관계 <span>opening #{connection.openingId}</span></h4>
          <div className="property-entry"><span>개구부</span><button onClick={() => onSelect(connection.openingId)}>#{connection.openingId}</button></div>
          {connection.voids.map((link) => <div className="property-entry" key={`void-${link.relationId}`}>
            <span>절삭 요소 <small>relation #{link.relationId}</small></span>
            <button onClick={() => onSelect(link.elementId)}>#{link.elementId}</button>
          </div>)}
          {connection.fills.map((link) => <div className="property-entry" key={`fill-${link.relationId}`}>
            <span>채움 요소 <small>relation #{link.relationId}</small></span>
            <button onClick={() => onSelect(link.elementId)}>#{link.elementId}</button>
          </div>)}
        </section>)}
      </div>}
      {classifications && <div className="property-groups">
        {classifications.assignments.map((assignment) => <section className="property-set" key={assignment.relationId}>
          <h4>{assignment.system} <span>{assignment.source === "type" ? `type #${assignment.typeObjectId}` : "direct"}</span></h4>
          <div className="property-entry"><span>{assignment.name}<small>{assignment.description ?? assignment.location ?? `classification #${assignment.classificationId}`}</small></span>
            <strong>{assignment.codePath.join(" / ") || "—"}</strong></div>
        </section>)}
        {classifications.issues.map((issue, index) => <p className="property-issue" key={index}>{issue}</p>)}
      </div>}
      {documents && <div className="property-groups">
        {documents.assignments.map((assignment) => <section className="property-set" key={assignment.relationId}>
          <h4>{assignment.name} <span>{assignment.source === "type" ? `type #${assignment.typeObjectId}` : "direct"}</span></h4>
          <div className="property-entry"><span>{assignment.identification}<small>{[assignment.revision && `rev ${assignment.revision}`, assignment.status, assignment.description, assignment.location].filter(Boolean).join(" · ")}</small></span>
            <strong>#{assignment.documentId}</strong></div>
        </section>)}
        {documents.issues.map((issue, index) => <p className="property-issue" key={index}>{issue}</p>)}
      </div>}
      {materials && <div className="property-groups">
        {materials.assignments.map((assignment) => <section className="property-set" key={assignment.relationId}>
          <h4>{assignment.name} <span>{assignment.kind} · {assignment.source === "type" ? `type #${assignment.typeObjectId}` : "direct"}</span></h4>
          {assignment.parts.map((part) => <div className="property-entry" key={part.id}>
            <span>{part.name}<small>{part.profileId ? `profile #${part.profileId}${part.materialId ? ` · material #${part.materialId}` : ""}` : part.materialId ? `material #${part.materialId}` : `layer #${part.id}`}</small></span>
            <strong>{part.thickness !== undefined ? part.thickness : part.fraction !== undefined ? `${part.fraction * 100}%` : ""}</strong>
          </div>)}
        </section>)}
        {materials.issues.map((issue, index) => <p className="property-issue" key={index}>{issue}</p>)}
      </div>}
      {properties && <div className="property-groups">
        {properties.sets.map((set) => <section className="property-set" key={set.id}>
          <h4>{set.name} <span>#{set.id} · {set.kind === "property-set" ? "PSET" : "QTO"}{set.source === "type" ? ` · type #${set.typeObjectId}` : " · direct"}</span></h4>
          {flattenPropertyEntries(set.entries).map(({ entry, depth }) => <div className="property-entry" key={entry.id} style={depth ? { paddingLeft: 10 + depth * 16 } : undefined}>
            <span>{entry.name}<small>{entry.table
              ? `${entry.table.definingType} → ${entry.table.definedType}${entry.table.curveInterpolation ? ` · ${entry.table.curveInterpolation}` : ""}`
              : `${entry.type}${entry.usageName ? ` · ${entry.usageName}` : ""}${entry.quantityGroup ? ` · ${entry.quantityGroup.discrimination}${entry.quantityGroup.quality ? ` · ${entry.quantityGroup.quality}` : ""}${entry.quantityGroup.usage ? ` · ${entry.quantityGroup.usage}` : ""}` : ""}${entry.unitId ? ` · unit #${entry.unitId}` : ""}${entry.enumerationId ? ` · enum #${entry.enumerationId}` : ""}${entry.reference ? ` · ${entry.reference.entityType} #${entry.reference.id}${entry.reference.usageName ? ` · ${entry.reference.usageName}` : ""}` : ""}`}</small></span>
            <strong>{entry.children ? `${entry.children.length} members` : entry.table ? entry.table.rows.map(([from, to]) => `${from} → ${to}`).join(", ") : entry.bounds
              ? `${entry.bounds.lower ?? "−∞"}–${entry.bounds.upper ?? "+∞"}${entry.value !== null ? ` · set ${entry.value}` : ""}`
              : entry.value === null ? "$" : Array.isArray(entry.value) ? entry.value.join(", ") : String(entry.value)}</strong>
          </div>)}
        </section>)}
        {properties.issues.map((issue, index) => <p className="property-issue" key={index}>{issue}</p>)}
      </div>}
    </section>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
