# IFC4 중첩 수량 Writer

`createElementQuantityEntities`는 `{ kind: "complex", discrimination, quantities, quality?, usage? }` 수량 명세를 재귀적으로 `IfcPhysicalComplexQuantity`와 `HasQuantities` 참조 목록으로 작성한다. 그룹 Entity를 먼저 배치하고 하위 Entity를 연속 ID로 작성한다. 빈 그룹, 비어 있는 구분·품질·용도, 같은 그룹 내 이름 중복, 단순 수량의 음수·비유한 값을 거부한다.

`npm run demo:complex-quantity-writer`는 작은 건물 바닥에 `Assembly → PanelGeometry → PanelLength=3/PanelArea=6`과 `PanelCount=4`를 작성하고 `fixtures/complex-quantity-writer-building.ifc`를 만든다. Writer → IFC4 STEP → Reader 왕복, 값 검증 오류 0개를 확인했다.

테스터의 **중첩 수량 Writer** 샘플은 67 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개를 표시한다. 바닥 `#24`를 선택해 Qto 계층과 값을 확인했다. `npm test` 111/111, 테스터 타입 검사·빌드를 통과했다.

![건물과 Writer가 생성한 중첩 수량 그룹](images/complex-quantity-writer-building-tester.jpg)

![Writer가 생성한 하위 수량 값](images/complex-quantity-writer-values-tester.jpg)
