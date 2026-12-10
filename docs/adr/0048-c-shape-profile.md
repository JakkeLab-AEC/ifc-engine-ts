# ADR 0048 · IFC4 C형강 립 단면

[buildingSMART IFC4 IfcCShapeProfileDef 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcprofileresource/lexical/ifccshapeprofiledef.htm)의 Depth, Width, WallThickness, Girth로 바운딩 박스 중심의 12점 C형 외곽선을 만든다. 왼쪽 웹과 위·아래 플랜지, 오른쪽 끝에서 안쪽으로 접힌 립 두 개를 귀 절단으로 삼각화한다. 벽 두께는 너비·깊이의 절반보다 작아야 하고 립 길이는 벽 두께보다 크며 깊이의 절반보다 작아야 한다. 내부 필렛 반경이 양수이면 정확한 직선 형상이 아니므로 진단한다.

결정적 `c-column-building.ifc`는 72 DATA 레코드, 9 메시·140 삼각형이다. 단면적 0.1664m², 잘못된 립 길이·양수 반경의 진단, Reader/Writer 왕복을 시험했다. [실제 테스터 화면](../images/c-column-building-tester.jpg)에서 구조 오류 0개를 확인했다.
