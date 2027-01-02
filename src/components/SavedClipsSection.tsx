import { useState } from 'react';
import {
  AudioLines,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Download,
  Play,
  Sparkles,
  Trash2
} from 'lucide-react';
import type { SavedClip } from '../types';
import { formatFileSize, isAudioFile } from '../utils/video';

interface SavedClipsSectionProps {
  clips: SavedClip[];
  activeClipId: string | null;
  onLoadClip: (clip: SavedClip) => void;
  onDeleteClip: (id: string) => void;
}

export function SavedClipsSection({
  clips,
  activeClipId,
  onLoadClip,
  onDeleteClip
}: SavedClipsSectionProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  const totalBytes = clips.reduce((acc, item) => acc + item.sizeBytes, 0);

  const handleDownload = (clip: SavedClip) => {
    const url = URL.createObjectURL(clip.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = clip.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadAudio = (clip: SavedClip) => {
    if (!clip.fallbackAudioBlob) return;
    const url = URL.createObjectURL(clip.fallbackAudioBlob);
    const link = document.createElement('a');
    link.href = url;
    const base = clip.fileName.replace(/\.[^/.]+$/, '') || 'cliphear';
    link.download = `${base}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-surface-900/90 p-3.5 sm:p-4">
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-bold text-slate-100">
            내 학습 보관함 ({clips.length})
          </h2>
          {clips.length > 0 && (
            <span className="text-[11px] text-slate-400">
              총 {formatFileSize(totalBytes)}
            </span>
          )}
        </div>
        {isExpanded ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {isExpanded && (
        <div className="mt-3 space-y-2">
          {clips.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-800 bg-surface-950/60 px-3 py-4 text-center text-xs text-slate-400">
              아직 저장된 영상이 없습니다. 반복 학습할 영상을 불러온 뒤{' '}
              <strong className="text-slate-300">[보관함에 저장]</strong> 버튼을 누르면
              구간·배속·AI 분석 결과까지 함께 보관됩니다.
            </p>
          ) : (
            clips.map((clip) => {
              const isActive = clip.id === activeClipId;
              const hasLoop =
                clip.loopRange.start !== null && clip.loopRange.end !== null;
              const clipIsAudio = isAudioFile({ name: clip.fileName, type: clip.mimeType });
              return (
                <div
                  key={clip.id}
                  className={`rounded-xl border p-3 transition ${
                    isActive
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : 'border-slate-800 bg-surface-800/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-100">
                        {clip.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                        <span>
                          {clipIsAudio ? '음성 · ' : ''}
                          {clip.duration !== null ? `${clip.duration.toFixed(1)}초 · ` : ''}
                          {formatFileSize(clip.sizeBytes)}
                        </span>
                        {clip.playbackRate !== 1 && (
                          <span className="rounded bg-slate-700/80 px-1.5 py-0.5 text-slate-200">
                            {clip.playbackRate}x
                          </span>
                        )}
                        {hasLoop && (
                          <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-indigo-200">
                            A-B {clip.loopRange.start?.toFixed(1)}~
                            {clip.loopRange.end?.toFixed(1)}s
                          </span>
                        )}
                        {clip.fallbackAudioBlob && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            <AudioLines className="h-2.5 w-2.5" />
                            WAV 보강
                          </span>
                        )}
                        {clip.analysisResult && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            <Sparkles className="h-2.5 w-2.5" />
                            AI 분석됨
                          </span>
                        )}
                      </div>
                      {clip.analysisResult?.original && (
                        <p className="mt-1.5 truncate text-[11px] text-slate-300">
                          {clip.analysisResult.original}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onLoadClip(clip)}
                        aria-label={`${clip.title} 불러오기`}
                        className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-cyan-400"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>재생</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(clip)}
                        aria-label={`${clip.title} 파일 다운로드`}
                        title="기기로 영상 저장"
                        className="rounded-lg border border-slate-700 bg-surface-900 p-1.5 text-slate-300 transition hover:bg-surface-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      {clip.fallbackAudioBlob && (
                        <button
                          type="button"
                          onClick={() => handleDownloadAudio(clip)}
                          aria-label={`${clip.title} WAV 오디오 다운로드`}
                          title="기기로 오디오(WAV) 저장"
                          className="rounded-lg border border-emerald-600/50 bg-surface-900 p-1.5 text-emerald-300 transition hover:bg-emerald-500/15"
                        >
                          <AudioLines className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteClip(clip.id)}
                        aria-label={`${clip.title} 삭제`}
                        title="보관함에서 삭제"
                        className="rounded-lg border border-slate-700 bg-surface-900 p-1.5 text-rose-400 transition hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
