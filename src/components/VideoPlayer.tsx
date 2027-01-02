import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Bookmark,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Download,
  Gauge,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Scissors,
  Volume2,
  VolumeX,
  X,
  XCircle
} from 'lucide-react';
import type { LoopRange, PlaybackSpeed } from '../types';
import {
  computeEffectiveTrimRange,
  MAX_TRIM_DURATION_SEC
} from '../utils/mediaProcessor';
import { applyPitchPreservation, formatTime } from '../utils/video';

const SPEED_OPTIONS: PlaybackSpeed[] = [0.5, 0.7, 0.85, 1.0];
const MIN_LOOP_GAP_SEC = 0.15;

interface VideoPlayerProps {
  videoUrl: string;
  isAudioOnly: boolean;
  fallbackAudioUrl?: string | null;
  fileName: string;
  loopRange: LoopRange;
  playbackRate: PlaybackSpeed;
  isTrimming: boolean;
  trimProgress: number;
  trimError: string | null;
  canTrim: boolean;
  isSavedToLibrary: boolean;
  onLoopRangeChange: (next: LoopRange) => void;
  onPlaybackRateChange: (speed: PlaybackSpeed) => void;
  onDurationDetected: (duration: number) => void;
  onTrimToLoop: (options: { keepOriginal: boolean; includePadding: boolean }) => void;
  onCancelTrim: () => void;
  onSaveToLibrary: () => void;
  onDownloadCurrent: () => void;
}

export function VideoPlayer({
  videoUrl,
  isAudioOnly,
  fallbackAudioUrl,
  fileName,
  loopRange,
  playbackRate,
  isTrimming,
  trimProgress,
  trimError,
  canTrim,
  isSavedToLibrary,
  onLoopRangeChange,
  onPlaybackRateChange,
  onDurationDetected,
  onTrimToLoop,
  onCancelTrim,
  onSaveToLibrary,
  onDownloadCurrent
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fallbackAudioRef = useRef<HTMLAudioElement>(null);
  const rafRef = useRef<number | null>(null);
  const loopRef = useRef<LoopRange>(loopRange);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loopHint, setLoopHint] = useState<string | null>(null);
  const [includePadding, setIncludePadding] = useState(true);

  loopRef.current = loopRange;
  const hasFallbackAudio = Boolean(fallbackAudioUrl);

  const isLoopActive =
    loopRange.start !== null &&
    loopRange.end !== null &&
    loopRange.end > loopRange.start;
  const loopDurationSec = isLoopActive
    ? Number(((loopRange.end ?? 0) - (loopRange.start ?? 0)).toFixed(2))
    : 0;
  const isWithinTrimLimit = !isLoopActive || loopDurationSec <= MAX_TRIM_DURATION_SEC;
  const effectiveTrimRange = isLoopActive
    ? computeEffectiveTrimRange(
        loopRange.start ?? 0,
        loopRange.end ?? 0,
        duration > 0 ? duration : null,
        includePadding
      )
    : null;

  // Reset player & mute state whenever a new video/saved clip is loaded
  useEffect(() => {
    setIsPlaying(false);
    setIsMuted(false);
    setCurrentTime(0);
    setDuration(0);
    setLoopHint(null);
    if (videoRef.current) {
      videoRef.current.muted = Boolean(fallbackAudioUrl);
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.muted = false;
      fallbackAudioRef.current.currentTime = 0;
    }
  }, [videoUrl, fallbackAudioUrl]);

  const syncPlaybackSettings = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      applyPitchPreservation(video);
      if (video.playbackRate !== playbackRate) {
        video.playbackRate = playbackRate;
      }
      video.muted = hasFallbackAudio ? true : isMuted;
    }
    const audio = fallbackAudioRef.current;
    if (audio) {
      applyPitchPreservation(audio as unknown as HTMLVideoElement);
      if (audio.playbackRate !== playbackRate) {
        audio.playbackRate = playbackRate;
      }
      audio.muted = isMuted;
    }
  }, [playbackRate, hasFallbackAudio, isMuted]);

  useEffect(() => {
    syncPlaybackSettings();
  }, [syncPlaybackSettings, videoUrl]);

  const syncTimeToMedia = useCallback((nextTime: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = nextTime;
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.currentTime = nextTime;
    }
    setCurrentTime(nextTime);
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const tick = () => {
      const video = videoRef.current;
      const audio = fallbackAudioRef.current;
      if (video) {
        const { start, end } = loopRef.current;
        if (start !== null && end !== null && end > start) {
          if (video.currentTime >= end || video.ended) {
            video.currentTime = start;
            if (audio) {
              audio.currentTime = start;
              if (audio.paused) {
                void audio.play().catch(() => undefined);
              }
            }
            if (video.paused) {
              void video.play().catch(() => undefined);
            }
          }
        }
        // Keep fallback audio aligned if drift exceeds 0.12s
        if (audio && !audio.paused && Math.abs(audio.currentTime - video.currentTime) > 0.12) {
          audio.currentTime = video.currentTime;
        }
        setCurrentTime(video.currentTime);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    const audio = fallbackAudioRef.current;
    if (!video) return;

    if (video.paused || video.ended) {
      const { start, end } = loopRef.current;
      let targetTime = video.currentTime;
      if (
        start !== null &&
        end !== null &&
        (video.currentTime < start || video.currentTime >= end)
      ) {
        targetTime = start;
        video.currentTime = start;
      }
      if (audio) {
        audio.currentTime = targetTime;
        void audio.play().catch(() => undefined);
      }
      syncPlaybackSettings();
      void video.play().catch(() => undefined);
    } else {
      video.pause();
      audio?.pause();
    }
  }, [syncPlaybackSettings]);

  const handleSpeedSelect = (speed: PlaybackSpeed) => {
    onPlaybackRateChange(speed);
    const video = videoRef.current;
    if (video) {
      applyPitchPreservation(video);
      video.playbackRate = speed;
    }
    const audio = fallbackAudioRef.current;
    if (audio) {
      applyPitchPreservation(audio as unknown as HTMLVideoElement);
      audio.playbackRate = speed;
    }
  };

  const handleRewind = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    const minBound =
      isLoopActive && loopRange.start !== null && video.currentTime >= loopRange.start
        ? loopRange.start
        : 0;
    const nextTime = Math.max(minBound, video.currentTime - seconds);
    syncTimeToMedia(nextTime);
  };

  const handleSeekChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(event.target.value);
    syncTimeToMedia(nextTime);
  };

  const handleSetPointA = () => {
    const video = videoRef.current;
    if (!video) return;
    const t = Number(video.currentTime.toFixed(2));
    setLoopHint(null);

    if (loopRange.end !== null && t >= loopRange.end - MIN_LOOP_GAP_SEC) {
      onLoopRangeChange({ start: t, end: null });
      setLoopHint('시작점 A가 재설정되었습니다. 종료점 B를 다시 눌러 주세요.');
      return;
    }

    onLoopRangeChange({ ...loopRange, start: t });
  };

  const handleSetPointB = () => {
    const video = videoRef.current;
    const audio = fallbackAudioRef.current;
    if (!video) return;
    const t = Number(video.currentTime.toFixed(2));

    if (loopRange.start === null) {
      if (t < MIN_LOOP_GAP_SEC) {
        setLoopHint('먼저 시작점 A를 지정하거나 0.2초 이후 시점에서 B를 눌러 주세요.');
        return;
      }
      onLoopRangeChange({ start: 0, end: t });
      setLoopHint('시작점 A(0.0초)부터 자동 구간 반복을 시작합니다.');
      syncTimeToMedia(0);
      syncPlaybackSettings();
      if (audio) void audio.play().catch(() => undefined);
      void video.play().catch(() => undefined);
      return;
    }

    if (t <= loopRange.start + MIN_LOOP_GAP_SEC) {
      setLoopHint('종료점 B는 시작점 A보다 최소 0.15초 뒤 시점으로 지정해 주세요.');
      return;
    }

    setLoopHint(null);
    onLoopRangeChange({ start: loopRange.start, end: t });
    syncTimeToMedia(loopRange.start);
    syncPlaybackSettings();
    if (audio) void audio.play().catch(() => undefined);
    void video.play().catch(() => undefined);
  };

  const handleClearLoop = () => {
    onLoopRangeChange({ start: null, end: null });
    setLoopHint(null);
  };

  const handleAdjustPointA = (delta: number) => {
    if (loopRange.start === null) return;
    const maxStart =
      loopRange.end !== null
        ? loopRange.end - MIN_LOOP_GAP_SEC
        : duration > 0
          ? duration
          : loopRange.start + 60;
    const nextStart = Number(
      Math.max(0, Math.min(maxStart, loopRange.start + delta)).toFixed(2)
    );
    setLoopHint(null);
    onLoopRangeChange({ ...loopRange, start: nextStart });
    syncTimeToMedia(nextStart);
  };

  const handleAdjustPointB = (delta: number) => {
    if (loopRange.end === null) return;
    const minEnd =
      loopRange.start !== null ? loopRange.start + MIN_LOOP_GAP_SEC : MIN_LOOP_GAP_SEC;
    const maxEnd = duration > 0 ? duration : loopRange.end + 60;
    const nextEnd = Number(
      Math.max(minEnd, Math.min(maxEnd, loopRange.end + delta)).toFixed(2)
    );
    setLoopHint(null);
    onLoopRangeChange({ ...loopRange, end: nextEnd });
  };

  const handleFitToAllowedRange = () => {
    if (loopRange.start === null) return;
    const maxEnd =
      duration > 0 ? duration : loopRange.start + MAX_TRIM_DURATION_SEC;
    const nextEnd = Number(
      Math.min(maxEnd, loopRange.start + MAX_TRIM_DURATION_SEC).toFixed(2)
    );
    setLoopHint(null);
    onLoopRangeChange({ start: loopRange.start, end: nextEnd });
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = hasFallbackAudio ? true : nextMuted;
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.muted = nextMuted;
    }
  };

  const safeDuration = duration > 0 ? duration : 1;
  const progressPercent = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));
  const pointAPercent =
    loopRange.start !== null ? Math.min(100, (loopRange.start / safeDuration) * 100) : null;
  const pointBPercent =
    loopRange.end !== null ? Math.min(100, (loopRange.end / safeDuration) * 100) : null;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-surface-900 shadow-xl shadow-black/40">
      {fallbackAudioUrl && (
        <audio
          ref={fallbackAudioRef}
          src={fallbackAudioUrl}
          preload="auto"
          className="hidden"
        />
      )}

      {/* Viewport: Sleek Audio Deck when audio-only, Video viewport otherwise */}
      {isAudioOnly ? (
        <div className="relative flex flex-col items-center justify-center bg-gradient-to-br from-surface-950 via-surface-900 to-indigo-950/40 px-4 py-8">
          <audio
            ref={videoRef as React.RefObject<HTMLAudioElement>}
            src={videoUrl}
            preload="auto"
            onLoadedMetadata={(e) => {
              const media = e.currentTarget;
              const dur = Number.isFinite(media.duration) ? media.duration : 0;
              setDuration(dur);
              onDurationDetected(dur);
              syncPlaybackSettings();
            }}
            onDurationChange={(e) => {
              const media = e.currentTarget;
              if (Number.isFinite(media.duration) && media.duration > 0) {
                setDuration(media.duration);
                onDurationDetected(media.duration);
              }
            }}
            onPlay={() => {
              syncPlaybackSettings();
              setIsPlaying(true);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              const media = videoRef.current;
              const { start, end } = loopRef.current;
              if (media && start !== null && end !== null) {
                media.currentTime = start;
                void media.play().catch(() => undefined);
              } else {
                setIsPlaying(false);
              }
            }}
            onTimeUpdate={(e) => {
              if (!isPlaying) {
                setCurrentTime(e.currentTarget.currentTime);
              }
            }}
            onRateChange={syncPlaybackSettings}
            className="hidden"
          />

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? '음성 일시정지' : '음성 재생'}
            className={`flex h-16 w-16 items-center justify-center rounded-full transition hover:scale-105 ${
              isPlaying
                ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/30'
                : 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/50'
            }`}
          >
            {isPlaying ? (
              <Pause className="h-7 w-7 fill-current" />
            ) : (
              <Play className="ml-0.5 h-7 w-7 fill-current" />
            )}
          </button>

          <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <AudioLines className="h-4 w-4 text-cyan-400" />
            <span>음성 전용 반복 학습 모드</span>
          </div>
          <p className="mt-0.5 max-w-xs truncate text-[11px] text-slate-400">{fileName}</p>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-medium text-cyan-300 ring-1 ring-white/10">
              <Gauge className="h-3 w-3" />
              {playbackRate.toFixed(playbackRate === 1 || playbackRate === 0.5 || playbackRate === 0.7 ? 1 : 2)}x · 피치 유지
            </span>
            {isLoopActive && loopRange.start !== null && loopRange.end !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                <Repeat className="h-3 w-3" />
                {loopRange.start.toFixed(1)}s ~ {loopRange.end.toFixed(1)}s
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="relative flex items-center justify-center bg-black">
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            preload="auto"
            onClick={togglePlay}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              if (vid.duration === Infinity) {
                // Fix Chrome MediaRecorder WebM missing duration metadata
                vid.currentTime = 1e10;
                const fixWebmDuration = () => {
                  vid.currentTime = 0;
                  const realDur = Number.isFinite(vid.duration) ? vid.duration : 0;
                  setDuration(realDur);
                  onDurationDetected(realDur);
                  syncPlaybackSettings();
                };
                vid.addEventListener('timeupdate', fixWebmDuration, { once: true });
                return;
              }
              const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
              setDuration(dur);
              onDurationDetected(dur);
              syncPlaybackSettings();
            }}
            onDurationChange={(e) => {
              const vid = e.currentTarget;
              if (Number.isFinite(vid.duration) && vid.duration > 0) {
                setDuration(vid.duration);
                onDurationDetected(vid.duration);
              }
            }}
            onPlay={() => {
              syncPlaybackSettings();
              if (fallbackAudioRef.current && fallbackAudioRef.current.paused) {
                fallbackAudioRef.current.currentTime = videoRef.current?.currentTime ?? 0;
                void fallbackAudioRef.current.play().catch(() => undefined);
              }
              setIsPlaying(true);
            }}
            onPause={() => {
              fallbackAudioRef.current?.pause();
              setIsPlaying(false);
            }}
            onEnded={() => {
              const video = videoRef.current;
              const audio = fallbackAudioRef.current;
              const { start, end } = loopRef.current;
              if (video && start !== null && end !== null) {
                video.currentTime = start;
                if (audio) {
                  audio.currentTime = start;
                  void audio.play().catch(() => undefined);
                }
                void video.play().catch(() => undefined);
              } else {
                audio?.pause();
                setIsPlaying(false);
              }
            }}
            onTimeUpdate={(e) => {
              if (!isPlaying) {
                setCurrentTime(e.currentTarget.currentTime);
              }
            }}
            onRateChange={syncPlaybackSettings}
            className="max-h-[44vh] w-full cursor-pointer object-contain"
          />

          {/* Top Status Badges */}
          <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-cyan-300 backdrop-blur-sm ring-1 ring-white/10">
                <Gauge className="h-3 w-3" />
                {playbackRate.toFixed(playbackRate === 1 || playbackRate === 0.5 || playbackRate === 0.7 ? 1 : 2)}x · 피치 유지
              </span>
              {hasFallbackAudio && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/80 px-2 py-1 text-[10px] font-semibold text-slate-950 backdrop-blur-sm">
                  <AudioLines className="h-3 w-3" />
                  별도 WAV 오디오 동기화
                </span>
              )}
            </div>

            {isLoopActive && loopRange.start !== null && loopRange.end !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                <Repeat className="h-3 w-3" />
                {loopRange.start.toFixed(1)}s ~ {loopRange.end.toFixed(1)}s
              </span>
            )}
          </div>

          {/* Center Play Overlay when paused */}
          {!isPlaying && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label="영상 재생"
              className="absolute flex h-14 w-14 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm ring-1 ring-white/25 transition hover:scale-105 hover:bg-cyan-500 hover:text-slate-950"
            >
              <Play className="ml-0.5 h-6 w-6 fill-current" />
            </button>
          )}
        </div>
      )}

      {/* Controls Area */}
      <div className="space-y-3.5 p-3.5 sm:p-4">
        {/* Custom Timeline Bar with A-B Loop Highlight */}
        <div className="space-y-1.5">
          <div className="relative flex h-6 items-center">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-slate-600 transition-[width] duration-75"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {pointAPercent !== null && pointBPercent !== null && (
              <div
                className="pointer-events-none absolute h-2 rounded-full bg-gradient-to-r from-cyan-400 to-indigo-400"
                style={{
                  left: `${pointAPercent}%`,
                  width: `${Math.max(1, pointBPercent - pointAPercent)}%`
                }}
              />
            )}

            {pointAPercent !== null && (
              <div
                className="pointer-events-none absolute top-0 flex -translate-x-1/2 flex-col items-center"
                style={{ left: `${pointAPercent}%` }}
              >
                <span className="rounded bg-cyan-400 px-1 text-[9px] font-bold leading-tight text-slate-950">
                  A
                </span>
              </div>
            )}

            {pointBPercent !== null && (
              <div
                className="pointer-events-none absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
                style={{ left: `${pointBPercent}%` }}
              >
                <span className="rounded bg-indigo-400 px-1 text-[9px] font-bold leading-tight text-slate-950">
                  B
                </span>
              </div>
            )}

            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.05}
              value={Math.min(currentTime, duration || 0)}
              onChange={handleSeekChange}
              aria-label="영상 재생 위치 조절"
              className="clip-range absolute inset-0 h-full w-full"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Transport & Quick Rewind Row */}
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => handleRewind(2)}
            className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-700/80 bg-surface-800 text-xs font-semibold text-slate-200 transition hover:bg-surface-700 active:scale-[0.97]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
            <span>-2s</span>
          </button>

          <button
            type="button"
            onClick={() => handleRewind(1)}
            className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-700/80 bg-surface-800 text-xs font-semibold text-slate-200 transition hover:bg-surface-700 active:scale-[0.97]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
            <span>-1s</span>
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500 text-xs font-bold text-slate-950 shadow-sm shadow-cyan-500/20 transition hover:bg-cyan-400 active:scale-[0.97]"
          >
            {isPlaying ? (
              <>
                <Pause className="h-4 w-4 fill-current" />
                <span>일시정지</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span>재생</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? '음소거 해제' : '음소거'}
            className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-700/80 bg-surface-800 text-xs font-medium text-slate-300 transition hover:bg-surface-700 active:scale-[0.97]"
          >
            {isMuted ? (
              <>
                <VolumeX className="h-4 w-4 text-rose-400" />
                <span>음소거</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-slate-300" />
                <span>소리</span>
              </>
            )}
          </button>
        </div>

        {/* Speed Selector Row */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-slate-400">
            재생 속도 (피치 유지 슬로우 모션)
          </span>
          <div className="grid grid-cols-4 gap-2">
            {SPEED_OPTIONS.map((speed) => {
              const active = playbackRate === speed;
              return (
                <button
                  key={speed}
                  type="button"
                  onClick={() => handleSpeedSelect(speed)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold transition active:scale-[0.97] ${
                    active
                      ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/70'
                      : 'border border-slate-800 bg-surface-800/80 text-slate-300 hover:bg-surface-700'
                  }`}
                >
                  {speed === 1 ? '1.0x' : `${speed}x`}
                </button>
              );
            })}
          </div>
        </div>

        {/* A-B Loop Control Row */}
        <div className="space-y-2">
          <span className="block text-[11px] font-medium text-slate-400">
            A-B 구간 반복 (허용 정리 범위: {MAX_TRIM_DURATION_SEC}초 이하)
          </span>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <button
                type="button"
                onClick={handleSetPointA}
                className={`flex min-h-[44px] w-full flex-col items-center justify-center rounded-xl px-2 py-1.5 text-xs font-semibold transition active:scale-[0.97] ${
                  loopRange.start !== null
                    ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/60'
                    : 'border border-slate-700/80 bg-surface-800 text-slate-200 hover:bg-surface-700'
                }`}
              >
                <span>[시작점 A]</span>
                {loopRange.start !== null && (
                  <span className="text-[10px] font-mono text-cyan-200">
                    {loopRange.start.toFixed(2)}s
                  </span>
                )}
              </button>
              {loopRange.start !== null && (
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => handleAdjustPointA(-0.2)}
                    className="rounded-lg border border-slate-700/80 bg-surface-800 py-1 text-[10px] font-medium text-slate-300 hover:bg-surface-700"
                  >
                    -0.2s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustPointA(0.2)}
                    className="rounded-lg border border-slate-700/80 bg-surface-800 py-1 text-[10px] font-medium text-slate-300 hover:bg-surface-700"
                  >
                    +0.2s
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={handleSetPointB}
                className={`flex min-h-[44px] w-full flex-col items-center justify-center rounded-xl px-2 py-1.5 text-xs font-semibold transition active:scale-[0.97] ${
                  loopRange.end !== null
                    ? 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/70'
                    : 'border border-slate-700/80 bg-surface-800 text-slate-200 hover:bg-surface-700'
                }`}
              >
                <span>[종료점 B]</span>
                {loopRange.end !== null && (
                  <span className="text-[10px] font-mono text-indigo-200">
                    {loopRange.end.toFixed(2)}s
                  </span>
                )}
              </button>
              {loopRange.end !== null && (
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => handleAdjustPointB(-0.2)}
                    className="rounded-lg border border-slate-700/80 bg-surface-800 py-1 text-[10px] font-medium text-slate-300 hover:bg-surface-700"
                  >
                    -0.2s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustPointB(0.2)}
                    className="rounded-lg border border-slate-700/80 bg-surface-800 py-1 text-[10px] font-medium text-slate-300 hover:bg-surface-700"
                  >
                    +0.2s
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearLoop}
              disabled={loopRange.start === null && loopRange.end === null}
              className="flex min-h-[44px] items-center justify-center gap-1 self-start rounded-xl border border-slate-700/80 bg-surface-800 px-2 text-xs font-semibold text-slate-300 transition hover:bg-surface-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>반복 해제</span>
            </button>
          </div>

          {isLoopActive && effectiveTrimRange && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] ${
                isWithinTrimLimit
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border border-amber-500/40 bg-amber-500/10 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {isWithinTrimLimit && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                <span>
                  {isWithinTrimLimit
                    ? `선택 ${loopDurationSec.toFixed(1)}초 (허용 범위 이내 ✓) · 정리 시 ${effectiveTrimRange.startSec.toFixed(2)}~${effectiveTrimRange.endSec.toFixed(2)}s (${effectiveTrimRange.durationSec.toFixed(1)}초)`
                    : `선택 ${loopDurationSec.toFixed(1)}초 — 정리 허용 범위(${MAX_TRIM_DURATION_SEC}초 이하)를 초과했습니다.`}
                </span>
              </div>
              {!isWithinTrimLimit && (
                <button
                  type="button"
                  onClick={handleFitToAllowedRange}
                  className="rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-bold text-slate-950 transition hover:bg-amber-300"
                >
                  {MAX_TRIM_DURATION_SEC}초로 맞추기
                </button>
              )}
            </div>
          )}

          {loopHint && (
            <p className="rounded-lg bg-slate-800/80 px-2.5 py-1.5 text-[11px] text-cyan-200">
              {loopHint}
            </p>
          )}
        </div>

        {/* Trim & Save Action Bar */}
        <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
          {isTrimming ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs text-indigo-100">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
                <span>A-B 구간만 저해상도 정리 중... ({trimProgress}%)</span>
              </div>
              <button
                type="button"
                onClick={onCancelTrim}
                className="flex items-center gap-1 rounded-lg bg-surface-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-surface-700"
              >
                <X className="h-3 w-3" />
                <span>취소</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>구간 정리 옵션</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
                  <input
                    type="checkbox"
                    checked={includePadding}
                    onChange={(e) => setIncludePadding(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-600 bg-surface-900 accent-cyan-500"
                  />
                  <span>대사 안 잘리게 앞뒤 여백 0.25초 포함</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isLoopActive || !isWithinTrimLimit || !canTrim}
                  onClick={() => {
                    videoRef.current?.pause();
                    fallbackAudioRef.current?.pause();
                    onTrimToLoop({ keepOriginal: true, includePadding });
                  }}
                  title={
                    !canTrim
                      ? '현재 브라우저에서는 구간 정리를 지원하지 않습니다'
                      : !isWithinTrimLimit
                        ? `${MAX_TRIM_DURATION_SEC}초 이하 구간만 정리할 수 있습니다`
                        : '원본 긴 영상은 유지하고, 이 A-B 구간만 잘라내어 보관함에 저장합니다'
                  }
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-indigo-500/50 bg-indigo-500/20 px-2.5 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-500/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-surface-800/50 disabled:text-slate-500"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
                  <span>구간 추출 → 보관함</span>
                </button>

                <button
                  type="button"
                  disabled={!isLoopActive || !isWithinTrimLimit || !canTrim}
                  onClick={() => {
                    videoRef.current?.pause();
                    fallbackAudioRef.current?.pause();
                    onTrimToLoop({ keepOriginal: false, includePadding });
                  }}
                  title={
                    !canTrim
                      ? '현재 브라우저에서는 구간 정리를 지원하지 않습니다'
                      : !isWithinTrimLimit
                        ? `${MAX_TRIM_DURATION_SEC}초 이하 구간만 정리할 수 있습니다`
                        : '현재 영상을 이 A-B 구간만으로 교체합니다'
                  }
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-surface-800 px-2.5 text-xs font-semibold text-slate-200 transition hover:bg-surface-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-surface-800/50 disabled:text-slate-500"
                >
                  <Scissors className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                  <span>이 구간만 남기기</span>
                </button>

                <button
                  type="button"
                  onClick={onSaveToLibrary}
                  className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition active:scale-[0.98] ${
                    isSavedToLibrary
                      ? 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                  }`}
                >
                  {isSavedToLibrary ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>보관함 업데이트</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" />
                      <span>전체 그대로 저장</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onDownloadCurrent}
                  aria-label={`${fileName} 기기로 다운로드`}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-surface-800 px-2.5 text-xs font-medium text-slate-200 transition hover:bg-surface-700 active:scale-[0.98]"
                >
                  <Download className="h-3.5 w-3.5 text-slate-300" />
                  <span>파일 다운로드</span>
                </button>
              </div>
            </>
          )}

          {trimError && (
            <p className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200 ring-1 ring-rose-500/30">
              {trimError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
