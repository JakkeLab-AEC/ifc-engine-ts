# IFC4 인덱스 호 단면

`IfcIndexedPolyCurve.Segments`의 `IfcArcIndex`가 지정한 시작·중간·끝 세 점에서 원호의 중심과 회전 방향을 계산한다. 원호를 최대 11.25° 간격으로 샘플링해 인접 `IfcLineIndex`와 하나의 닫힌 단면으로 잇는다. 압출과 회전체가 이 단면을 공유한다. 세 점이 일직선이거나 인덱스 연결이 끊기면 형상 진단을 반환한다.

`npm run demo:arc-revolved`는 곡선 바깥면이 있는 지붕 회전체를 작은 건물에 추가한 80 DATA 레코드 IFC를 만든다. 실제 테스터에서 9 메시·992 삼각형(회전체 896), 구조·값·관계 오류 0개를 확인했다. 전체·90° 부분 회전의 양의 체적과 부분 회전 캡도 검사했다. `npm test` 130/130, 테스터 타입 검사·빌드 통과.

![호 단면으로 만든 지붕 회전체와 작은 건물](images/arc-revolved-building-tester.jpg)
