# IFC4 Box 표현의 대체 표시

`IfcBoundingBox`는 제품 좌표계의 3차원 `Corner`에서 양의 X·Y·Z 방향으로 확장하는 직육면체다. IFC4 `Box`/`BoundingBox` 표현은 제품 형상의 간략한 표시로 사용한다. [buildingSMART IFC4 ADD2 사양](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcgeometricmodelresource/lexical/ifcboundingbox.htm), [Box Geometry 개념](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD1/HTML/schema/templates/box-geometry.htm).

Scene IR은 제품의 상세 표현을 먼저 해석한다. 해당 제품에서 생성된 메시가 없으면 `Box` 표현의 `IfcBoundingBox`를 12개 삼각형으로 생성한다. `Body`와 `Box`가 함께 있으면 상세 형상만 표시해 중복 렌더링을 피한다. 좌표는 제품 배치와 프로젝트 길이 단위를 적용한 세계 미터 단위다. 3차원 Corner와 양의 유한 치수를 요구하며 잘못된 항목은 관용 모드에서 제품별 진단으로 남긴다.

`npm run demo:box`는 작은 건물의 지붕을 Box만으로 바꾸고 바닥에는 Body와 Box를 함께 둔다. 고정 fixture는 66개 레코드, 8개 메시, 96개 삼각형이다. 테스트는 Body 우선, 지붕 Box 좌표, STEP 왕복, 잘못된 치수 진단을 확인한다. [테스터 화면](images/box-building-tester.jpg)에서는 지붕을 포함한 건물과 검사 오류 0개를 확인했다.
