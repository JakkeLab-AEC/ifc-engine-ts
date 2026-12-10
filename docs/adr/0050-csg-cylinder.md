# ADR 0050 · IFC4 CSG 원기둥

[buildingSMART IFC4 IfcRightCircularCylinder 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcgeometricmodelresource/lexical/ifcrightcircularcylinder.htm)에 따라 `Position` 원점은 바닥 원의 중심이고 높이는 로컬 양의 Z축으로 적용한다. `Height`와 `Radius`가 양수일 때 원을 32분할하여 상하 캡·측면을 닫힌 메시로 만든다. 직접 원기둥과 `IfcCsgSolid.TreeRootExpression` 경로를 지원한다.

결정적 `csg-cylinder-building.ifc`는 출입구 기둥을 CSG 원기둥으로 바꾼 73 DATA 레코드 파일이다. 9 메시·220 삼각형, 바깥 표현 ID #69와 원본 원기둥 #73을 확인했다. 같은 치수의 `IfcCircleProfileDef` 압출과 세계 좌표 점·삼각형을 직접 비교했고 결과가 같다. Reader/Writer 왕복, 반지름 0 진단, [실제 테스터 화면](../images/csg-cylinder-building-tester.jpg)을 검증했다.
