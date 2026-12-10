# IFC4 목록·열거형 속성 읽기

`readIfcProductProperties`가 `IfcPropertyListValue.ListValues`와 `IfcPropertyEnumeratedValue.EnumerationValues`를 읽어 원래 `IfcValue` 타입과 값 순서를 유지한다. 선택 값이 없으면 `null`로 반환한다. `IfcPropertyListValue.Unit`과 `IfcPropertyEnumeration.Unit`의 참조 ID도 보존하며, 열거형 속성에는 `enumerationId`를 제공한다. [buildingSMART IFC4 목록 속성](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcpropertyresource/lexical/ifcpropertylistvalue.htm), [열거형 속성](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcpropertyresource/lexical/ifcpropertyenumeratedvalue.htm).

값 목록은 하나 이상의 동일한 IFC typed value만 허용한다. 열거형 참조가 있으면 선택 값이 해당 `IfcPropertyEnumeration.EnumerationValues`에 들어 있는지 검사한다. 잘못된 항목은 `issues`에 남기고 같은 Pset의 유효한 항목은 유지한다. 단위 변환과 IFC WHERE 규칙 전체 실행은 이 Reader의 범위 밖이다.

`npm run demo:property-values`는 기존 건물 바닥 Pset에 `FireCompartments = [A, B]`, `DesignStatus = [Approved]`를 추가한다. 73개 DATA 레코드, Pset/Qto 2개, 항목 8개이며 STEP 왕복·값 검사 오류 0개다. [Reader 도입 당시 화면](images/property-values-building-tester.jpg)에서 두 값을 확인했다. 현재 fixture는 Writer API로 재생성하며 [새 화면](images/property-values-writer-tester.jpg)의 열거 참조는 `enum #66`이다.
