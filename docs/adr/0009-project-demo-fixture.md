# ADR 0009 · 프로젝트와 공간 구조를 가진 결정적 IFC4 예제를 유지한다

상태: 채택 · 2026-12-10

두 레코드 삼각 메시 예제만으로는 Writer의 프로젝트·단위·공간 관계 출력 경로를 확인할 수 없다. 고정 IFC4 스키마에서 `IfcProject`, `IfcUnitAssignment`, `IfcSite`, `IfcBuilding`, `IfcBuildingStorey`, `IfcRelAggregates`, `IfcRelContainedInSpatialStructure`, `IfcBuildingElementProxy`와 Tessellation 표현을 작성하는 25개 레코드 예제를 추가한다.

예제는 고정 시각·ID·좌표를 사용해 같은 바이트를 만든다. 테스트는 SHA-256, 구조 진단, 참조 그래프, Reader/Writer 왕복을 확인한다. 테스터에서는 원시 삼각 메시 6개가 보이는지 확인한다. 이 검증은 EXPRESS 속성 타입, WHERE/UNIQUE, IFC 관계의 공식 적합성 판정을 의미하지 않는다.
