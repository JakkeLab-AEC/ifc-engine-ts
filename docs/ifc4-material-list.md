# IFC4 재료 목록 조회

`readIfcProductMaterials`에 `IfcMaterialList`를 직접 또는 타입 객체를 통해 할당받은 제품을 처리하는 경로를 추가했다. 반환값의 `kind`는 `material-list`, `materialId`는 목록 Entity ID, `parts`는 순서대로 `IfcMaterial`의 ID·이름을 담는다. 잘못된 목록 항목은 진단하고 정상 항목은 보존한다. `IfcMaterialList` 자체에는 이름 속성이 없어 테스터에는 `Material list #ID`로 표시한다.

`npm run demo:material-list -- fixtures/material-list-building.ifc`는 64 DATA 레코드 건물에 Concrete와 Steel 재료를 추가한다. 테스터의 바닥 `#24`를 선택하면 두 재료가 표시된다. 8 메시·96 삼각형, IFC4 값 검사 오류 0개를 확인했다. `npm test` 97/97, 테스터 타입 검사·빌드 통과.

![IFC 테스터에서 건물과 재료 목록 표시](images/material-list-building-tester.jpg)
