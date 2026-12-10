# IFC4 인덱스 선분 단면

`IfcIndexedPolyCurve.Segments`에 `IfcLineIndex`가 있으면 각 선분의 점 인덱스를 순서대로 연결해 닫힌 2D 단면을 만든다. 연속 구간은 마지막 인덱스와 다음 구간의 첫 인덱스가 같아야 한다. 인덱스 범위, 전체 폐합, 다각형 유효성을 검사한다. 이 해석은 압출과 회전체가 공유하며 [세 점 원호 `IfcArcIndex`](ifc4-arc-index-profile.md)와도 연결된다.

`npm run demo:segmented-revolved`는 두 개의 `IfcLineIndex` 구간으로 오목한 L자 단면을 닫는다. 80 DATA 레코드 건물을 실제 테스터에서 9 메시·480 삼각형으로 표시했고 구조·값·관계 오류는 0개였다. 단위 테스트는 전체 회전의 체적, 90° 부분 회전 캡, 끊긴 구간 진단을 확인한다. `npm test` 129/129, 테스터 타입 검사·빌드 통과.

![인덱스 선분 구간으로 만든 작은 건물 지붕 회전체](images/segmented-revolved-building-tester.jpg)
