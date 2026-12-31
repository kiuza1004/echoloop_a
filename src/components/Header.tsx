import { Settings, Waves } from 'lucide-react';

interface HeaderProps {
  hasApiKey: boolean;
  onOpenSettings: () => void;
}

export function Header({ hasApiKey, onOpenSettings }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-surface-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 ring-1 ring-cyan-400/30">
            <Waves className="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-100">
              ClipHear-Cam
            </h1>
            <p className="text-[11px] text-slate-400">
              피치 유지 슬로우 · A-B 반복 · AI 음절 분석
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Gemini API 및 언어 설정 열기"
          className="relative flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-surface-800/90 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:bg-surface-700 active:scale-[0.98]"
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
    </header>
  );
}
