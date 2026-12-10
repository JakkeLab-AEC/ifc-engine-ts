# ADR 0033 · IFC4 제품 재료 관계 읽기

상태: 채택 · 2026-12-11

`readIfcProductMaterials(entities, productId)`가 제품과 타입 객체에 연결된 `IfcRelAssociatesMaterial`을 읽는다. `IfcMaterial` 단일 재료와 `IfcMaterialLayerSet` 및 `IfcMaterialLayerSetUsage`의 층 목록을 지원한다. 각 할당에 직접·타입 출처를 보존하고 층 두께는 IFC에 저장된 길이 단위 그대로 반환한다. 미지원 재료 구성과 잘못된 층은 진단하면서 다른 유효한 층을 유지한다.

84개 DATA 레코드 건물 fixture에서 바닥의 직접·타입 콘크리트 재료 2개와 뒷벽의 벽돌 0.12·단열 0.08 두 층을 Reader/Writer 왕복했다. 테스터에서 층 목록과 두께, 구조·기본 값 오류 0개를 확인했다. 화면은 `docs/images/material-layer-building-tester.jpg`다. 재료 프로파일·구성 요소 세트는 후속 범위다.

샘플이 늘어나 상단 버튼 목록은 가로 스크롤하게 하고 JSON 저장·IFC 열기는 고정했다.
