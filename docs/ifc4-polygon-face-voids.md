# IFC4 다각형 면 내부 구멍

`IfcPolygonalFaceSet`의 `IfcIndexedPolygonalFaceWithVoids`를 읽어 외곽 `CoordIndex`와 하나 이상의 `InnerCoordIndices`를 평면에 투영하고 삼각화한다. 결과 삼각형은 원래 바깥 면 방향을 유지한다. 외곽·구멍의 자기교차, 겹침, 바깥 경계 이탈, 중복 인덱스와 비평면 좌표는 진단한다. `PnIndex` 간접 인덱스도 두 경계에 동일하게 적용한다. 이는 두께 없는 다각형 면의 개구부이며 IFC 개구부 관계나 슬래브 절단 형상까지 생성하지 않는다.

`npm run demo:roof-hole`는 작은 건물의 지붕을 가운데 2×2 m 개구부가 있는 평면 면으로 바꾼 61 DATA 레코드 IFC4 fixture를 만든다. 지붕 면적은 48−4=44 m²이며 8개 삼각형으로 분할된다. 테스터에서 건물 8 메시·92 삼각형과 열린 지붕을 확인했다. Reader/Writer 왕복, IFC4 값 오류 0개, `npm test` 105/105를 확인했다. 별도 단위 테스트는 두 구멍과 겹치는 구멍도 검사한다.

![IFC 테스터에서 가운데 구멍이 열린 작은 건물 지붕](images/roof-hole-building-tester.jpg)
