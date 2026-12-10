# IFC4 창문이 있는 작은 건물

`npm run demo:window-building`은 [문 개구부 건물](ifc4-opening-building.md)의 오른쪽 `IfcWall` 메시를 창 자리에서 비우고 파란 `IfcWindow`를 추가한다. `IfcOpeningElement`를 `IfcRelVoidsElement`로 오른쪽 벽에 연결하고, `IfcRelFillsElement`로 창문을 개구부에 연결한다. 창은 층의 공간 포함 관계에도 들어간다. 벽의 빈 영역은 네 개의 닫힌 박스 구역을 한 삼각형 집합에 모은 개발용 테셀레이션으로 표시한다.

91 DATA 레코드 IFC를 실제 테스터에서 10 메시·156 삼각형으로 표시했다. 앞면의 금색 문과 오른쪽 벽의 파란 창, `IfcWindow #84`를 확인했다. 구조·IFC4 값·관계 오류는 0개다. Reader/Writer 왕복, 벽 개구부 삼각형 위치, 창 색상과 절삭·채움 참조를 검사했다. `npm test` 133/133, 테스터 타입 검사·빌드 통과.

![금색 문과 파란 창문이 있는 작은 건물](images/window-building-tester.jpg)
