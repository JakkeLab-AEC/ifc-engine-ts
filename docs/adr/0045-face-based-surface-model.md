# ADR 0045 · IFC4 열린 면 모델

`IfcFaceBasedSurfaceModel.FbsmFaces`의 각 `IfcConnectedFaceSet`을 따라 `IfcOpenShell`과 `IfcClosedShell`의 평면 `IfcFace`를 해석한다. 이미 구현한 BRep의 `IfcFaceOuterBound`·`IfcPolyLoop` 삼각화와 면 방향 검사를 공유한다. 열린 셸은 경계 모서리를 허용하고, 닫힌 셸은 모든 모서리가 정확히 두 면에서 반대 방향으로 쓰이도록 검사한다. 한 모서리를 셋 이상 공유하는 비다양체 셸은 거부한다.

결정적 `face-surface-building.ifc`는 기존 작은 건물의 지붕을 두께 없는 단일 면으로 바꾼 87 DATA 레코드 파일이다. Reader/Writer 왕복, IFC4 값 검사, 8 메시·86 삼각형, 열린 지붕 4점·2 삼각형, 닫힌 셸 누락·내부 구멍 진단을 시험했다. 테스터에서 표시한 [실제 화면](../images/face-surface-building-tester.jpg)을 저장했다.

한 면에 내부 구멍이 있거나 비평면·곡면인 경우는 현재 진단한다. 지붕의 윗면만 있는 샘플이므로 아래쪽에서 보면 면의 뒷면 표시 여부는 렌더러 재질 설정에 따른다.
