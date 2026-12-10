# IFC4 원형·직사각형 중공 단면 압출

`IfcCircleHollowProfileDef`는 외경 반지름과 벽 두께로, `IfcRectangleHollowProfileDef`는 X·Y 치수와 벽 두께로 속이 빈 단면을 정의한다. IFC4의 조건에 맞춰 원형은 두께가 반지름보다 작아야 하고, 직사각형은 두께가 각 치수의 절반보다 작아야 한다. [buildingSMART 원형 중공 단면](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcprofileresource/lexical/ifccirclehollowprofiledef.htm), [직사각형 중공 단면](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2/HTML/schema/ifcprofileresource/lexical/ifcrectanglehollowprofiledef.htm).

압출은 바깥 고리와 안쪽 고리를 같은 순서로 샘플링한다. 위·아래 고리 사이를 면으로 연결하고 내부 벽의 삼각형 방향을 바깥 벽과 반대로 만든다. 기울어진 압출 방향과 프로파일 2D 배치, 솔리드 3D 배치, 프로젝트 길이 단위를 기존 형상 경로에서 처리한다. 직사각형의 양수 안팎 모서리 반경은 현재 형상 왜곡 없이 오류로 보고한다.

`npm run demo:hollow-column`은 원형 튜브와 직사각형 중공 기둥을 작은 건물 앞에 배치한다. 79개 DATA 레코드, 10개 메시, 384개 삼각형이며 IFC4 값 검사 오류 0개다. 회귀 시험은 닫힌 메시의 부호 있는 체적을 두 단면의 단면적×높이와 비교해 구멍과 면 방향을 확인한다. [테스터 실측 화면](images/hollow-column-building-tester.jpg)에는 두 기둥 상단의 열린 단면이 보인다.
