# IFC4 GlobalId 중복 진단

`validateStepEntityValues`가 IFC 객체의 `GlobalId`를 파일 전체에서 비교해 중복을 진단한다. `DUPLICATE_GLOBAL_ID`는 뒤에 나온 Entity ID와 먼저 사용한 Entity ID를 함께 반환한다. 타입·길이 검사와 별도로 수행하며 IFC4 UNIQUE 규칙 가운데 이 한 가지를 확인한다.

`npm run demo:duplicate-globalid`는 기존 작은 건물의 바닥 `#24`와 뒤쪽 벽 `#29`에 같은 GlobalId를 넣은 60 DATA 레코드 샘플을 생성한다. 테스터의 **GlobalId 중복** 샘플에서 건물 8 메시·96 삼각형이 유지되고 오류 1개가 표시됐다. `npm run scene:inspect -- fixtures/duplicate-globalid-building.ifc`도 오류를 출력하고 종료 코드 1을 반환한다. `npm test` 121/121, 테스터 타입 검사·빌드 통과.

![GlobalId 중복 오류와 건물 렌더링](images/duplicate-globalid-building-tester.jpg)
