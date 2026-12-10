# ADR 0013 · glTF 정적 메시를 IFC 형상 테스트에 사용

상태: 채택 · 2026-12-11

RWDesigner의 현재 모델 내보내기 형식은 glTF JSON 또는 DXF다. IFC 저장소에서 앱 코드를 참조하지 않고 glTF 2.0의 일반 정적 삼각 메시를 읽는 CLI를 둔다. 노드 변환을 세계 좌표에 적용하고 명시한 배율로 미터로 바꾼 뒤 `IfcTriangulatedFaceSet`과 `IfcBuildingElementProxy`를 작성한다. IFC 데이터 패키지에 Three.js나 RWDesigner 의존성을 추가하지 않는다.

지원 범위는 내장 base64 버퍼, 입력 폴더 아래의 상대 경로 버퍼 또는 [GLB](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#glb-file-format)의 BIN 청크, FLOAT VEC3 POSITION과 unsigned index, `TRIANGLES`·`TRIANGLE_STRIP`·`TRIANGLE_FAN` primitive, matrix 또는 TRS 노드 변환이다. glTF 재료의 단색 `baseColorFactor`는 [glTF 2.0 명세](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)의 선형 RGB에서 표시용 sRGB로 변환해 IFC 표면 스타일로 기록하고 `BLEND` alpha를 투명도로 옮긴다. 원격 버퍼, morph target, skin, animation, 텍스처·정점 색상·금속성·거칠기 및 RWDesigner 의미 속성은 지원하지 않는다. 파일은 형상 표시와 STEP 왕복을 확인하는 시험 산출물이다. 실제 앱 객체 내보내기와 테스터 렌더링 결과를 별도 검증한다.
