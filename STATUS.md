# 개발 상태

2026-12-10 · 초기 로컬 체크포인트

이전 ChatGPT 대화의 [개발 로그 001](https://chatgpt.com/space/page_b59ac3077784819183b9da968200dae7)과 [개발 계획서](https://chatgpt.com/space/page_7d46a293348c8191bdb6d9115dad190a)를 기준으로 진행했다. 보관 ZIP은 이 환경의 브라우저 인증 때문에 직접 복원하지 못했으며, 코드를 이 저장소에 재구성하고 공식 스키마 테스트를 추가했다. 이전 체크포인트의 Git 이력과는 별개다.

## 완료

- F 드라이브의 독립 저장소에 npm workspace, TypeScript strict, lockfile, CI를 구성했다.
- IFC4 ADD2 TC1 EXPRESS 원본을 buildingSMART GitHub의 고정 커밋에서 확보하고 SHA-256을 검증했다. 원본은 Git에서 제외했다.
- EXPRESS Lexer와 ENTITY/TYPE 선언 AST Parser를 구현했다.
- 공식 스키마에서 ENTITY 776개, TYPE 397개(ENUMERATION 207, SELECT 60, 정의형 130)를 분석했다.
- npm test 5/5 통과, 타입 빌드 성공, reference 재다운로드 후 해시 검증 성공.

## 현재 범위

P0-01: 로컬 완료. CI는 파일로 구성했지만 실제 원격 CI 실행은 아직 확인하지 않았다.

P0-02: EXPRESS 원본 취득 및 버전/해시 고정 완료. 추가 공식 문서와 STEP 자료 색인은 후속 작업이다.

P1-01: ENTITY/TYPE/ENUM/SELECT/상속/명시적 속성 분석 완료. DERIVE/INVERSE/UNIQUE/WHERE 구조화 및 EXPRESS 전체 문법 검증은 미완료다.

## 다음 작업

1. P1-01의 남은 선언 분석: 파생·역속성, WHERE/UNIQUE 범위 결정 및 오류 복구 정책.
2. P1-02 스키마 생성기: 상속된 직렬화 속성 순서, optional/derived 구분, 결정적 출력.
3. P1-03 STEP primitive codec 및 Writer.

## 재현 명령

~~~sh
npm ci
npm run references:fetch
npm run typecheck
npm test
npm run schema:inspect
~~~

공식 IFC4 스키마 SHA-256: A2704BA20A1B3D0B7D9B61D6FD37D0BAA3B4996BA3E90D968A1D2CA2819D1046
