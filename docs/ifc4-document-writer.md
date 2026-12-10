# IFC4 문서 관계 Writer

`createDocumentEntities`는 문서 식별자·이름·설명·개정·상태·위치와 대상 Entity ID를 받아 `IfcDocumentInformation`, `IfcDocumentReference`, `IfcRelAssociatesDocument`를 연속 ID로 작성한다. 대상은 기존 제품이나 타입 객체다. 빈 식별자·이름, 중복 대상, 잘못된 Entity ID·GlobalId·상태 enum을 거부한다.

`npm run demo:document-writer`는 작은 건물 바닥에 `SPEC-001` 슬래브 사양서를 연결한 `fixtures/document-writer-building.ifc`를 재생성한다. Writer → IFC4 STEP → Reader 왕복에서 개정 B, FINAL 상태, URL을 확인했다.

테스터의 **문서 Writer** 샘플에서 63 DATA 레코드, 8 메시·96 삼각형, 구조 오류 0개, IFC4 값 오류 0개를 확인했다. 바닥 `#24` 상세 패널에 사양서 정보가 표시된다. `npm test` 113/113, 테스터 타입 검사·빌드를 통과했다.

![테스터에서 건물 바닥의 문서 Writer 결과](images/document-writer-building-tester.jpg)
