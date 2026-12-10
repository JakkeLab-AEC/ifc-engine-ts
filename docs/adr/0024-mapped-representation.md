# ADR 0024 · IFC4 매핑 표현의 3D 인스턴스 해석

상태: 채택 · 2026-12-11

같은 형상을 여러 제품에서 재사용하는 `IfcMappedItem`을 Scene IR로 해석한다. `IfcRepresentationMap`의 `MappingOrigin`과 `MappedRepresentation`, 제품에 놓인 `MappingTarget`을 따라간다. 좌표 변환은 제품 배치 × 매핑 대상 × 매핑 원점의 역변환 순서로 합성한다. 그 뒤 프로젝트 길이 단위를 미터로 바꾼다. 이 순서는 매핑 원점이 0이 아닌 건물 fixture의 기둥 좌표로 검증했다.

3D `IfcAxis2Placement3D` 매핑 원점, `IfcCartesianTransformationOperator3D`와 `3DnonUniform` 대상, 직교 방향축과 양수 배율을 지원한다. 반사 변환에서는 삼각형 winding을 뒤집는다. 중첩 매핑은 재귀적으로 처리하고 순환 참조는 진단한다. 부분 해석 API는 잘못된 매핑 하나를 건너뛰어 다른 부재를 유지한다. 2D 연산자와 비직교 축은 아직 처리하지 않는다.

메시의 `itemId`는 제품 표현에 연결된 매핑 인스턴스, `sourceItemId`는 실제 삼각·다각 face set 또는 압출 솔리드 ID다. 테스터의 `맵핑 샘플`은 79 DATA 레코드, 9개 메시, 220개 삼각형을 표시하며 `docs/images/mapped-column-building-tester.jpg`에 실측 화면을 남겼다. fixture는 Reader/Writer 텍스트 왕복과 값 검사도 통과했다.

참고: [IFC4 IfcRepresentationMap](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcgeometryresource/lexical/ifcrepresentationmap.htm), [IFC4 IfcMappedItem](https://standards.buildingsmart.org/MVD/RELEASE/IFC4/ADD2_TC1/RV1_2/HTML/schema/ifcgeometryresource/lexical/ifcmappeditem.htm). [buildingSMART 이슈 815](https://github.com/buildingSMART/IFC4.x-development/issues/815)는 MappingOrigin 해석에 관한 편집상 논의를 담고 있어 현재 구현의 범위를 명시적으로 고정한다.
