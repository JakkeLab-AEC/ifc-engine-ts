# ADR 0027 · IFC4 타원 단면 압출

상태: 채택 · 2026-12-11

`IfcEllipseProfileDef`의 `SemiAxis1`을 로컬 X축 반지름, `SemiAxis2`를 Y축 반지름으로 해석한다. 기존 원형 프로파일과 같은 32분할 폐합 메시 경로를 재사용하고, `IfcParameterizedProfileDef.Position`의 2D 회전·이동과 솔리드·제품 배치를 합성한다. 두 반지름은 양수여야 한다.

타원 기둥 건물 fixture는 72 DATA 레코드·9 메시·220 삼각형이며 Reader/Writer 왕복과 값 검사를 통과한다. 테스터 실측 화면은 `docs/images/ellipse-column-building-tester.jpg`다. 이전의 부분 해석 시험은 타원 프로파일을 미지원 사례로 사용했으나, 이 구현부터 I형강 단면으로 대체한다.

참고: [buildingSMART IFC4 ADD2 TC1 IfcEllipseProfileDef](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcprofileresource/lexical/ifcellipseprofiledef.htm).
