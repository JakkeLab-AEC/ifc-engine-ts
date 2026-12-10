# ADR 0035 · IFC4 2D 로컬 배치

상태: 채택 · 2026-12-11

`IfcLocalPlacement.RelativePlacement`는 IFC4의 `IfcAxis2Placement2D` 또는 `IfcAxis2Placement3D`다. 2D 배치의 위치와 방향은 정확히 두 좌표여야 한다. 기준 방향을 정규화해 X 축으로, 그 반시계 직교 방향을 Y 축으로 놓고 Z 축은 보존한다. 이 4×4 행렬을 기존 부모 `IfcLocalPlacement` 행렬과 합성한다. 표현 item용 공개 `resolveIfcAxis2Placement3D`는 기존대로 3D만 받는다.

회전 건물 fixture는 제품 배치 #19가 2D 축 배치 #62를 가리키게 하고 위치 (10,2), X 방향 (0,1)을 지정한다. 바닥 점 (0,0,-0.25)와 (8,0,-0.25)는 세계 좌표에서 각각 (10,2,-0.25), (10,10,-0.25)가 된다. Reader/Writer 왕복, 3D 부모 합성, 잘못된 차원·퇴화 방향 거부를 시험했다. 실제 렌더링 화면은 `docs/images/2d-placement-building-tester.jpg`다.
