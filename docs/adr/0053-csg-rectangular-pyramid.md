# ADR 0053 · IFC4 CSG 직사각뿔

[buildingSMART IFC4 IfcRectangularPyramid 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcgeometricmodelresource/lexical/ifcrectangularpyramid.htm)에 따라 `Position` 원점은 바닥 직사각형의 중심이다. 양의 XLength·YLength·Height로 바닥 네 점을 ±XLength/2·±YLength/2에 놓고 꼭짓점을 로컬 `(0,0,Height)`에 둔다. 바닥 2개·측면 4개 삼각형으로 닫힌 메시를 만들며 `IfcCsgSolid.TreeRootExpression` 경로를 해석한다.

결정적 `csg-pyramid-building.ifc`는 기존 건물의 평평한 지붕을 직사각뿔로 바꾼 63 DATA 레코드 파일이다. 8 메시·90 삼각형, 지붕의 세계 꼭짓점 `(4,3,4.7)`, 잘못된 높이 진단을 시험했다. Reader/Writer 왕복과 [실제 테스터 화면](../images/csg-pyramid-building-tester.jpg)에서 구조 오류 0개를 확인했다.
