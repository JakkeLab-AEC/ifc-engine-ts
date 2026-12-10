# ADR 0034 · IFC4 변환 기반 길이 단위

상태: 채택 · 2026-12-11

`resolveIfcLengthUnitScale`가 프로젝트의 `IfcUnitAssignment`에서 길이 단위 하나를 찾고 `IfcSIUnit` 또는 `IfcConversionBasedUnit`/WithOffset의 `IfcMeasureWithUnit` 변환 계수를 재귀적으로 미터 배율로 계산한다. 기준 단위는 길이 단위여야 하며 계수는 양수·유한이어야 한다. 변환 참조 순환과 0이 아닌 길이 오프셋은 오류로 보고한다. SI 접두사도 IFC4 전체 목록을 해석한다.

63개 DATA 레코드의 피트 단위 건물 fixture가 `IfcLengthMeasure(0.3048)`과 기준 미터 단위를 포함한다. Reader/Writer 왕복 후 8개 메시를 세계 미터 좌표로 해석하고 원래 8피트 점을 2.4384m로, -0.25피트 점을 -0.0762m로 변환하는 것을 확인했다. 테스터는 `0.3048 m/unit`과 8개 메시·96개 삼각형을 표시했다. 실제 화면은 `docs/images/feet-building-tester.jpg`다.
