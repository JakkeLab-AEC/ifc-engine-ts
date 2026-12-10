# ADR 0025 · 볼록 닫힌 폴리라인 단면 압출

상태: 채택 · 2026-12-11

후속 확장: [ADR 0028](0028-concave-polyline-profile.md)에서 오목한 단순 폴리라인을 추가했다. 아래 내용은 초기 볼록 단면 구현 당시의 결정이다.

`IfcArbitraryClosedProfileDef`의 `OuterCurve`가 2D `IfcPolyline`인 경우 `IfcExtrudedAreaSolid`를 메시로 해석한다. 공식 IFC4 정의에 따라 외곽선은 닫히고 교차하지 않아야 한다. 첫 점과 마지막 점의 좌표가 같은지 검사하고, 시계방향 입력은 반시계방향으로 정렬해 캡과 측면의 winding을 일치시킨다. 현재 단순 팬 삼각화는 볼록 다각형만 처리한다. 오목·퇴화·열린 외곽선은 명시적으로 거부한다.

5각형 기둥을 기존 건물에 넣은 fixture는 78 DATA 레코드·9 메시·112 삼각형이다. Reader/Writer 왕복과 지원 값 검사를 통과했다. 실제 테스터 사진은 `docs/images/polygon-column-building-tester.jpg`에 저장한다. 구멍, 곡선, 오목 단면은 후속 작업이다.

참고: [buildingSMART IFC4 ADD2 IfcArbitraryClosedProfileDef](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcprofileresource/lexical/ifcarbitraryclosedprofiledef.htm).
