# ADR 0041 · IFC4 표면 투명도

상태: 채택 · 2026-12-11

[buildingSMART IFC4 IfcSurfaceStyleShading 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcpresentationappearanceresource/lexical/ifcsurfacestyleshading.htm)에 따라 `Transparency` 0은 불투명, 1은 완전 투명으로 해석한다. `IfcSurfaceStyleShading`/Rendering에 유한한 0~1 값이 있으면 Scene IR에 `opacity = 1 - Transparency`를 기록한다. 생략되거나 잘못된 값은 불투명으로 처리한다. 테스터의 `MeshStandardMaterial`은 1 미만의 불투명도를 사용하며 깊이 쓰기를 꺼서 내부 형상이 보이게 한다.

결정적 `transparent-building.ifc`의 지붕 스타일은 `Transparency = 0.45`, Scene IR 불투명도 0.55다. Reader/Writer 왕복, 8개 메시·96개 삼각형, 범위 밖 값의 불투명 처리와 브라우저 표시를 확인했다. 실제 화면은 `docs/images/transparent-building-tester.jpg`다. 여러 겹 투명 표면의 정교한 정렬과 반사 모델은 후속 범위다.
