# ADR 0039 · IFC4 구성재료 세트 읽기

상태: 채택 · 2026-12-11

`IfcRelAssociatesMaterial`의 대상이 `IfcMaterialConstituentSet`이면 각 `IfcMaterialConstituent`의 이름, 필수 `IfcMaterial` ID, 선택적 Fraction을 읽는다. Fraction은 유한한 0~1 값인지 검사한다. 잘못된 항목은 issues로 분리하고 나머지는 유지한다. 반환 분율은 IFC에 저장된 값 그대로이며 테스터에서 백분율로 표시한다. 분율이 없는 항목은 빈 값으로 남긴다.

96개 DATA 레코드의 결정적 fixture는 제품 #39에 Window assembly 세트를 붙인다. Frame은 Aluminium 재료 #91에 0.3, Glazing은 Glass 재료 #92에 0.7을 사용한다. Reader/Writer 왕복, 8개 메시·96개 삼각형, 잘못된 분율을 검사했다. 테스터 실제 화면은 `docs/images/material-constituent-building-tester.jpg`다.
