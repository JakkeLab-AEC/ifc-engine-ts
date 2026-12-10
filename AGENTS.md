# IFC SDK 작업 지침

1. 작업 시작 시 STATUS.md, docs/architecture.md, 관련 ADR과 Git 상태를 읽는다.
2. 개인 오픈소스 저장소만 수정한다. 회사 코드, 현장 데이터, 비공개 자료를 가져오지 않는다.
3. IFC Entity 및 Type 정의는 고정된 buildingSMART EXPRESS 스키마를 기준으로 한다. 버전과 해시는 references/manifest.json에서 확인한다.
4. 스키마를 임의로 보충하지 않는다. 미지원 문법과 검증 범위를 문서에 명시한다.
5. IFC 데이터 계층을 Three.js 및 특정 앱에서 분리한다. 읽기와 재출력 시 미지원 Entity의 보존을 목표로 한다.
6. 새 기능에는 재현 가능한 fixture와 의미 있는 테스트를 추가한다. typecheck, build, 관련 테스트의 실제 결과를 STATUS.md에 기록한다.
7. 작은 단위로 Git 체크포인트를 남긴다. 불완전한 작업은 실패 원인과 다음 명령을 남긴다.
8. 공개 저장소 생성, npm 배포, 라이선스 확정 및 다른 앱 적용 전에는 권리와 호환성을 별도로 검토한다.
9. tester/는 개발 전용 Vite 앱이다. 라이브러리 패키지에서 React, Three.js 또는 DOM을 참조하지 않는다.

## 현재 명령

~~~sh
npm ci
npm run references:fetch
npm run references:verify
npm run typecheck
npm test
npm run schema:inspect
npm run typecheck:tester
npm run build:tester
~~~
