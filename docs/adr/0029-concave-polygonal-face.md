# ADR 0029 · 오목한 IFC4 다각형 면 삼각화

상태: 채택 · 2026-12-11

`IfcPolygonalFaceSet`의 단순 `IfcIndexedPolygonalFace`가 오목할 때도 원래 외곽선을 유지해 삼각화한다. 3D 정점의 Newell 법선으로 평면성과 주 투영 축을 구한 후 ADR 0028의 귀 절단 코드를 재사용한다. 결과 삼각형은 입력의 1 기반 좌표 인덱스와 면 방향을 유지한다. `PnIndex` 간접 참조도 기존처럼 적용한다.

비평면·자기교차·중복 인덱스·퇴화 면·512점 초과 면은 진단한다. 구멍을 포함한 `IfcIndexedPolygonalFaceWithVoids`는 아직 지원하지 않는다. 61개 DATA 레코드의 오목한 지붕 건물 fixture를 Reader/Writer 왕복하고, 지붕 면적 36㎡·3개 삼각형과 전체 8개 메시·87개 삼각형을 확인했다. 실제 화면은 `docs/images/concave-face-building-tester.jpg`다.
