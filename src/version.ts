export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const APP_VERSION = '1.3.0';

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: '1.3.0',
    date: '2027-01-02',
    changes: [
      '앱 내 녹화/잘라내기 파일의 MIME 코덱 파라미터(`;codecs=...`) 제거로 Gemini AI 분석 HTTP 400 오류 해결',
      '앱 내 카메라 녹화 시 표준 마이크 입력(`audio: true`), 프리뷰/미터 트랙 분리, 녹화 후 실제 음성 검증, Chrome WebM 길이(`Infinity`) 보정 적용',
      '영상 없이 음성(22.05kHz PCM WAV)만 녹음하거나 선택한 영상에서 소리만 추출해 등록·반복·자르기·AI 분석하는 [영상 없이 소리만 등록 모드] 설정 추가'
    ]
  },
  {
    version: '1.2.0',
    date: '2027-01-01',
    changes: [
      'A-B 구간 허용 정리 범위(15초 이하) 실시간 표시 및 초과 시 [15초로 맞추기] 자동 조정 추가',
      '긴 원본 영상을 유지한 채 선택한 A-B 구간만 여러 개 연속으로 잘라 저장하는 [구간 추출 → 보관함] 모드와 [이 구간만 남기기] 분리 제공',
      'A·B 시점 ±0.2초 미세 조정 버튼 및 대사 잘림 방지를 위한 앞뒤 0.25초 여백 포함 옵션 추가',
      '앱 내 저해상도 촬영 최대 녹화 시간을 60초에서 180초(3분)로 확대'
    ]
  },
  {
    version: '1.1.1',
    date: '2027-01-01',
    changes: [
      'Chrome/Android 환경에서 MediaRecorder 오디오 누락 방지를 위해 WebM(VP8/Opus) 우선 선택으로 코덱 순서 개선 (Safari는 MP4 유지)',
      'A-B 구간 잘라내기 시 DOM 마운트 및 재생 후 녹화 시작, AnalyserNode 오디오 검증 및 무음 시 별도 WAV 오디오 자동 연결 보강',
      '저해상도 촬영 모달에 실시간 마이크 입력 레벨 미터 추가',
      '새 영상이나 보관함 클립을 불러올 때 플레이어 음소거(Mute) 상태 자동 초기화'
    ]
  },
  {
    version: '1.1.0',
    date: '2027-01-01',
    changes: [
      '앱 내 저해상도(360p/480p) 직접 촬영 모드 추가 (용량 절감 및 빠른 AI 분석)',
      'A-B 반복 구간만 남기고 앞뒤 불필요한 구간을 잘라내는 저해상도 트리밍 기능 추가',
      '14.5MB 초과 대용량 영상에서도 자동으로 오디오(16kHz 모노 WAV)를 추출해 AI 분석 지원',
      '브라우저 IndexedDB 기반 내 학습 보관함(영상 · A-B 구간 · 배속 · AI 분석 결과 저장/복원) 추가',
      '앱 내 사용 설명서 모달, 버전 표시 및 CHANGELOG/README 문서 추가'
    ]
  },
  {
    version: '1.0.0',
    date: '2027-01-01',
    changes: [
      'ClipHear-Cam 초기 릴리즈 (영상 입력, 피치 유지 슬로우 모션, A-B 구간 반복)',
      'Gemini API 기반 대사·한글 음절·연음 포인트 JSON 분석 및 localStorage 키 설정',
      'PWA 매니페스트·서비스 워커 및 GitHub Pages 자동 배포 구성'
    ]
  }
];
