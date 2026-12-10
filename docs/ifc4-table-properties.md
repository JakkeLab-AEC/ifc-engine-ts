# IFC4 표 속성

`createPropertySetEntities`의 `kind: "table"`은 `IfcPropertyTableValue`를 작성한다. `definingValues`와 `definedValues`에 같은 개수의 IFC 타입 값을 전달한다. 각 열 안에서는 타입이 같아야 하고 정의값은 중복될 수 없다. `expression`, 두 단위 참조, `curveInterpolation`(`LINEAR`, `LOG_LINEAR`, `LOG_LOG`, `NOTDEFINED`)도 기록할 수 있다.

`readIfcProductProperties`는 두 열의 값을 짝지은 `table.rows`와 각 열의 IFC 타입, 보조 정보를 반환한다. 파일에 저장된 숫자와 단위를 유지하며 보간 계산은 수행하지 않는다. IFC4 스키마의 WR21–WR23은 열 길이와 각 열의 타입 일치를 정의한다. 전체 EXPRESS WHERE 규칙 평가는 아직 범위 밖이다.

`npm run demo:table-property -- fixtures/table-property-building.ifc`로 63 DATA 레코드 fixture를 재생성할 수 있다. 테스터에서 8개 메시·96개 삼각형 건물의 `#24` 바닥 제품에 `LoadCurve`의 `0 → 0, 1 → 10, 2 → 20`과 `LINEAR`가 표시되었다. IFC4 속성 값 검사 오류 0개, `npm test` 95/95 및 테스터 타입 검사·빌드 통과.

![IFC 테스터에서 건물과 LoadCurve 표 속성 표시](images/table-property-building-tester.jpg)
