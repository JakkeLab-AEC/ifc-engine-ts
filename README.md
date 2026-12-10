# ifc-engine-ts

공개 IFC 표준을 기반으로 하는 순수 TypeScript IFC SDK의 개발 저장소다. IFC4 ADD2 TC1 EXPRESS 스키마에서 Writer와 Reader가 공유할 메타데이터를 생성한다. EXPRESS 파서, STEP Reader·Writer·값 검사, 제품 속성·수량·재료 API, 렌더러 독립 형상 해석기를 제공한다. 지원 범위는 아래에 명시하며, IFC4 전체 형상·의미 제약을 포괄하지는 않는다.

GitHub Packages 배포를 위해 `@jakkelab-aec/ifc-engine-ts` 진입점과 하위 패키지 8개를 `0.1.0`으로 준비했다. 현재 패키지 이름과 버전은 초기 배포 후보이며 실제 게시 상태는 GitHub Packages에서 확인한다. 저장소의 개인 개발 범위에 따라 라이선스는 아직 `UNLICENSED`다.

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

@jakkelab-aec/ifc-express-parser 패키지의 tokenize(source)는 위치 정보가 있는 토큰을 반환한다. parseSchema(source)는 ENTITY, TYPE, ENUMERATION, SELECT, 상속, 명시적·파생·역속성과 UNIQUE/WHERE 절을 추출한다. 절의 식은 원문으로 보존하며 아직 실행하거나 의미 검증하지 않는다. FUNCTION과 RULE 본문은 선언 분석에서 제외한다. 지원하지 않는 선언이나 잘못된 구문은 위치가 포함된 오류로 즉시 중단한다.

~~~js
import { readFile } from "node:fs/promises";
import { parseSchema } from "./packages/express-parser/dist/index.js";

const source = await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8");
const schema = parseSchema(source);
console.log(schema.name, schema.entities.length, schema.types.length);
~~~

현재 IFC4 테스트에서는 ENTITY 776개와 TYPE 397개를 읽었다. 파생속성 62개, 역속성 153개, UNIQUE 4개, WHERE 677개도 추출했다. 이 수치는 파서 회귀 확인용이며 IFC 기능 지원 범위를 뜻하지 않는다.

@jakkelab-aec/ifc-step-inspect의 inspectIfc(source)는 STEP 파일 경계, HEADER, DATA 레코드 및 참조를 구조적으로 검사한다. 반환된 진단은 IFC 스키마 적합성 판정이 아니다.

@jakkelab-aec/ifc-schema-model의 compileSchema(schema)는 EXPRESS 선언에서 Entity별 STEP 직렬화 속성 순서를 만든다. 상속된 명시적 속성과 하위 Entity에서 파생으로 재선언된 `*` 슬롯을 구분한다. 공식 스키마 기반 메타데이터는 다음 명령으로 재생성한다. 결과인 `generated/ifc4.schema.json`은 Git에 포함하지 않는다.

@jakkelab-aec/ifc-step-codec은 문자열과 STEP 기본 값을 인코딩·디코딩한다. IFC4 호환 문자열은 ASCII와 `\X2\`/`\X4\` 유니코드 제어문으로 기록한다. 현재 디코더는 codec 인코더가 내는 형태와 `\X\hh`를 읽으며, 레거시 `\S\` 및 코드 페이지 제어문은 아직 지원하지 않는다. `.T.`/`.F.`/`.U.`는 문맥 없는 디코딩에서 열거 토큰으로 보존하므로 스키마 타입 판정은 후속 Reader가 맡는다.

@jakkelab-aec/ifc-step-writer의 writeStepFile(model, entities, header)는 생성된 속성 슬롯 순서대로 단순 Entity 인스턴스를 기록한다. ID·필수 속성·참조를 검사하고, 스키마가 직접 Entity 타입을 지정한 단일 참조와 Entity 집합 참조는 대상의 상속 타입을 확인한다. 별도 `validateStepEntityValues`와 `validateIfcRelationships`는 기본 값 형식 및 일부 관계 제약을 검사한다. EXPRESS WHERE/UNIQUE 및 IFC 전체 제약은 아직 검증하지 않는다. 아래 명령은 합성 삼각 메시 IFC를 `generated/writer-tessellation.ifc`에 만들고 구조 검사로 확인한다. 테스터에서 **IFC 열기**로 이 파일을 선택하면 메시가 표시된다.

`npm run demo:project`는 프로젝트, SI 단위, 대지·건물·층, 공간 포함 관계, 삼각 메시 부재를 연결한 25개 레코드 IFC4 예제를 `generated/project-tessellation.ifc`에 생성한다. 생성 시 구조 검사와 Reader/Writer 텍스트 왕복을 확인한다. 이 예제는 스키마 타입·관계 제약의 공식 적합성 검증을 대신하지 않는다.

`npm run demo:building`은 바닥, 네 면의 벽, 전면 문 개구부, 지붕으로 구성된 8개 메시 건물을 `generated/small-building.ifc`에 생성한다. 60개 Entity와 96개 삼각형을 갖춘 합성 테스트 파일이며, 생성 시 구조 검사와 Reader/Writer 왕복을 확인한다.

`@jakkelab-aec/ifc-geometry`의 `transformTessellation`은 열 우선 4×4 아핀 행렬과 단위 배율을 적용한다. 반사 변환이면 삼각형의 면 방향을 뒤집는다. `createTriangulatedRepresentation`은 점 목록, face set, shape representation, product definition shape Entity 4개를 연속 ID로 만든다. 입력 삼각형 인덱스는 IFC와 같은 1부터 시작한다. 건물 생성기와 glTF 변환기가 이 API를 사용한다.

`createIfcTaperedRectangleExtrusion(entities, itemId)`는 축이 같은 직사각 시작·끝 단면의 `IfcExtrudedAreaSolidTapered`를 닫힌 메시로 만든다. 서로 다른 단면 종류와 단면 배치 변경은 진단한다. `npm run demo:tapered-column`은 이 형상의 기둥을 건물에 추가한다. [실제 테스터 화면](docs/images/tapered-column-building.jpg).

같은 패키지의 `resolveIfcLocalPlacement(entities, placementId)`는 Reader가 만든 Entity 목록에서 2D·3D 로컬 배치의 부모 계층, 기준점, Axis·RefDirection을 세계 좌표 4×4 행렬로 계산한다. `resolveIfcLengthUnitScale(entities)`는 프로젝트의 SI 접두사와 `IfcConversionBasedUnit` 길이 단위를 미터 배율로 반환한다. 둘을 `transformTessellation`에 전달하면 로컬 메시를 세계 미터 좌표로 옮길 수 있다. `npm run demo:feet`는 1피트=0.3048m 건물 fixture를 만들며 [테스터 화면](docs/images/feet-building-tester.jpg)에 적용 배율을 표시한다.

`resolveIfcTessellatedProducts(entities)`는 제품의 `IfcTriangulatedFaceSet` 및 평면 `IfcPolygonalFaceSet` 표현을 찾아 제품 ID·이름·원본 face set ID와 세계 미터 좌표를 반환한다. 볼록·오목 외곽선과 다각형 면의 내부 구멍을 처리하며 PnIndex 간접 인덱스와 지원되는 3D mapped representation도 적용한다. 로컬 CLI에서 `npm run scene:inspect -- path/to/model.ifc`로 지원 메시·삼각형 수와 부재별 경계 상자를 확인할 수 있다.

`createIfcRectangleExtrusion(entities, itemId)`은 `IfcRectangleProfileDef`의 2D 위치와 `IfcExtrudedAreaSolid`의 3D 위치·방향·깊이를 적용해 닫힌 12개 삼각형 메시를 만든다. `resolveIfcProductMeshes(entities)`는 이 압출과 위 face set을 함께 제품 배치·프로젝트 길이 단위를 적용한 Scene IR로 반환한다. `npm run demo:extrusion`은 바닥을 압출 솔리드로 바꾼 건물 IFC를 생성한다. 테스터의 **압출 샘플** 버튼에서 같은 fixture를 열 수 있다.

`createIfcProfileExtrusion`은 원형 `IfcCircleProfileDef`도 32분할 단면으로 삼각화한다. `npm run demo:column`은 출입구 앞에 원형 기둥을 더한 건물 IFC를 만들며, 테스터의 **기둥 샘플** 버튼으로 9개 메시·220개 삼각형을 확인할 수 있다. [실제 테스터 화면](docs/images/round-column-building-tester.jpg)을 저장했다.

`IfcPolygonalFaceSet`의 평면 `IfcIndexedPolygonalFace`는 볼록·오목 외곽선을 모두 삼각화한다. `npm run demo:concave-face`는 오목한 지붕 면이 보이는 건물 fixture를 만들며 테스터의 **오목 면 샘플**에서 8개 메시·87개 삼각형을 확인할 수 있다. [실제 테스터 화면](docs/images/concave-face-building-tester.jpg)을 저장했다. 비평면·자기교차 면은 진단한다.

`IfcIndexedPolygonalFaceWithVoids`의 내부 구멍은 바깥 면을 채우지 않고 삼각화한다. [지붕 구멍 구현 기록](docs/ifc4-polygon-face-voids.md)과 [건물 테스터 화면](docs/images/roof-hole-building-tester.jpg)에 재현 방법이 있다.

`IfcFaceBasedSurfaceModel`의 열린 `IfcOpenShell` 또는 닫힌 `IfcClosedShell`에 담긴 평면 면을 삼각화한다. `npm run demo:face-surface`는 지붕을 두께 없는 단일 면으로 만든 IFC4 예제를 생성한다. 테스터의 **열린 면 샘플**에서 8개 메시·86개 삼각형을 확인할 수 있으며 [실제 테스터 화면](docs/images/face-surface-building-tester.jpg)을 저장했다. 한 면의 내부 구멍과 곡면은 진단한다.

`IfcFacetedBrepWithVoids`는 바깥 닫힌 셸과 안쪽 빈 공간의 닫힌 셸을 각각 삼각화한다. 안쪽 셸의 면은 빈 공간을 향해야 하며 부호 있는 체적과 바깥 경계 상자를 검사한다. `npm run demo:brep-void`는 반투명 빈 지붕 건물 IFC4 예제를 만들고, 테스터의 **빈 BRep 샘플**에서 8개 메시·108개 삼각형을 확인할 수 있다. [실제 화면](docs/images/brep-void-building-tester.jpg)을 저장했다.

`IfcShellBasedSurfaceModel`은 여러 열린·닫힌 셸의 평면 면을 제품 메시 하나로 합친다. `npm run demo:shell-surface`는 지붕의 위·아래 단일 면을 서로 다른 열린 셸로 묶은 88 DATA 레코드 IFC4 예제를 생성한다. 테스터의 **다중 셸 샘플**은 8개 메시·88개 삼각형이며 [실제 화면](docs/images/shell-surface-building-tester.jpg)을 저장했다.

`IfcBlock`의 세 길이와 3D 위치를 읽어 닫힌 상자를 만든다. `IfcCsgSolid.TreeRootExpression`이 Block을 가리키는 경로도 지원한다. `npm run demo:block`은 건물 바닥을 CSG Block으로 만든 63 DATA 레코드 IFC4 예제를 생성한다. 테스터의 **Block 샘플**에서 8개 메시·96개 삼각형을 확인할 수 있으며 [실제 화면](docs/images/block-building-tester.jpg)을 저장했다.

`IfcRightCircularCylinder`는 바닥 원 중심·반지름·높이로 32분할 닫힌 원통을 만든다. `IfcCsgSolid` 경로도 지원한다. `npm run demo:csg-cylinder`는 출입구 앞 기둥을 CSG 원통으로 만든 73 DATA 레코드 IFC4 예제를 생성한다. 테스터의 **CSG 원기둥** 버튼에서 9개 메시·220개 삼각형을 확인할 수 있으며 [실제 화면](docs/images/csg-cylinder-building-tester.jpg)을 저장했다.

`IfcRightCircularCone`은 바닥 원 중심·반지름·높이로 32분할 닫힌 원뿔을 만든다. `npm run demo:csg-cone`는 출입구 앞에 CSG 원뿔을 둔 73 DATA 레코드 IFC4 예제를 생성한다. 테스터의 **CSG 원뿔** 버튼에서 9개 메시·158개 삼각형을 확인할 수 있으며 [실제 화면](docs/images/csg-cone-building-tester.jpg)을 저장했다.

`IfcSphere`는 위치 원점을 구 중심으로 해석하고 경도 32·위도 16 분할의 닫힌 곡면 메시를 만든다. `npm run demo:csg-sphere`는 출입구 앞에 CSG 구를 둔 75 DATA 레코드 IFC4 예제를 생성한다. 테스터의 **CSG 구** 버튼에서 9개 메시·1,056개 삼각형을 확인할 수 있으며 [실제 화면](docs/images/csg-sphere-building-tester.jpg)을 저장했다.

`IfcRectangularPyramid`는 바닥 직사각형의 중심에서 양의 Z축 꼭짓점으로 이어지는 닫힌 메시를 만든다. `npm run demo:csg-pyramid`는 작은 건물의 평평한 지붕을 직사각뿔 지붕으로 바꾼 63 DATA 레코드 IFC4 예제를 생성한다. 테스터의 **CSG 직사각뿔** 버튼에서 8개 메시·90개 삼각형을 확인할 수 있으며 [실제 화면](docs/images/csg-pyramid-building-tester.jpg)을 저장했다.

`IfcBoundingBox`의 `Box` 표현은 제품에 상세 메시가 없을 때만 대체 형상으로 사용한다. `npm run demo:box`는 지붕에 Box만 두고 바닥에 Body와 Box를 함께 둔 건물을 만든다. [테스터 화면](docs/images/box-building-tester.jpg)에서 8개 메시·96개 삼각형과 중복 표시가 없는 지붕을 확인할 수 있다.

`IfcCircleHollowProfileDef` 및 모서리 반경 0의 `IfcRectangleHollowProfileDef` 압출은 안팎 측벽과 고리형 캡을 닫힌 메시로 생성한다. `npm run demo:hollow-column`은 두 중공 기둥을 작은 건물 앞에 배치한다. [확대한 테스터 화면](docs/images/hollow-column-building-tester.jpg)에서 열린 상단을 확인할 수 있다.

`IfcRoundedRectangleProfileDef`는 네 모서리 호를 분할해 닫힌 단면 압출로 표시한다. `npm run demo:rounded-rectangle`의 [확대 화면](docs/images/rounded-rectangle-building-tester.jpg)에서 둥근 기둥을 확인할 수 있다.

직선 모서리 `IfcZShapeProfileDef` 압출도 지원한다. `npm run demo:z-column`은 서로 반대 방향으로 뻗는 플랜지를 가진 Z형강 기둥 건물을 만들며 테스터의 **Z형강 샘플**에서 9개 메시·124개 삼각형을 확인할 수 있다. [실제 테스터 화면](docs/images/z-column-building-tester.jpg)을 저장했다. 양수 모서리 반경은 미지원 진단으로 보고한다.

직선 모서리 `IfcCShapeProfileDef` 압출도 지원한다. `npm run demo:c-column`은 안쪽으로 접힌 두 립을 가진 C형강 기둥 건물을 만들며 테스터의 **C형강 샘플**에서 9개 메시·140개 삼각형을 확인할 수 있다. [실제 테스터 화면](docs/images/c-column-building-tester.jpg)을 저장했다. 립 길이가 벽 두께 이하인 경우와 양수 내부 필렛 반경은 진단한다.

직선 모서리 `IfcIShapeProfileDef` 압출도 지원한다. `npm run demo:i-column`은 I형강 기둥을 추가한 건물을 만들며 테스터의 **I형강 샘플**에서 9개 메시·140개 삼각형을 확인할 수 있다. [실제 테스터 화면](docs/images/i-column-building-tester.jpg)을 저장했다. 양수인 모서리 반경·플랜지 경사는 아직 미지원으로 진단한다.

닫힌 2D `IfcPolyline`을 OuterCurve로 가진 `IfcArbitraryClosedProfileDef` 압출도 지원한다. 볼록·오목 단면은 귀 절단 방식으로 삼각화하며 자기교차·중복·일직선 점은 진단한다. `npm run demo:polygon`은 오각형 기둥 건물을, `npm run demo:concave`는 파인 단면의 기둥 건물을 만든다. [볼록 단면 테스터 화면](docs/images/polygon-column-building-tester.jpg)과 [오목 단면 테스터 화면](docs/images/concave-column-building-tester.jpg)을 저장했다. 구멍·곡선 외곽선은 아직 처리하지 않는다.

`resolveIfcProductMeshesReport(entities)`는 여러 형상이 섞인 모델에서 지원하지 않거나 잘못된 제품·Body item의 오류를 `issues`로 분리하고, 해석 가능한 메시는 계속 반환한다. 테스터의 **진단** 탭과 JSON 보고서, `scene:inspect`가 이 결과를 사용한다. [부분 해석을 처음 검증한 화면](docs/images/mixed-profile-tester.jpg)은 당시 미지원이던 타원 프로파일을 건너뛴 기록이다. 현재 미지원 프로파일 회귀 시험에는 I형강 단면을 사용한다. 엄격한 `resolveIfcProductMeshes`는 잘못된 지원 형상에서 오류를 반환한다.

`resolveIfcMappedItem(entities, itemId)`은 IFC4의 2D·3D `IfcRepresentationMap`과 차원이 맞는 `IfcCartesianTransformationOperator`의 균일·비균일 변환으로 매핑 행렬을 만든다. Scene 해석기는 제품 배치, 매핑 대상, 매핑 원점의 역변환을 합성하고 중첩 매핑의 순환을 검사한다. 결과의 `itemId`는 제품에 연결된 매핑 인스턴스 ID이고 `sourceItemId`는 실제 형상 ID다. `npm run demo:mapped`는 원형 기둥을 3D 매핑하여 이동한 건물 fixture를 생성한다. **맵핑 샘플**의 [실제 테스터 화면](docs/images/mapped-column-building-tester.jpg)은 9개 메시·220개 삼각형이다. 2D 곡선 렌더링과 비직교 매핑 축은 아직 지원하지 않는다.

테스터는 IFC4 파일에서 제품에 연결된 삼각·다각형 메시, 지원되는 프로파일 압출과 3D 매핑을 Scene 해석기로 읽어 배치·프로젝트 길이 단위를 적용한 세계 미터 좌표로 표시한다. 모델의 배치·단위 해석을 지원하지 않거나 독립 face set만 있는 경우 원시 좌표 미리보기로 돌아가고 화면에 이유를 표시한다. 미리보기는 메시 40개, 점 100,000개, 삼각형 60,000개로 제한한다.

`validateStepEntityValues(model, entities)`는 컴파일된 IFC4 스키마의 속성 슬롯에 대해 기본 문자열·숫자·BOOLEAN/LOGICAL, ENUM, SELECT, Entity 참조와 중첩 집합의 크기·값 형식을 검사한다. 결과는 `issues`, `checkedAttributes`, `uncheckedAttributes`로 나뉜다. `scene:inspect` 출력에도 검사 결과를 포함하며 값 오류가 있으면 종료 코드 1을 반환한다. EXPRESS WHERE/UNIQUE 규칙과 수치 범위 제약은 아직 평가하지 않는다.

`validateIfcRelationships(entities)`는 공간 분해의 순환·중복 부모, 공간 포함·타입 할당 중복을 검사한다. 테스터 진단 탭과 JSON 보고서에 포함되며 [의도적으로 잘못된 건물 샘플과 실제 화면](docs/ifc4-relationship-validation.md)으로 확인할 수 있다.

`readIfcSpatialConnections(entities)`는 `IfcRelAggregates`, `IfcRelNests`, `IfcRelContainedInSpatialStructure`의 부모·자식 관계를 읽고 잘못된 파일의 중복 연결도 보존한다. 테스터의 선택 레코드에서 층·건물·부재를 링크로 따라갈 수 있다. [창에서 층으로 이동하는 실제 화면](docs/images/spatial-navigation-window.jpg).

테스터의 선택 레코드는 자신이 참조하는 ID와 자신을 참조하는 레코드를 함께 표시한다. 역참조 목록에서 관계 레코드의 타입을 확인하고 바로 이동할 수 있다. [창의 역참조 실제 화면](docs/images/incoming-references-window.jpg).

목록에서 제품을 고르면 해당 메시를 강조한다. 렌더링된 부재를 클릭하면 형상 항목 대신 제품 레코드를 선택하며, 카메라 회전 드래그는 선택을 바꾸지 않는다. [문 선택 실제 화면](docs/images/viewport-product-selection.jpg).

`readIfcTypeConnections(entities)`는 `IfcRelDefinesByType`의 관계 ID, 타입 객체 ID, 할당 부재 ID를 반환한다. 테스터에서 부재와 타입 객체 사이를 이동할 수 있다. [타입 속성 건물 실제 화면](docs/images/type-connection-building.jpg).

`readIfcGroupConnections(entities)`는 `IfcRelAssignsToGroup`과 factor형 관계에서 그룹·구성원 및 계수를 읽는다. `npm run demo:group-building`은 외피 벽·지붕·창을 그룹에 넣은 IFC를 생성한다. 테스터의 **외피 그룹 건물**에서 그룹과 부재를 링크로 따라갈 수 있다. [실제 그룹 탐색 화면](docs/images/group-building-navigation.jpg). 그룹의 자기 참조는 관계 진단에 표시한다.

`readIfcProductAssignments(entities)`는 `IfcRelAssignsToProduct`의 기준 제품과 할당 객체를 읽고 중복 관계를 보존한다. `npm run demo:product-assignment`은 두 출입구 기둥을 연결한 예제를 생성한다. 테스터의 **제품 할당 건물**에서 기준 제품과 할당 객체를 양방향 탐색할 수 있다. [실제 제품 할당 화면](docs/images/product-assignment-building.jpg). 제품의 자기 참조도 관계 진단에 표시한다.

`readIfcControlAssignments(entities)`는 `IfcRelAssignsToControl`의 비용·일정 등 제어 객체와 할당 객체 목록을 읽는다. `npm run demo:control-assignment`은 `IfcCostItem #101`을 출입구 기둥 `#73`, `#82`에 할당한 102레코드 건물을 생성한다. 테스터의 **비용 제어 할당**에서 양쪽으로 이동할 수 있다. [실제 비용 항목 화면](docs/images/control-assignment-building.jpg). 제어 객체의 자기 참조는 관계 진단에 표시한다.

`readIfcProcessAssignments(entities)`는 `IfcRelAssignsToProcess`의 공정 작업과 할당 객체, 선택적 작업 수량 참조를 읽는다. `npm run demo:process-assignment`은 설치 작업 `IfcTask #103`을 출입구 기둥 `#73`, `#82`에 할당한 104레코드 건물을 생성한다. 테스터의 **공정 작업 할당**에서 작업과 부재를 탐색할 수 있다. [실제 작업 화면](docs/images/process-assignment-building.jpg). 공정 작업의 자기 참조는 관계 진단에 표시한다.

`readIfcProcessSequences(entities)`는 `IfcRelSequence`의 선행·후행 작업, 순서 종류와 선택적 지연 시간을 읽는다. `npm run demo:process-sequence`는 기둥 설치 `#103` 뒤에 검사 `#105`가 시작되는 `FINISH_START` 관계를 가진 106레코드 건물을 생성한다. 테스터의 **공정 선후행**에서 양쪽 작업을 이동할 수 있다. [실제 선후행 화면](docs/images/process-sequence-building.jpg). 자기 연결과 순환 경로는 관계 진단에 표시한다.

`readIfcResourceAssignments(entities)`는 `IfcRelAssignsToResource`의 자원과 할당 작업·객체를 읽는다. `npm run demo:resource-assignment`는 인력 자원 `IfcLaborResource #107`을 기둥 설치 작업 `#103`에 연결한 108레코드 건물을 생성한다. 테스터의 **작업 자원 할당**에서 작업과 자원을 탐색할 수 있다. [실제 자원 화면](docs/images/resource-assignment-building.jpg). 자원의 자기 참조는 관계 진단에 표시한다.

`readIfcTaskSchedules(entities)`는 `IfcTask.TaskTime`을 따라 계획·실제 시작과 종료, 계획 기간, 완료 비율을 읽는다. `npm run demo:task-schedule`은 기둥 설치 작업 `#103`에 일정 `#109`(2026-12-14 09:00부터 2026-12-16 09:00까지, `P2D`)을 붙인 109레코드 건물을 생성한다. 테스터의 **작업 일정**에서 원본 날짜·기간을 표시하고 일정 레코드로 이동할 수 있다. [실제 일정 화면](docs/images/task-schedule-building.jpg).

`readIfcSystemServices(entities)`는 `IfcRelServicesBuildings`의 설비 시스템과 서비스 대상 건물·층 등 공간 요소를 읽는다. `npm run demo:system-service`는 급수 시스템 `#110`이 건물 `#13`과 지상층 `#15`을 서비스하는 111레코드 건물을 생성한다. 테스터의 **설비 서비스 공간**에서 시스템과 공간을 탐색할 수 있다. [실제 서비스 화면](docs/images/system-service-building.jpg). 한 시스템의 중복 서비스 관계는 진단한다.

`readIfcSystemNetworks(entities)`는 시스템의 서비스 공간, 그룹에 할당된 설비 부재, 부재에 소속된 포트, 그 포트 사이의 연결 관계를 합쳐 반환한다. `npm run demo:system-network`는 급수 시스템 `#110`과 배관 `#88`, `#89`, 포트 `#86`, `#87`, 포트 연결 `#92`를 갖는 112레코드 건물을 만든다. 테스터의 **급수 네트워크**에서 이 링크를 한 카드에서 따라갈 수 있다. [실제 네트워크 화면](docs/images/system-network-building.jpg).

네트워크 요약의 `portFlows`는 `IfcDistributionPort.FlowDirection`을 읽어 포트 ID와 `SOURCE`/`SINK` 등 방향을 함께 제공한다. 테스터 카드에서 `#86 SOURCE`, `#87 SINK`를 [실제 방향 화면](docs/images/system-port-flow.jpg)으로 확인했다.

`readIfcElementConnections(entities)`는 `IfcRelConnectsElements`와 경로·실현 부재 하위 관계에서 연결된 두 부재를 읽는다. `npm run demo:element-connection`은 뒷벽과 지붕을 연결한 건물을 만든다. 테스터의 **부재 연결 건물**에서 벽과 지붕을 양방향으로 이동할 수 있다. [실제 부재 연결 화면](docs/images/element-connection-building.jpg). 자기 연결도 관계 진단에 표시한다.

`IfcRelConnectsWithRealizingElements`의 `RealizingElements` 목록과 연결 종류 문자열도 이 API가 반환한다. 테스터는 실현 부재를 별도 링크로 보여 준다.

`IfcRelConnectsPathElements`의 두 연결 위치(`ATSTART`/`ATEND` 등)와 우선순위 목록도 읽는다. `npm run demo:path-connection`은 뒷벽·왼쪽 벽 접합부 예제를 만든다. [실제 경로 연결 화면](docs/images/path-connection-building.jpg). 우선순위 0~100 범위를 벗어나면 관계 진단에 표시한다.

`readIfcPortConnections(entities)`는 `IfcRelConnectsPorts`의 포트 간 연결 및 `IfcRelConnectsPortToElement`의 포트·설비 부재 연결을 읽는다. 연결을 실현하는 부재 ID도 반환한다. `npm run demo:port-connection`은 두 배관 세그먼트의 포트를 연결한 건물을 만든다. 테스터의 **설비 포트 연결** 샘플에서 포트 `#86`의 상대 포트 `#87`과 소속 배관 `#88`을 링크로 따라갈 수 있다. [실제 포트 연결 화면](docs/images/port-connection-building.jpg). 포트 자기 연결은 관계 진단에 표시한다.

`readIfcStructuralConnections(entities)`는 `IfcRelConnectsStructuralMember` 및 편심 연결 하위 관계에서 구조 부재·접점 ID와 선택적 지지 길이·조건 좌표계·구속 형상을 읽는다. `npm run demo:structural-connection`은 구조 부재 두 개가 접점 하나에 연결된 97레코드 건물을 생성한다. 테스터의 **구조 부재 접점** 샘플에서 접점 `#95`를 선택하면 부재 `#93`, `#94`로 이동할 수 있다. [실제 접점 탐색 화면](docs/images/structural-connection-building.jpg).

`readIfcStructuralActivities(entities)`는 `IfcRelConnectsStructuralActivity`의 대상 부재·접점, 구조 활동, 적용 하중을 읽는다. `npm run demo:structural-load`는 접점 `#95`에 점하중 `#98`과 활동 `#99`를 연결한 100레코드 예제를 생성한다. 테스터의 **구조 하중 연결**에서 세 레코드를 탐색할 수 있다. [실제 하중 탐색 화면](docs/images/structural-load-building.jpg). 하나의 구조 활동을 둘 이상의 대상에 할당하면 관계 진단에 표시한다.

구조 하중 레코드의 숫자 성분은 `loadComponents`로 반환하며 테스터에서 IFC 파일의 원본 단위로 표시한다. 예제의 `ForceZ=-12000`을 [실제 수치 화면](docs/images/structural-load-values.jpg)에서 확인했다. 표시 값은 프로젝트 단위 환산이나 구조 해석 결과 계산을 거치지 않는다.

개구부의 중복 절삭 관계와 부재의 중복 채움 관계도 검사한다. `npm run demo:invalid-opening-relations`는 건물 렌더링을 유지하면서 진단 2건을 표시한다. [테스터 화면과 검사 범위](docs/ifc4-opening-relationship-validation.md)에 기록했다.

기본 값 검사에는 파일 전체 `GlobalId` 중복 진단도 포함된다. [중복 ID 건물과 테스터 화면](docs/ifc4-globalid-uniqueness.md)에서 건물 렌더링을 유지하며 오류를 확인했다.

테스터도 IFC4 파일에서 같은 부분 값 검사를 실행해 확인한 속성·오류·미검사 개수를 보여준다. 진단 탭과 JSON 보고서에는 Entity ID와 속성 경로가 포함된다. [잘못된 프로파일 값을 넣은 IFC의 실제 진단 화면](docs/images/value-diagnostic-tester.jpg)에서는 정상 건물 8개 메시가 유지되고 값 오류와 형상 오류가 각각 1개 표시된다.

`@jakkelab-aec/ifc-properties`의 `createPropertySetEntities`는 단일·목록·열거형 속성과 `IfcPropertySet` 관계를 만든다. `createElementQuantityEntities`는 길이·면적·체적·개수·중량·시간 수량과 `IfcElementQuantity` 관계를 만든다. 두 API 모두 호출자가 고유 GlobalId와 연속 Entity ID 시작값을 전달한다. 프로젝트 단위가 설정되어 있으면 개별 수량 단위를 생략할 수 있다. 다른 Quantity Entity와 복잡한 속성은 후속 범위다.

`readIfcProductProperties(entities, productId)`는 직접·타입 상속 Pset/Qto의 지원 속성과 여섯 종류 수량을 읽고 미지원 항목을 진단한다. 숫자는 IFC에 저장된 단위 그대로 반환한다. `npm run demo:quantity-mix`는 바닥에 Pset·Qto 2개와 항목 9개를 붙인 건물을 만든다. 테스터의 **개수·중량·시간 Qto** 샘플에서 `#24`를 선택하면 [Qto 화면](docs/images/quantity-mix-building-tester.jpg)을 볼 수 있다. 자세한 값 매핑은 [수량 개발 기록](docs/ifc4-quantity-count-weight-time.md)에 있다.

`IfcPhysicalComplexQuantity`도 중첩 Qto 그룹으로 읽어 `children` 계층과 구분·품질·용도 정보를 보존한다. `npm run demo:complex-quantity`와 테스터의 **중첩 수량** 샘플에서 [건물 실측 화면](docs/images/complex-quantity-building-tester.jpg)을 확인할 수 있다. [구현 기록](docs/ifc4-complex-quantity.md)에 범위가 정리되어 있다.

`createElementQuantityEntities`는 `{ kind: "complex", discrimination, quantities }`와 선택적 품질·용도로 중첩 Qto를 작성한다. `npm run demo:complex-quantity-writer`와 테스터의 **중첩 수량 Writer** 샘플에서 [작성·왕복 기록](docs/ifc4-complex-quantity-writer.md)을 재현할 수 있다.

`IfcPropertyBoundedValue`도 작성·조회한다. `kind: "bounded"` 명세는 같은 타입의 상한·하한·선택적 기준값을 받으며 Reader 결과의 `bounds`와 `value`에 보존한다. [범위 속성 개발 기록](docs/ifc4-bounded-properties.md)과 [테스터 화면](docs/images/bounded-property-building-tester.jpg)에 재현 방법이 있다.

`IfcPropertyTableValue`는 `kind: "table"` 명세의 두 열을 값 쌍으로 저장하고 Reader의 `table.rows`로 반환한다. [표 속성 개발 기록](docs/ifc4-table-properties.md)과 [테스터 화면](docs/images/table-property-building-tester.jpg)을 참조할 수 있다.

`IfcArbitraryProfileDefWithVoids`의 닫힌 polyline 외곽·복수 구멍을 가진 압출도 렌더링한다. [다중 구멍 프로필 구현 기록](docs/ifc4-arbitrary-profile-voids.md)과 [건물 테스터 화면](docs/images/void-profile-building-tester.jpg)에 지원 범위와 재현 방법이 있다.

재료 Reader는 `IfcMaterialList`의 개별 재료도 순서대로 반환한다. [재료 목록 개발 기록](docs/ifc4-material-list.md)과 [테스터 화면](docs/images/material-list-building-tester.jpg)을 참조할 수 있다.

`IfcTriangulatedFaceSet`의 `IfcIndexedColourMap`도 삼각형별 RGB·불투명도로 렌더링한다. [면별 색상 구현 기록](docs/ifc4-indexed-colour-map.md)과 [테스터 지붕 화면](docs/images/indexed-colour-building-tester.jpg)을 참조할 수 있다.

`IfcPolygonalFaceSet`의 면별 색도 다각형 삼각화 결과에 보존한다. [다각형 색상 구현 기록](docs/ifc4-polygon-colour-map.md)과 [테스터 화면](docs/images/polygon-colour-building-tester.jpg)에 재현 방법이 있다.

`IfcSweptDiskSolid`의 직선 3D polyline 경로를 닫힌 원형 또는 중공 배관 메시로 만든다. [배관 형상 구현 기록](docs/ifc4-swept-disk.md)과 [작은 건물 테스터 화면](docs/images/swept-disk-building-tester.jpg)에 지원 범위와 재현 방법이 있다.

꺾인 3D polyline 배관도 공유 링 근사로 표시한다. [꺾인 배관 구현 기록](docs/ifc4-bent-pipe.md)과 [테스터 화면](docs/images/bent-pipe-building-tester.jpg)을 참조할 수 있다.

`readIfcProductClassifications`는 제품과 타입 객체의 IFC4 분류 관계를 따라 코드 계층을 읽는다. [분류 조회 구현 기록](docs/ifc4-classification.md)과 [바닥 분류 테스터 화면](docs/images/classification-building-tester.jpg)을 참조할 수 있다.

`createClassificationEntities`는 분류 체계, 상위에서 하위로 이어지는 코드 참조, 제품·타입 할당 관계를 연속 ID로 생성한다. `npm run demo:classification-writer`와 테스터의 **분류 Writer** 샘플에서 [Writer 구현 기록](docs/ifc4-classification-writer.md)을 재현할 수 있다.

`readIfcProductDocuments`는 제품과 타입 객체의 `IfcRelAssociatesDocument`를 읽어 식별자·이름·개정·위치를 반환한다. [문서 관계 구현 기록](docs/ifc4-documents.md)과 [테스터 화면](docs/images/document-building-tester.jpg)을 참조할 수 있다.

`createDocumentEntities`는 문서 정보·참조·제품 또는 타입 할당 관계를 작성한다. `npm run demo:document-writer`와 테스터의 **문서 Writer** 샘플에서 [Writer 구현 기록](docs/ifc4-document-writer.md)을 재현할 수 있다.

`IfcPropertyReferenceValue`는 Pset에서 재료·분류·문서 등 IFC 객체를 가리키는 속성으로 읽는다. [참조 속성 구현 기록](docs/ifc4-reference-properties.md)과 [테스터 화면](docs/images/reference-property-building-tester.jpg)을 참조할 수 있다.

`createPropertySetEntities`는 `{ kind: "reference", targetId, usageName? }` 명세로 같은 속성을 작성한다. `npm run demo:reference-property-writer`는 건물 바닥의 재료·분류·문서 참조를 생성한다. [Writer 구현 기록](docs/ifc4-reference-properties-writer.md)과 [테스터 화면](docs/images/reference-property-writer-building-tester.jpg)을 참조할 수 있다.

`IfcComplexProperty`는 Pset 안의 중첩 속성 그룹으로 읽어 `children` 계층과 `UsageName`을 보존한다. 테스터의 **중첩 속성** 샘플과 [구현 기록](docs/ifc4-complex-property.md)에서 2단계 건물 속성을 확인할 수 있다.

`createPropertySetEntities`는 `{ kind: "complex", usageName, properties }`로 중첩 속성도 작성한다. `npm run demo:complex-property-writer`와 테스터의 **중첩 속성 Writer** 샘플에서 [작성·왕복 기록](docs/ifc4-complex-property-writer.md)을 재현할 수 있다.

같은 Reader는 `IfcPropertyListValue`와 `IfcPropertyEnumeratedValue`의 같은 타입 값 목록을 순서대로 읽는다. 열거 참조가 있으면 선택 값의 허용 목록 포함 여부를 검사한다. `createPropertySetEntities`도 목록·열거형 속성 Entity를 연속 ID로 작성한다. `npm run demo:property-values`와 테스터의 **목록·열거 속성** 샘플에서 [Writer→Reader 왕복 화면](docs/images/property-values-writer-tester.jpg)을 확인할 수 있다.

타입 객체의 `HasPropertySets`도 `IfcRelDefinesByType` 관계로 따라간다. 각 세트에 `source`와 `typeObjectId`를 표시하며 직접 값과 타입 값을 별도로 보존한다. `npm run demo:typed-properties`는 `FireRating=120min` 타입 Pset을 가진 건물을 만들고, 테스터의 **타입속성 샘플**에서 [실제 화면](docs/images/typed-property-building-tester.jpg)을 확인할 수 있다.

`readIfcProductMaterials(entities, productId)`는 직접·타입 재료 관계에서 단일 `IfcMaterial`과 `IfcMaterialLayerSet`/Usage 층을 읽는다. 층 두께는 IFC에 저장된 길이 단위 그대로 반환한다. `npm run demo:materials`와 테스터의 **재료 샘플**에서 바닥 콘크리트와 벽돌·단열 벽 구성을 확인할 수 있다. [벽 재료 테스터 화면](docs/images/material-layer-building-tester.jpg)을 저장했다.

`createMaterialEntities`는 단일 `IfcMaterial`과 제품·타입 `IfcRelAssociatesMaterial`을 작성한다. `npm run demo:material-writer`와 테스터의 **재료 Writer** 샘플에서 [작성·왕복 기록](docs/ifc4-material-writer.md)을 재현할 수 있다.

`createMaterialLayerSetEntities`는 순서가 있는 재료층, 층 집합과 사용 방향, 제품·타입 할당을 작성한다. `npm run demo:material-layer-writer`와 테스터의 **벽 재료층 Writer** 샘플에서 [벽돌·단열층 기록](docs/ifc4-material-layer-writer.md)을 재현할 수 있다.

`createMaterialListEntities`는 재료 이름 목록을 `IfcMaterialList`와 제품·타입 할당으로 작성한다. 기존 `npm run demo:material-list` 샘플을 이 API로 재생성해 같은 IFC 해시를 확인했다. [Writer 기록](docs/ifc4-material-list-writer.md)과 [테스터 사진](docs/images/material-list-writer-building-tester.jpg)을 참조할 수 있다.

`createMaterialConstituentSetEntities`는 이름·재료·선택적 분율로 구성 재료 집합을 작성한다. 기존 `npm run demo:material-constituents` 샘플을 재생성해 같은 IFC 해시를 확인했다. [구성 재료 Writer 기록](docs/ifc4-material-constituent-writer.md)과 [테스터 사진](docs/images/material-constituent-writer-building-tester.jpg)을 참조할 수 있다.

`compressIfcGuid(crypto.randomUUID())`는 표준 UUID를 22자리 IFC GlobalId로 변환한다. `expandIfcGuid`는 역변환한다. 데모 fixture의 고정 ID는 재현성 확보용이므로 서로 다른 실제 모델에서는 새 UUID를 생성해야 한다.

RWDesigner의 glTF JSON 또는 GLB 내보내기 파일은 정적 삼각 메시 변환기로 IFC4 형상 테스트에 사용할 수 있다. 원본 좌표가 밀리미터인 경우 기본 배율 `0.001`을 적용하여 IFC의 미터 좌표로 기록한다.

~~~sh
npm run convert:gltf -- path/to/export.gltf generated/rw-object.ifc

# 표준 Y-up·미터 glTF 입력
npm run convert:gltf -- path/to/standard.gltf generated/standard.ifc 1 Y
~~~

현재 변환기는 glTF 2.0의 내장 base64 버퍼, 같은 폴더 아래의 상대 경로 `.bin` 버퍼 또는 GLB BIN 청크, `TRIANGLES`·`TRIANGLE_STRIP`·`TRIANGLE_FAN` primitive, POSITION, 정수 index, 희소 accessor, 노드 변환, 정적 morph POSITION 가중치 및 재료의 단색 `baseColorFactor`를 처리한다. 선형 RGB를 IFC 표시 색상으로 변환하고 `BLEND` alpha를 투명도로 기록한다. 닫힌 메시의 `IfcTriangulatedFaceSet.Closed` 값을 판정한다. CLI의 세 번째 선택 인수는 원본 좌표 한 단위당 미터 수(기본 `0.001`), 네 번째는 원본 위쪽 축 `Y` 또는 `Z`(기본 `Z`)다. 표준 glTF의 미터·Y-up 입력에는 `1 Y`를 지정한다. 텍스처·정점 색상·금속성·거칠기, 부재의 RWDesigner 고유 의미 정보, 스키닝, 애니메이션, 원격 버퍼는 옮기지 않는다. 메시 이름을 `IfcBuildingElementProxy` 이름으로 저장한다. [빨간 보강빔의 실제 테스터 화면](docs/images/gltf-material-beams.jpg). 기본 변환 결과는 형상 왕복 테스트용이며 IFC 의미 모델의 적합성 보증은 아니다.

@jakkelab-aec/ifc-step-reader의 readStepFile(source, model)은 파일 구조와 스키마 식별자를 검사하고 알려진 단순 Entity의 위치별 값을 속성 이름에 연결한다. 모르는 Entity는 `unknownRecords`에 레코드 원문 구간으로 남긴다. Writer의 네 번째 인수 `{ opaqueRecords: result.unknownRecords }`로 내부 주석까지 재출력할 수 있다. HEADER와 파일 전체 레이아웃의 바이트 무손실 왕복은 아니다. Reader와 Writer 모두 속성 타입·관계·제약을 검증하지 않는다.

~~~sh
npm run references:fetch
npm run demo:write
npm run demo:project
npm run demo:building
npm run dev:tester
~~~

~~~sh
npm run references:fetch
npm run schema:generate
~~~

`IfcEllipseProfileDef`의 두 반지름과 2D 프로파일 배치를 적용한 타원 압출도 지원한다. `npm run demo:ellipse`는 타원 기둥 건물 fixture를 만들며, 테스터의 **타원 샘플**에서 9개 메시·220개 삼각형을 확인할 수 있다. [실제 테스터 화면](docs/images/ellipse-column-building-tester.jpg)을 저장했다.

## 개발용 IFC 파일 테스터

기존 DXF 엔진 테스터의 작업 흐름을 참고하여 별도 Vite·React·Three.js 프론트엔드를 마련했다. 라이브러리의 STEP 구조 검사 패키지를 사용하고 파일 읽기와 분석은 브라우저 워커에서 수행한다.

~~~sh
npm ci
npm run dev:tester
~~~

브라우저에서 http://127.0.0.1:5174/ 를 연다. IFC 파일을 끌어다 놓거나 IFC 열기를 누를 수 있다. 건물·압출·기둥·맵핑·프로젝트·메시 샘플을 제공한다. Entity 종류·개수, 참조, 구조·형상 진단, HEADER, 원문 레코드를 탐색하고 분석 JSON을 저장할 수 있다. 지원되는 IFC4 제품 형상을 세계 미터 좌표로 미리 본다.

![작은 건물 IFC를 테스터에서 표시한 화면](docs/images/small-building-tester.jpg)

![프로젝트 IFC 예제를 테스터에서 표시한 화면](docs/images/ifc-project-tester.jpg)

개발 과정과 검증 화면은 [IFC SDK 개발 스페이스](https://chatgpt.com/space/page_6b1a9d5014208191ad9d1b8ccb49a4b0)의 개발 로그에서도 확인할 수 있다.

현재 테스터는 STEP 파일 경계와 레코드·참조의 구조 검사 및 제한된 IFC4 형상 미리보기를 제공한다. 구조 진단은 EXPRESS 타입·IFC 관계 적합성 판정이 아니며, 일반 IFC 형상 종류를 모두 렌더링하지 않는다. 샘플 IFC는 뷰포트 검사용 합성 데이터다. 파일 크기는 32 MiB, 탐색 가능한 레코드는 50,000개로 제한한다.

~~~sh
npm run typecheck:tester
npm run build:tester
~~~

## 개발 방향

범용 SDK를 독립 패키지로 개발한다. 현재 IFC4 Writer·Reader, 일부 의미 해석과 형상 Scene IR, Three.js 기반 독립 테스터를 함께 확장하고 있다. 다음 단계는 지원하는 IFC4 형상·속성 범위를 넓히고 실물 모델의 왕복 검증을 강화하는 것이다. 회사 전용 매핑 및 산출 규칙은 이 저장소에 포함하지 않는다.

진행 상태는 [STATUS.md](STATUS.md), 구조는 [docs/architecture.md](docs/architecture.md), 공식 자료는 [references/manifest.json](references/manifest.json)을 참고한다. 이전 ChatGPT 체크포인트와의 비교는 [docs/checkpoint-001-review.md](docs/checkpoint-001-review.md)에 기록했다. 초기 GitHub Packages 범위와 이름은 정했으며 라이선스는 `UNLICENSED`다. 실제 게시 여부는 레지스트리에서 확인한다.

`npm run demo:2d-placement`는 IFC4 `IfcAxis2Placement2D`로 건물을 XY 평면에서 90° 회전하고 이동한 재현용 파일을 만든다. 테스터의 **2D 배치 샘플**에서 8개 메시와 96개 삼각형을 확인할 수 있다. [실제 테스터 화면](docs/images/2d-placement-building-tester.jpg)을 저장했다.

`IfcTShapeProfileDef`의 직선 모서리 단면 압출을 지원한다. `npm run demo:t-column`의 T형강 기둥 건물은 9개 메시·124개 삼각형으로 표시되며 [테스터 화면](docs/images/t-column-building-tester.jpg)에 기록했다. 모서리 반경과 경사는 아직 진단 대상으로 남긴다.

`IfcLShapeProfileDef`의 직선 모서리 단면 압출을 지원한다. `npm run demo:l-column`의 L형강 기둥 건물은 9개 메시·116개 삼각형으로 표시되며 [테스터 화면](docs/images/l-column-building-tester.jpg)에 기록했다. 폭이 누락되면 임의의 치수를 가정하지 않고 오류로 진단한다.

`IfcUShapeProfileDef`의 직선 모서리 채널 단면 압출도 지원한다. `npm run demo:u-column`의 U형강 기둥 건물은 9개 메시·124개 삼각형으로 표시되며 [테스터 화면](docs/images/u-column-building-tester.jpg)에 기록했다.

`IfcTrapeziumProfileDef`의 윗변 오프셋을 적용한 사다리꼴 압출도 지원한다. `npm run demo:trapezium`의 기둥 건물은 9개 메시·108개 삼각형이며 [테스터 화면](docs/images/trapezium-column-building-tester.jpg)에 기록했다.

`IfcFacetedBrep`의 `IfcClosedShell` → `IfcFace` → `IfcFaceOuterBound` → `IfcPolyLoop`를 읽어 평면 면을 삼각화한다. `npm run demo:brep`는 지붕을 6면 BRep로 만든 87개 레코드 건물을 출력한다. [실제 테스터 화면](docs/images/faceted-brep-building-tester.jpg)을 저장했다.

`readIfcProductMaterials`는 `IfcMaterialProfileSet`과 Usage 관계도 읽는다. `npm run demo:material-profiles`는 강재 단면 세트가 연결된 건물 파일을 만든다. 테스터의 **단면재료 샘플**에서 제품 `#34`를 선택하면 단면 이름·프로파일 ID·재료 ID를 확인할 수 있다. [실제 화면](docs/images/material-profile-building-tester.jpg)을 저장했다.

`createMaterialProfileSetEntities`는 기존 단면 ID를 받아 IFC4 단면 재료·집합·Usage·제품 할당을 생성한다. [Writer 검증 기록](docs/ifc4-material-profile-writer.md)에는 샘플 재생성 결과와 테스터 사진이 있다.

`IfcMaterialConstituentSet`의 구성재료와 분율도 읽는다. `npm run demo:material-constituents`의 건물 파일을 테스터의 **구성재료 샘플**로 열고 제품 `#39`를 선택하면 프레임 30%·유리 70%를 확인할 수 있다. [실제 화면](docs/images/material-constituent-building-tester.jpg)을 저장했다.

`IfcRevolvedAreaSolid`의 직사각형 AREA 단면을 XY 평면 축 주위로 회전해 전체·부분 회전체를 렌더링한다. `npm run demo:revolved`의 지붕 링 건물은 9 메시·352 삼각형이며 [테스터 화면과 지원 범위](docs/ifc4-revolved-area-solid.md)에 기록했다.

원형 AREA 단면도 회전해 토러스를 만든다. `npm run demo:circular-revolved`의 건물은 9 메시·1,632 삼각형이며 [실제 테스터 화면](docs/ifc4-circular-revolution.md)을 저장했다.

타원 AREA 단면의 두 반경을 적용한 회전체도 지원한다. `npm run demo:elliptical-revolved`의 건물은 9 메시·1,632 삼각형이며 [실제 테스터 화면](docs/ifc4-elliptical-revolution.md)을 저장했다.

닫힌 `IfcPolyline`의 임의 다각형 AREA 단면도 회전한다. 오목한 단면의 부분 회전 끝면도 삼각화한다. `npm run demo:arbitrary-revolved`의 건물은 9 메시·480 삼각형이며 [실제 테스터 화면](docs/ifc4-arbitrary-revolution.md)을 저장했다.

`IfcCartesianPointList2D`를 참조하는 `IfcIndexedPolyCurve`의 닫힌 직선 점열도 압출과 회전체 단면으로 읽는다. `npm run demo:indexed-revolved`의 80 레코드 건물은 9 메시·480 삼각형이며 [테스터 화면과 지원 범위](docs/ifc4-indexed-polycurve-profile.md)를 저장했다.

명시적인 `IfcLineIndex` 여러 구간도 연속성과 폐합을 검사해 단면을 만든다. `npm run demo:segmented-revolved`의 건물은 9 메시·480 삼각형이며 [테스터 사진과 진단 범위](docs/ifc4-line-index-profile.md)를 저장했다.

세 점 `IfcArcIndex`의 원호도 곡선으로 근사해 단면에 연결한다. `npm run demo:arc-revolved`의 건물은 9 메시·992 삼각형이며 [테스터 사진과 지원 범위](docs/ifc4-arc-index-profile.md)를 저장했다.

`npm run demo:semantic-building`은 작은 건물의 바닥·지붕·벽·문을 `IfcSlab`·`IfcWall`·`IfcDoor`로 쓴다. 테스터에서 9 메시·108 삼각형, 진단 0건과 지붕·문 색상을 확인했다. [재현 방법과 실제 화면](docs/ifc4-semantic-building.md)을 저장했다.

`npm run demo:opening-building`은 앞벽 조립 요소에 `IfcOpeningElement`를 절삭 관계로, `IfcDoor`를 채움 관계로 연결한다. 79 레코드 건물은 9 메시·108 삼각형으로 표시되며 [관계 레코드와 실제 화면](docs/ifc4-opening-building.md)에 기록했다.

`npm run demo:window-building`은 오른쪽 벽에 실제 창 자리를 비우고 파란 `IfcWindow`를 추가한다. 91 레코드 건물은 10 메시·140 삼각형이며 [창 객체와 건물 렌더링 화면](docs/ifc4-window-building.md)에 기록했다.

창 유리의 `IfcSurfaceStyleShading.Transparency=0.55`도 테스터 불투명도 0.45로 표시한다. [실제 화면](docs/ifc4-window-glazing.md)에 스타일 레코드와 건물을 함께 저장했다.

`readIfcOpeningConnections`로 개구부별 절삭·채움 관계를 읽는다. 테스터에서 문이나 창을 선택하면 연결된 요소로 이동할 수 있고 JSON 검사 보고서에도 관계가 포함된다. [실제 테스터 화면](docs/ifc4-opening-navigation.md)을 저장했다.

제품 형상의 `IfcStyledItem` → `IfcSurfaceStyle` → `IfcSurfaceStyleShading`/Rendering → `IfcColourRgb`를 읽어 테스터 재질에 표면색을 적용한다. `npm run demo:styled`는 붉은 지붕과 황금색 출입구 상부를 가진 건물을 만든다. [실제 렌더링 화면](docs/images/styled-building-tester.jpg)을 저장했다.

같은 표면 스타일의 `Transparency`를 Three.js 불투명도로 변환한다. `npm run demo:transparent`는 지붕 투명도 0.45를 가진 건물을 만들며 [테스터 화면](docs/images/transparent-building-tester.jpg)에서 내부가 지붕을 통해 보인다.

## GitHub Packages 배포 준비

~~~sh
npm ci
npm run references:fetch
npm run release:verify
npm pack --dry-run --workspace @jakkelab-aec/ifc-engine-ts
npm run publish:github
~~~

`publish:github`는 하위 패키지 8개와 통합 진입점을 의존성 순서로 게시한다. GitHub Packages에 게시하려면 `@jakkelab-aec` 범위의 쓰기 권한이 있는 npm 인증이 필요하다. 설정 파일에는 토큰을 넣지 않는다.

배포 패키지에는 공식 IFC EXPRESS 원본이나 생성 스키마 JSON을 넣지 않는다. Reader/Writer 사용자는 `parseSchema`와 `compileSchema`로 별도 확보한 IFC4 스키마를 컴파일해야 한다.
