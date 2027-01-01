# Changelog

All notable changes to **ClipHear-Cam** will be documented in this file.

## [1.2.0] - 2027-01-01
### Added
- **허용 범위 가드 (`15초 이하`)**: A-B 구간 길이 및 허용 범위 이내 여부를 실시간 표시하고 초과 시 `[15초로 맞추기]` 버튼 제공.
- **원본 유지 연속 구간 정리 (`[구간 추출 → 보관함]`)**: 긴 영상 원본을 유지한 채 A-B 구간만 잘라내어 보관함에 여러 개 연속으로 저장 가능 (`[이 구간만 남기기]` 교체 모드와 분리 제공).
- **미세 조정 & 패딩**: 시작점 A·종료점 B `±0.2초` 미세 조정 버튼 및 앞뒤 `0.25초` 여백 자동 포함 옵션(`computeEffectiveTrimRange`) 추가.
- **촬영 상한 확대**: 앱 내 저해상도 촬영(`CameraRecorderModal`) 최대 녹화 시간을 `60초`에서 `180초(3분)`로 확대.

## [1.1.1] - 2027-01-01
### Fixed
- **오디오 무음 현상 해결 (`pickSupportedVideoRecorderMime`)**: Chrome/Android 등에서 MP4 인코더가 오디오 트랙을 누락하는 문제를 막기 위해 Apple WebKit(Safari) 외 브라우저에서는 `video/webm;codecs=vp8,opus`를 우선 선택하도록 수정.
- **구간 잘라내기 오디오 캡처 안정화 (`trimAndCompressVideo`)**: 숨김 DOM 마운트, 재생 시작 후 녹화 개시, `AnalyserNode` 실음향 검증 적용 및 인코더가 오디오를 누락할 경우 해당 구간의 `WAV` 오디오를 자동 추출해 동기화 재생·저장·AI 분석에 활용하도록 보강.
- **촬영 모달 마이크 모니터링**: `CameraRecorderModal`에 실시간 마이크 트랙 상태 및 입력 레벨 미터 추가.
- **음소거 상태 초기화**: `VideoPlayer`에서 다른 영상이나 보관함 클립 전환 시 음소거 상태를 자동으로 해제.

## [1.1.0] - 2027-01-01
### Added
- **앱 내 저해상도 촬영 모드 (`CameraRecorderModal`)**: `360p` / `480p` 해상도와 낮은 비트레이트로 바로 촬영해 15초 기준 약 1~2MB로 가볍게 저장.
- **반복 구간 잘라내기 (`trimAndCompressVideo`)**: 설정한 `[시작점 A]`~`[종료점 B]` 구간만 남기고 앞뒤를 잘라낸 저해상도 클립으로 변환.
- **대용량 영상 자동 오디오 추출 (`extractAudioWav`)**: 14.5MB 초과 영상도 브라우저에서 16kHz 모노 WAV 오디오만 추출(A-B 구간 설정 시 해당 구간만)해 Gemini AI 분석 지원.
- **내 학습 보관함 (`libraryDb.ts`)**: 브라우저 IndexedDB에 특정 영상, A-B 반복 지점, 배속, AI 분석 결과를 함께 저장해 오프라인에서 다시 불러와 반복 청취 가능 및 파일 다운로드 지원.
- **사용 설명서 & 버전 관리**: 상단 사용 설명서 모달(`GuideModal`), 앱 버전 표기(`v1.1.0`), `README.md` 및 `CHANGELOG.md` 추가, 서비스 워커 캐시(`cliphear-cam-v3`) 갱신.

## [1.0.0] - 2027-01-01
### Added
- 모바일 우선 다크 모드 UI 및 카메라/갤러리 영상 입력 (`URL.createObjectURL` 클라이언트 메모리 처리).
- 피치 유지(`preservesPitch = true`) 슬로우 모션(`0.5x`, `0.7x`, `0.85x`, `1.0x`), `-1s`/`-2s` 뒤로가기, 정밀 A-B 구간 반복 플레이어.
- Gemini 멀티모달(`gemini-2.5-flash` 등) 대사·한글 음절·연음/축약 포인트 분석 및 `localStorage` 설정 모달.
- PWA(`manifest.json`, `sw.js`, 아이콘) 및 GitHub Pages 자동 배포(`.github/workflows/deploy.yml`).
