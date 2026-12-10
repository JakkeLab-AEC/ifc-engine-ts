# IFC4 분류 관계 Writer

`createClassificationEntities`는 분류 체계의 이름·출처·판본·위치와 상위에서 하위로 이어지는 `codePath`를 받아 `IfcClassification`, `IfcClassificationReference` 체인, `IfcRelAssociatesClassification`을 연속 ID로 작성한다. `targetIds`에는 제품 또는 타입 객체의 기존 Entity ID를 넣는다. 빈 코드 경로, 중복 코드·대상, 잘못된 ID·GlobalId를 거부한다.

`npm run demo:classification-writer`는 작은 건물 바닥에 `Lab Classification`의 `A / A-01`을 할당한 `fixtures/classification-writer-building.ifc`를 재생성한다. Writer → IFC4 STEP → Reader 왕복에서 코드 경로와 이름을 확인했다.

테스터의 **분류 Writer** 샘플에서 64 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 바닥 `#24` 상세 패널에 `Floor slab`과 `A / A-01`이 표시된다. `npm test` 112/112, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 건물 바닥의 분류 Writer 결과](images/classification-writer-building-tester.jpg)
