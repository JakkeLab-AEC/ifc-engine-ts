# IFC4 제품 분류 조회

`readIfcProductClassifications(entities, productId)`는 `IfcRelAssociatesClassification` 관계를 따라 제품에 직접 연결된 분류와 `IfcRelDefinesByType`으로 연결된 타입 객체의 분류를 조회한다. `IfcClassificationReference.ReferencedSource`의 상위 참조를 `IfcClassification`까지 추적하고, 식별 코드의 계층을 순서대로 반환한다. 분류 체계명, 항목명·설명·위치, 관계 및 참조 ID, 직접/타입 출처를 유지한다. 잘못된 참조와 순환 참조는 다른 정상 분류를 숨기지 않고 `issues`에 기록한다.

`npm run demo:classification`은 작은 건물 바닥에 가상 분류 체계의 직접 코드 `A / A-01`과 타입 코드 `B-02`를 부여한 68 DATA 레코드 IFC4 fixture를 생성한다. Reader/Writer 왕복과 IFC4 값 검사 오류 0개, `npm test` 101/101을 확인했다. 테스터에서 건물 8 메시·96 삼각형과 두 분류 항목을 표시하고 JSON 보고서에도 담는다.

![IFC 테스터에서 바닥 제품의 직접·타입 분류 표시](images/classification-building-tester.jpg)
