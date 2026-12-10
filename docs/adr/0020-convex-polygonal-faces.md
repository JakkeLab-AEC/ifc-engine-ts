# ADR 0020 · IFC4 볼록 polygonal face 해석

상태: 채택 · 2026-12-11

`IfcPolygonalFaceSet`의 `IfcIndexedPolygonalFace`를 Scene IR 삼각형으로 변환한다. PnIndex 간접 점 인덱스를 적용한 뒤 평면성·볼록성·퇴화·중복 인덱스를 검사하고 fan 삼각화를 한다. 세계 좌표 배치와 SI 길이 단위는 기존 tessellation 해석 경로를 그대로 사용한다.

오목 다각형, 비평면 face, `IfcIndexedPolygonalFaceWithVoids`는 삼각화가 잘못될 수 있어 오류로 돌려준다. 일반적인 IFC 파일에서는 구멍 있는 face를 건너뛰거나 별도 triangulator로 처리해야 하며, 이 초기 경로를 형상 전체 지원으로 간주하지 않는다.
