# IFC4 중첩 속성 Writer

`createPropertySetEntities`는 `{ kind: "complex", usageName, properties }` 속성 명세를 재귀적으로 `IfcComplexProperty`와 그 `HasProperties` 참조 목록으로 작성한다. 그룹 Entity를 먼저 배치하고 하위 Entity를 연속 ID로 작성한다. 같은 그룹 안의 이름 중복, 빈 하위 목록, 비어 있는 UsageName을 거부한다.

`npm run demo:complex-property-writer`는 작은 건물 바닥에 `Specification(slab) → Identity(catalog) → Manufacturer/Model`과 `DesignLoad`를 쓰고 `fixtures/complex-property-writer-building.ifc`를 만든다. Writer → IFC4 STEP → Reader 왕복, 값 검증 오류 0개를 확인했다.

테스터의 **중첩 속성 Writer** 샘플은 67 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개를 표시한다. 바닥 `#24`를 선택해 Pset 계층과 값을 확인했다. `npm test` 109/109, 테스터 타입 검사·빌드를 통과했다.

![건물과 Writer가 생성한 중첩 속성 그룹](images/complex-property-writer-building-tester.jpg)

![Writer가 생성한 하위 속성 값](images/complex-property-writer-values-tester.jpg)
