# IFC4 타원 단면 회전체 렌더링

`createIfcProfileRevolution`이 `IfcEllipseProfileDef`의 `SemiAxis1`·`SemiAxis2`를 반영해 타원 단면 회전체를 만든다. 단면을 24구간으로 근사하고 회전축 둘레의 32개 링을 공유한다. 직사각형·원형 단면과 동일한 축·배치·부분 회전 캡 검사를 거친다.

`npm run demo:elliptical-revolved`는 장반경 0.4m·단반경 0.2m인 지붕 토러스를 작은 건물에 추가한 72 DATA 레코드 IFC를 생성한다. 실제 테스터에서 9 메시·1,632 삼각형(토러스 1,536), 구조·IFC4 값·관계 오류 0개를 확인했다. 두 반경이 메시 좌표에 반영되고 체적이 양수이며, 90° 부분 회전은 428 삼각형으로 닫힌다. 잘못된 반경은 형상 진단으로 반환한다. `npm test` 124/124, 테스터 타입 검사·빌드 통과.

![작은 건물 지붕 위 타원 단면 토러스](images/elliptical-revolved-building-tester.jpg)
