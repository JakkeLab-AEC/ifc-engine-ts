# IFC4 삼각형별 색상 맵

`IfcTriangulatedFaceSet`에 연결된 `IfcIndexedColourMap`을 읽어 `IfcColourRgbList`의 RGB 값과 `ColourIndex`를 삼각형 순서에 맞춘다. 색 성분과 선택적 불투명도는 0–1 범위를 검사한다. `IfcProductMesh.faceColors`에 삼각형별 색을 보존한다. 색 인덱스의 개수·범위가 맞지 않으면 해당 제품의 형상 진단에 오류를 남긴다.

테스터는 삼각형마다 정점을 분리해 각 면의 색이 서로 섞이지 않도록 그린다. 선택한 제품은 기존 강조색으로 표시되며 선택 해제 시 원래 면별 색이 복원된다. `IfcPolygonalFaceSet`도 후속으로 지원해 한 다각형의 모든 삼각형에 같은 색을 적용한다. [다각형 면색 개발 기록](ifc4-polygon-colour-map.md)을 참조한다.

`npm run demo:indexed-colour -- fixtures/indexed-colour-building.ifc`로 62 DATA 레코드 건물을 생성한다. 테스터에서 지붕 상단 파란색, 측면 빨간색·노란색의 면별 렌더링을 확인했다. 8 메시·96 삼각형, IFC4 값 검사 오류 0개, `npm test` 98/98 및 테스터 타입 검사·빌드 통과.

![IFC 테스터에서 지붕 면별 RGB 색상 표시](images/indexed-colour-building-tester.jpg)
