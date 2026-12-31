import { useRef } from 'react';
import { AlertTriangle, Camera, Film, FolderOpen, Info } from 'lucide-react';
import type { VideoMeta } from '../types';
import {
  formatFileSize,
  MAX_INLINE_VIDEO_BYTES,
  MAX_RECOMMENDED_DURATION_SEC,
  MAX_WARN_FILE_BYTES
} from '../utils/video';

interface VideoInputBarProps {
  videoMeta: VideoMeta | null;
  onSelectFile: (file: File) => void;
}

export function VideoInputBar({ videoMeta, onSelectFile }: VideoInputBarProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input so choosing the same clip again still fires onChange
    event.target.value = '';
    if (!file) return;
    onSelectFile(file);
  };

  const isDurationLong =
    videoMeta?.duration !== null &&
    videoMeta?.duration !== undefined &&
    videoMeta.duration > MAX_RECOMMENDED_DURATION_SEC;
  const isSizeOverLimit = videoMeta ? videoMeta.sizeBytes > MAX_INLINE_VIDEO_BYTES : false;
  const isSizeLarge =
    videoMeta && !isSizeOverLimit ? videoMeta.sizeBytes > MAX_WARN_FILE_BYTES : false;

  return (
    <section className="space-y-2.5">
      {/* Hidden native inputs: one forces rear camera, one opens gallery/files */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="video/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {!videoMeta ? (
        <div className="rounded-2xl border border-dashed border-slate-700/90 bg-surface-900/80 p-5 text-center shadow-lg shadow-black/30">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-400/25">
            <Camera className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-100">
            놓친 대사 화면을 바로 찍어 보세요
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            영상은 서버에 저장되지 않고 기기 메모리에서만 재생되며,
            <br className="hidden sm:inline" /> AI 분석 시에만 Gemini API로 직접 전송됩니다.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-3 text-sm font-semibold text-slate-950 shadow-md shadow-cyan-500/20 transition hover:brightness-110 active:scale-[0.98]"
            >
              <Camera className="h-4 w-4" />
              <span>카메라로 바로 촬영</span>
            </button>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-surface-800 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-surface-700 active:scale-[0.98]"
            >
              <FolderOpen className="h-4 w-4 text-cyan-400" />
              <span>갤러리에서 불러오기</span>
            </button>
          </div>

          <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-surface-800/90 px-3 py-1 text-[11px] text-slate-300 ring-1 ring-slate-700/70">
            <Info className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span>15초 이하의 짧은 영상 권장 (모바일 고화질 14.5MB 이하)</span>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-surface-900/90 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
                <Film className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-200">{videoMeta.name}</p>
                <p className="text-[11px] text-slate-400">
                  {videoMeta.duration !== null ? `${videoMeta.duration.toFixed(1)}초 · ` : ''}
                  {formatFileSize(videoMeta.sizeBytes)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-xs font-medium text-cyan-300 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/25 active:scale-[0.98]"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>다시 촬영</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-surface-800 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-surface-700 active:scale-[0.98]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>파일 변경</span>
              </button>
            </div>
          </div>

          {(isDurationLong || isSizeLarge || isSizeOverLimit) && (
            <div
              className={`mt-2.5 flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
                isSizeOverLimit
                  ? 'bg-rose-500/10 text-rose-200 ring-1 ring-rose-500/30'
                  : 'bg-amber-500/10 text-amber-200 ring-1 ring-amber-500/30'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {isSizeOverLimit
                  ? '파일 용량이 14.5MB를 초과하여 플레이어 반복 재생은 가능하지만 Base64 AI 분석 요청이 제한됩니다. 15초 이하의 짧은 클립으로 다시 촬영해 주세요.'
                  : '영상이 길거나 용량이 큽니다. 원활한 AI 분석을 위해 15초 이하의 짧은 영상을 권장합니다.'}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
