# ADR 0016 · IFC GlobalId 압축 변환

상태: 채택 · 2026-12-11

IfcRoot의 GlobalId는 표준 UUID 128비트를 buildingSMART의 64문자 알파벳으로 압축한 22자리 문자열이다. 첫 문자는 0–3이다. Writer 패키지에 UUID 문자열↔IFC GlobalId 변환 함수를 두고 순수 TypeScript BigInt로 구현한다. 난수 생성은 호출자의 `crypto.randomUUID()` 등에 맡겨 브라우저와 Node.js의 데이터 계층을 동일하게 유지한다.

공식 예시 `f70dd363-bfe3-495d-84a0-2c02dcb7d4d2` ↔ `3t3TDZl_D9NOIWB0BSjzJI`와 경계 UUID를 회귀 시험으로 사용한다. 기존 합성 fixture의 고정 GlobalId는 재현성 목적이며 다른 실제 모델에서 재사용하면 충돌할 수 있다.

참조: [buildingSMART IFC GUID 안내](https://technical.buildingsmart.org/resources/ifcimplementationguidance/ifc-guid/), [IfcGloballyUniqueId 정의](https://standards.buildingsmart.org/IFC/DEV/IFC4_4/HTML/lexical/IfcGloballyUniqueId.html).
