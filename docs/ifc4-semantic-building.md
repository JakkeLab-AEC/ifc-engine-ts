# IFC4 벽·슬래브·문 작은 건물

`npm run demo:semantic-building`은 작은 건물의 바닥과 지붕을 `IfcSlab`, 여섯 벽 부분을 `IfcWall`, 출입문 판을 `IfcDoor`로 쓴다. 9개 제품 모두 건물 층의 `IfcRelContainedInSpatialStructure`에 연결된다. 지붕은 빨강, 문과 상인방은 금색 표면 스타일을 가진다. 문 개구부는 세 벽 메시의 배치로 만든 기하학적 빈 공간이며 별도 `IfcOpeningElement` 관계는 아직 포함하지 않는다.

74 DATA 레코드 IFC를 실제 테스터에서 9 메시·108 삼각형으로 표시했다. `IfcDoor #73`과 빨간 지붕·금색 문이 보이고, 구조·IFC4 값·관계 오류는 0개다. Reader/Writer 왕복, 벽·슬래브 개수, 문 치수·색상·공간 포함 관계를 검사했다. `npm test` 131/131, 테스터 타입 검사·빌드 통과.

![IFC 벽, 슬래브, 문으로 구성한 작은 건물](images/semantic-building-tester.jpg)
