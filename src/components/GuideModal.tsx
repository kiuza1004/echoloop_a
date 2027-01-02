import { useEffect } from 'react';
import { BookOpen, CheckCircle2, History, Info, ShieldAlert, X } from 'lucide-react';
import { APP_VERSION, CHANGELOG_ENTRIES } from '../version';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GuideModal({ isOpen, onClose }: GuideModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-surface-900 shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-cyan-400" />
            <h2 id="guide-modal-title" className="text-base font-bold text-slate-100">
              사용 설명서 · 버전 정보
            </h2>
            <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-300 ring-1 ring-cyan-400/30">
              v{APP_VERSION}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="사용 설명서 닫기"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-surface-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-5 overflow-y-auto p-5 text-xs leading-relaxed text-slate-300">
          {/* Quick Start */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
              <CheckCircle2 className="h-4 w-4 text-cyan-400" />
              <span>빠른 사용 방법 (4단계)</span>
            </h3>
            <ol className="space-y-2">
              <li className="rounded-xl border border-slate-800 bg-surface-800/70 p-3">
                <strong className="text-cyan-300">1. Gemini API 키 설정</strong>
                <p className="mt-1 text-slate-300">
                  우측 상단 <strong>[설정]</strong>에서 Google AI Studio API 키를 입력하고
                  학습 언어(자동 감지 / 일본어 / 영어)를 선택하세요. 키는 내 브라우저(
                  <code>localStorage</code>)에만 저장됩니다.
                </p>
              </li>
              <li className="rounded-xl border border-slate-800 bg-surface-800/70 p-3">
                <strong className="text-cyan-300">2. 영상 촬영 또는 소리만 등록</strong>
                <p className="mt-1 text-slate-300">
                  <strong>[저해상도 촬영]</strong>(360p/480p, 최대 3분)으로 녹화하거나,
                  설정/입력창의 <strong>[소리만 등록]</strong>을 켜서 카메라 없이{' '}
                  <strong>WAV 음성만</strong> 바로 녹음(또는 영상에서 소리만 추출)할 수
                  있습니다. 기존 영상은 <strong>[갤러리]</strong>나{' '}
                  <strong>[기본 카메라]</strong>로 불러옵니다.
                </p>
              </li>
              <li className="rounded-xl border border-slate-800 bg-surface-800/70 p-3">
                <strong className="text-cyan-300">3. 피치 유지 슬로우 & 허용 범위 A-B 정리</strong>
                <p className="mt-1 text-slate-300">
                  <code>0.5x ~ 1.0x</code> 속도로 들으며 <strong>[시작점 A]</strong>,{' '}
                  <strong>[종료점 B]</strong>와 <code>±0.2s</code> 미세 조정으로 15초 이내
                  구간을 잡으세요. <strong>[구간 추출 → 보관함]</strong>을 누르면 긴 원본은
                  유지한 채 해당 구간(앞뒤 여백 0.25초 포함 가능)만 보관함에 계속 추가할 수
                  있습니다.
                </p>
              </li>
              <li className="rounded-xl border border-slate-800 bg-surface-800/70 p-3">
                <strong className="text-cyan-300">4. AI 음절 분석 & 내 학습 보관함 복습</strong>
                <p className="mt-1 text-slate-300">
                  <strong>[AI 음절/뜻 분석]</strong>으로 원문, 들리는 한글 발음, 연음 팁을
                  확인하세요. 정리해 둔 클립은 <strong>내 학습 보관함</strong>에서
                  오프라인으로 언제든 다시 불러와 반복 복습할 수 있습니다.
                </p>
              </li>
            </ol>
          </section>

          {/* Large video & Audio note */}
          <section className="space-y-2 rounded-xl border border-slate-800 bg-surface-800/50 p-3.5">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
              <Info className="h-4 w-4 text-indigo-400" />
              <span>대용량 영상 자동 처리 안내</span>
            </h3>
            <p className="text-slate-300">
              • 14.5MB 이하 클립은 영상 그대로 Gemini API에 전송됩니다.
              <br />• 14.5MB를 초과하는 고화질·장시간 영상은 브라우저에서 자동으로{' '}
              <strong>16kHz 모노 오디오(WAV)</strong>만 추출해 전송합니다(A-B 구간이
              설정되어 있으면 해당 구간 오디오만 추출).
            </p>
          </section>

          {/* Cost & PWA Notice */}
          <section className="space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-amber-100">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <ShieldAlert className="h-4 w-4" />
              <span>비용 및 PWA 설치·업데이트 주의사항</span>
            </h3>
            <p>
              • <strong>비용</strong>: 앱 호스팅(GitHub Pages) 및 로컬 보관 기능은 무료입니다.
              단, 사용자가 입력한 Gemini API 키가 유료 결제 계정에 연결되어 있거나 무료
              등급(Free Tier) 한도를 초과할 경우 Google API 요금이 부과될 수 있습니다.
            </p>
            <p>
              • <strong>PWA 업데이트</strong>: 캐시가 꼬일 수 있으니 꼭 기존 앱을 완전히
              삭제하고 설치하셔야 합니다.
            </p>
          </section>

          {/* Changelog */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
              <History className="h-4 w-4 text-cyan-400" />
              <span>버전 기록 (Changelog)</span>
            </h3>
            <div className="space-y-2.5">
              {CHANGELOG_ENTRIES.map((entry) => (
                <div
                  key={entry.version}
                  className="rounded-xl border border-slate-800 bg-surface-800/60 p-3"
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-bold text-cyan-300">v{entry.version}</span>
                    <span className="text-[11px] text-slate-400">{entry.date}</span>
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-slate-300">
                    {entry.changes.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-800 p-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-xl bg-cyan-500 text-sm font-bold text-slate-950 transition hover:bg-cyan-400"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
