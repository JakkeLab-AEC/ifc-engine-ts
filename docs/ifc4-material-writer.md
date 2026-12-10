# IFC4 단일 재료 Writer

`createMaterialEntities`는 재료 이름, 선택적 설명·분류, 대상 제품 또는 타입 Entity ID를 받아 `IfcMaterial`과 `IfcRelAssociatesMaterial`을 연속 ID로 작성한다. 빈 이름·분류, 중복 대상, 잘못된 ID·GlobalId를 거부한다. 생성된 Entity는 기존 IFC 파일의 다른 ID와 겹치지 않도록 `baseId`를 지정해야 한다.

`npm run demo:material-writer`는 작은 건물 바닥에 `Concrete C30`을 할당한 `fixtures/material-writer-building.ifc`를 재생성한다. Writer → IFC4 STEP → Reader 왕복에서 재료 이름과 직접 할당을 확인했다.

테스터의 **재료 Writer** 샘플에서 62 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 바닥 `#24` 상세 패널에 `Concrete C30`이 표시된다. `npm test` 114/114, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 건물 바닥의 재료 Writer 결과](images/material-writer-building-tester.jpg)
