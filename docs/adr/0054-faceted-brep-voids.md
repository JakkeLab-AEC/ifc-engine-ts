# ADR 0054 · IFC4 빈 Faceted BRep

[buildingSMART IFC4 IfcFacetedBrepWithVoids 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcgeometricmodelresource/lexical/ifcfacetedbrepwithvoids.htm)에 따라 하나의 외부 `IfcClosedShell`과 하나 이상의 내부 `IfcClosedShell`을 처리한다. 모든 셸은 평면 `IfcFaceOuterBound`·`IfcPolyLoop`로 삼각화하고 공유 모서리가 반대 방향으로 두 번 쓰이는지 확인한다. 외부 셸의 부호 있는 체적은 양수, 내부 셸은 음수로 검사해 빈 공간을 향하는 법선을 유지한다. 내부 셸의 모든 점은 외부 셸 경계 상자 안에 있어야 한다.

결정적 `brep-void-building.ifc`는 반투명 지붕 안에 닫힌 빈 공간을 넣은 118 DATA 레코드 파일이다. 8 메시·108 삼각형, 지붕 16점·24 삼각형, 부호 있는 순체적 6.528m³를 확인했다. Reader/Writer 왕복, 내부 셸의 뒤집힌 방향·외부 경계 초과 진단, [실제 테스터 화면](../images/brep-void-building-tester.jpg)을 검증했다.

경계 상자 포함 검사는 임의의 오목 외부 셸이나 셸 간 교차의 완전한 위상 판정이 아니다. 개별 면의 내부 루프와 곡면도 아직 지원하지 않는다.
