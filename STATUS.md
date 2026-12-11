# 개발 상태

2026-12-10 · 작은 건물 렌더링 체크포인트

이전 ChatGPT 대화의 [개발 로그 001](https://chatgpt.com/space/page_b59ac3077784819183b9da968200dae7)과 [개발 계획서](https://chatgpt.com/space/page_7d46a293348c8191bdb6d9115dad190a)를 기준으로 진행했다. 이후 Downloads의 원본 ZIP과 Git bundle을 찾아 해시 및 이력을 확인하고 원본 Lexer·테스트·참조 스크립트를 비교했다. 상세 기록은 [checkpoint-001-review.md](docs/checkpoint-001-review.md)에 있다. 현재 main은 원본 체크포인트의 이력을 직접 잇지 않는 별도 루트 커밋이다.

## 완료

- 0.1.2 보안 패치 준비(2026-12-11): 개발용 Vite를 `8.4.2`로 올리고 통합 진입점·하위 8개 패키지 버전 및 내부 의존성을 `0.1.2`로 맞췄다. `npm run release:verify`의 198/198 테스트, 테스터 타입 검사·빌드, 생산 의존성 감사가 통과했다. 전체 `npm audit`도 취약점 0건이다. 9개 패키지 dry-run pack은 `dist`와 `package.json`만 포함한다.

- GitHub Packages 0.1.1 배포(2026-12-11): 통합 진입점과 하위 8개 패키지의 버전·내부 의존성을 `0.1.1`로 맞춰 게시했다. `npm run release:verify`에서 198/198 테스트, 테스터 타입 검사·빌드, 생산 의존성 감사(취약점 0건)가 통과했다. 9개 패키지 dry-run pack은 `dist`와 `package.json`만 포함하며, 게시 후 레지스트리에서 9개 모두 최신 버전 `0.1.1`을 확인했다. RWDesigner의 패키지 소비 검증은 통합 저장소에서 진행한다.

- 대형 흙막이 IFC 최적화 지원(2026-12-11): 원형 외곽과 H형강 내부 공극을 가진 `IfcArbitraryProfileDefWithVoids`를 해석하고, 공유된 `IfcRepresentationMap`의 압출 메시를 캐시한다. 테스터는 형상을 전체 파일에서 고르게 최대 1,200개 메시·350,000점·250,000삼각형까지 표시하고, 화면에 보이지 않는 부재를 포함한 모든 제품의 Pset/Qto를 인덱스로 읽는다. 실제 RWDI의 수정 출력 48,474,715바이트·78,204 레코드·1,914 제품·4,481 mapped item·1,183 공유 압출·148 기존 face set을 4,629 메시, 형상 오류 0건으로 해석했다. 같은 RWDI의 이전 출력 94,094,316바이트 대비 약 48.5% 감소했고, 경계 상자 차이는 1mm 이내였다. 현장 파일은 저장소에 넣지 않았다. `npm test` 198/198, `npm run typecheck:tester`, `npm run build:tester` 통과. 미리보기 예산을 초과한 메시는 화면에서 샘플링하며, 실제 외부 뷰어 재검증은 후속 작업이다.

- 대형 IFC 테스터 열기: 32 MiB 파일 거부와 50,000개 레코드 검사를 제거했다. 검사 결과를 Reader에 재사용하고, 테스터의 STEP 값 해석이 긴 좌표 목록을 처리하도록 허용했다. 사용자 제공 116.8 MiB IFC4 파일을 실제 테스터에서 열어 DATA 레코드 72,688개·참조 79,963개·구조/값 오류 0개와 세계 좌표 미리보기 40 메시·4,256 삼각형을 확인했다. 화면 미리보기는 별도 예산인 40 메시로 제한된다. 현장 파일과 화면 사진은 공개 저장소에 포함하지 않았다. npm test 197/197, typecheck, typecheck:tester, build:tester 통과.

- RWDesigner 최종 통합 검증: 통합 앱의 보강빔 UI 시험으로 객체 2개를 새로 glTF로 내보내고 IFC4로 변환했다. 테스터에서 2 메시·88 삼각형·35 DATA 레코드·구조/값 오류 0개를 확인했다. [최종 시험 기록](docs/rwdesigner-final-integration-2026-12-11.md)과 [실제 화면](docs/images/rwdesigner-final-integration.jpg).

- P1-07 설비 포트 흐름 방향: 네트워크 요약에 `FlowDirection`을 추가하고 테스터 카드에 `#86 SOURCE`, `#87 SINK`로 표시했다. [실제 화면](docs/images/system-port-flow.jpg). npm test 196/196, 테스터 타입 검사·빌드 통과.

- P1-07 설비 네트워크 요약: `readIfcSystemNetworks`가 서비스 공간·그룹 구성 배관·포트 소속·포트 간 연결을 결합한다. 112 DATA 레코드 fixture에서 급수 시스템 `#110`의 건물·층 `#13/#15`, 배관 `#88/#89`, 포트 `#86/#87`, 연결 `#92`를 실제 UI에서 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/system-network-building.jpg). npm test 196/196, 테스터 타입 검사·빌드 통과.

- P1-07 설비 서비스 공간: `readIfcSystemServices`가 `IfcRelServicesBuildings`의 설비 시스템과 서비스 건물·층을 읽는다. 한 시스템의 중복 관계를 진단한다. 111 DATA 레코드 fixture에서 급수 시스템 `#110`과 건물 `#13`, 지상층 `#15` 링크를 실제 UI에서 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/system-service-building.jpg). npm test 195/195, 테스터 타입 검사·빌드 통과.

- P1-07 작업 일정: `readIfcTaskSchedules`가 `IfcTaskTime`의 계획·실제 날짜, 기간, 완료 비율을 읽는다. 109 DATA 레코드 fixture에서 작업 `#103`의 계획 시작 2026-12-14 09:00, 종료 2026-12-16 09:00, 기간 `P2D`를 실제 UI에서 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/task-schedule-building.jpg). npm test 192/192, 테스터 타입 검사·빌드 통과.

- P1-07 작업 자원 할당: `readIfcResourceAssignments`가 `IfcRelAssignsToResource`의 자원·작업 연결을 읽는다. 자기 참조 진단을 추가했다. 108 DATA 레코드 fixture에서 설치 작업 `#103`과 인력 자원 `#107` 링크를 실제 UI에서 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/resource-assignment-building.jpg). npm test 190/190, 테스터 타입 검사·빌드 통과.

- P1-07 공정 선후행: `readIfcProcessSequences`가 작업 간 `IfcRelSequence`의 선행·후행·종류·지연 시간 참조를 읽는다. 순환을 닫는 관계를 진단한다. 106 DATA 레코드 fixture에서 설치 `#103` → 검사 `#105`의 `FINISH_START` 링크를 실제 UI에서 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/process-sequence-building.jpg). npm test 187/187, 테스터 타입 검사·빌드 통과.

- P1-07 공정 작업 할당: `readIfcProcessAssignments`가 `IfcRelAssignsToProcess`의 작업·부재 및 선택적 수량 참조를 읽는다. 자기 참조 진단을 추가했다. 104 DATA 레코드 fixture에서 설치 작업 `#103`과 두 기둥 `#73`, `#82` 링크를 실제 UI에서 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/process-assignment-building.jpg). npm test 184/184, 테스터 타입 검사·빌드 통과.

- P1-07 제어 객체 할당: `readIfcControlAssignments`가 `IfcRelAssignsToControl`의 제어 객체와 할당 객체 목록을 읽는다. 자기 참조 진단을 추가했다. 102 DATA 레코드 fixture에서 비용 항목 `#101`과 두 기둥 `#73`, `#82`의 링크를 실제 UI에서 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/control-assignment-building.jpg). npm test 181/181, 테스터 타입 검사·빌드 통과.

- P1-07 구조 하중 수치: `readIfcStructuralActivities`가 하중 Entity의 유한한 숫자 속성을 이름·값 목록으로 반환하고 테스터에 원본 IFC 단위로 표시한다. 접점 `#95`에서 `ForceZ=-12000`을 실제 UI로 확인했다. [수치 화면](docs/images/structural-load-values.jpg). npm test 178/178, 테스터 타입 검사 통과.

- P1-07 구조 활동·하중 연결: `readIfcStructuralActivities`가 접점/부재→활동→적용 하중 참조를 읽고 테스터에서 링크로 보여 준다. 중복 활동 할당 진단을 추가했다. 100 DATA 레코드 fixture에서 접점 `#95`에서 활동 `#99`, 하중 `#98`을 실제 UI로 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/structural-load-building.jpg). npm test 178/178, 테스터 타입 검사·빌드 통과.

- P1-07 구조 부재 접점: `readIfcStructuralConnections`가 일반·편심 구조 연결을 읽고 테스터에서 구조 부재와 접점을 양방향 링크로 보여 준다. 97 DATA 레코드 fixture에서 접점 `#95`에 연결된 부재 `#93`, `#94`를 실제 UI에서 확인했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/structural-connection-building.jpg). npm test 176/176, 테스터 타입 검사·빌드 통과.

- P1-07 설비 포트 연결: `readIfcPortConnections`가 `IfcRelConnectsPorts`와 `IfcRelConnectsPortToElement`의 포트·배관 및 실현 부재를 읽는다. 92 DATA 레코드 건물을 테스터에서 10 메시·232 삼각형·구조 오류 0건으로 표시했고, 포트 `#86`에서 상대 포트 `#87`과 소속 배관 `#88`로 이동하는 링크를 확인했다. [실제 화면](docs/images/port-connection-building.jpg). 자기 연결 진단을 추가했다. npm test 174/174, 테스터 타입 검사·빌드 통과.

- glTF 정적 morph target: primitive의 `POSITION` 변위에 메시 기본 가중치 또는 노드의 재정의 가중치를 적용한 뒤 세계 변환·IFC 기록을 수행한다. 가중치 수와 정점 수 불일치를 진단했다. 기본 가중치 0.5와 노드 재정의 1.0의 IFC 정점 좌표를 확인했다. npm test 171/171.

- glTF Y-up 좌표 변환: `extractGltfMeshes`와 CLI에 원본 위쪽 축 `Y`/`Z` 선택을 추가했다. `Y` 옵션은 오른손 좌표계를 보존하면서 `(x,y,z)`를 `(x,-z,y)`로 회전한다. 표준 미터 glTF는 `1 Y`, RWDesigner 기존 밀리미터 경로는 기본값으로 처리한다. 실제 CLI 출력과 IFC 메시 좌표를 확인했다. npm test 170/170.

- P1-07 경로형 부재 연결: `IfcRelConnectsPathElements`의 양쪽 연결 위치·우선순위를 읽고 테스터에 표시한다. 뒷벽 `#29`의 `ATEND / 50`에서 왼쪽 벽 `#34`의 `ATSTART / 40`으로 이동했다. 85 DATA 레코드·10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/path-connection-building.jpg). 범위 밖 우선순위를 진단한다. npm test 168/168, 테스터 타입 검사·빌드 통과.

- P1-07 실현 부재 관계: `IfcRelConnectsWithRealizingElements`의 실현 부재 목록과 연결 종류를 읽고 테스터에서 기준·연결·실현 부재를 각각 링크로 제공한다. 두 실현 부재와 `bolted` 연결 종류를 포함한 합성 관계를 검사했다. npm test 166/166, 테스터 타입 검사·빌드 통과.

- P1-07 부재 연결 관계 탐색: `readIfcElementConnections`가 `IfcRelConnectsElements` 및 경로·실현 부재 하위 관계의 두 부재를 읽는다. 84 DATA 레코드 건물에서 벽 `#29`에서 지붕 `#59`로 테스터 링크를 통해 이동했다. 10 메시·232 삼각형·구조 오류 0건, [실제 화면](docs/images/element-connection-building.jpg). 자기 연결 진단을 추가했다. npm test 166/166, 테스터 타입 검사·빌드 통과.

- P1-07 제품 할당 관계 탐색: `readIfcProductAssignments`가 `IfcRelAssignsToProduct`의 기준 제품·할당 객체를 중복을 보존하며 읽는다. 83 DATA 레코드 건물을 테스터에서 10 메시·232 삼각형·구조 오류 0건으로 표시하고 `#82`에서 `#73`으로 이동했다. [실제 화면](docs/images/product-assignment-building.jpg). 자기 참조 진단을 추가했다. npm test 163/163, 테스터 타입 검사·빌드 통과.

- glTF 닫힌 면 집합 판정: 좌표가 같은 중복 정점을 합쳐 모서리가 반대 방향으로 정확히 두 번 사용되는지 확인하고, 체적이 있는 경우만 `IfcTriangulatedFaceSet.Closed=.T.`로 기록한다. 사면체·열린 면·뒤집힌 면·중복 정점 경계를 검사했다. npm test 160/160.

- glTF sparse accessor: 기본 bufferView가 없는 0 초기화 정점과 기존 정점 배열의 일부 덮어쓰기를 지원한다. sparse 인덱스의 순서·범위, 버퍼 경계와 레이아웃을 검사한다. 희소 정점의 IFC 삼각 메시 변환 및 잘못된 인덱스 진단을 확인했다. npm test 159/159.

- P1-05 이동된 테이퍼 끝 단면: 일반 `createIfcTaperedProfileExtrusion`은 서로 다른 2D 프로파일 배치를 허용한다. 끝 원형 단면을 평면에서 이동한 경사 원뿔대를 생성해 상단 좌표와 닫힌 모서리를 검증했다. 기존 직사각형 전용 API는 종전의 단면 배치 제약을 유지한다. npm test 157/157.

- P1-05 사다리꼴·둥근 사각형 테이퍼 압출: 기존 단면 윤곽 생성기를 재사용해 `IfcTrapeziumProfileDef`와 `IfcRoundedRectangleProfileDef`의 위·아래 단면을 연결한다. 각각 닫힌 메시와 해석 체적 대비 1% 이내를 확인했다. npm test 156/156.

- P1-05 원형·타원형 테이퍼 압출: 같은 종류와 배치 축을 가진 두 `IfcCircleProfileDef` 또는 `IfcEllipseProfileDef`를 닫힌 메시로 연결한다. 분석 체적 대비 1% 이내, 모든 모서리의 두 면 공유를 확인했다. 원형 테이퍼 기둥을 추가한 82 DATA 레코드 건물을 테스터에서 10 메시·232 삼각형·구조 오류 0건으로 표시하고 [실제 화면](docs/images/round-tapered-column-building.jpg)을 저장했다. npm test 155/155, 테스터 타입 검사·빌드 통과.

- P1-05 직사각 테이퍼 압출: `IfcExtrudedAreaSolidTapered`의 축이 같은 두 `IfcRectangleProfileDef`를 닫힌 12개 삼각형으로 잇는다. 프러스텀 체적·공유 모서리와 미지원 단면 위치 진단을 검사했다. 73 DATA 레코드 건물을 테스터에서 9 메시·108 삼각형·진단 0건으로 표시하고 [실제 사진](docs/images/tapered-column-building.jpg)을 저장했다. npm test 153/153, 테스터 타입 검사·빌드 통과.

- P1-07 그룹 관계 탐색: `readIfcGroupConnections`가 `IfcRelAssignsToGroup`과 factor형 관계의 그룹·구성원·계수를 읽고 중복을 보존한다. 외피 벽·지붕·창 8개를 그룹 `#92`로 묶은 93 DATA 레코드 건물을 테스터에서 10 메시·140 삼각형·진단 0건으로 표시했다. 그룹에서 벽 `#29`로 이동했고 [실제 화면](docs/images/group-building-navigation.jpg)을 저장했다. 그룹 자기 참조 진단을 추가했다. npm test 150/150, 테스터 타입 검사·빌드 통과.

- glTF strip·fan 삼각화: `TRIANGLE_STRIP`과 `TRIANGLE_FAN` primitive를 방향이 일관된 IFC 삼각형으로 펼치고 연결용 퇴화 삼각형을 건너뛴다. 두 방식의 4점 메시와 STEP 결과를 검사했다. npm test 147/147.

- glTF 외부 BIN 입력: JSON glTF의 같은 폴더 상대 경로 버퍼를 읽는다. 퍼센트 인코딩 파일명을 처리하며 상위 폴더 이탈과 심볼릭 링크로 인한 이탈을 거부한다. 실제 CLI 실행으로 별도 `.bin`을 IFC로 변환하고 구조 오류 0건을 확인했다. npm test 146/146.

- GLB 입력 경로: glTF 2.0 바이너리 컨테이너의 JSON·BIN 청크를 읽고 같은 IFC 삼각 메시 변환기를 사용한다. 헤더 길이·청크 순서·경계·버퍼 길이를 검사하며 CLI에서 `.glb`를 자동 판별한다. 실제 CLI 실행으로 IFC 파일 생성과 구조 검사를 확인했다. npm test 145/145.

- RWDesigner glTF 재료색 전달: 삼각 메시별 `baseColorFactor`의 선형 RGB를 표시용 sRGB로 바꿔 IFC 표면 스타일로 기록하고 `BLEND` alpha는 투명도로 옮긴다. 기존 RWDesigner 보강빔 glTF로 만든 35 DATA 레코드 IFC를 테스터에서 빨간 2 메시·88 삼각형·진단 0건으로 확인했다. [실제 화면](docs/images/gltf-material-beams.jpg). npm test 142/142.

- 테스터 제품 선택 일치: 목록에서 `IfcWindow #84` 선택 시 창 메시가 강조되고, 렌더링된 문 클릭은 형상 ID 대신 `IfcDoor #73`을 선택한다. 카메라 드래그 후 선택은 유지된다. [실제 화면](docs/images/viewport-product-selection.jpg). 테스터 타입 검사·빌드 통과.

- P1-07 타입 할당 탐색: `readIfcTypeConnections`가 `IfcRelDefinesByType`의 타입·할당 부재를 읽고 중복 관계를 보존한다. 테스터에서 부재 `#24`의 타입 객체 `#73`과 상속 Pset을 확인하고 타입 객체로 이동했다. [실제 화면](docs/images/type-connection-building.jpg)은 74 DATA 레코드·8 메시·96 삼각형·구조 오류 0건이다. npm test 140/140, 테스터 타입 검사·빌드 통과.

- P1-07 테스터 역참조 탐색: 선택 레코드를 참조하는 다른 레코드를 타입과 함께 표시하고 클릭 이동한다. `IfcWindow #84`의 공간 포함 관계 `#60`과 채움 관계 `#87`을 실제 테스터에서 확인하고 `#87`로 이동했다. [실제 화면](docs/images/incoming-references-window.jpg). 테스터 타입 검사·빌드 통과.

- P1-07 공간·분해 계층 탐색: `readIfcSpatialConnections`가 집합·중첩·공간 포함 관계의 부모·자식·관계 ID를 읽는다. 테스터에서 창 `#84`의 층 `#15` 링크를 누르면 층의 상위 건물 `#13`과 포함 부재를 표시한다. [실제 화면](docs/images/spatial-navigation-window.jpg)은 91 DATA 레코드 건물 10 메시·140 삼각형, 구조 오류 0건이다. npm test 138/138, 테스터 타입 검사·빌드 통과.

- P1-07 개구부 관계 탐색: `readIfcOpeningConnections`가 문·창의 절삭·채움 관계를 읽고 결함 파일의 중복 관계도 보존한다. 테스터에서 `IfcWindow #84`를 선택해 개구부 `#85`·벽 `#39` 링크와 실제 이동을 확인하고 사진을 저장했다. 91 DATA 레코드 건물 10 메시·140 삼각형, 진단 0건, npm test 136/136, 테스터 타입 검사·빌드 통과.

- P1-06 창 유리 투명도: 창 표면 스타일의 `Transparency=0.55`를 opacity 0.45로 표시한다. 91 DATA 레코드 건물을 테스터에서 10 메시·140 삼각형, 진단 0건으로 확인하고 스타일 레코드가 보이는 사진을 저장했다. npm test 134/134, 테스터 타입 검사·빌드 통과.

- P1-06 창문 건물: 오른쪽 `IfcWall`에 창 자리를 비우고 `IfcWindow`·`IfcOpeningElement` 및 절삭·채움 관계를 추가했다. 벽은 내부 겹침 면이 없는 닫힌 메시다. 91 DATA 레코드 건물을 테스터에서 10 메시·140 삼각형, 진단 0건으로 표시하고 사진을 갱신했다. 모서리 공유·체적 3.12㎥·관계 참조를 검사했다. npm test 134/134, 테스터 타입 검사·빌드 통과.

- P1-06 문 개구부 관계 건물: 앞벽 세 부분을 `IfcElementAssembly`에 묶고 `IfcRelVoidsElement`·`IfcRelFillsElement`로 문 개구부와 문을 연결했다. 79 DATA 레코드 건물을 테스터에서 9 메시·108 삼각형, 진단 0건으로 표시하고 관계 레코드 사진을 저장했다. npm test 132/132, 테스터 타입 검사·빌드 통과.

- P1-06 의미형 작은 건물: 바닥·지붕은 `IfcSlab`, 여섯 벽은 `IfcWall`, 금색 문은 `IfcDoor`로 작성하고 모두 층에 포함했다. 74 DATA 레코드 건물을 테스터에서 9 메시·108 삼각형, 진단 0건으로 표시하고 사진을 저장했다. Reader/Writer 왕복과 제품 종류·문 치수·색상을 검사했다. npm test 131/131, 테스터 타입 검사·빌드 통과.

- P1-05 인덱스 호 단면: `IfcArcIndex`의 세 점으로 원호 중심·방향을 계산하고 선분과 연결한다. 80 DATA 레코드 건물을 테스터에서 9 메시·992 삼각형, 진단 0건으로 표시하고 사진을 저장했다. 전체·부분 회전 체적, 끝면 캡, 퇴화한 호 진단을 검사했다. npm test 130/130, 테스터 타입 검사·빌드 통과.

- P1-05 인덱스 선분 단면: `IfcIndexedPolyCurve.Segments`의 연속된 `IfcLineIndex`를 닫힌 단면으로 읽는다. 80 DATA 레코드 건물을 테스터에서 9 메시·480 삼각형, 진단 0건으로 표시하고 사진을 저장했다. 끊긴 구간·호 세그먼트 진단과 부분 회전 캡을 검사했다. npm test 129/129, 테스터 타입 검사·빌드 통과.

- P1-05 인덱스 점열 단면: `IfcIndexedPolyCurve` + `IfcCartesianPointList2D`의 닫힌 직선 점열을 압출·회전체 단면으로 해석한다. 80 DATA 레코드 건물을 테스터에서 9 메시·480 삼각형, 진단 0건으로 표시하고 사진을 저장했다. 기둥 압출과 회전체, 미지원 `Segments` 진단을 검사했다. npm test 128/128, 테스터 타입 검사·빌드 통과.

- P1-07 개구부 관계 진단: `IfcRelVoidsElement`의 개구부 중복과 `IfcRelFillsElement`의 채움 부재 중복을 검사한다. 95 DATA 레코드 결함 샘플을 테스터에서 8 메시·96 삼각형과 진단 2건으로 확인하고 사진을 저장했다. 구조·값 오류 0개, npm test 127/127, 테스터 타입 검사·빌드 통과.

- P1-05 임의 다각형 회전체: `IfcArbitraryClosedProfileDef`의 닫힌 `IfcPolyline`을 전체·부분 회전한다. 오목한 단면의 캡을 삼각화한다. 79 DATA 레코드 건물을 테스터에서 9 메시·480 삼각형, 구조·값·관계 오류 0개로 표시하고 사진을 저장했다. 양의 체적·닫힌 모서리·열린 선 진단을 검사했다. npm test 125/125, 테스터 타입 검사·빌드 통과.

- P1-05 타원 회전체: `IfcEllipseProfileDef`의 장·단반경을 회전체 삼각화에 적용한다. 72 DATA 레코드 건물 지붕 위 타원 단면 토러스를 테스터에서 9 메시·1,632 삼각형, 구조·값·관계 오류 0개로 표시하고 사진을 저장했다. 두 반경·양의 체적·부분 회전 캡·잘못된 반경 진단을 검사했다. npm test 124/124, 테스터 타입 검사·빌드 통과.

- P1-05 원형 회전체: `createIfcProfileRevolution`이 원형 AREA 단면의 토러스와 부분 회전 캡을 만든다. 72 DATA 레코드 건물 지붕 위 토러스를 테스터에서 9 메시·1,632 삼각형, 구조·값·관계 오류 0개로 표시하고 사진을 저장했다. 전체 메시 모서리 공유·양의 체적을 검사했다. npm test 123/123, 테스터 타입 검사·빌드 통과.

- P1-05 회전체 형상: `IfcRevolvedAreaSolid`의 직사각형 AREA 단면을 XY 평면 축 주위로 삼각화한다. 전체 회전은 공유 링으로 닫고 부분 회전은 캡을 만든다. 72 DATA 레코드 건물 지붕 위 링을 테스터에서 9 메시·352 삼각형, 구조·값·관계 오류 0개로 표시하고 사진을 저장했다. npm test 122/122, 테스터 타입 검사·빌드 통과.

- P1-07 GlobalId 중복 진단: `validateStepEntityValues`가 IFC 객체 ID의 파일 전체 중복을 찾아 처음 사용한 Entity를 알려준다. 바닥·벽 ID를 겹치게 만든 60 DATA 레코드 건물에서 테스터 8 메시·96 삼각형과 오류 1건을 함께 확인하고 사진을 저장했다. CLI는 종료 코드 1, npm test 121/121 및 테스터 타입 검사·빌드 통과.

- P1-07 IFC 관계 진단: `validateIfcRelationships`가 공간 분해·중첩 관계의 순환·중복 부모, 공간 포함 중복, 타입 할당 중복을 찾는다. 의도적으로 오류 3개를 넣은 93 DATA 레코드 건물을 테스터에서 8 메시·96 삼각형과 함께 표시하고 사진 2장을 저장했다. JSON 보고서에도 관계 오류가 들어간다. npm test 120/120, 테스터 타입 검사·빌드 통과.

- P1-06 단면 재료 Writer: `createMaterialProfileSetEntities`가 기존 단면 ID에 재료·`IfcMaterialProfile`·집합·Usage·할당 관계를 연속 ID로 작성한다. 90 DATA 레코드 건물 fixture의 SHA-256을 유지하고 기둥 `#34`의 강재 단면을 Reader와 왕복했다. 테스터 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 저장, npm test 118/118 통과.

- P1-06 구성 재료 Writer: `createMaterialConstituentSetEntities`가 재료·이름 붙은 구성 요소·분율·집합·할당 관계를 연속 ID로 작성한다. 기존 96 DATA 레코드 건물 fixture를 재생성해 SHA-256을 유지했고 프레임 30%·유리 70%를 Reader와 왕복했다. 테스터 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 저장, npm test 117/117 통과.

- P1-06 재료 목록 Writer: `createMaterialListEntities`로 순서 있는 재료·`IfcMaterialList`·할당 관계를 연속 ID로 작성한다. 기존 64 DATA 레코드 건물 fixture를 Writer로 재생성해 원래 SHA-256을 유지했고 콘크리트·강재 순서를 Reader와 왕복했다. 테스터 8 메시·96 삼각형, IFC4 값 오류 0개, 새 사진, npm test 116/116 통과.

- P1-06 다층 벽 재료 Writer: `createMaterialLayerSetEntities`가 재료·층·`IfcMaterialLayerSet`·Usage·할당 관계를 연속 ID로 작성한다. 벽돌 0.12와 단열재 0.08의 순서·두께를 Reader와 왕복했다. 67 DATA 레코드 건물의 뒤쪽 벽 `#29`를 테스터에서 선택해 8 메시·96 삼각형, IFC4 값 오류 0개, 실제 사진, npm test 115/115를 확인했다.

- P1-06 단일 재료 Writer: `createMaterialEntities`가 `IfcMaterial`과 제품·타입 `IfcRelAssociatesMaterial`을 연속 ID로 작성한다. 이름·분류·설명과 대상·GlobalId를 검사한다. 62 DATA 레코드 건물의 `Concrete C30`을 Reader와 왕복하고 테스터에서 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 저장, npm test 114/114를 확인했다.

- P1-06 문서 관계 Writer: `createDocumentEntities`로 `IfcDocumentInformation`·`IfcDocumentReference`·`IfcRelAssociatesDocument`를 연속 ID로 만든다. 식별자·이름·개정·상태·위치를 작성하고 대상·GlobalId를 검사한다. 63 DATA 레코드 건물에서 `SPEC-001`, 개정 B, FINAL을 Reader와 왕복했다. 테스터 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 저장, npm test 113/113 통과.

- P1-06 분류 관계 Writer: `createClassificationEntities`로 `IfcClassification`·상위→하위 `IfcClassificationReference`·`IfcRelAssociatesClassification`을 연속 ID로 만든다. 중복 코드·대상·잘못된 GlobalId를 거부한다. 64 DATA 레코드 건물에서 `A / A-01`을 Reader와 왕복하고 테스터에서 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 저장, npm test 112/112를 확인했다.

- P1-06 중첩 수량 Writer: `createElementQuantityEntities`에 재귀적 `complex` 수량 명세를 추가했다. `Discrimination`, 선택적 `Quality`·`Usage`와 하위 참조를 연속 ID로 작성하고 빈 그룹·중복 이름·잘못된 수치를 거부한다. 67 DATA 레코드 건물에서 Reader 왕복, 테스터 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 2장, npm test 111/111을 확인했다.

- P1-06 중첩 수량 Reader: `IfcPhysicalComplexQuantity`의 하위 수량, `Discrimination`·`Quality`·`Usage`를 재귀적으로 보존하고 순환 참조를 진단한다. 67 DATA 레코드 건물에서 `Assembly → PanelGeometry → PanelLength/PanelArea`와 `PanelCount`를 테스터에 표시했다. 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 2장 저장, npm test 110/110 통과.

- P1-06 중첩 속성 Writer: `createPropertySetEntities`가 재귀적 `complex` 명세를 연속 ID의 `IfcComplexProperty`와 Pset으로 작성한다. 빈 그룹·공백 UsageName·같은 그룹 내 중복 이름을 거부한다. 67 DATA 레코드 건물의 2단계 속성을 Reader와 왕복했고 테스터에서 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 2장을 확인했다. npm test 109/109 통과.

- P1-06 중첩 속성 Reader: `IfcComplexProperty`의 하위 속성을 재귀적으로 읽고 `children`·`UsageName`을 보존한다. 순환 참조는 진단하고 나머지 속성은 유지한다. 67 DATA 레코드 건물에서 2단계 `Specification → Identity → Manufacturer/Model`과 `DesignLoad`를 테스터에 표시했다. 8 메시·96 삼각형, IFC4 값 오류 0개, 사진 2장 저장, npm test 108/108 통과.

- P1-06 참조 속성 Writer: `createPropertySetEntities`에 참조 대상 Entity ID와 선택적 `UsageName`을 받는 명세를 추가했다. 69 DATA 레코드 건물에서 재료·분류·문서 참조 3개를 작성해 Reader와 왕복했고, 테스터에서 8 메시·96 삼각형·IFC4 값 오류 0개를 확인했다. `docs/images/reference-property-writer-building-tester.jpg` 저장, npm test 107/107 통과.

- P1-06 참조 속성 Reader: `IfcPropertyReferenceValue`가 가리키는 IFC Entity의 ID·타입·이름과 `UsageName`을 Pset 및 테스터·JSON에 표시한다. 77 DATA 레코드 건물의 재료·분류·문서 참조 3개, 8 메시·96 삼각형, IFC4 값 오류 0개를 확인했다. `docs/images/reference-property-building-tester.jpg` 저장, Reader/Writer 왕복, npm test 106/106 통과.

- P1-05 다각형 면 구멍: `IfcIndexedPolygonalFaceWithVoids`의 내부 루프를 평면 삼각화한다. 61 DATA 레코드 건물 지붕의 4m² 개구부, 지붕 8 삼각형·전체 8 메시/92 삼각형을 테스터에서 확인해 `docs/images/roof-hole-building-tester.jpg`로 저장했다. IFC4 값 오류 0개, Reader/Writer 왕복, npm test 105/105 통과.

- P1-05 꺾인 배관: `IfcSweptDiskSolid`의 3D polyline을 공유 링으로 이어 중공 경로를 근사 표시한다. 90도 굴곡을 가진 76 DATA 레코드 건물의 배관 384 삼각형·전체 9 메시/480 삼각형을 테스터에서 확인해 `docs/images/bent-pipe-building-tester.jpg`로 저장했다. IFC4 값 오류 0개, Reader/Writer 왕복, 모서리 공유 검사, npm test 103/103 통과.

- P1-06 문서 관계 Reader: `IfcRelAssociatesDocument`의 직접·타입 문서 정보와 문서 참조를 읽고 식별자·이름·개정·상태·위치를 테스터와 JSON 보고서에 표시한다. 67 DATA 레코드 건물의 `SPEC-001`, `QA-002`, 8 메시·96 삼각형, IFC4 값 오류 0개를 확인했다. `docs/images/document-building-tester.jpg` 저장, Reader/Writer 왕복, npm test 102/102 통과.

- P1-06 분류 Reader: `IfcRelAssociatesClassification`의 직접·타입 할당과 `IfcClassificationReference` 상위 코드를 추적한다. 68 DATA 레코드 건물 바닥에서 직접 `A / A-01`·타입 `B-02`를 테스터와 JSON 보고서에 표시하고 `docs/images/classification-building-tester.jpg`로 저장했다. IFC4 값 오류 0개, Reader/Writer 왕복, npm test 101/101 통과.

- P1-05 직선 배관: `IfcSweptDiskSolid`의 두 점 3D polyline과 선택적 `InnerRadius`를 닫힌 32분할 메시로 변환한다. 75 DATA 레코드 건물의 배관 256 삼각형·전체 9 메시/352 삼각형을 테스터에서 확인해 `docs/images/swept-disk-building-tester.jpg`로 저장했다. IFC4 값 오류 0개, Reader/Writer 왕복, 닫힌 모서리·체적 검증, npm test 100/100 통과.

- P1-05 다각형 면색: `IfcPolygonalFaceSet`의 다각형 면 색 인덱스를 삼각화된 각 조각에 복제한다. 6개 사각형 면·12개 지붕 삼각형 fixture의 68 DATA 레코드, 8 메시·96 삼각형을 테스터에서 확인했다. 색상 연속 화면 `docs/images/polygon-colour-building-tester.jpg` 저장, IFC4 값 오류 0개, npm test 99/99 및 테스터 타입 검사·빌드 통과.

- P1-05 면별 색상: `IfcIndexedColourMap`과 `IfcColourRgbList`를 삼각형별 RGB·불투명도로 해석한다. 테스터는 정점을 면마다 분리해 지붕의 파랑·빨강·노랑을 표시한다. 62 DATA 레코드·8 메시·96 삼각형 fixture의 IFC4 값 오류 0개와 실제 색상 화면을 확인해 `docs/images/indexed-colour-building-tester.jpg`로 저장했다. npm test 98/98 및 테스터 타입 검사·빌드 통과.

- P1-06 재료 목록 Reader: `IfcMaterialList` 직접·타입 할당의 재료 순서·ID·이름을 반환하고 부적합 항목만 진단한다. 64 DATA 레코드 fixture에서 바닥의 Concrete·Steel을 테스터에 표시하고 `docs/images/material-list-building-tester.jpg`로 저장했다. 8 메시·96 삼각형, IFC4 값 오류 0개, npm test 97/97 및 테스터 타입 검사·빌드 통과.

- P1-05 임의 중공 프로필: `IfcArbitraryProfileDefWithVoids`의 닫힌 polyline 외곽과 복수 내부 곡선을 압출한다. 구멍 윤곽을 검증하고 캡·내벽을 삼각화했다. 86 DATA 레코드 fixture의 두 구멍 기둥 체적 11.7 m³, 9 메시·140 삼각형, IFC4 값 오류 0개를 확인하고 `docs/images/void-profile-building-tester.jpg`를 저장했다. npm test 96/96 및 테스터 타입 검사·빌드 통과.

- P1-06 표 속성: `IfcPropertyTableValue` Writer/Reader에 동일 길이의 정의·결과 열, 같은 열의 IFC 타입 일치, 정의값 중복 검사를 추가했다. 표현식·단위 참조·보간 enum을 보존하며 테스터에서 `LoadCurve`의 세 값 쌍을 표시한다. 63 DATA 레코드·8 메시·96 삼각형 fixture의 IFC4 값 오류 0개, `docs/images/table-property-building-tester.jpg` 저장, npm test 95/95 및 테스터 타입 검사·빌드 통과.

- P1-06 범위 속성: `IfcPropertyBoundedValue` Writer/Reader를 구현했다. 같은 IFC 값 타입과 숫자 경계·기준값 검사를 적용하고 저장 단위의 상한·하한·기준값을 테스터에 표시한다. `bounded-property-building.ifc`의 64 DATA 레코드·8 메시·96 삼각형, IFC4 값 오류 0개를 확인하고 `docs/images/bounded-property-building-tester.jpg`를 저장했다. npm test 94/94 및 테스터 타입 검사·빌드 통과.

- P1-06 Qto 개수·중량·시간: `IfcQuantityCount`, `IfcQuantityWeight`, `IfcQuantityTime`의 Writer/Reader를 추가했다. Writer는 0 이상 유한한 수를 요구하고 Reader는 저장 단위를 유지한다. `quantity-mix-building.ifc`의 73 DATA 레코드와 바닥의 수량 6개를 왕복 확인했다. 테스터에서 8 메시·96 삼각형과 `PanelCount=4`, `Mass=1250`, `InstallTime=7.5`, IFC4 값 오류 0개를 확인해 `docs/images/quantity-mix-building-tester.jpg`를 저장했다. npm test 93/93 및 테스터 타입 검사·빌드 통과.

- P1-06 목록·열거형 속성 Writer: 기존 Pset 생성기에 동일 타입 값 목록과 허용 값·선택 값을 가진 열거형 명세를 추가했다. 보조 `IfcPropertyEnumeration`을 포함해 연속 ID를 만들고 잘못된 선택·혼합 타입·중복 허용 값을 거부한다. `property-values-building.ifc`를 Writer로 재생성해 Reader 왕복 8개 항목·IFC4 값 검사 오류 0개를 확인하고 `docs/images/property-values-writer-tester.jpg`를 저장했다. npm test 92/92 및 테스터 타입 검사·빌드 통과.

- P1-06 목록·열거형 속성 Reader: `IfcPropertyListValue`와 `IfcPropertyEnumeratedValue`의 typed value 목록, 단위·열거 참조를 읽고 허용 목록을 검사한다. 잘못된 항목은 진단하며 다른 속성은 유지한다. 73 DATA 레코드·8 메시·96 삼각형 건물 fixture의 바닥 `FireCompartments=A, B`와 `DesignStatus=Approved`를 테스터에서 확인해 `docs/images/property-values-building-tester.jpg`를 저장했다. IFC4 값 검사 오류 0개, npm test 91/91 및 테스터 타입 검사·빌드 통과.

- P3-01 2D 매핑 행렬: `IfcAxis2Placement2D`와 `IfcCartesianTransformationOperator2D`/`2DnonUniform`의 대상×원점 역행렬을 구현했다. XY 평면의 이동·회전·비균일 배율, 보조 축 추론과 차원·직교 조건을 시험했다. Z 값은 유지한다. `npm test` 90/90 통과. 2D 곡선 렌더링은 별도 범위다.

- P1-05 둥근 직사각형 단면: `IfcRoundedRectangleProfileDef`의 네 모서리 호를 각각 8개 구간으로 근사해 압출한다. 경계 반경의 중복 정점을 제거하고 잘못된 반경은 진단한다. 72 DATA 레코드·9 메시·236 삼각형 fixture를 테스터에서 확대 확인해 `docs/images/rounded-rectangle-building-tester.jpg`로 저장했다. IFC4 값 검사 오류 0개, npm test 89/89 및 테스터 타입 검사·빌드 통과.

- P1-05 원형·직사각형 중공 단면: `IfcCircleHollowProfileDef`와 모서리 반경 0의 `IfcRectangleHollowProfileDef`를 내부·외부 벽과 고리형 캡으로 압출한다. 닫힌 메시의 체적과 면 방향, 부적합 두께와 미지원 라운딩을 검증했다. 79 DATA 레코드·10 메시·384 삼각형 fixture를 테스터에서 확대해 양쪽 내부 구멍과 검사 오류 0개를 확인했다. `docs/images/hollow-column-building-tester.jpg` 저장, npm test 88/88 및 테스터 타입 검사·빌드 통과.

- P1-05 IFC4 `Box` 표현 대체 표시: `IfcBoundingBox`의 양의 치수·3D Corner를 삼각화하고 제품 배치·길이 단위를 적용한다. `Body`가 있는 제품에서는 Box를 중복 표시하지 않는다. 66 DATA 레코드·8 메시·96 삼각형 fixture를 테스터에서 열어 구조·값 검사 오류 0개를 확인하고 `docs/images/box-building-tester.jpg`를 저장했다. npm test 87/87, 테스터 타입 검사·빌드 통과.

- F 드라이브의 독립 저장소에 npm workspace, TypeScript strict, lockfile, CI를 구성했다.
- IFC4 ADD2 TC1 EXPRESS 원본을 buildingSMART GitHub의 고정 커밋에서 확보하고 SHA-256을 검증했다. 원본은 Git에서 제외했다.
- EXPRESS Lexer와 ENTITY/TYPE 선언 AST Parser를 구현했다.
- 공식 스키마에서 ENTITY 776개, TYPE 397개(ENUMERATION 207, SELECT 60, 정의형 130)를 분석했다.
- 타입 빌드 성공, reference 재다운로드 후 해시 검증 성공.
- 원본 체크포인트의 복합 연산자 및 잘못된 문자 입력 시험을 추가하고, 참조 다운로드에 크기 제한과 원자적 파일 교체를 적용했다. 최신 npm test 6/6 통과.
- ENTITY의 DERIVE/INVERSE/UNIQUE/WHERE와 TYPE의 WHERE 절을 구조화했다. 공식 IFC4에서 파생속성 62개, 역속성 153개, UNIQUE 4개, WHERE 677개를 추출했다.
- DXF 테스터의 개발 앱 구조를 참고해 별도 Vite·React·Three.js IFC 테스터를 추가했다. STEP 구조 검사, 파일 드롭·샘플·레코드 검색·헤더/진단·JSON 저장·원시 삼각 메시 미리보기를 제공한다.
- npm run typecheck:tester와 npm run build:tester 성공. 브라우저에서 샘플 IFC 2개 레코드와 6개 삼각형, 레코드 선택, 헤더 보기, JSON 다운로드를 확인했다.
- P1-02 초기 구현: EXPRESS 선언에서 Entity별 상속된 STEP 속성 슬롯과 optional·파생 재선언을 생성한다. 공식 IFC4 776 Entity·397 Type으로 814,928바이트의 결정적 JSON을 만들고 SHA-256 `4b0d746343369a2968835ad7f1636c7f25f30b6c07a52eb9edcf082f3e394062`을 확인했다.
- npm test 14/14 통과, npm run build, npm run typecheck:tester, npm run build:tester 성공.
- P1-03 첫 단위: 순수 TypeScript STEP 기본 값 codec을 추가했다. ASCII·Unicode X2/X4 문자열, 숫자, 참조, 열거, 집합, 타입 지정 값을 왕복 처리한다. npm test 17/17 통과.
- P1-03 두 번째 단위: 생성 스키마 슬롯을 사용하는 IFC4 단순 Entity STEP Writer를 추가했다. ID·필수 속성·참조를 검사하고 결정적 HEADER·DATA를 출력한다. Writer 출력 IFC를 구조 검사기에 재입력하고 테스터에서 직접 열어 2개 레코드와 6개 삼각형을 확인했다. npm test 20/20 통과.
- P1-04 초기 구현: 단순 Entity STEP Reader가 생성 스키마 슬롯을 이용해 위치별 값을 속성 이름에 매핑한다. Writer 출력의 텍스트 왕복과 기존 합성 IFC fixture를 확인했다. 미지원 Entity는 별도 목록에 남긴다. npm test 24/24 통과.
- 미지원 단순 Entity의 불투명 레코드를 Writer 옵션으로 재출력한다. 원문 구조, ID 충돌, 참조 누락을 검사한다. npm test 26/26 통과.
- 구조 검사기에 원문 레코드 구간을 선택적으로 보관하는 옵션을 추가했다. Reader와 Writer가 미지원 Entity의 레코드 내부 주석까지 보존한다. npm test 28/28, 라이브러리·테스터 타입 검사, 테스터 빌드 통과.
- 25개 레코드로 프로젝트·SI 단위·대지·건물·층·공간 관계·삼각 메시 부재를 연결한 결정적 IFC4 예제를 추가했다. SHA-256, 관계 참조, Reader/Writer 왕복을 테스트한다. 테스터에서 IFC4, 레코드 25개, 참조 32개, 오류 0개, 삼각형 6개 표시를 확인했다. npm test 29/29 통과.
- 같은 예제를 Git 추적 fixture로 고정하고 테스터에 **프로젝트 샘플** 버튼을 추가했다. 기존 두 레코드 예제는 **메시 샘플**로 계속 제공한다.
- Writer가 직접 Entity 타입으로 선언된 단일·집합 참조의 대상 상속 타입을 검사한다. 다른 EXPRESS 타입·제약 검사는 후속 범위다. npm test 30/30 통과.
- 바닥·벽·문 개구부·지붕을 8개 닫힌 삼각 메시로 나타내는 작은 IFC4 건물 fixture를 추가했다. 60개 레코드, 81개 참조, 96개 삼각형, 구조 오류 0개를 테스터에서 확인했다. npm test 31/31, 테스터 타입 검사·빌드 통과.
- GitHub Packages용 `@jakkelab-aec/ifc-engine-ts` 통합 진입점과 6개 하위 패키지의 `0.1.0` 배포 구성을 마련했다. 패키지에는 빌드 출력과 manifest만 포함하며 공식 IFC 스키마는 포함하지 않는다. npm test 32/32, 테스터 타입 검사·빌드, 생산 의존성 감사(취약점 0개), 7개 패키지 dry-run pack을 확인했다. 게시 결과는 마지막 통합 테스트 후 별도 기록한다.
- RWDesigner glTF JSON 내보내기 형식에 대응하는 정적 메시 IFC 변환 CLI를 추가했다. 내장 버퍼·삼각형·노드 변환과 밀리미터→미터 배율을 합성 fixture로 검증했다. npm test 34/34 통과. 실제 RWDesigner 객체 내보내기 검증은 최종 통합 단계에서 진행한다.
- 7개 `0.1.0` tarball을 생성하고 저장소 밖 임시 소비자 폴더에 오프라인 설치했다. 통합 패키지의 parser, schema compiler, Reader, Writer 진입점이 설치된 `node_modules`에서 모두 함수로 로드됨을 확인했다. GitHub Packages 인증 계정은 `JakkeLab`으로 확인했으며 실제 게시 전 최종 통합 테스트가 남았다.
- P1-05 초기 구현: 렌더러 의존성이 없는 `@jakkelab-aec/ifc-geometry`를 추가했다. 유한 좌표·1 기반 인덱스 검사, 회전·이동·단위 배율·반사 시 면 방향 처리, IFC4 삼각 표현 Entity 생성을 제공한다. 건물 fixture와 glTF 변환기가 공통 API를 사용한다. npm test 37/37, 테스터 타입 검사·빌드, 생산 의존성 감사 0건, geometry dry-run pack 통과. 배포 후보는 통합 진입점 포함 총 8개 패키지다.
- RWDesigner 통합 앱의 보강빔 UI 시험에서 객체 2개 glTF 내보내기와 뷰포트 경계 비교가 통과했다. 해당 파일을 IFC4로 변환해 2개 메시·88개 삼각형·27개 DATA 레코드·36개 참조·구조 오류 0개를 테스터에서 확인했다. 생성 IFC는 Git에서 제외한 로컬 시험 산출물이다.
- P1-06 초기 구현: `@jakkelab-aec/ifc-properties`가 단일 속성값 Pset과 길이·면적·체적 Qto 및 부재 관계를 생성한다. 건물 fixture에 속성 3개와 수량 3개를 붙인 70개 레코드 IFC의 STEP 왕복을 확인했다. npm test 39/39, 테스터 타입 검사·빌드, 생산 의존성 감사 0건, properties dry-run pack 통과. 배포 후보는 총 9개 패키지다.
- P3-01 기초 해석: Reader Entity에서 3D `IfcLocalPlacement` 부모 계층과 프로젝트 SI 길이 단위를 계산한다. 회전·이동·밀리미터 변환, 순환 배치 거부, 기존 건물 fixture의 null 선택 슬롯을 테스트했다. npm test 41/41 통과. 2D 배치와 변환 기반 단위는 후속 범위다.
- IFC GlobalId의 UUID↔22자리 압축 변환을 Writer 패키지에 추가했다. buildingSMART 공개 예시와 경계 UUID를 확인했고 npm test 43/43 통과했다. 실제 모델의 ID는 호출자가 새 UUID로 생성한다.
- P3-02 초기 해석: 제품의 직접 `IfcTriangulatedFaceSet`과 좌표 목록을 Reader Entity 관계로 찾아 배치·SI 단위를 적용한 세계 미터 메시를 반환한다. PnIndex 간접 인덱스도 처리한다. `scene:inspect` CLI로 건물 8개 메시·96개 삼각형과 RWDesigner 보강빔 2개 메시·88개 삼각형의 경계 상자를 확인했다. npm test 45/45 통과.
- P1-07 초기 검증: 컴파일된 IFC4 슬롯의 기본 값·열거·SELECT·Entity 참조·중첩 집합 형식을 검사하는 API를 추가했다. 건물 fixture에서 163개 속성을 검사해 오류 0개·미검사 0개, Pset/Qto 포함 파일도 오류 0개·미검사 0개를 확인했다. 잘못된 값 5건의 진단 시험을 포함해 npm test 47/47 통과. WHERE/UNIQUE 및 정의형 수치 제약은 아직 평가하지 않는다.
- 테스터 세계 좌표 미리보기: IFC4 제품 메시를 Reader·Geometry Scene IR로 해석해 배치와 SI 길이 단위를 적용한다. 브라우저에서 건물 샘플 60 레코드·8 face set·96 삼각형·구조 오류 0개와 `WORLD METRES` 화면을 확인했다. 미지원 파일은 이유를 표시하며 원시 미리보기로 돌아간다.
- P1-05 다각형 해석 확장: `IfcPolygonalFaceSet`의 볼록·평면 `IfcIndexedPolygonalFace`를 삼각화하고 PnIndex를 해석한다. 오목·비평면·구멍 face는 잘못 렌더링하지 않도록 명시적으로 거부한다. 건물 fixture의 바닥을 6개 사각 face로 치환해 12개 삼각형을 확인했다. npm test 48/48 통과.
- P1-05 직사각형 압출 확장: `IfcRectangleProfileDef`+`IfcExtrudedAreaSolid`의 프로파일·솔리드·제품 배치를 적용한다. 바닥을 압출로 바꾼 64 레코드 건물 fixture의 8개 메시·96개 삼각형, 값 검사 170개 오류 0개를 확인했다. 브라우저 테스터에 `압출 샘플`을 열어 건물 형상과 구조 오류 0개를 확인했다. 2D 프로파일 회전·역방향 압출·Writer/Reader 왕복도 테스트했다.
- P1-05 원형 압출 확장: `IfcCircleProfileDef`를 32분할 단면으로 삼각화한다. 출입구 앞 `IfcColumn`을 더한 건물 fixture는 72 레코드·9 메시·220 삼각형이며, Scene 값 검사 189개 중 오류 0개다. 브라우저 화면에서 원형 기둥이 실제로 보이는 것을 확인하고 `docs/images/round-column-building-tester.jpg`를 저장했다. npm test 51/51 통과.
- P1-05 부분 형상 해석: `resolveIfcProductMeshesReport`가 잘못된 제품·Body item을 메시별 진단으로 보고하고 정상 부재의 메시를 유지한다. 지원하지 않는 타원 프로파일을 기둥에 주입한 시험에서 건물 메시 8개와 기둥 진단 1개가 반환됐다. 테스터에서 8개 메시·96개 삼각형, 진단 탭 1건을 직접 확인하고 `docs/images/mixed-profile-tester.jpg`를 저장했다. 엄격 API는 오류를 유지한다. npm test 52/52 통과.
- P1-05 매핑 표현 해석: 3D `IfcRepresentationMap`과 `IfcMappedItem`의 원점 역변환, 대상 회전·이동·비균일 배율·반사, 중첩 순환 감지를 Scene IR에 추가했다. 매핑된 기둥 건물 fixture는 79 DATA 레코드·9 메시·220 삼각형이며 값 검사 오류 0개다. 테스터 화면을 `docs/images/mapped-column-building-tester.jpg`에 저장했다. npm test 53/53 통과.
- P1-05 임의 닫힌 단면 압출: 볼록한 2D `IfcPolyline`을 `IfcArbitraryClosedProfileDef`의 OuterCurve로 해석한다. 5각형 기둥 건물 fixture는 78 DATA 레코드·9 메시·112 삼각형이며 Reader/Writer 왕복과 값 검사를 통과했다. 브라우저 테스터에서 렌더링과 구조 오류 0개를 확인하고 `docs/images/polygon-column-building-tester.jpg`를 저장했다. 열린·오목 단면 진단 시험을 포함해 npm test 54/54 통과.
- 테스터 IFC4 부분 값 검사: 세계 좌표 해석 중 컴파일된 스키마로 STEP 속성값을 검사하고 진단 탭·JSON 보고서에 반영한다. 5각형 기둥 건물의 속성 195개 검사에서 오류 0개, 잘못된 ProfileType을 주입한 파일에서 값 오류 1개와 형상 오류 1개를 브라우저에서 확인했다. 정상 8개 메시·96개 삼각형이 유지되며 화면은 `docs/images/value-diagnostic-tester.jpg`에 저장했다.
- P1-05 타원 단면 압출: `IfcEllipseProfileDef`의 두 반지름과 2D 프로파일 회전을 적용한다. 타원 기둥 건물 fixture는 72 DATA 레코드·9 메시·220 삼각형이고, 값 검사 190개 중 오류 0개다. 브라우저에서 렌더링을 확인해 `docs/images/ellipse-column-building-tester.jpg`를 저장했다. 미지원 프로파일 회귀 시험은 I형강 단면으로 변경했다. npm test 56/56, 테스터 타입 검사·빌드 통과.
- 테스터 상단 레이아웃을 두 줄 그리드로 정리해 샘플 버튼이 늘어나도 파일 열기와 상태 표시가 겹치지 않게 했다. 1280px 브라우저에서 모든 샘플 버튼이 보이는 것을 확인했다.
- P1-05 오목 단면 압출: 단순 2D 폴리라인을 귀 절단으로 삼각화하고 자기교차·중복·일직선 점과 512점 초과 입력을 거부한다. 오목한 기둥 건물 fixture는 78 DATA 레코드·9 메시·112 삼각형이며 Reader/Writer 왕복·값 검사 오류 0개다. 브라우저에서 파인 기둥이 포함된 건물을 표시하고 `docs/images/concave-column-building-tester.jpg`에 저장했다. npm test 59/59 통과.
- P1-05 오목 다각형 면: `IfcPolygonalFaceSet`의 평면 `IfcIndexedPolygonalFace`를 Newell 법선·주축 투영 후 귀 절단으로 삼각화한다. 61 DATA 레코드의 오목 지붕 fixture는 8 메시·87 삼각형, 값 오류 0개이며 지붕 면적은 36㎡다. 테스터에서 실제 지붕 파임을 표시하고 `docs/images/concave-face-building-tester.jpg`를 저장했다. npm test 60/60, 테스터 타입 검사 통과.
- P1-05 I형강 단면 압출: 직선 모서리 `IfcIShapeProfileDef`의 12점 외곽선을 삼각화한다. I형강 기둥 건물 fixture는 72 DATA 레코드·9 메시·140 삼각형, 값 오류 0개이며 단면적은 0.2304㎡다. 테스터에서 기둥을 확인하고 `docs/images/i-column-building-tester.jpg`를 저장했다. npm test 61/61 통과. 양수 모서리 반경과 플랜지 경사는 명시적으로 진단한다.
- P1-06 Pset/Qto 읽기: `IfcRelDefinesByProperties`를 따라 단일 속성값과 길이·면적·체적 수량을 읽는 API를 추가했다. 미지원 항목은 진단하면서 유효한 항목을 유지한다. 70 DATA 레코드·8 메시·96 삼각형 건물 fixture에서 Pset/Qto 2개·항목 6개, 값 오류 0개를 확인했다. 테스터에서 `#24` 제품 선택 시 속성·수량이 표시되며 실제 화면 2장을 저장했다. npm test 62/62, 테스터 타입 검사 통과.
- P1-06 타입 속성 상속: `IfcRelDefinesByType`과 `IfcTypeObject.HasPropertySets`를 따라 제품의 타입 Pset을 읽고 직접 값과 출처를 분리한다. 74 DATA 레코드 건물 fixture는 직접 2세트·타입 1세트·항목 7개, 값 오류 0개다. 테스터에서 `FireRating=120min`과 `type #73`을 확인하고 `docs/images/typed-property-building-tester.jpg`를 저장했다. npm test 63/63 통과.
- P1-06 재료 관계 읽기: 직접·타입 `IfcRelAssociatesMaterial`과 단일 재료·층 세트·층 세트 Usage를 해석한다. 84 DATA 레코드·8 메시·96 삼각형 건물 fixture에서 바닥의 직접·타입 재료 2개와 벽의 2층 구성을 확인했다. 브라우저에서 벽돌 0.12·단열 0.08을 표시하고 `docs/images/material-layer-building-tester.jpg`를 저장했다. 샘플 목록을 스크롤 영역으로 분리해 IFC 열기·JSON 저장을 항상 표시했다. npm test 64/64, 테스터 타입 검사 통과.
- P3-01 변환 기반 길이 단위: `IfcConversionBasedUnit`의 계수를 기준 길이 단위까지 재귀 해석하고 순환·0 계수·비영 오프셋을 거부한다. 63 DATA 레코드 피트 건물 fixture는 8 메시·96 삼각형, 값 오류 0개다. 8피트=2.4384m 변환을 시험하고 브라우저에 `0.3048 m/unit` 표시를 확인해 `docs/images/feet-building-tester.jpg`를 저장했다. npm test 65/65 통과.
- P3-01 2D 로컬 배치: `IfcLocalPlacement.RelativePlacement`의 `IfcAxis2Placement2D`를 XY 회전·이동 행렬로 해석하고 3D 부모 배치와 합성한다. 63 DATA 레코드의 회전 건물 fixture는 8 메시·96 삼각형, 값 오류 0개다. 테스터에서 표시해 `docs/images/2d-placement-building-tester.jpg`를 저장했다. npm test 67/67, 테스터 타입 검사·빌드 통과.
- P3-02 T형강 단면: `IfcTShapeProfileDef`의 직선 플랜지·웨브를 오목 다각형으로 삼각화한다. 72 DATA 레코드 건물 fixture의 9 메시·124 삼각형과 단면적 0.1632m²를 확인했다. `docs/images/t-column-building-tester.jpg`에 실제 화면을 기록했다. npm test 68/68 통과.
- P3-02 L형강 단면: `IfcLShapeProfileDef`의 직선 다리 두 개를 6점 오목 다각형으로 삼각화한다. 72 DATA 레코드 건물 fixture의 9 메시·116 삼각형과 단면적 0.1536m²를 확인했다. `docs/images/l-column-building-tester.jpg`에 실제 화면을 기록했다. npm test 69/69 통과.
- P3-02 U형강 단면: `IfcUShapeProfileDef`의 웨브와 위·아래 플랜지를 8점 오목 다각형으로 삼각화한다. 72 DATA 레코드 건물 fixture의 9 메시·124 삼각형과 단면적 0.192m²를 확인했다. `docs/images/u-column-building-tester.jpg`에 실제 화면을 기록했다. npm test 74/74 통과.
- P3-02 Z형강 단면: `IfcZShapeProfileDef`의 반대 방향 플랜지와 중심 웨브를 8점 오목 다각형으로 삼각화한다. 72 DATA 레코드 건물 fixture의 9 메시·124 삼각형과 단면적 0.192m²를 확인했다. `docs/images/z-column-building-tester.jpg`에 실제 화면을 기록했다. npm test 79/79, 테스터 타입 검사·빌드 통과.
- P3-02 C형강 단면: `IfcCShapeProfileDef`의 양쪽 립이 안쪽으로 접힌 12점 오목 다각형을 삼각화한다. 72 DATA 레코드 건물 fixture의 9 메시·140 삼각형과 단면적 0.1664m²를 확인했다. `docs/images/c-column-building-tester.jpg`에 실제 화면을 기록했다. npm test 80/80, 테스터 타입 검사·빌드 통과.
- P3-02 사다리꼴 단면: `IfcTrapeziumProfileDef`의 윗변 오프셋을 부호까지 읽고 아래·윗변을 4점 단면으로 압출한다. 72 DATA 레코드 건물 fixture의 9 메시·108 삼각형과 단면적 0.3m²를 확인했다. `docs/images/trapezium-column-building-tester.jpg`에 실제 화면을 기록했다. npm test 75/75 통과.
- P3-04 Faceted BRep: `IfcClosedShell`의 평면 `IfcFaceOuterBound`·`IfcPolyLoop`를 삼각화하고 모든 셸 모서리의 쌍·방향을 검사한다. 87 DATA 레코드의 BRep 지붕 건물을 8 메시·96 삼각형으로 표시했다. 열린 셸, 뒤집힌 면, 비평면 면을 진단한다. `docs/images/faceted-brep-building-tester.jpg`에 실제 화면을 기록했고 npm test 76/76 통과.
- P3-04 빈 Faceted BRep: `IfcFacetedBrepWithVoids`의 바깥·안쪽 닫힌 셸을 삼각화하고 부호 있는 체적 방향과 내부 경계 상자 범위를 검사한다. 118 DATA 레코드의 반투명 빈 지붕 건물을 8 메시·108 삼각형으로 표시했다. `docs/images/brep-void-building-tester.jpg`에 실제 화면을 기록했고 npm test 86/86, 테스터 타입 검사·빌드 통과. 임의 셸 교차 판정은 후속 범위다.
- P3-04 열린 면 모델: `IfcFaceBasedSurfaceModel`의 `IfcOpenShell`·`IfcClosedShell` 평면 면을 삼각화한다. 87 DATA 레코드의 열린 지붕 건물을 8 메시·86 삼각형으로 표시하고 닫힌 셸의 경계 누락·면 내부 구멍을 진단한다. `docs/images/face-surface-building-tester.jpg`에 실제 화면을 기록했고 npm test 77/77, 테스터 타입 검사·빌드 통과.
- P3-04 다중 셸 표면 모델: `IfcShellBasedSurfaceModel`의 `SbsmBoundary`에서 열린·닫힌 셸을 합친다. 88 DATA 레코드의 위·아래 열린 지붕 건물을 8 메시·88 삼각형으로 표시했다. 누락 셸 참조와 닫힌 셸 경계 누락을 진단한다. `docs/images/shell-surface-building-tester.jpg`에 실제 화면을 기록했고 npm test 78/78, 테스터 타입 검사·빌드 통과.
- P3-05 CSG Block: `IfcBlock`의 축 길이·3D 위치를 읽고 `IfcCsgSolid.TreeRootExpression`도 따라간다. 바닥을 Block으로 바꾼 63 DATA 레코드 건물을 8 메시·96 삼각형으로 표시했다. 잘못된 길이를 진단하고 표현·원본 ID를 구분한다. `docs/images/block-building-tester.jpg`에 실제 화면을 기록했고 npm test 81/81, 테스터 타입 검사·빌드 통과.
- P3-05 CSG 원기둥: `IfcRightCircularCylinder`의 반지름·높이·3D 위치를 32분할 닫힌 메시로 만든다. CSG 기둥을 포함한 73 DATA 레코드 건물을 9 메시·220 삼각형으로 표시하고 원형 프로파일 압출과 점·삼각형 결과가 같음을 확인했다. `docs/images/csg-cylinder-building-tester.jpg`에 실제 화면을 기록했고 npm test 82/82, 테스터 타입 검사·빌드 통과.
- P3-05 CSG 원뿔: `IfcRightCircularCone`의 바닥 반지름·높이·3D 위치를 32분할 닫힌 메시로 만든다. 73 DATA 레코드의 원뿔 기둥 건물을 9 메시·158 삼각형으로 표시했다. 꼭짓점과 측면 32개·바닥 30개 삼각형을 확인했다. `docs/images/csg-cone-building-tester.jpg`에 실제 화면을 기록했고 npm test 83/83, 테스터 타입 검사·빌드 통과.
- P3-05 CSG 구: `IfcSphere`의 반지름·3D 위치를 중심과 극점을 공유하는 경도 32·위도 16 메시로 만든다. 75 DATA 레코드의 구 건물을 9 메시·1,056 삼각형으로 표시했다. 반지름과 모든 삼각형의 바깥 방향을 확인했다. `docs/images/csg-sphere-building-tester.jpg`에 실제 화면을 기록했고 npm test 84/84, 테스터 타입 검사·빌드 통과.
- P3-05 CSG 직사각뿔: `IfcRectangularPyramid`의 중심 바닥·양의 Z축 꼭짓점을 닫힌 메시로 만든다. 63 DATA 레코드의 피라미드 지붕 건물을 8 메시·90 삼각형으로 표시했다. 지붕 꼭짓점 `(4,3,4.7)`과 잘못된 높이를 검사했다. `docs/images/csg-pyramid-building-tester.jpg`에 실제 화면을 기록했고 npm test 85/85, 테스터 타입 검사·빌드 통과.
- P1-06 프로파일 재료: 직접·타입 `IfcRelAssociatesMaterial`에서 `IfcMaterialProfileSet`과 Usage의 단면·재료 항목을 읽는다. 90 DATA 레코드 건물 fixture의 제품 #34에서 강재 단면 #85·재료 #86을 확인하고 테스터 상세 패널을 `docs/images/material-profile-building-tester.jpg`에 저장했다. npm test 70/70 통과.
- P1-06 구성재료: `IfcMaterialConstituentSet`의 구성 항목·재료·0~1 분율을 읽는다. 96 DATA 레코드 건물 fixture에서 프레임 30%·유리 70%를 확인하고 테스터 제품 #39의 상세 화면을 `docs/images/material-constituent-building-tester.jpg`에 저장했다. npm test 71/71 통과.
- P3-03 표면색: `IfcStyledItem`의 `IfcSurfaceStyleShading`/Rendering 표면 RGB를 Scene IR과 테스터 Three.js 재질에 전달한다. 68 DATA 레코드·8 메시·96 삼각형 건물의 붉은 지붕과 황금색 출입구 상부를 `docs/images/styled-building-tester.jpg`에 기록했다. npm test 72/72 통과.
- P3-03 표면 투명도: IFC `Transparency` 0.45를 테스터 불투명도 0.55로 변환한다. 68 DATA 레코드 건물의 지붕을 통해 내부가 보이는 화면을 `docs/images/transparent-building-tester.jpg`에 저장했다. npm test 73/73 통과.

## 현재 범위

P0-01: 로컬 완료. CI는 파일로 구성했지만 실제 원격 CI 실행은 아직 확인하지 않았다.

P0-02: EXPRESS 원본 취득 및 버전/해시 고정 완료. 추가 공식 문서와 STEP 자료 색인은 후속 작업이다.

P1-01: ENTITY/TYPE/ENUM/SELECT/상속/명시적·파생·역속성/UNIQUE/WHERE 선언 AST 완료. 식 실행, FUNCTION/RULE 분석 및 EXPRESS 전체 문법 검증은 범위 밖이며 후속 작업에서 필요에 따라 확장한다.

P1-02: 상속된 직렬화 속성 순서와 optional/derived 슬롯 생성 완료. 생성 메타데이터는 Git에 넣지 않고 고정 스키마에서 재생성한다. 복합 Entity 인스턴스 직렬화는 후속 범위다.

P1-03: 기본 값 codec 및 단순 Entity Writer를 구현했다. 프로젝트·단위·공간 구조를 갖춘 합성 예제를 출력하고, 기본 값·SELECT·Entity 참조·일부 관계를 검사한다. EXPRESS WHERE/UNIQUE 및 공식 IFC 적합성 전체는 아직 검증하지 않는다.

P1-04: 단순 Entity Reader 초기 구현. 미지원 단순 Entity 레코드 내부 주석을 포함해 재출력한다. 원본 파일 전체 바이트는 보존하지 않는다.

개발 테스터: STEP 구조·기본 IFC4 값·일부 관계를 검사하고, 지원 형상의 배치와 길이 단위를 적용해 Three.js로 표시한다. 미지원 형상은 진단하며 IFC4 전체 형상과 공식 적합성 검사는 후속 범위다.

## 다음 작업

1. 실제 IFC 파일과 RWDesigner 내보내기 경로를 다시 통합 검증한다.
2. 미지원 Entity의 HEADER 및 파일 전체 레이아웃 보존 범위를 결정한다.
3. Writer의 형상·속성·수량·GUID 생성 API를 정리하고 GitHub Packages 게시를 확인한다.

## 재현 명령

~~~sh
npm ci
npm run references:fetch
npm run typecheck
npm test
npm run schema:inspect
npm run schema:generate
npm run demo:write
npm run demo:project
npm run demo:building
npm run typecheck:tester
npm run build:tester
~~~

공식 IFC4 스키마 SHA-256: A2704BA20A1B3D0B7D9B61D6FD37D0BAA3B4996BA3E90D968A1D2CA2819D1046
