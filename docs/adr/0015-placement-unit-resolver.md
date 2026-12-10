# ADR 0015 · IFC4 3D 배치와 SI 길이 단위 해석

상태: 채택 · 2026-12-11

Reader가 내보내는 이름별 `StepEntity`에서 `IfcLocalPlacement.PlacementRelTo`를 재귀적으로 따라가고 `IfcAxis2Placement3D`의 기준점과 Axis/RefDirection으로 열 우선 4×4 행렬을 만든다. 선택 속성의 `$` 값은 생략으로 취급한다. 순환 참조와 퇴화 방향은 오류로 반환한다. `IfcProject.UnitsInContext`에서 SI 길이 단위를 찾아 미터 배율을 반환한다.

이 해석 함수는 Three.js와 독립이며 `transformTessellation`의 matrix와 unitScale 인수에 직접 연결할 수 있다. 현재 단위는 METRE와 MILLI/CENTI/DECI/KILO 접두사만 처리한다. IFC2D 배치, 변환 기반 단위, mapped representation, 복잡한 좌표 참조계는 후속 범위다.
