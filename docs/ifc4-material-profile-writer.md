# IFC4 단면 재료 Writer

`createMaterialProfileSetEntities`는 기존 `IfcProfileDef`의 ID를 받아 `IfcMaterial`, `IfcMaterialProfile`, `IfcMaterialProfileSet`, `IfcMaterialProfileSetUsage`, `IfcRelAssociatesMaterial`을 연속 ID로 작성한다. 여러 단면의 순서를 보존하며 집합 이름, 대상 제품, 관계 GlobalId, 선택적 CardinalPoint를 검사한다.

기존 `scripts/write-material-profile-demo-ifc.mjs`를 이 API로 전환했다. `npm run build && node scripts/write-material-profile-demo-ifc.mjs fixtures/material-profile-building.ifc`로 기존 90 DATA 레코드 건물을 재생성해 SHA-256 `204468265247560f5a8099b31f05d687b15ea3539969ad0a12c0bfd43474786f`이 유지됨을 확인했다.

테스터의 **단면재료 샘플**에서 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 제품 `#34` 상세 패널에 `Frame section`, `Steel section`, 프로파일 `#85`, 재료 `#86`이 표시된다. `npm test` 118/118, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 Writer로 재생성한 단면 재료 건물](images/material-profile-writer-building-tester.jpg)
