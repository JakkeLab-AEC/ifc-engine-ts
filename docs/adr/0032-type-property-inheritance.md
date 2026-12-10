# ADR 0032 · 타입 객체 Pset 읽기

상태: 채택 · 2026-12-11

제품을 대상으로 하는 `IfcRelDefinesByType`의 `RelatingType`을 따라 `IfcTypeObject.HasPropertySets`를 읽는다. 직접 연결된 Pset/Qto 뒤에 타입 객체의 Pset/Qto를 별도 세트로 반환한다. 각 세트의 `source`가 `direct` 또는 `type`이고 타입 세트에는 `typeObjectId`를 제공한다. 같은 이름의 직접 속성과 타입 속성을 합치지 않으므로 호출자가 원본과 출처를 확인할 수 있다.

손상된 타입 참조와 지원하지 않는 세트는 진단하고 다른 세트는 유지한다. 74개 DATA 레코드의 건물 fixture에서 직접 세트 2개와 타입 Pset 1개, 항목 7개를 Reader/Writer 왕복했다. 테스터에서 `Pset_TypeFire`의 `FireRating=120min`과 출처 `type #73`을 확인했다. 화면은 `docs/images/typed-property-building-tester.jpg`다.
