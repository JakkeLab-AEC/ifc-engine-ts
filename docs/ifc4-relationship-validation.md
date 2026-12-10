# IFC4 공간·타입 관계 진단

`validateIfcRelationships(entities)`는 여러 Entity를 함께 봐야 발견할 수 있는 관계 오류를 검사한다. `IfcRelAggregates`와 `IfcRelNests`의 순환·중복 부모, `IfcRelContainedInSpatialStructure`의 중복 포함, `IfcRelDefinesByType`의 중복 타입 할당을 진단한다. 결과에는 관계 ID, 오류 코드, 관련 제품·공간 ID가 들어간다. 전체 IFC4 WHERE·UNIQUE 규칙을 실행하는 검증기는 아니다.

`npm run demo:invalid-relationships`는 기존 8 메시·96 삼각형 건물에 의도적으로 잘못된 관계 3개를 더해 `fixtures/invalid-relationships-building.ifc`를 만든다. 기본 값 검사 오류는 0개이고 관계 진단은 `MULTIPLE_CONTAINMENT`, `MULTIPLE_TYPE`, `AGGREGATE_CYCLE` 각 1개다. 테스터의 **관계 오류 샘플**에서 건물 렌더링이 유지되고 진단 3개가 표시되는 것을 확인했다. JSON 검사 보고서에도 `relationshipIssues`가 포함된다.

`npm run scene:inspect -- fixtures/invalid-relationships-building.ifc`도 `relationshipIssues`를 출력하고 종료 코드 1을 반환한다.

`npm test` 120/120, 테스터 타입 검사·빌드 통과.

![중복 포함과 타입 진단을 보여주는 테스터](images/relationship-validation-building-tester.jpg)

![공간 분해 순환 진단을 보여주는 테스터](images/relationship-cycle-building-tester.jpg)
