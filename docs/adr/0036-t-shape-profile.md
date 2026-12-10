# ADR 0036 · T형 단면 압출

상태: 채택 · 2026-12-11

IFC4 `IfcTShapeProfileDef`의 Depth, FlangeWidth, WebThickness, FlangeThickness로 8점 오목 외곽선을 만든다. 플랜지 아래의 비어 있는 부분을 캡으로 덮지 않도록 기존 단순 다각형 귀 절단을 사용한다. 웨브 폭은 플랜지 폭보다 작고 플랜지 두께는 전체 깊이보다 작아야 한다. 양수인 반경·경사 매개변수는 구현하지 않았으므로 오류로 진단한다.

결정적 `t-column-building.ifc`는 기둥 1개와 기존 건물 8개 부재로 이루어져 있다. Reader/Writer 왕복, 9개 메시, 124개 삼각형, T형 단면적 0.1632m²와 잘못된 두께·반경 진단을 검사했다. `docs/images/t-column-building-tester.jpg`는 실제 테스터 화면이다.
