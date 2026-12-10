# IFC4 구성 재료 Writer

`createMaterialConstituentSetEntities`는 이름·재료 이름·선택적 0~1 분율 목록을 받아 `IfcMaterial`, `IfcMaterialConstituent`, `IfcMaterialConstituentSet`, `IfcRelAssociatesMaterial`을 연속 ID로 작성한다. 빈 목록, 중복·빈 구성 이름, 범위 밖 분율, 중복 대상, 잘못된 Entity ID·GlobalId를 거부한다. 분율의 총합은 IFC4 스키마의 기본 속성 제약이 아니므로 강제하지 않는다.

기존 `scripts/write-material-constituent-demo-ifc.mjs`를 Writer API로 전환했다. `npm run build && node scripts/write-material-constituent-demo-ifc.mjs fixtures/material-constituent-building.ifc`로 건물 샘플을 재생성해 기존 SHA-256을 유지했다.

테스터의 **구성재료 샘플**에서 96 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 제품 `#39`의 `Window assembly`에 Frame 30%와 Glazing 70%가 표시된다. `npm test` 117/117, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 Writer로 재생성한 프레임·유리 구성재료](images/material-constituent-writer-building-tester.jpg)
