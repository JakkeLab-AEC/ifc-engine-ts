# ADR 0037 · L형 단면 압출

상태: 채택 · 2026-12-11

근거: [buildingSMART IFC4 IfcLShapeProfileDef 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcprofileresource/lexical/ifclshapeprofiledef.htm)

IFC4 `IfcLShapeProfileDef`의 Depth, Width, Thickness로 중심이 바운딩 박스 중앙인 6점 오목 외곽선을 만든다. 하단 다리와 좌측 다리를 양의 X·Y 방향에 놓고 귀 절단으로 캡을 만든다. 두께는 두 다리 길이보다 작아야 한다. Width는 스키마에서 선택 사항이지만 값이 없으면 정확한 형상을 결정할 수 없으므로 오류로 진단한다. 양수 반경·경사는 미지원 오류로 보고한다.

결정적 `l-column-building.ifc`는 기둥을 포함한 건물 샘플이다. Reader/Writer 왕복, 9개 메시, 116개 삼각형, L형 단면적 0.1536m²와 누락 폭·잘못된 두께·반경 진단을 검사했다. 실제 테스터 화면은 `docs/images/l-column-building-tester.jpg`다.
