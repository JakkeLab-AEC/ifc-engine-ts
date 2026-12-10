# ADR 0026 · 테스터의 IFC4 부분 값 진단

상태: 채택 · 2026-12-11

테스터 워커가 IFC4 Reader로 만든 Entity를 Scene 해석에 전달하기 전에 `validateStepEntityValues`로 검사한다. 기존 컴파일 스키마를 재사용하며 결과의 검사 속성 수·오류·미검사 수를 화면에 표시한다. 값 오류는 진단 탭과 JSON 보고서에 Entity ID·속성 경로를 포함해 기록한다. 형상 오류와 구분하여 사용자가 정상 렌더링된 부분과 문제 부재를 함께 볼 수 있게 한다.

잘못된 `IfcArbitraryClosedProfileDef.ProfileType` 열거값을 가진 합성 파일을 테스터에 열어 값 오류 1개, 형상 오류 1개, 정상 건물 8개 메시·96개 삼각형을 확인했다. `docs/images/value-diagnostic-tester.jpg`에 화면을 저장했다. 이 검사는 기본 STEP 속성 형식의 일부를 다루며 IFC4 WHERE/UNIQUE, 관계 제약 및 전체 인증 판정을 뜻하지 않는다.
