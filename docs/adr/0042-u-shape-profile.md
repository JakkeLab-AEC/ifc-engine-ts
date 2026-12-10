# ADR 0042 · IFC4 U형강 단면 압출

상태: 채택 · 2026-12-11

[buildingSMART IFC4 IfcUShapeProfileDef 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcprofileresource/lexical/ifcushapeprofiledef.htm)의 Depth, FlangeWidth, WebThickness, FlangeThickness로 바운딩 박스 중심의 8점 채널 외곽선을 만든다. 웨브는 왼쪽, 플랜지는 위아래에 놓고 귀 절단으로 열린 채널을 유지한다. 웨브 두께는 폭보다 작고 플랜지 두께 둘의 합은 깊이보다 작아야 한다. 반경과 경사는 미지원 오류로 진단한다.

결정적 `u-column-building.ifc`는 72개 DATA 레코드와 U형강 기둥을 포함한 9개 메시·124개 삼각형이다. 단면적 0.192m², Reader/Writer 왕복, 잘못된 두께·반경 진단을 검사했다. 실제 테스터 화면은 `docs/images/u-column-building-tester.jpg`다.
