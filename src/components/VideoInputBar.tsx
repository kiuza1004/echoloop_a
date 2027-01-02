import { useRef } from 'react';
import {
  AlertTriangle,
  AudioLines,
  Camera,
  Film,
  FolderOpen,
  Info,
  Loader2,
  Mic,
  Video
} from 'lucide-react';
import type { VideoMeta } from '../types';
import {
  formatFileSize,
  isAudioFile,
  MAX_INLINE_VIDEO_BYTES,
  MAX_RECOMMENDED_DURATION_SEC,
  MAX_WARN_FILE_BYTES
} from '../utils/video';

interface VideoInputBarProps {
  videoMeta: VideoMeta | null;
  audioOnlyCapture: boolean;
  isConvertingAudio: boolean;
  onSelectFile: (file: File) => void;
  onOpenLowResCamera: () => void;
  onOpenAudioRecorder: () => void;
  onToggleAudioOnlyCapture: (next: boolean) => void;
}

export function VideoInputBar({
  videoMeta,
  audioOnlyCapture,
  isConvertingAudio,
  onSelectFile,
  onOpenLowResCamera,
  onOpenAudioRecorder,
  onToggleAudioOnlyCapture
}: VideoInputBarProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    onSelectFile(file);
  };

  const currentIsAudio = videoMeta ? isAudioFile(videoMeta.file) : false;
  const isDurationLong =
    videoMeta?.duration !== null &&
    videoMeta?.duration !== undefined &&
    videoMeta.duration > MAX_RECOMMENDED_DURATION_SEC;
  const isSizeOverLimit = videoMeta ? videoMeta.sizeBytes > MAX_INLINE_VIDEO_BYTES : false;
  const isSizeLarge =
    videoMeta && !isSizeOverLimit ? videoMeta.sizeBytes > MAX_WARN_FILE_BYTES : false;

  return (
    <section className="space-y-2.5">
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
        accept={audioOnlyCapture ? 'audio/*,video/*' : 'video/*,audio/*'}
        onChange={handleFileChange}
        className="hidden"
      />

      {isConvertingAudio && (
        <div className="flex items-center gap-2.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-100">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
          <span>소리만 등록 모드: 영상에서 음성(WAV)을 추출하고 있습니다...</span>
        </div>
      )}

      {!videoMeta ? (
        <div className="rounded-2xl border border-dashed border-slate-700/90 bg-surface-900/80 p-5 text-center shadow-lg shadow-black/30">
          {/* Quick Mode Switch Pill */}
          <div className="mb-3.5 flex justify-center">
            <div className="inline-flex rounded-xl border border-slate-700/80 bg-surface-950 p-1 text-[11px]">
              <button
                type="button"
                onClick={() => onToggleAudioOnlyCapture(false)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                  !audioOnlyCapture
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                <span>영상 + 소리</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleAudioOnlyCapture(true)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                  audioOnlyCapture
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <AudioLines className="h-3.5 w-3.5" />
                <span>소리만 등록</span>
              </button>
            </div>
          </div>

          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-400/25">
            {audioOnlyCapture ? <Mic className="h-6 w-6" /> : <Video className="h-6 w-6" />}
          </div>

          <h2 className="text-base font-semibold text-slate-100">
            {audioOnlyCapture
              ? '영상 없이 대사 소리만 가볍게 녹음하세요'
              : '놓친 대사를 가볍게 찍고 반복해 보세요'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            {audioOnlyCapture ? (
              <>
                카메라 없이 <strong>음성(WAV)만</strong> 선명하게 녹음하거나,
                <br className="hidden sm:inline" /> 기존 동영상에서 소리만 추출해 바로 반복 학습할 수 있습니다.
              </>
            ) : (
              <>
                음성 학습에 최적화된 <strong>저해상도(360p/480p)</strong>로 바로 녹화하거나,
                <br className="hidden sm:inline" /> 기기의 기존 영상을 불러와 구간별로 잘라낼 수 있습니다.
              </>
            )}
          </p>

          <div className="mt-4 space-y-2">
            {audioOnlyCapture ? (
              <>
                <button
                  type="button"
                  onClick={onOpenAudioRecorder}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-md shadow-cyan-500/20 transition hover:brightness-110 active:scale-[0.98]"
                >
                  <Mic className="h-4 w-4" />
                  <span>소리만 바로 녹음 (WAV · 초경량)</span>
                </button>

                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-surface-800 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-surface-700 active:scale-[0.98]"
                >
                  <FolderOpen className="h-4 w-4 text-cyan-400" />
                  <span>음성/영상 파일에서 소리만 불러오기</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenLowResCamera}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-md shadow-cyan-500/20 transition hover:brightness-110 active:scale-[0.98]"
                >
                  <Video className="h-4 w-4" />
                  <span>저해상도 빠른 촬영 (360p/480p 추천)</span>
                </button>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={onOpenAudioRecorder}
                    className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-700 bg-surface-800 px-2 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-surface-700 active:scale-[0.98]"
                  >
                    <Mic className="h-3.5 w-3.5 text-cyan-400" />
                    <span>소리 녹음</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-700 bg-surface-800 px-2 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-surface-700 active:scale-[0.98]"
                  >
                    <Camera className="h-3.5 w-3.5 text-cyan-400" />
                    <span>기본 카메라</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-700 bg-surface-800 px-2 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-surface-700 active:scale-[0.98]"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-cyan-400" />
                    <span>갤러리</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-surface-800/90 px-3 py-1 text-[11px] text-slate-300 ring-1 ring-slate-700/70">
            <Info className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span>
              {audioOnlyCapture
                ? '15초 약 650KB · 목소리 100% 보존 및 즉시 AI 분석'
                : '15초 이하 권장 · 소리만 필요하면 상단 [소리만 등록] 선택'}
            </span>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-surface-900/90 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
                {currentIsAudio ? (
                  <AudioLines className="h-4 w-4" />
                ) : (
                  <Film className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-200">{videoMeta.name}</p>
                <p className="text-[11px] text-slate-400">
                  {currentIsAudio ? '음성 전용 · ' : ''}
                  {videoMeta.duration !== null ? `${videoMeta.duration.toFixed(1)}초 · ` : ''}
                  {formatFileSize(videoMeta.sizeBytes)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenAudioRecorder}
                className="flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2 py-1.5 text-xs font-medium text-cyan-300 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/25 active:scale-[0.98]"
              >
                <Mic className="h-3.5 w-3.5" />
                <span>소리 녹음</span>
              </button>
              {!audioOnlyCapture && (
                <>
                  <button
                    type="button"
                    onClick={onOpenLowResCamera}
                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-surface-800 px-2 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-surface-700 active:scale-[0.98]"
                  >
                    <Video className="h-3.5 w-3.5 text-cyan-400" />
                    <span>저해상도 촬영</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-surface-800 px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-surface-700 active:scale-[0.98]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>카메라</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-surface-800 px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-surface-700 active:scale-[0.98]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>파일</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-800/80 pt-2 text-[11px]">
            <span className="text-slate-400">
              {audioOnlyCapture
                ? '소리만 등록 모드 ON (파일 불러올 때 음성만 자동 추출)'
                : '영상 + 소리 모드'}
            </span>
            <button
              type="button"
              onClick={() => onToggleAudioOnlyCapture(!audioOnlyCapture)}
              className={`rounded-lg px-2 py-1 font-semibold transition ${
                audioOnlyCapture
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/50'
                  : 'bg-surface-800 text-slate-300 hover:bg-surface-700'
              }`}
            >
              {audioOnlyCapture ? '소리만 등록 ON' : '소리만 등록 OFF'}
            </button>
          </div>

          {(isDurationLong || isSizeLarge || isSizeOverLimit) && (
            <div
              className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
                isSizeOverLimit
                  ? 'bg-indigo-500/10 text-indigo-200 ring-1 ring-indigo-500/30'
                  : 'bg-amber-500/10 text-amber-200 ring-1 ring-amber-500/30'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {isSizeOverLimit
                  ? '14.5MB를 초과하는 대용량 파일입니다. [시작점 A]~[종료점 B]를 15초 이내로 잡아 [구간 추출 → 보관함]으로 정리하거나, 그대로 [AI 음절/뜻 분석] 시 해당 구간 오디오만 자동 추출합니다.'
                  : '길거나 용량이 큰 편입니다. [시작점 A]~[종료점 B]를 15초 이내로 잡은 뒤 [구간 추출 → 보관함] 또는 [이 구간만 남기기]로 정리할 수 있습니다.'}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
