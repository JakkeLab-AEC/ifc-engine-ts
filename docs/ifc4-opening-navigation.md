# IFC4 개구부 관계 탐색

`readIfcOpeningConnections(entities)`는 `IfcRelVoidsElement`와 `IfcRelFillsElement`를 개구부별로 묶어 반환한다. 결함 IFC에서 같은 개구부의 중복 관계도 제거하지 않고 모두 보존한다. 테스터는 문·창·벽·조립 요소·개구부를 선택하면 관련 개구부, 절삭 요소, 채움 요소의 ID를 링크로 보여 준다. JSON 검사 보고서에도 `openingConnections`를 포함한다.

91 DATA 레코드 창문 건물을 테스터에서 10 메시·140 삼각형, 구조·값·관계 오류 0개로 표시했다. `IfcWindow #84`를 선택하면 개구부 `#85`, 절삭 벽 `#39`, 채움 창 `#84`가 나타나고 `#85` 링크로 실제 이동하는 것을 확인했다. Reader API는 문 개구부와 창 개구부의 관계, 결함 샘플의 중복 관계까지 검사했다. `npm test` 136/136, 테스터 타입 검사·빌드 통과.

![창문 선택 시 개구부·절삭 벽·채움 창 링크](images/opening-links-tester.jpg)
