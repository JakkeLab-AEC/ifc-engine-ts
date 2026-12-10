# ADR 0012 · GitHub Packages 배포 범위와 순서

상태: 채택 · 2026-12-11

GitHub Packages의 npm 레지스트리와 기존 DXF 엔진의 범위에 맞춰 `@jakkelab-aec`를 사용한다. `@jakkelab-aec/ifc-engine-ts`는 공개 API 진입점이며 EXPRESS parser, schema model, STEP codec, inspector, writer, reader 패키지에 의존한다. 각 패키지는 `dist`와 manifest만 포함한다.

초기 버전은 `0.1.0`이고 라이선스는 `UNLICENSED`다. 패키지는 의존성 순서로 게시한다. 게시 전 전체 테스트, 테스터 빌드, 생산 의존성 감사와 npm pack 목록을 확인한다. 인증 토큰은 저장소에 넣지 않는다. 실제 게시 결과는 레지스트리에서 별도 확인한다.

2026-12-11 보완: P1-05 작업에서 렌더러 독립 `@jakkelab-aec/ifc-geometry`가 추가되어 하위 패키지는 7개, 통합 진입점 포함 게시 대상은 8개다. Geometry는 STEP Writer에 의존하므로 그 뒤에 게시한다.

2026-12-11 보완: P1-06 작업에서 `@jakkelab-aec/ifc-properties`가 추가되어 하위 패키지는 8개, 통합 진입점 포함 게시 대상은 9개다. Properties 역시 STEP Writer 이후에 게시한다.
