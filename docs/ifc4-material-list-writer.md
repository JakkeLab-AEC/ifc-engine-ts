# IFC4 재료 목록 Writer

`createMaterialListEntities`는 순서 있는 `materialNames`를 받아 `IfcMaterial` 여러 개, `IfcMaterialList`, `IfcRelAssociatesMaterial`을 연속 ID로 작성한다. 빈 목록, 중복·빈 재료 이름, 중복 대상, 잘못된 Entity ID·GlobalId를 거부한다.

기존 `scripts/write-material-list-demo-ifc.mjs`를 새 Writer API로 전환했다. `npm run build && node scripts/write-material-list-demo-ifc.mjs fixtures/material-list-building.ifc`로 기존 작은 건물 샘플을 재생성해 SHA-256 `6e09b5852dc6a215e8425f889e092e5ba3f918989233f4af8a563a0a2fc91a97`이 유지됨을 확인했다.

테스터의 **재료 목록** 샘플에서 64 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 바닥 `#24` 상세 패널에 Concrete와 Steel이 순서대로 표시된다. `npm test` 116/116, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 Writer로 재생성한 재료 목록](images/material-list-writer-building-tester.jpg)
