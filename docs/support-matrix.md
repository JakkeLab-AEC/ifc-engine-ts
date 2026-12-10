# 지원 범위

| 버전/기능 | 현재 상태 |
|---|---|
| IFC4 ADD2 TC1 EXPRESS 토큰화 | 공식 스키마 전체 테스트 통과 |
| IFC4 ADD2 TC1 ENTITY/TYPE 선언 AST | 776 ENTITY, 397 TYPE 분석 |
| DERIVE/INVERSE/WHERE/UNIQUE 선언 AST | 62/153/677/4개 추출, 식 원문 보존 |
| EXPRESS 식 실행·제약 검증 | 미구현 |
| IFC4 STEP 읽기/쓰기 | 미구현 |
| IFC4 형상/속성/수량 | 미구현 |
| IFC4.3 / IFC2x3 | 미구현 |
| Three.js 렌더링 | 미구현 |

이 표의 AST 분석은 파일 읽기·쓰기 호환성을 의미하지 않는다. 공식 스키마 테스트는 선언 수와 대표 선언을 확인한다. FUNCTION/RULE 본문은 아직 분석하지 않는다.
