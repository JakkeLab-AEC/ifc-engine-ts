# IFC4 둥근 직사각형 단면 압출

`IfcRoundedRectangleProfileDef`는 `IfcRectangleProfileDef`의 X·Y 치수와 네 모서리에 공통 적용하는 양의 `RoundingRadius`를 정의한다. 반경은 두 치수의 절반 이하여야 한다. [buildingSMART IFC4 ADD2 정의](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcprofileresource/lexical/ifcroundedrectangleprofiledef.htm).

각 모서리의 90° 호를 8개 구간으로 나누고 직선 접선으로 연결해 2D 윤곽선을 만든다. 그 윤곽선을 기존 `IfcExtrudedAreaSolid` 경로로 압출하므로 프로파일 배치, 솔리드 배치, 압출 방향, 제품 배치, 프로젝트 길이 단위가 적용된다. 반경이 최대치와 같아서 접선 길이가 0이면 중복 꼭짓점을 제거한다.

`npm run demo:rounded-rectangle`은 작은 건물 앞에 둥근 직사각형 기둥을 추가한다. 72개 DATA 레코드, 9개 메시, 236개 삼각형이다. 회귀 시험은 고정 IFC4 왕복, 삼각형 수, 둥근 윤곽의 계산 면적, 부적합 반경을 확인한다. [테스터 확대 화면](images/rounded-rectangle-building-tester.jpg)에서 모서리 곡률과 검사 오류 0개를 확인했다.
