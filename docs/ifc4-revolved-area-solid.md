# IFC4 회전체 직사각형 단면 렌더링

`createIfcRectangleRevolution`은 `IfcRevolvedAreaSolid`의 직사각형 AREA 프로필을 `IfcAxis1Placement`의 XY 평면 축 주위로 회전해 삼각 메시를 만든다. 단면의 2D 배치와 솔리드의 3D 배치를 적용한다. 완전한 360° 회전에서는 이음매 링을 공유하고, 부분 회전에는 시작·끝 단면 캡을 만든다. 프로필이 축을 가로지르거나 축·각도가 잘못되면 형상 진단으로 반환한다. 이후 [원형 단면 지원](ifc4-circular-revolution.md)도 추가했다.

`npm run demo:revolved`는 작은 건물 지붕 위에 회전한 직사각형 단면 링을 추가한 72 DATA 레코드 IFC를 생성한다. 실제 테스터에서 9 메시·352 삼각형(링 256), 구조 오류 0개, IFC4 값 오류 0개, 관계 오류 0개를 확인했다. 전체 링의 모든 메시 모서리가 두 삼각형에 공유되고 양의 체적을 가지며, 90° 부분 회전은 68 삼각형으로 양 끝이 닫힘을 테스트했다. `npm test` 122/122, 테스터 타입 검사·빌드 통과.

![작은 건물 지붕 위 회전체 링 렌더링](images/revolved-ring-building-tester.jpg)
