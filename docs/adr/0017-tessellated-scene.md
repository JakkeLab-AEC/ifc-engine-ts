# ADR 0017 · 제품별 삼각 메시 Scene 해석

상태: 채택 · 2026-12-11

Reader의 이름별 Entity 그래프에서 제품의 Representation → IfcProductDefinitionShape → IfcShapeRepresentation → IfcTriangulatedFaceSet 참조를 따라간다. CoordList와 CoordIndex를 읽고, PnIndex가 있으면 좌표 인덱스를 한 번 더 간접 참조한다. 제품의 3D 배치와 프로젝트 SI 길이 단위를 적용하여 세계 미터 좌표를 반환한다. 제품 ID와 face set ID를 함께 보존해 렌더러의 선택 결과를 IFC 원본에 연결할 수 있도록 한다.

현재는 직접 삼각 face set만 처리한다. IfcMappedItem, 다른 tessellated/polygonal 형상, BRep, ExtrudedAreaSolid, 변환 기반 단위와 재질은 후속 범위다. 구조적으로 잘못된 지원 대상 메시를 조용히 건너뛰지 않고 오류로 반환한다.

`scene:inspect` CLI는 건물 fixture와 RWDesigner 합성 보강빔 IFC의 제품별 경계 상자를 수치로 검증한다. 표준 PnIndex 의미는 [IFC4 ADD2 TC1 IfcTriangulatedFaceSet](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcgeometricmodelresource/lexical/ifctriangulatedfaceset.htm)을 따른다.
