# ADR 0021 · IFC4 직사각형 압출 해석

상태: 채택 · 2026-12-11

`IfcRectangleProfileDef`의 폭·높이와 선택적 2D 프로파일 위치, `IfcExtrudedAreaSolid`의 3D 위치·압출 방향·깊이를 삼각형 12개로 구성한다. `resolveIfcProductMeshes`는 제품의 로컬 배치와 프로젝트 SI 길이 단위를 적용해 세계 미터 좌표를 반환한다. 기존 `resolveIfcTessellatedProducts`는 face set만 반환하는 호환 API로 유지한다.

건물 바닥을 직사각형 압출로 대체한 고정 fixture를 저장하고 Writer/Reader 왕복, 값 형식 검사, Scene bounds와 테스터 렌더링을 확인한다. 곡선·임의 프로파일, 구멍, 다른 SweptSolid와 mapped representation은 아직 처리하지 않는다.
