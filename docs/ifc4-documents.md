# IFC4 제품 문서 관계 조회

`readIfcProductDocuments(entities, productId)`는 `IfcRelAssociatesDocument`의 `IfcDocumentInformation` 또는 `IfcDocumentReference`를 읽는다. 제품에 직접 연결된 문서와 `IfcRelDefinesByType`을 통해 타입 객체에 연결된 문서를 구별한다. 문서 식별자·이름·설명·위치·개정·상태 및 관계·문서 ID를 반환한다. 손상된 문서 참조는 `issues`에 남기고 다른 정상 항목은 유지한다. 문서 파일 자체를 내려받거나 URL을 열지는 않는다.

`npm run demo:document`는 작은 건물 바닥에 `SPEC-001` 문서 참조와 타입 객체의 `QA-002` 문서 정보를 연결한 67 DATA 레코드 IFC4 fixture를 생성한다. Reader/Writer 왕복, IFC4 값 오류 0개, `npm test` 102/102를 확인했다. 테스터는 8 메시·96 삼각형 건물과 두 문서의 직접/타입 출처를 표시하고 JSON 보고서에 포함한다. URL은 테스트용 `example.org` 주소다.

![IFC 테스터에서 바닥 제품의 직접·타입 문서 참조 표시](images/document-building-tester.jpg)
