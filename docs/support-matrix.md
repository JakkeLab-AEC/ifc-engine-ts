# 지원 범위

| 버전/기능 | 현재 상태 |
|---|---|
| IFC4 ADD2 TC1 EXPRESS 토큰화 | 공식 스키마 전체 테스트 통과 |
| IFC4 ADD2 TC1 ENTITY/TYPE 선언 AST | 776 ENTITY, 397 TYPE 분석 |
| DERIVE/INVERSE/WHERE/UNIQUE 선언 AST | 62/153/677/4개 추출, 식 원문 보존 |
| IFC4 Entity STEP 속성 슬롯 생성 | 상속 순서·optional·파생 재선언 `*` 슬롯 생성, 공식 스키마 776 Entity 검사 |
| STEP 기본 값 codec | 문자열, 정수·실수, 참조, 열거 토큰, 집합, 타입 지정 값 지원. 레거시 문자열 제어문 일부 미지원 |
| EXPRESS 식 실행·제약 검증 | 미구현 |
| STEP 파일 경계·HEADER·DATA·참조 구조 검사 | 개발 테스터용 초기 구현 |
| IFC4 STEP 단순 Entity Writer | 초기 구현: HEADER·DATA, 속성 슬롯 순서, 필수 속성·ID·참조 및 직접 Entity 참조의 상속 타입 검사, 미지원 단순 Entity의 불투명 레코드 재출력. 프로젝트·단위·공간 구조·삼각 메시 부재 합성 예제 생성. 그 밖의 속성 타입·IFC 관계 검증 미구현 |
| IFC4 STEP 단순 Entity Reader | 초기 구현: 구조·스키마 식별자·슬롯 수 검사, 알려진 값 디코딩, 모르는 레코드의 내부 주석 포함 원문 구간 보존. 원본 파일 전체 바이트는 보존하지 않음 |
| IFC4 완전한 프로젝트 Writer/Reader | 미구현 |
| IFC4 형상/속성/수량 | 제품에 연결된 일부 메시·솔리드·프로필 압출·직선 SweptDiskSolid, Pset/Qto/재료 Reader 및 일부 Writer 지원. 개별 범위는 README와 구현 기록 참조 |
| IFC4.3 / IFC2x3 | 미구현 |
| Three.js 개발용 미리보기 | 지원 형상에 제품 배치·프로젝트 길이 단위 적용. 독립 face set은 원시 좌표 대체 표시. 40 메시·10만 점·6만 삼각형 제한 |

이 표의 AST 분석은 파일 읽기·쓰기 호환성을 의미하지 않는다. 공식 스키마 테스트는 선언 수와 대표 선언을 확인한다. FUNCTION/RULE 본문은 아직 분석하지 않는다.
