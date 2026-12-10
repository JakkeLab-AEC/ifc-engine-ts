# 아키텍처

IFC4 EXPRESS → 선언 AST → 생성 스키마 → Core Entity Graph → STEP Writer/Reader → 의미 및 형상 해석 → 렌더러 독립 Scene IR → Three.js 어댑터/뷰어 순서로 개발한다.

현재 EXPRESS 선언 AST와 생성 스키마 단계까지 구현했다. EXPRESS 원본의 정확한 버전과 해시는 manifest에 고정한다. packages/schema-model은 상속된 명시적 속성의 STEP 순서 및 파생 재선언 슬롯을 계산한다. `schema:generate`는 원본 해시를 확인한 뒤 결정적 JSON을 만들며 결과는 Git에서 제외한다.

개발용 tester/는 라이브러리와 분리된 Vite·React·Three.js 앱이다. packages/step-inspect는 STEP Physical File의 파일 경계, HEADER, DATA 레코드와 참조를 구조적으로 검사한다. 테스터의 워커가 파일을 읽고 이 패키지를 호출한다. IFC4 제품의 직접 IfcTriangulatedFaceSet은 Reader와 Geometry Scene 해석기를 통해 세계 미터 좌표로 표시한다. 미지원 표현·배치나 독립 face set은 개발용 원시 좌표 미리보기를 사용한다.

Core는 원본 Entity와 참조를 유지하여 아직 해석하지 못한 데이터도 재출력할 수 있게 설계한다. Geometry는 Core와 분리하고, Scene IR에서 원본 Entity ID를 역추적할 수 있게 한다. Node.js 환경에서 Three.js 없이 데이터 처리와 Writer가 작동해야 한다.

packages/step-codec은 문맥 없는 STEP 값 토큰을 처리한다. 열거와 LOGICAL의 같은 `.X.` 표기는 이후 스키마 해석 계층에서 구분한다. IFC4 문자열 출력은 ASCII와 유니코드 제어문으로 제한하며 레거시 문자열 제어문은 Reader 범위가 정해질 때 추가한다.

packages/step-writer는 생성된 Entity 슬롯과 codec을 사용해 단순 STEP Entity 인스턴스를 만든다. 사용자 입력은 속성 이름으로 지정하며 Writer가 스키마 순서로 배치한다. ID·필수 슬롯·참조 존재와 직접 Entity 타입으로 선언된 참조 대상의 상속 타입을 검사한다. SELECT, 정의형, 값 범위, WHERE/UNIQUE 및 IFC 관계 검증은 아직 구현하지 않았다. 복합 Entity 인스턴스는 후속 범위다.

packages/step-reader는 구조 검사 결과의 위치별 값을 생성 스키마 슬롯에 연결한다. 알 수 없는 Entity 레코드는 별도 목록에 정규화 텍스트와 원문 구간을 함께 남기고 Writer의 `opaqueRecords` 옵션으로 재출력할 수 있다. Writer는 불투명 레코드의 구문·ID·참조와 정규화 텍스트 일치를 다시 검사한다. 레코드 내부 주석은 보존하지만 HEADER와 파일 전체 레이아웃의 바이트 무손실 왕복은 아직 달성하지 않았다.

초기 Writer 대상은 IFC4 ADD2 TC1이다. 결정적 예제 스크립트가 프로젝트·SI 단위·대지·건물·층·부재 포함 관계와 IfcTriangulatedFaceSet 형상을 작성한다. 이는 STEP 구조와 Reader/Writer 왕복을 검증하는 합성 fixture다. 단일 속성값 Pset/Qto 생성과 기본 STEP 속성 값 검사를 지원한다. 관계 WHERE/UNIQUE 제약 검사, IFC4.3, 고급 BRep/CSG와 독립 Viewer는 후속 범위다.

packages/geometry는 Three.js 없이 좌표·삼각 인덱스·아핀 행렬을 검증하고 세계 좌표로 변환한다. 반사 행렬에서는 winding을 뒤집고 IFC4 삼각 메시 표현을 구성한다. 예제 Writer와 glTF CLI가 이 공통 함수를 사용한다. 형상 표면의 닫힘 여부는 아직 계산하지 않는다.

Reader 연계로 `IfcLocalPlacement`의 2D·3D 축 배치와 부모 변환을 합성하고 `IfcProject`의 SI 또는 변환 기반 길이 단위를 미터 배율로 읽는다. 2D 배치는 XY 평면에서 회전·이동하고 Z 축을 유지한다. `IfcMappedItem`은 매핑 대상 행렬과 매핑 원점의 역행렬을 합성한다. 중첩 매핑의 순환을 거부하며 인스턴스 ID와 원본 형상 ID를 모두 Scene IR에 기록한다.

직접 제품 표현의 삼각·볼록 다각형 face set과 직사각형·원형·타원·단순 폴리라인 프로파일 압출은 제품 ID와 원본 표현 item ID를 가진 메시 목록으로 해석하고 배치·단위 변환을 적용한다. 원형·타원 프로파일은 32분할로 근사하고 오목 폴리라인은 귀 절단으로 삼각화한다. Node CLI가 이 결과의 삼각형 수와 경계 상자를 확인한다. 테스터도 같은 Scene 해석기를 사용한다. 일반 IFC 형상 종류의 해석은 후속 작업이다.

I·T·L·U·Z형강의 직선 단면도 귀 절단으로 캡을 만들고 각 외곽 모서리를 압출한다. Z형강은 중심 웹의 아래 플랜지가 왼쪽, 위 플랜지가 오른쪽으로 뻗는다. 반경·경사 등이 양수인 복잡한 모서리는 정확한 형상을 만들 수 없으므로 진단한다.

C형강은 U형의 열린 쪽 끝에서 립 두 개를 안쪽으로 접은 12점 외곽선으로 만든다. `Girth`가 벽 두께보다 커야 립 내부 경계가 분리되며 두 립이 만날 수 없도록 깊이의 절반보다 작게 제한한다.

`IfcFacetedBrep`의 단일 닫힌 셸과 평면 `IfcFaceOuterBound`·`IfcPolyLoop`도 삼각화한다. 루프의 `Orientation`을 반영하고 공유 모서리가 정확히 두 면에서 반대 방향으로 쓰였는지 검사한다. 개별 면의 내부 루프와 곡면 BRep는 아직 지원하지 않는다.

`IfcFacetedBrepWithVoids`는 외부 닫힌 셸과 하나 이상의 내부 닫힌 셸을 같은 제품 메시로 합친다. 외부의 부호 있는 체적은 양수, 내부는 음수여야 한다. 내부 점이 외부 경계 상자 안에 있는지도 검사한다. 이 경계 상자 검사는 임의의 오목 외부 셸에 대한 완전한 포함·교차 판정은 아니다.

`IfcFaceBasedSurfaceModel`은 같은 면 삼각화기를 사용해 `IfcOpenShell`의 경계 모서리를 허용한다. 두 면이 공유하는 모서리는 방향이 반대여야 하며 셋 이상 공유하는 비다양체 모서리는 진단한다. `IfcClosedShell`은 BRep와 같은 완전 폐합 검사를 거친다. 각 `FbsmFaces` 셸의 인덱스를 합쳐 제품 메시 하나로 반환한다.

`IfcShellBasedSurfaceModel.SbsmBoundary`도 동일한 셸 삼각화기와 결합기를 사용한다. 각 열린·닫힌 셸은 독립적으로 모서리 방향을 검사하며, 결합 때 점 인덱스를 오프셋하여 하나의 Scene IR 메시로 만든다. 제품 배치와 길이 단위 변환은 다른 형상과 동일하게 적용한다.

`IfcCsgSolid.TreeRootExpression`이 직접 `IfcBlock`을 가리키면 Block의 위치 좌표계를 해석하고 양의 X·Y·Z 길이에서 8점·12 삼각형 닫힌 상자를 만든다. 표현 item ID는 바깥 CSG Solid, 원본 형상 ID는 Block으로 유지한다. Boolean CSG 표현식은 현재 미지원 진단으로 보고한다.

`IfcRightCircularCylinder`는 위치 원점의 원 중심에서 양의 로컬 Z축으로 높이를 적용하고 32분할 측면·상하 캡을 만든다. 같은 치수의 원형 프로파일 압출과 점·삼각형 결과를 비교해 CSG 경로의 방향과 좌표를 검증한다.

`IfcRightCircularCone`은 위치 원점의 바닥 원 32점과 양의 로컬 Z축의 꼭짓점을 잇는다. 바닥을 30개 삼각형으로 채우고 측면에 32개 삼각형을 만든다. 원통과 같은 `IfcCsgSolid` 참조 경로를 사용한다.

`IfcSphere`는 위치 원점을 중심으로 북극·남극을 공유하는 경도 32·위도 16 격자를 만든다. 극점에서 퇴화한 사각형을 만들지 않고 각각 32개 삼각형으로 연결한다. 모든 정점의 중심 거리와 모든 삼각형의 바깥 방향을 회귀 시험한다.

`IfcRectangularPyramid`는 IFC4 위치 원점을 바닥 직사각형의 중심으로 해석한다. ±XLength/2·±YLength/2에 바닥 네 점을 놓고 로컬 `(0,0,Height)`의 꼭짓점과 연결한다. 바닥 2개·측면 4개 삼각형으로 닫힌 지붕을 만든다.

형상에 연결된 `IfcStyledItem`의 `IfcSurfaceStyleShading`/Rendering은 `IfcColourRgb`의 0~1 표면색과 `Transparency`를 Scene IR에 선택적으로 기록한다. 테스터는 이를 Three.js sRGB 재질색과 `1 - Transparency` 불투명도로 변환한다. 반사율과 텍스처 등은 아직 적용하지 않는다.

packages/properties는 IFC4의 단일 속성값과 기본 길이·면적·체적 수량을 만들고 대상 IfcObjectDefinition에 관계를 연결한다. 측정값은 호출자가 프로젝트 단위에 맞춰 전달하며, 복잡한 속성·다른 물량 종류·공식 WHERE 규칙 평가는 아직 다루지 않는다.
