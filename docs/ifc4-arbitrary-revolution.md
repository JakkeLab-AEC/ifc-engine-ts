# IFC4 임의 다각형 단면 회전체 렌더링

`createIfcProfileRevolution`이 `IfcArbitraryClosedProfileDef`의 `OuterCurve`로 연결된 닫힌 `IfcPolyline`을 읽어 회전체를 만든다. 다각형은 시계 방향과 반시계 방향을 모두 받아 내부에서 방향을 정규화한다. 오목한 단면도 삼각화해 부분 회전의 양 끝면을 닫는다. 열려 있거나 퇴화한 폴리라인은 형상 진단으로 반환한다.

`npm run demo:arbitrary-revolved`는 L자형 오목 단면을 가진 지붕 회전체를 작은 건물에 추가한 79 DATA 레코드 IFC를 생성한다. 실제 테스터에서 9 메시·480 삼각형(회전체 384), 구조·IFC4 값·관계 오류 0개를 확인했다. 단위 테스트에서는 전체 회전의 공유 모서리와 양의 체적, 90° 부분 회전의 닫힌 끝면을 검사했다. `npm test` 125/125, 테스터 타입 검사·빌드 통과.

현재 임의 단면은 명시적으로 닫힌 `IfcPolyline`에 한정한다. 곡선 세그먼트와 내부 구멍은 지원 범위 밖이다.

![작은 건물 지붕 위 오목한 다각형 단면 회전체](images/arbitrary-revolved-building-tester.jpg)
