# ADR 0038 · IFC4 프로파일 재료 세트 읽기

상태: 채택 · 2026-12-11

`IfcRelAssociatesMaterial`의 직접·타입 대상 해석을 유지하면서 `IfcMaterialProfileSet`과 `IfcMaterialProfileSetUsage`를 읽는다. 세트의 각 `IfcMaterialProfile`에서 이름, `IfcProfileDef` ID, 선택적 `IfcMaterial` ID를 반환한다. 참조가 빠지거나 타입이 잘못된 항목은 issues로 분리하고 읽을 수 있는 항목은 유지한다. 두께가 없는 프로파일 항목은 층 재료 두께로 표시하지 않는다.

90개 DATA 레코드의 결정적 fixture에는 제품 #34에 연결된 Frame section 세트, Steel section 프로파일 #85, Steel 재료 #86이 있다. Reader/Writer 왕복과 직접 세트·Usage 두 경로, 잘못된 프로파일 참조를 시험했다. 테스터는 8개 메시·96개 삼각형과 단면재료 카드를 표시한다. `docs/images/material-profile-building-tester.jpg`는 실제 화면이다.
