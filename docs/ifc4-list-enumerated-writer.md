# IFC4 목록·열거형 속성 작성

`createPropertySetEntities`의 `PropertySpec.value`가 기존 단일 값 외에 `list`와 `enumerated`를 받는다. 목록은 같은 IFC 값 타입의 비어 있지 않은 배열을 `IfcPropertyListValue`로 작성한다. 열거형은 선택 값과 허용 값을 각각 전달받아 `IfcPropertyEnumeratedValue`와 `IfcPropertyEnumeration`을 연결한다. 선택 값은 허용 목록에 있어야 하고 허용 값은 중복될 수 없다. 타입·값의 STEP 형식은 기존 `nominalValue` 경로를 재사용한다.

열거형에는 보조 Entity 한 개가 더 필요하므로 Pset 생성기는 실제 생성 Entity 수에 맞춰 연속 ID를 배정한다. Pset의 `HasProperties`에는 속성 Entity만 넣으며 Enumeration Entity는 참조로 연결한다. 기존 단일 값만 쓰는 호출은 생성 ID와 출력 순서를 유지한다.

`npm run demo:property-values`는 이 Writer API로 작은 건물의 바닥 Pset에 `FireCompartments=[A,B]`, `DesignStatus=[Approved]`를 작성한다. 고정 IFC4 fixture는 73개 DATA 레코드다. Reader로 다시 읽으면 Pset/Qto 2개와 항목 8개가 나오고 STEP 왕복·값 검사 오류가 없다. [테스터 실제 화면](images/property-values-writer-tester.jpg)에서 목록과 `enum #66` 참조를 확인했다.
