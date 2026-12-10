# ADR 0031 · 제품 Pset/Qto 읽기

상태: 채택 · 2026-12-11

`readIfcProductProperties(entities, productId)`가 `IfcRelDefinesByProperties`에서 대상 제품을 찾아 `IfcPropertySet`의 `IfcPropertySingleValue`와 `IfcElementQuantity`의 길이·면적·체적 값을 읽는다. 타입을 유지하고, 명시적 단위는 Entity ID로 반환한다. 수량 숫자는 저장된 값 그대로 제공한다. 프로젝트 단위로 바꿔 보여주는 기능은 별도 단계에서 구현한다.

지원하지 않는 복합 속성·수량과 손상된 참조는 `issues`에 기록하면서 유효한 다른 항목은 유지한다. 테스터는 미리보기에 포함된 제품의 속성·수량을 제품 레코드나 형상 항목을 선택했을 때 표시한다. 70개 DATA 레코드의 건물 fixture에서 Pset·Qto 2개와 항목 6개, IFC4 값 오류 0개를 확인했다. 실제 화면은 `docs/images/property-set-building-tester.jpg`와 `docs/images/quantity-set-building-tester.jpg`다.
