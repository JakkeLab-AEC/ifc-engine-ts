# IFC4 참조 속성 조회

`readIfcProductProperties`가 `IfcPropertyReferenceValue`를 읽어 `PropertyReference`가 가리키는 Entity ID·타입·이름과 선택적 `UsageName`을 반환한다. 참조가 없으면 `null` 값으로 보존하고, 잘못된 참조는 진단한 뒤 다른 Pset 항목은 유지한다. 이 조회는 참조 대상의 속성을 재귀적으로 펼치지 않는다.

`npm run demo:reference-property`는 작은 건물 바닥의 Pset에 재료 `IfcMaterial`, 분류 `IfcClassificationReference`, 문서 `IfcDocumentReference`를 가리키는 참조 속성 세 개를 추가한 77 DATA 레코드 IFC4 fixture를 생성한다. 테스터에서 건물 8 메시·96 삼각형과 세 대상 이름·타입·ID를 확인했다. Reader/Writer 왕복, IFC4 값 오류 0개, `npm test` 106/106을 확인했다.

![IFC 테스터에서 바닥 제품의 재료·분류·문서 참조 속성 표시](images/reference-property-building-tester.jpg)
