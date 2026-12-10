# ADR 0003 · 개발 테스터와 IFC 엔진의 경계

상태: 채택 · 2026-12-10

DXF 엔진의 개발 테스터처럼 별도 Vite·React·Three.js 앱을 둔다. UI는 라이브러리 패키지에 포함하지 않는다. STEP 구조 검사는 의존성 없는 packages/step-inspect에서 제공하고, 브라우저 워커가 이를 호출한다.

현재 엔진에는 IFC Reader와 형상·배치 해석기가 없다. 그러므로 테스터의 표시를 표준 적합성 검증이나 전체 IFC 모델 뷰어로 부르지 않는다. IfcTriangulatedFaceSet 미리보기는 개발 앱 안에서 원시 좌표로만 처리하며, 단위·ObjectPlacement·MappedItem은 적용하지 않는다.

파일 크기와 레코드 수를 제한하여 개발 테스터의 응답성을 지킨다. 지원되지 않는 구문과 누락된 참조는 진단 항목으로 표시한다. 정식 Reader가 생기면 이 임시 검사 경로를 SDK API로 교체한다.
