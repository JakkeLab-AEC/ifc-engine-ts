# ADR 0051 · IFC4 CSG 원뿔

[buildingSMART IFC4 IfcRightCircularCone 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcgeometricmodelresource/lexical/ifcrightcircularcone.htm)에 따라 `Position` 원점은 바닥 원의 중심이고 꼭짓점은 양의 로컬 Z축 `Height` 위치다. `BottomRadius`와 `Height`가 양수일 때 바닥 원을 32분할하여 30개 바닥 삼각형과 32개 측면 삼각형으로 닫는다. `IfcCsgSolid.TreeRootExpression` 경로를 지원한다.

결정적 `csg-cone-building.ifc`는 출입구 앞 원뿔이 있는 73 DATA 레코드 파일이다. 9 메시·158 삼각형, 꼭짓점 `(4,-1,3)`, 잘못된 반지름 진단을 시험했다. Reader/Writer 왕복과 [실제 테스터 화면](../images/csg-cone-building-tester.jpg)에서 구조 오류 0개를 확인했다.
