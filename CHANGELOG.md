# Changelog

All notable changes to **ClipHear-Cam** will be documented in this file.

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
