# IFC4 직선 배관 형상

`IfcSweptDiskSolid`의 3D `IfcPolyline`이 서로 다른 두 점으로 이루어지면, 반지름을 따라 32분할 원형 단면을 만들고 두 끝을 연결한다. `InnerRadius`가 있으면 내부 측벽과 양 끝의 고리형 캡도 생성한다. 면 방향과 모서리 연결을 검사하므로 닫힌 메시가 된다. 제품 배치와 프로젝트 길이 단위는 Scene 해석기가 적용한다.

두 점의 직선 경로는 원형 링으로 연결한다. 세 점 이상 경로는 [꺾인 배관 미리보기](ifc4-bent-pipe.md)의 공유 링 근사로 표시한다. 다른 곡선 타입과 `StartParam`/`EndParam` 절단은 진단으로 보고한다. 반지름과 경로 좌표는 유한해야 하며 `0 < InnerRadius < Radius`를 요구한다.

`npm run demo:swept-disk`는 기존 작은 건물 출입구 앞에 `IfcPipeSegment`를 둔 `fixtures/swept-disk-building.ifc`를 생성한다. 75 DATA 레코드, 9 메시, 총 352 삼각형 중 256개가 중공 배관이다. 삼각형으로 근사한 배관 체적을 계산하고 각 메시 모서리가 정확히 두 삼각형에 공유되는지 검증했다. Reader/Writer 텍스트 왕복 및 IFC4 값 검사 오류 0개, `npm test` 100/100 통과. 테스터에서 실제 배관과 건물 표시를 확인했다.

![IFC 테스터에서 작은 건물과 중공 배관 표시](images/swept-disk-building-tester.jpg)
