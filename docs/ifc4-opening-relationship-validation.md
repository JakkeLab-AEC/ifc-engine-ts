# IFC4 개구부 관계 중복 검사

`validateIfcRelationships`는 `IfcRelVoidsElement`의 `RelatedOpeningElement`가 여러 절삭 관계에 나타나면 `MULTIPLE_VOIDING`을 반환한다. `IfcFeatureElementSubtraction.VoidsElements` 역속성이 단일 관계이기 때문이다. `IfcRelFillsElement`의 `RelatedBuildingElement`가 여러 채움 관계에 나타나면 `MULTIPLE_FILLING`을 반환한다. `IfcElement.FillsVoids` 역속성은 최대 하나다. 하나의 개구부에는 여러 채움 관계가 허용되므로 개구부 기준 중복은 오류로 처리하지 않는다.

`npm run demo:invalid-opening-relations`는 두 종류의 중복을 가진 95 DATA 레코드 건물을 생성한다. 테스터에서 8 메시·96 삼각형의 건물이 계속 표시되고, 진단 탭에 `MULTIPLE_VOIDING`과 `MULTIPLE_FILLING` 두 건이 나타났다. 구조 오류 0개, IFC4 값 오류 0개를 함께 확인했다. `npm test` 127/127, 테스터 타입 검사·빌드 통과.

![건물 렌더링과 개구부 관계 오류 2건](images/invalid-opening-relations-tester.jpg)
