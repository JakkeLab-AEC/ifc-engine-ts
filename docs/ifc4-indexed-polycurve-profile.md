# IFC4 인덱스 점열 단면

`IfcArbitraryClosedProfileDef`와 `IfcArbitraryProfileDefWithVoids`의 경계 곡선으로 `IfcIndexedPolyCurve`를 읽는다. `Points`가 `IfcCartesianPointList2D`를 가리키고 `Segments`가 생략된 직선 점열을 지원한다. 첫 점과 마지막 점이 같아야 하며, 단면 방향과 다각형 유효성을 검사한다. 압출과 회전체가 같은 곡선 해석을 사용한다. 명시적 [`IfcLineIndex` 구간](ifc4-line-index-profile.md)과 세 점 [`IfcArcIndex` 원호](ifc4-arc-index-profile.md)도 지원한다.

`npm run demo:indexed-revolved`는 오목한 L자형 인덱스 점열 단면을 가진 지붕 회전체와 작은 건물을 생성한다. 80 DATA 레코드, 9 메시·480 삼각형이며 실제 테스터에서 구조·값·관계 진단 0개를 확인했다. 별도 단위 테스트로 같은 곡선 형식의 기둥 압출도 검사했다. `npm test` 128/128, 테스터 타입 검사·빌드 통과.

![인덱스 점열 단면으로 만든 지붕 회전체](images/indexed-revolved-building-tester.jpg)
