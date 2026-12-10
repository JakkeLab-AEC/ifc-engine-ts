# IFC4 문 개구부 관계 건물

`npm run demo:opening-building`은 [벽·슬래브·문 작은 건물](ifc4-semantic-building.md)에 앞벽 조립 요소 `IfcElementAssembly`와 문 개구부 `IfcOpeningElement`를 추가한다. 앞벽의 세 메시 부재는 `IfcRelAggregates`로 조립 요소에 묶고, 조립 요소는 층에 포함한다. `IfcRelVoidsElement`가 조립 요소와 개구부를, `IfcRelFillsElement`가 개구부와 문을 연결한다. 문 개구부의 실제 빈 공간은 기존 앞벽 메시 분할로 표현한다. 개구부 자체에는 별도 절삭 솔리드 형상을 넣지 않았다.

79 DATA 레코드 IFC를 실제 테스터에서 9 메시·108 삼각형으로 표시했다. `IfcRelVoidsElement #78`을 선택한 화면에서 빨간 지붕과 금색 문을 함께 확인했다. 구조·IFC4 값·관계 오류는 0개다. Reader/Writer 왕복, 조립·절삭·채움·공간 포함 참조를 검사했다. `npm test` 132/132, 테스터 타입 검사·빌드 통과.

![문 개구부 절삭 관계와 작은 건물 렌더링](images/opening-building-tester.jpg)
