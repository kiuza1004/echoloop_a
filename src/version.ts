export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const APP_VERSION = '1.1.0';

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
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
