# ADR 0040 · IFC4 표면 RGB 스타일

상태: 채택 · 2026-12-11

`IfcStyledItem.Item`에 연결된 `IfcSurfaceStyle`의 `IfcSurfaceStyleShading` 또는 `IfcSurfaceStyleRendering`에서 필수 `SurfaceColour`의 `IfcColourRgb`를 읽는다. `IfcPresentationStyleAssignment` 중간 계층도 허용한다. RGB 각 성분은 유한한 0~1 값일 때만 Scene IR의 선택적 color로 전달한다. 테스터는 이를 sRGB 색상으로 Three.js `MeshStandardMaterial`에 적용하고, 선택 중에는 강조색을 보인 뒤 원래 색으로 복원한다. 미지원 스타일은 형상 해석을 막지 않는다.

68개 DATA 레코드의 결정적 건물 fixture는 지붕 #56을 붉은색 `(0.8,0.2,0.16)`, 출입구 상부 #51을 황금색 `(0.9,0.64,0.15)`으로 표시한다. Reader/Writer 왕복과 8개 메시·96개 삼각형, 스타일 할당 중간 계층과 잘못된 RGB 무시를 검사했다. 실제 테스터 화면은 `docs/images/styled-building-tester.jpg`다. 투명도와 다른 반사·텍스처 속성은 후속 범위다.
