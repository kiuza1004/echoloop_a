import { useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Check,
  Copy,
  Ear,
  Film,
  Lightbulb,
  Loader2,
  Settings,
  Sparkles,
  X
} from 'lucide-react';
import type { AnalysisMode, AnalysisResult, LoopRange } from '../types';
import type { GeminiErrorCode } from '../utils/gemini';
import { formatFileSize, MAX_INLINE_VIDEO_BYTES } from '../utils/video';

interface AnalysisSectionProps {
  hasVideo: boolean;
  isAudioOnly: boolean;
  fileSizeBytes: number;
  loopRange: LoopRange;
  preferAudioOnly: boolean;
  isAnalyzing: boolean;
  result: AnalysisResult | null;
  analysisMode: AnalysisMode | null;
  sentBytes: number | null;
  error: { message: string; code?: GeminiErrorCode } | null;
  onTogglePreferAudioOnly: (next: boolean) => void;
  onAnalyze: () => void;
  onCancel: () => void;
  onOpenSettings: () => void;
}

function formatLanguageLabel(lang: string): string {
  if (lang === 'ja') return '일본어 (JA)';
  if (lang === 'en') return '영어 (EN)';
  return lang.toUpperCase();
}

export function AnalysisSection({
  hasVideo,
  isAudioOnly,
  fileSizeBytes,
  loopRange,
  preferAudioOnly,
  isAnalyzing,
  result,
  analysisMode,
  sentBytes,
  error,
  onTogglePreferAudioOnly,
  onAnalyze,
  onCancel,
  onOpenSettings
}: AnalysisSectionProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!result) return;
    const text = [
      `원문: ${result.original}`,
      `발음: ${result.reading}`,
      `들리는 한글 음절: ${result.korean_syllables}`,
      `뜻: ${result.meaning}`,
      `청취 팁:\n${result.listening_tips.map((tip, i) => `${i + 1}. ${tip}`).join('\n')}`
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  if (!hasVideo) {
    return null;
  }

  const isOverInlineVideoLimit = fileSizeBytes > MAX_INLINE_VIDEO_BYTES;
  const hasLoopSlice =
    loopRange.start !== null &&
    loopRange.end !== null &&
    loopRange.end > loopRange.start;

  return (
    <section className="space-y-3">
      {/* Primary AI Analyze Action */}
      <div className="space-y-2">
        {!isAnalyzing ? (
          <button
            type="button"
            onClick={onAnalyze}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 via-cyan-500 to-teal-400 px-5 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 active:scale-[0.99]"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {isAudioOnly
                ? hasLoopSlice
                  ? 'A-B 구간 소리만 AI 음절/뜻 분석'
                  : '소리 파일 AI 음절/뜻 분석'
                : isOverInlineVideoLimit || preferAudioOnly
                  ? hasLoopSlice
                    ? 'A-B 구간 오디오로 AI 분석'
                    : '오디오 추출 AI 음절/뜻 분석'
                  : 'AI 음절/뜻 분석'}
            </span>
          </button>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-surface-900 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
              <div>
                <p className="text-sm font-semibold text-slate-100">
                  Gemini AI가 대사와 연음을 분석 중입니다...
                </p>
                <p className="text-[11px] text-slate-400">
                  {isOverInlineVideoLimit || preferAudioOnly
                    ? '오디오만 추출해 빠르게 분석하고 있습니다.'
                    : '영상 길이에 따라 몇 초 정도 걸릴 수 있습니다.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="분석 취소"
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-surface-800 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-surface-700"
            >
              <X className="h-3.5 w-3.5" />
              <span>취소</span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
          <span>
            {isAudioOnly
              ? `※ 음성 전용 파일(${hasLoopSlice ? 'A-B 구간 ' : ''}WAV/오디오)이 Gemini AI로 전송됩니다`
              : isOverInlineVideoLimit
                ? `※ 14.5MB 초과 → ${hasLoopSlice ? 'A-B 구간 ' : ''}오디오(WAV)만 자동 추출 전송`
                : '※ 15초 이하의 짧은 영상 권장 (저해상도 촬영/구간 자르기 활용 가능)'}
          </span>

          {!isAudioOnly && !isOverInlineVideoLimit && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
              <input
                type="checkbox"
                checked={preferAudioOnly}
                onChange={(e) => onTogglePreferAudioOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-surface-900 accent-cyan-500"
              />
              <span>{hasLoopSlice ? 'A-B 오디오만 빠르게 분석' : '오디오만 추출 분석'}</span>
            </label>
          )}
        </div>
      </div>

      {/* Error Box */}
      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-100">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div className="flex-1 space-y-2.5">
              <p className="leading-relaxed">{error.message}</p>
              {(error.code === 'MISSING_API_KEY' || error.code === 'INVALID_API_KEY') && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>설정에서 API 키 입력하기</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI Analysis Result Card */}
      {result && (
        <article className="space-y-4 rounded-2xl border border-slate-800 bg-surface-900/95 p-4 shadow-xl shadow-black/40 sm:p-5">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-semibold text-cyan-300 ring-1 ring-cyan-400/30">
                {formatLanguageLabel(result.language)}
              </span>
              {analysisMode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                  {analysisMode === 'audio' ? (
                    <AudioLines className="h-3 w-3 text-indigo-300" />
                  ) : (
                    <Film className="h-3 w-3 text-cyan-300" />
                  )}
                  {analysisMode === 'audio' ? '오디오 추출' : '영상 분석'}
                  {sentBytes ? ` · ${formatFileSize(sentBytes)}` : ''}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-surface-800 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-surface-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">복사됨</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>복사</span>
                </>
              )}
            </button>
          </div>

          {/* Original & Reading */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              원문 대사
            </span>
            <p className="text-xl font-bold leading-snug tracking-tight text-slate-50 sm:text-2xl">
              {result.original}
            </p>
            <p className="text-sm text-slate-400">{result.reading}</p>
          </div>

          {/* Korean Syllables Highlight Box */}
          <div className="rounded-xl border border-cyan-500/35 bg-gradient-to-br from-cyan-500/10 to-indigo-500/10 p-3.5">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
              <Ear className="h-4 w-4" />
              <span>실제 귀에 들리는 한글 음절</span>
            </div>
            <p className="text-lg font-bold leading-relaxed text-cyan-100 sm:text-xl">
              {result.korean_syllables}
            </p>
          </div>

          {/* Korean Meaning */}
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              한국어 뜻
            </span>
            <p className="rounded-xl bg-surface-800/80 px-3.5 py-2.5 text-sm font-medium leading-relaxed text-slate-100">
              {result.meaning}
            </p>
          </div>

          {/* Listening Tips */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Lightbulb className="h-4 w-4" />
              <span>안 들리는 이유 · 연음/축약 포인트</span>
            </div>
            <ul className="space-y-2">
              {result.listening_tips.map((tip, idx) => (
                <li
                  key={`${idx}-${tip.slice(0, 12)}`}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-800/90 bg-surface-800/60 p-3 text-xs leading-relaxed text-slate-200 sm:text-sm"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-[11px] font-bold text-amber-300">
                    {idx + 1}
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </article>
      )}
    </section>
  );
}
