# ADR 0047 · IFC4 Z형강 직선 단면

[buildingSMART IFC4 IfcZShapeProfileDef 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcprofileresource/lexical/ifczshapeprofiledef.htm)의 Depth, FlangeWidth, WebThickness, FlangeThickness로 중심이 바운딩 박스 중앙인 8점 Z형 외곽선을 만든다. 아래 플랜지는 왼쪽, 위 플랜지는 오른쪽으로 뻗고 중심 웹이 연결한다. 귀 절단으로 두 캡을 채우고 모서리마다 측면 삼각형을 만든다. 웹 두께는 플랜지 폭보다 작고 플랜지 두께 둘의 합은 깊이보다 작아야 한다. 양수 반경은 미지원 오류로 진단한다.

결정적 `z-column-building.ifc`는 72 DATA 레코드, 9 메시·124 삼각형이다. 단면적 0.192m²와 양쪽 플랜지의 X 범위, 잘못된 두께·양수 반경의 진단을 시험했다. Reader/Writer 왕복과 [실제 테스터 화면](../images/z-column-building-tester.jpg)을 확인했다.
