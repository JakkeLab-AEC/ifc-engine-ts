# ADR 0014 · IFC4 단일 속성값과 기본 수량 작성

상태: 채택 · 2026-12-11

P1-06의 첫 범위는 `IfcPropertySingleValue`의 타입 지정 값과 `IfcQuantityLength`, `IfcQuantityArea`, `IfcQuantityVolume`이다. 각각 `IfcPropertySet` 또는 `IfcElementQuantity`에 묶고 `IfcRelDefinesByProperties`로 하나 이상의 대상 부재에 연결한다. 입력은 명시적 `baseId`와 두 개의 고유 GlobalId를 요구하여 다른 Entity와의 충돌 관리 책임을 호출자에게 둔다. 값의 단위는 기본적으로 프로젝트의 단위 배정을 따르며 수량은 명시적 `IfcNamedUnit` 참조도 허용한다.

동일한 이름, 잘못된 숫자·ID·GlobalId를 사전에 거부한다. Writer의 참조 무결성·상속 타입 검사가 뒤이어 적용된다. IFC WHERE 제약, `IfcPropertyEnumeratedValue`, 복합 수량, 수량 산식, GUID 생성과 독립 IFC validator 검증은 후속 범위다.
