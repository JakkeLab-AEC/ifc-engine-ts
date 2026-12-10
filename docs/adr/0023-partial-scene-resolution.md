# ADR 0023 · 혼합 IFC 형상의 부분 해석

상태: 채택 · 2026-12-11

정상 형상 하나와 미지원 형상 하나가 같은 IFC 파일에 있더라도 테스터는 정상 메시를 표시해야 한다. `resolveIfcProductMeshesReport`가 제품·Body item 단위로 예외를 포착해 `meshes`와 `issues`를 반환한다. 미지원 Body item과 잘못된 제품 배치·형상은 Entity ID가 포함된 진단으로 기록한다. 전역 SI 길이 단위를 해석하지 못하는 경우에는 모든 세계 좌표의 배율을 알 수 없으므로 전체 해석 오류로 처리한다.

기존 `resolveIfcProductMeshes`는 엄격 API로 남겨 잘못된 지원 형상에서 예외를 발생시킨다. 테스터는 부분 해석 결과를 표시하고, 형상 진단을 진단 탭과 JSON 보고서에 포함한다. 메시가 하나도 없을 때 원시 좌표 미리보기와 진단을 함께 보여준다. `scene:inspect`도 `meshIssues`를 반환한다. 테스터 실측 화면은 `docs/images/mixed-profile-tester.jpg`에 저장한다.
