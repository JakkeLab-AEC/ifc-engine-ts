# 아키텍처

IFC4 EXPRESS → 선언 AST → 생성 스키마 → Core Entity Graph → STEP Writer/Reader → 의미 및 형상 해석 → 렌더러 독립 Scene IR → Three.js 어댑터/뷰어 순서로 개발한다.

현재 구현은 첫 두 단계에 해당한다. EXPRESS 원본의 정확한 버전과 해시는 manifest에 고정한다. Entity와 Type 정의는 수작업으로 복제하지 않고 생성한다.

Core는 원본 Entity와 참조를 유지하여 아직 해석하지 못한 데이터도 재출력할 수 있게 설계한다. Geometry는 Core와 분리하고, Scene IR에서 원본 Entity ID를 역추적할 수 있게 한다. Node.js 환경에서 Three.js 없이 데이터 처리와 Writer가 작동해야 한다.

초기 Writer 대상은 IFC4 ADD2 TC1이다. 프로젝트·단위·공간 구조, 부재 단위의 IfcTriangulatedFaceSet, Pset/Qto를 단계적으로 구현한다. IFC4.3, Reader, 고급 BRep/CSG, Viewer는 후속 범위다.
