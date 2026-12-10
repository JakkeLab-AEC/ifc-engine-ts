# IFC4 중첩 속성 조회

`readIfcProductProperties`는 `IfcComplexProperty.HasProperties`를 재귀적으로 읽어 `IfcPropertyEntry.children`에 보존한다. 각 그룹의 `UsageName`도 반환한다. 중첩 멤버는 기존 단일·목록·열거·범위·표·참조 속성 Reader와 같은 경로로 해석한다. 순환 참조는 진단하고 이미 읽은 다른 멤버는 유지한다.

`npm run demo:complex-property`는 작은 건물 바닥에 `Specification(slab) → Identity(catalog) → Manufacturer/Model`과 `DesignLoad`를 담은 Pset을 만들어 `fixtures/complex-property-building.ifc`를 재생성한다. Reader/Writer 왕복 및 IFC4 기본 값 검증을 수행한다.

테스터의 **중첩 속성** 버튼에서 67 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 바닥 `#24`를 선택하면 들여쓰기와 멤버 수로 계층을 표시한다. `npm test` 108/108, 테스터 타입 검사·빌드 통과.

![테스터에서 건물과 중첩 속성 그룹 표시](images/complex-property-building-tester.jpg)

![테스터에서 하위 속성 값 표시](images/complex-property-values-tester.jpg)
