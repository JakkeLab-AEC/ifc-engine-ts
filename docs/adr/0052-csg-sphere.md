# ADR 0052 · IFC4 CSG 구

[buildingSMART IFC4 IfcSphere 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcgeometricmodelresource/lexical/ifcsphere.htm)에 따라 `Position.Location`을 구 중심, 로컬 Z축을 북극 방향으로 해석한다. 양의 `Radius`에서 경도 32·위도 16 분할 격자를 만들며 북극·남극은 각각 한 정점으로 공유한다. 극점마다 32개 삼각형과 중간 밴드 896개 삼각형으로 닫힌 메시를 구성한다.

결정적 `csg-sphere-building.ifc`는 출입구 앞에 구를 둔 75 DATA 레코드 파일이다. 9 메시·1,056 삼각형, 구 자체는 482점·960 삼각형이다. 모든 정점이 중심에서 0.9m이고 모든 삼각형이 바깥을 향하는지 시험했다. Reader/Writer 왕복, 반지름 0 진단, [실제 테스터 화면](../images/csg-sphere-building-tester.jpg)에서 구조 오류 0개를 확인했다.
