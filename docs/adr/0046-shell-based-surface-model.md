# ADR 0046 · IFC4 다중 셸 표면 모델

`IfcShellBasedSurfaceModel.SbsmBoundary`의 `IfcOpenShell` 또는 `IfcClosedShell` 참조를 따라 셸별 평면 면을 삼각화한다. `IfcFaceBasedSurfaceModel`과 같은 셸 검사·결합기를 사용한다. 열린 셸은 경계 모서리를 허용하고 닫힌 셸은 모든 모서리가 두 면에서 반대 방향으로 쓰였는지 검사한다. 각 셸의 정점 인덱스를 오프셋하여 한 제품 메시로 합친다.

결정적 `shell-surface-building.ifc`는 지붕의 위·아래 면을 서로 다른 열린 셸로 묶은 88 DATA 레코드 파일이다. Reader/Writer 왕복, IFC4 값 검사, 8 메시·88 삼각형, 지붕 8점·4 삼각형, 누락 셸 참조와 잘못 닫힌 셸을 시험했다. [실제 테스터 화면](../images/shell-surface-building-tester.jpg)에서 구조 오류 0개를 확인했다.

지원 면은 단일 평면 `IfcFaceOuterBound`·`IfcPolyLoop`다. 내부 구멍, 곡면, 외부 경계 형식은 후속 범위다.
