# IFC4 창 유리 투명도

`npm run demo:window-building`의 파란 `IfcWindow`에 `IfcSurfaceStyleShading.Transparency=0.55`를 적용했다. Scene 메시의 opacity는 0.45로 변환되고 테스터는 투명 재질로 표시한다. 유리 뒤쪽의 벽과 내부 색상이 창을 통해 보인다.

91 DATA 레코드 건물을 실제 테스터에서 10 메시·140 삼각형, 구조·IFC4 값·관계 오류 0개로 확인했다. `IfcSurfaceStyleShading #89`의 STEP 값 `0.55`와 메시 opacity 0.45를 확인했다. `npm test` 134/134, 기존 테스터 타입 검사·빌드 통과.

![창 유리 투명도 0.55와 건물 렌더링](images/window-glazing-tester.jpg)
