# ADR 0043 · IFC4 사다리꼴 단면 압출

상태: 채택 · 2026-12-11

[buildingSMART IFC4 IfcTrapeziumProfileDef 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcprofileresource/lexical/ifctrapeziumprofiledef.htm)의 BottomXDim, TopXDim, YDim, TopXOffset을 읽는다. 아래 변은 X축 기준 `[-BottomXDim/2, BottomXDim/2]`, 윗변 시작점은 `-BottomXDim/2 + TopXOffset`이며 Y 범위는 `[-YDim/2, YDim/2]`다. TopXOffset은 음수도 허용하므로 양수 치수 검사와 분리한다.

결정적 `trapezium-column-building.ifc`는 72개 DATA 레코드와 사다리꼴 기둥을 포함한 9개 메시·108개 삼각형이다. 아래 변 0.8m, 윗변 0.4m, 높이 0.5m의 단면적은 0.3m²다. 오프셋 0.15m와 음수 오프셋, 누락 오프셋 오류, Reader/Writer 왕복을 검사했다. 실제 테스터 화면은 `docs/images/trapezium-column-building-tester.jpg`다.
