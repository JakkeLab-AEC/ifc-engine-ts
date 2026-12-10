# IFC4 2D MappedItem 변환

`resolveIfcMappedItem`은 `IfcRepresentationMap.MappingOrigin`이 `IfcAxis2Placement2D`이고 `IfcMappedItem.MappingTarget`이 `IfcCartesianTransformationOperator2D` 또는 `2DnonUniform`일 때 평면 매핑을 계산한다. 2D 좌표를 4×4 행렬의 XY 평면에 담아 기존 Scene 변환 경로와 합성한다. Z 값은 유지한다. 2D/3D 원점과 대상의 차원이 서로 다르면 오류로 진단한다. [buildingSMART IFC4 ADD2 2D 변환 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcgeometryresource/lexical/ifccartesiantransformationoperator2d.htm), [비균일 배율 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/FINAL/HTML/schema/ifcgeometryresource/lexical/ifccartesiantransformationoperator2dnonuniform.htm).

원점 역변환과 대상의 이동·직교 축·양의 배율을 합성한다. Axis1만 지정되면 Axis2를 수직 방향으로, Axis2만 지정되면 Axis1을 수직 방향으로 유도한다. 양 축이 모두 있으면 반사 변환도 표현할 수 있다. 비균일 변환의 Scale2가 없으면 Scale을 따른다.

회귀 시험은 회전된 원점의 기준점과 두 축이 대상 좌표·비균일 배율로 옮겨지는 것을 확인한다. 보조 축 추론, 차원 불일치, 비직교 축도 검증한다. 이 단계는 2D 매핑 행렬 API의 검증이며, 2D 곡선 자체를 테스터에서 그리는 기능은 별도 범위다.
