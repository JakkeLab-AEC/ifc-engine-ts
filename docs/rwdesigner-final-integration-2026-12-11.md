# RWDesigner 최종 IFC 통합 검증

2026-12-11에 RWDesigner 통합 앱에서 보강빔 H 400×200 객체 2개를 새로 내보냈다. UI 시험은 PASS였고 glTF의 메시와 블록이 각각 2개였으며 UI 오류나 대화상자는 없었다. 같은 glTF를 이 저장소의 `convert:gltf` CLI로 IFC4로 변환해 테스터에 직접 열었다.

| 단계 | 확인 결과 |
| --- | --- |
| RWDesigner UI 내보내기 | 보강빔 2개, glTF 메시 2개·블록 2개, PASS |
| IFC 변환 및 `scene:inspect` | DATA 레코드 35개, 지원 메시 2개, 삼각형 88개, 미지원 레코드 0개, 메시·값·관계 오류 0개 |
| 테스터 화면 | 2 mesh · 88 triangles, IFC4, DATA 레코드 35개, 구조 오류 0개, 값 속성 93개 확인·오류 0개·미검사 0개 |

![RWDesigner 보강빔 2개를 IFC 테스터에서 렌더링한 화면](images/rwdesigner-final-integration.jpg)

재현 명령:

```powershell
# RWDesigner 통합 앱 저장소에서 실행
.\node_modules\.bin\electron.cmd scripts/tests/check-reinforcement-beam-ui.cjs

# ifc-engine-ts 저장소에서 실행. 아래 입력 파일은 위 시험이 만든 결과다.
npm run convert:gltf -- "F:\JakkeLab\01_DEV\01_Project\RWApps\rwdesigner-integration-migration\rwdesigner-integrated\node_modules\.cache\reinforcement-beam-ui\reinforcement-beams.gltf" "generated\rwdesigner-beams.ifc"
npm run scene:inspect -- generated/rwdesigner-beams.ifc
npm run dev:tester
```

테스터에서 `generated/rwdesigner-beams.ifc`를 열면 두 빨간 보강빔을 볼 수 있다. 이 시험의 IFC는 정적 삼각 메시를 `IfcBuildingElementProxy`로 옮긴 결과이며, RWDesigner의 보강 상세 의미 모델까지 보존했다는 뜻은 아니다. 생성 IFC와 원본 glTF는 Git에서 제외된 로컬 시험 산출물이다.
