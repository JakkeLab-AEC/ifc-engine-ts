# IFC4 다층 벽 재료 Writer

`createMaterialLayerSetEntities`는 재료 이름·층 이름·두께의 순서 있는 목록을 받아 각 `IfcMaterial`과 `IfcMaterialLayer`, `IfcMaterialLayerSet`, `IfcMaterialLayerSetUsage`, `IfcRelAssociatesMaterial`을 연속 ID로 작성한다. 두께·오프셋은 프로젝트의 IFC 저장 길이 단위다. 기본 방향은 `AXIS2`, 방향 감각은 `POSITIVE`, 오프셋은 0이다. 빈 층 목록, 음수·비유한 두께, 잘못된 방향·대상·GlobalId를 거부한다.

`npm run demo:material-layer-writer`는 작은 건물의 뒤쪽 벽 `#29`에 벽돌 바깥층 0.12와 단열층 0.08을 쓰고 `fixtures/material-layer-writer-building.ifc`를 만든다. Writer → IFC4 STEP → Reader 왕복에서 두께와 순서를 확인했다.

테스터의 **벽 재료층 Writer** 샘플에서 67 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 벽 `#29` 상세 패널에 두 층이 표시된다. `npm test` 115/115, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 건물 벽의 벽돌·단열 재료층 Writer 결과](images/material-layer-writer-building-tester.jpg)
