# IFC4 다각형 face set 면별 색상

`IfcPolygonalFaceSet`의 `IfcIndexedColourMap.ColourIndex`는 다각형 면의 순서를 따른다. 렌더링 때 다각형 한 면을 여러 삼각형으로 나누므로 각 삼각형에 원래 면의 색 인덱스를 복제한다. `IfcColourRgbList`의 RGB와 선택적 불투명도 처리는 삼각형 face set과 같다. 색 인덱스 길이는 삼각형 개수가 아니라 원래 다각형 면 개수와 비교한다.

`npm run demo:polygon-colour -- fixtures/polygon-colour-building.ifc`는 지붕을 6개 사각형 면으로 만든 68 DATA 레코드 건물을 생성한다. 6개 색 인덱스가 삼각형 12개에 각각 두 번씩 적용된다. 테스터에서 파란 윗면, 노란 앞면, 빨간 옆면의 연속된 색을 확인했다. 총 8 메시·96 삼각형, IFC4 값 오류 0개, `npm test` 99/99 및 테스터 타입 검사·빌드 통과.

![IFC 테스터에서 다각형 지붕의 면별 색상](images/polygon-colour-building-tester.jpg)
