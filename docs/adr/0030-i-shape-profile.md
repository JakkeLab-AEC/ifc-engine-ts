# ADR 0030 · 직선 모서리 I형강 단면 압출

상태: 채택 · 2026-12-11

`IfcIShapeProfileDef`의 폭·높이·웨브 두께·플랜지 두께로 12개 점의 단순 오목 외곽선을 만든다. 2D 프로파일 배치, 3D 압출 배치·방향과 프로젝트 SI 길이 단위를 기존 압출 경로에서 적용한다. 귀 절단으로 양쪽 캡을, 외곽선 변으로 측면을 만든다.

웨브가 전체 폭 이상이거나 플랜지 두께의 두 배가 전체 높이 이상이면 거부한다. 양수인 `FilletRadius`, `FlangeEdgeRadius`, `FlangeSlope`는 아직 근사하지 않고 미지원 진단으로 보낸다. 72개 DATA 레코드의 I형강 기둥 건물 fixture를 Reader/Writer 왕복하고, 단면적 0.2304㎡, 기둥 44개 삼각형, 전체 9개 메시·140개 삼각형을 확인했다. 실제 화면은 `docs/images/i-column-building-tester.jpg`다.
