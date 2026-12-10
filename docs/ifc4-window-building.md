# IFC4 창문이 있는 작은 건물

`npm run demo:window-building`은 [문 개구부 건물](ifc4-opening-building.md)의 오른쪽 `IfcWall` 메시를 창 자리에서 비우고 파란 `IfcWindow`를 추가한다. `IfcOpeningElement`를 `IfcRelVoidsElement`로 오른쪽 벽에 연결하고, `IfcRelFillsElement`로 창문을 개구부에 연결한다. 창은 층의 공간 포함 관계에도 들어간다. 벽은 내부 겹침 면 없이 외곽면·창 안쪽 면을 연결한 하나의 닫힌 메시다.

91 DATA 레코드 IFC를 실제 테스터에서 10 메시·140 삼각형으로 표시했다. 앞면의 금색 문과 오른쪽 벽의 파란 창, `IfcWindow #84`를 확인했다. 구조·IFC4 값·관계 오류는 0개다. Reader/Writer 왕복, 벽 개구부 삼각형 위치, 창 색상과 절삭·채움 참조를 검사했다. 벽 메시의 각 모서리는 두 삼각형이 공유하고 계산 체적은 3.12㎥다. `npm test` 134/134, 테스터 타입 검사·빌드 통과.

![금색 문과 파란 창문이 있는 작은 건물](images/window-building-tester.jpg)

후속 변경으로 창 유리에 `Transparency=0.55`를 적용했다. [투명 유리 화면과 검증](ifc4-window-glazing.md)을 참조한다.
