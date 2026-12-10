# ADR 0001 · IFC4를 첫 대상 스키마로 사용

상태: 채택 · 2026-12-10

첫 Writer의 대상은 IFC4 ADD2 TC1(4.0.2.1)로 고정한다. 초기 계획의 실용 목표가 IFC4 Writer이고, buildingSMART에서 공식 릴리스로 관리한다. 스키마 파일은 Git에 넣지 않고 buildingSMART 공개 저장소의 커밋과 SHA-256으로 재현한다.

IFC4.3과 IFC2x3는 별도 스키마 생성 및 fixture 검증 후 추가한다. 대상 CDE의 실제 지원 버전은 Writer 통합 시험 전에 확인한다.
