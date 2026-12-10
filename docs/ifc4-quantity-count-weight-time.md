# IFC4 개수·중량·시간 수량

`@jakkelab-aec/ifc-properties`의 수량 Reader/Writer에 `IfcQuantityCount`, `IfcQuantityWeight`, `IfcQuantityTime`을 추가했다. 기존 길이·면적·체적과 동일하게 `createElementQuantityEntities`가 Qto와 제품 관계를 만들고 `readIfcProductProperties`가 제품별 값을 읽는다.

| API kind | IFC4 entity | 값 속성 | fixture 값 |
| --- | --- | --- | ---: |
| `count` | `IfcQuantityCount` | `CountValue` | 4 |
| `weight` | `IfcQuantityWeight` | `WeightValue` | 1250 |
| `time` | `IfcQuantityTime` | `TimeValue` | 7.5 |

Writer는 유한한 0 이상 숫자만 허용한다. Reader는 IFC에 저장된 숫자를 그대로 반환하며 프로젝트의 단위 변환을 적용하지 않는다. `unitId`를 생략하면 프로젝트 단위를 따른다. Count의 기반형은 `IfcCountMeasure`(`NUMBER`), Weight는 `IfcMassMeasure`(`REAL`), Time은 `IfcTimeMeasure`(`REAL`)이다. 이 구현은 EXPRESS의 WHERE/UNIQUE 규칙 전체를 평가하지 않는다.

재현: `npm run demo:quantity-mix -- fixtures/quantity-mix-building.ifc` 실행. `fixtures/quantity-mix-building.ifc`는 73개 DATA 레코드, Qto 항목 6개를 포함한다. `npm test` 93/93, `npm run typecheck:tester`, `npm run build:tester`를 통과했다. 테스터에서 건물은 8개 메시·96개 삼각형으로 표시되고 IFC4 값 검사 오류는 0개였다. `#24` 바닥 제품을 선택해 개수 4, 중량 1250, 시간 7.5를 확인했다.

![IFC 테스터에서 건물과 Qto 값 표시](images/quantity-mix-building-tester.jpg)

참조: [buildingSMART IfcQuantityCount](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcquantityresource/lexical/ifcquantitycount.htm), [IfcQuantityWeight](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/FINAL/HTML/schema/ifcquantityresource/lexical/ifcquantityweight.htm), [IfcQuantityTime](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcquantityresource/lexical/ifcquantitytime.htm).
