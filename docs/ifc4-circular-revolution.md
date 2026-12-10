# IFC4 원형 단면 회전체 렌더링

`createIfcProfileRevolution`이 `IfcCircleProfileDef`를 24개 단면 구간으로 근사해 `IfcRevolvedAreaSolid`를 삼각화한다. 기존 직사각형 단면과 동일하게 축·프로필·솔리드 배치를 적용한다. 360° 회전에서는 32개 링을 연결해 닫힌 토러스 표면을 만들고, 부분 회전에서는 양쪽 단면을 캡으로 닫는다. 기존 `createIfcRectangleRevolution`은 직사각형 전용 호환 함수로 유지한다.

이후 [타원 단면 회전체](ifc4-elliptical-revolution.md)도 지원한다.

`npm run demo:circular-revolved`는 지붕 위에 원형 단면 토러스를 올린 72 DATA 레코드 건물을 생성한다. 테스터에서 9 메시·1,632 삼각형(토러스 1,536), 구조·IFC4 값·관계 오류 0개를 확인했다. 전체 토러스의 모든 모서리가 두 삼각형에 공유되고 체적이 양수다. 90° 부분 회전은 428 삼각형으로 양 끝을 닫는다. `npm test` 123/123, 테스터 타입 검사·빌드 통과.

![작은 건물 지붕 위 원형 단면 토러스](images/circular-revolved-building-tester.jpg)
