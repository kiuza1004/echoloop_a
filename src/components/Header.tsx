import { BookOpen, Settings, Waves } from 'lucide-react';
import { APP_VERSION } from '../version';

interface HeaderProps {
  hasApiKey: boolean;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
}

export function Header({ hasApiKey, onOpenSettings, onOpenGuide }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-surface-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 ring-1 ring-cyan-400/30">
            <Waves className="h-5 w-5 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-base font-bold tracking-tight text-slate-100">
                ClipHear-Cam
              </h1>
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300 ring-1 ring-slate-700">
                v{APP_VERSION}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">
              저해상도 촬영 · 구간 자르기 · AI 음절 분석
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenGuide}
            aria-label="사용 설명서 및 버전 정보 열기"
            className="flex items-center gap-1 rounded-xl border border-slate-700/80 bg-surface-800/90 px-2.5 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:bg-surface-700 active:scale-[0.98]"
          >
            <BookOpen className="h-4 w-4 text-cyan-400" />
            <span className="hidden xs:inline sm:inline">사용법</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Gemini API 및 언어 설정 열기"
            className="relative flex items-center gap-1 rounded-xl border border-slate-700/80 bg-surface-800/90 px-2.5 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:bg-surface-700 active:scale-[0.98]"
          >
            <Settings className="h-4 w-4 text-slate-300" />
            <span>설정</span>
            {!hasApiKey && (
              <span
                className="absolute -right-1 -top-1 flex h-3 w-3"
                title="API 키 설정 필요"
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-400 ring-2 ring-surface-950" />
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
