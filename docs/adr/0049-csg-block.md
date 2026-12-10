# ADR 0049 · IFC4 CSG Block

[buildingSMART IFC4 IfcBlock 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcgeometricmodelresource/lexical/ifcblock.htm)의 XLength, YLength, ZLength가 양수일 때 원시 좌표계의 `(0,0,0)`에서 시작하는 8점·12 삼각형 상자를 만든다. `Position`의 `IfcAxis2Placement3D`, 제품 `IfcLocalPlacement`, 프로젝트 길이 단위를 순서대로 합성한다. 직접 `IfcBlock` 표현과 `IfcCsgSolid.TreeRootExpression`에서 Block을 가리키는 표현을 모두 해석한다. Boolean CSG 표현식은 아직 미지원 진단이다.

결정적 `block-building.ifc`는 건물 바닥을 `IfcCsgSolid`/`IfcBlock`으로 바꾼 63 DATA 레코드 파일이다. Reader/Writer 왕복, 8 메시·96 삼각형, 바닥 세계 경계 `(0,0,-0.25)`부터 `(8,6,0)`, 잘못된 길이, 직접 Block 표현을 시험했다. [실제 테스터 화면](../images/block-building-tester.jpg)에서 구조 오류 0개를 확인했다.
