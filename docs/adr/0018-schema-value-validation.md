# ADR 0018 · IFC4 STEP 값 형식 사전 검사

상태: 채택 · 2026-12-11

Writer의 필수 슬롯·참조 무결성 검사와 별도로 `validateStepEntityValues`를 제공한다. 컴파일된 IFC4 EXPRESS 모델의 타입 표현식을 따라 문자열 길이, 정수·실수, BOOLEAN/LOGICAL, ENUMERATION, SELECT, Entity 상속 참조, LIST/SET/BAG/ARRAY의 크기와 중첩 값을 검사한다. 오류 위치는 Entity ID와 속성 경로로 반환한다. 해석하지 못한 타입 표현식은 `uncheckedAttributes`에 남겨 검사 범위가 명확하게 드러나도록 한다.

이 함수는 사전 검증이며 IFC 공식 인증이나 독립 validator가 아니다. EXPRESS WHERE/UNIQUE 식, 정의형의 수치 범위, 관계의 의미 제약은 평가하지 않는다. `scene:inspect` CLI는 값 오류를 출력하고 종료 코드 1을 반환한다.
