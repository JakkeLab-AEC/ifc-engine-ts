# ifc-engine-ts

공개 IFC 표준을 기반으로 하는 순수 TypeScript IFC SDK의 초기 저장소다. 첫 단계는 IFC4 ADD2 TC1 EXPRESS 스키마를 분석하여 후속 Writer와 Reader가 공유할 스키마 메타데이터를 만드는 것이다. 현재 코드는 EXPRESS Lexer와 선언 AST Parser까지만 제공한다. IFC 파일 읽기, 쓰기, 형상 렌더링은 아직 구현되지 않았다.

## 시작

Node.js 22 이상이 필요하다.

~~~sh
npm ci
npm run references:fetch
npm run references:verify
npm run typecheck
npm test
npm run schema:inspect
~~~

공식 스키마 파일은 라이선스 검토를 위해 Git에 포함하지 않는다. fetch 스크립트는 buildingSMART 공개 저장소의 고정 커밋에서 IFC4 ADD2 TC1 EXPRESS 파일을 가져오고, manifest의 SHA-256과 대조한다.

## 현재 API

@ifc-engine/express-parser 패키지의 tokenize(source)는 위치 정보가 있는 토큰을 반환한다. parseSchema(source)는 ENTITY, TYPE, ENUMERATION, SELECT, 상속, 명시적·파생·역속성과 UNIQUE/WHERE 절을 추출한다. 절의 식은 원문으로 보존하며 아직 실행하거나 의미 검증하지 않는다. FUNCTION과 RULE 본문은 선언 분석에서 제외한다. 지원하지 않는 선언이나 잘못된 구문은 위치가 포함된 오류로 즉시 중단한다.

~~~js
import { readFile } from "node:fs/promises";
import { parseSchema } from "./packages/express-parser/dist/index.js";

const source = await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8");
const schema = parseSchema(source);
console.log(schema.name, schema.entities.length, schema.types.length);
~~~

현재 IFC4 테스트에서는 ENTITY 776개와 TYPE 397개를 읽었다. 파생속성 62개, 역속성 153개, UNIQUE 4개, WHERE 677개도 추출했다. 이 수치는 파서 회귀 확인용이며 IFC 기능 지원 범위를 뜻하지 않는다.

## 개발 방향

범용 SDK를 독립 패키지로 개발한다. 초기 실용 목표는 IFC4 Writer로 부재별 형상, 속성, 수량을 전달하는 것이다. 그 뒤 Reader, 의미 해석, 형상 처리, Three.js 어댑터와 독립 뷰어를 순서대로 개발한다. 회사 전용 매핑 및 산출 규칙은 이 저장소에 포함하지 않는다.

진행 상태는 [STATUS.md](STATUS.md), 구조는 [docs/architecture.md](docs/architecture.md), 공식 자료는 [references/manifest.json](references/manifest.json)을 참고한다. 이전 ChatGPT 체크포인트와의 비교는 [docs/checkpoint-001-review.md](docs/checkpoint-001-review.md)에 기록했다. 패키지명과 라이선스는 공개 전에 확정한다. npm 배포는 아직 하지 않았다.
