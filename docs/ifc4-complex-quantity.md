# IFC4 중첩 수량 조회

`readIfcProductProperties`는 `IfcPhysicalComplexQuantity.HasQuantities`를 재귀적으로 읽고 `IfcPropertyEntry.children`에 보존한다. 그룹의 `Discrimination`, 선택적 `Quality`·`Usage`도 `quantityGroup`으로 반환한다. 내부의 길이·면적·체적·개수·중량·시간은 기존 Qto Reader처럼 IFC 저장 단위 그대로 반환한다. 순환 참조는 진단하고 이미 읽은 멤버는 유지한다.

`npm run demo:complex-quantity`는 작은 건물 바닥에 `Assembly → PanelGeometry → PanelLength=3/PanelArea=6`과 `PanelCount=4`를 담은 2단계 Qto를 만들어 `fixtures/complex-quantity-building.ifc`를 재생성한다. STEP Reader/Writer 왕복과 IFC4 기본 값 검사를 수행한다.

테스터의 **중첩 수량** 샘플에서 67 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 바닥 `#24`를 선택하면 들여쓰기와 멤버 수로 Qto 계층을 표시한다. `npm test` 110/110, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 건물과 중첩 수량 그룹 표시](images/complex-quantity-building-tester.jpg)

![테스터에서 중첩 수량 값 표시](images/complex-quantity-values-tester.jpg)
