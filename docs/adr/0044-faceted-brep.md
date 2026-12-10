# ADR 0044 · IFC4 Faceted BRep 닫힌 셸

상태: 채택 · 2026-12-11

[buildingSMART IFC4 IfcFacetedBrep 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcgeometricmodelresource/lexical/ifcfacetedbrep.htm)의 `Outer` 닫힌 셸에서 `IfcFace`와 단일 `IfcFaceOuterBound`의 `IfcPolyLoop`를 읽는다. 면의 `Orientation`을 적용하고 3D 점의 평면성을 검사한 뒤 지배적인 법선 축으로 2D 투영하여 귀 절단으로 삼각화한다. 점 Entity ID로 공유 정점을 유지하며 각 셸 모서리가 서로 반대 방향으로 정확히 두 번 쓰이는지 검사한다. 열린 셸, 뒤집힌 면, 비평면 면은 오류로 보고한다.

결정적 `faceted-brep-building.ifc`는 기존 작은 건물의 지붕을 6면·8점 BRep로 교체한 87개 DATA 레코드 파일이다. 지붕은 12개 삼각형이고 전체는 8개 메시·96개 삼각형이다. Reader/Writer 왕복, 셸 진단, 테스터 표시를 검증했다. 실제 화면은 `docs/images/faceted-brep-building-tester.jpg`다. 면 내부 구멍과 `IfcFacetedBrepWithVoids`는 후속 범위다.
