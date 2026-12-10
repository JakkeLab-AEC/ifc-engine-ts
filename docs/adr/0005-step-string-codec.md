# ADR 0005 · IFC4 문자열을 ASCII와 유니코드 제어문으로 기록한다

상태: 채택 · 2026-12-10

[buildingSMART의 IFC 문자열 지침](https://technical.buildingsmart.org/resources/ifcimplementationguidance/string-encoding/)에 따라 IFC4 STEP 문자열은 ASCII 기본 문자로 출력하고, 그 밖의 BMP 문자는 `\X2\hhhh\X0\`, 보충 평면 문자는 `\X4\hhhhhhhh\X0\`로 기록한다. 아포스트로피와 백슬래시는 STEP 규칙대로 두 번 쓴다.

이 단계의 디코더는 Writer가 출력하는 문자열과 `\X\hh` 제어문을 읽는다. 레거시 `\S\`, 코드 페이지 전환, binary 값은 지원하지 않으며 지원하지 않는 제어문은 오류로 처리한다. `.T.`/`.F.`/`.U.`는 문맥이 없을 때 열거 토큰으로 보존한다. LOGICAL과 ENUMERATION 구분은 스키마 기반 Reader가 수행한다.
