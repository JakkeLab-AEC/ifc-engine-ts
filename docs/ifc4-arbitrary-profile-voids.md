# IFC4 임의 프로필 내부 구멍 압출

`IfcArbitraryProfileDefWithVoids`의 `IfcPolyline` 외곽선과 하나 이상의 닫힌 내부 곡선을 읽고 `IfcExtrudedAreaSolid`의 상·하단 캡, 외벽, 내부 벽을 삼각화한다. 각 윤곽의 자기교차, 구멍의 외곽 이탈, 구멍끼리의 교차·중첩을 거부한다. 프로필 배치와 제품 배치·프로젝트 길이 단위를 기존 압출 경로대로 적용한다.

캡의 구멍 삼각화에는 [earcut 3.2.4](https://www.npmjs.com/package/earcut)를 런타임 의존성으로 사용한다. 해당 패키지는 ISC 라이선스이며 코드를 저장소에 복사하지 않았다. 현재 곡선 입력은 닫힌 `IfcPolyline`으로 한정한다. 호·B-spline 등의 내부 곡선은 후속 지원 범위다.

`npm run demo:void-profile -- fixtures/void-profile-building.ifc`로 86 DATA 레코드 fixture를 재생성한다. 두 개의 삼각형 구멍이 있는 기둥의 닫힌 메시 체적은 `11.7 m³`로 계산된다. 상단 캡이 두 구멍을 채우지 않는지 검사했다. 테스터에서 9 메시·140 삼각형 건물과 두 구멍을 확대해 확인했고 IFC4 속성 값 오류는 0개였다. `npm test` 96/96, 테스터 타입 검사·빌드 통과.

![IFC 테스터에서 건물과 두 구멍을 가진 기둥 표시](images/void-profile-building-tester.jpg)
