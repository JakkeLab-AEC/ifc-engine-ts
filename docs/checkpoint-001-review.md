# 원본 체크포인트 001 검토

2026-12-10에 사용자가 Downloads에 제공한 두 파일을 검토했다.

| 파일 | SHA-256 |
|---|---|
| ifc-sdk-checkpoint-001.zip | 113FFB89879B713E554322582957B2BE30A463B2C9C462CDEA64015F476DFE10 |
| ifc-sdk-checkpoint-001.bundle | DAB498234216D77FCCBFB19ED5C5C31AC5BD1785A1FBADCC59F237781032942E |

bundle 검증 결과 원본 커밋은 1139c0187e062aff29107d515ab9ce2c92868f46이다. ZIP 해시는 [개발 로그 001](https://chatgpt.com/space/page_b59ac3077784819183b9da968200dae7)의 기록과 일치한다. 원본에는 npm workspace, Lexer, 합성 fixture, 5개 테스트, 참조 스크립트, 개발 문서가 포함돼 있었다.

현재 저장소의 첫 커밋 870640f는 원본 ZIP을 복원한 결과물이 아니라 이전 대화의 계획을 바탕으로 재구성한 별도 이력이다. 현재 구현은 공식 IFC4 ADD2 TC1 스키마의 해시 고정과 다운로드, ENTITY/TYPE 선언 AST, 공식 스키마 테스트까지 진행했다. 원본 Lexer의 :<>:, :=:, <* 연산자 처리와 BOM/오류 입력 테스트, 참조 스크립트의 다운로드 크기 제한과 파일 교체 방식을 검토하여 현재 코드에 반영했다.

원본 bundle은 로컬 Git의 refs/checkpoints/original-001로 읽을 수 있다. 이 참조는 GitHub main에는 푸시하지 않았다. 원본 ZIP과 bundle의 바이너리 파일도 저장소에 추가하지 않았다. 파일을 다시 받거나 원본 이력을 재현할 때는 위 해시와 원본 커밋을 대조한다.
