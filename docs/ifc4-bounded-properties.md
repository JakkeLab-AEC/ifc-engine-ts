# IFC4 범위 속성

`createPropertySetEntities`에 `kind: "bounded"`를 추가해 `IfcPropertyBoundedValue`를 기록한다. `lower`, `upper`, `setPoint` 중 적어도 하나를 지정하고 모든 값의 IFC 타입을 같게 해야 한다. 숫자 경계는 `lower <= upper`를 요구하며 `setPoint`가 있으면 두 경계 안에 있어야 한다. `unitId`는 선택 사항이다.

`readIfcProductProperties`는 `UpperBoundValue`, `LowerBoundValue`, `SetPointValue`를 읽어 항목의 `bounds`와 `value`로 돌려준다. 기준값이 없을 때 `value`는 `null`이다. 값은 파일에 저장된 단위 그대로다. IFC4 스키마는 상한·하한·기준값의 `TYPEOF` 일치 조건을 정의한다. 이 Reader는 값 타입을 비교하지만, 모든 EXPRESS WHERE·UNIQUE 규칙을 평가하지 않는다.

`npm run demo:bounded-property -- fixtures/bounded-property-building.ifc`로 fixture를 재생성할 수 있다. 이 파일은 64 DATA 레코드와 건물 메시 8개·삼각형 96개를 포함한다. `#24` 바닥 제품에 `OperatingTemperature=18–26, set 22`와 `AllowedDeflection=0–0.02`가 표시된다. IFC4 속성 값 검사 오류는 0개였고 `npm test` 94/94, 테스터 타입 검사·빌드가 통과했다.

![IFC 테스터에서 건물과 범위 속성 표시](images/bounded-property-building-tester.jpg)
