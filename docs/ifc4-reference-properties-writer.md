# IFC4 참조 속성 Writer

`createPropertySetEntities`의 속성 명세에 `{ kind: "reference", targetId, usageName? }`을 추가했다. `targetId`는 기존 IFC Entity의 양의 정수 ID다. 선택적 `usageName`은 공백 문자열을 거부한다. Writer는 `IfcPropertyReferenceValue`를 Pset과 `IfcRelDefinesByProperties`에 연결한다. 참조 대상의 존재와 타입은 완성된 IFC 파일에서 검사해야 한다.

`npm run demo:reference-property-writer`는 작은 건물의 바닥 `#24`에 `IfcMaterial`, `IfcClassificationReference`, `IfcDocumentReference`를 가리키는 세 속성을 작성해 `fixtures/reference-property-writer-building.ifc`를 재생성한다. IFC4 스키마 값 검사와 Reader 왕복을 수행한다.

테스터의 **참조 속성 Writer** 샘플에서 건물 8 메시·96 삼각형, 69 DATA 레코드, 구조 오류 0개, IFC4 값 검사 오류 0개를 확인했다. 바닥을 선택하면 `Pset_ReferenceLinks`의 `Concrete C30`, `Structural slab`, `Inspection sheet`와 대상 타입·ID가 표시된다. `npm test` 107/107, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 건물과 바닥의 참조 속성 Writer 결과](images/reference-property-writer-building-tester.jpg)

![테스터에서 분류·문서 참조 대상 확인](images/reference-property-writer-details-tester.jpg)
