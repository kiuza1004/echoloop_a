import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Circle,
  Mic,
  MicOff,
  Square,
  Video,
  Volume2,
  X
} from 'lucide-react';
import type { CameraResolutionPreset } from '../types';
import {
  pickSupportedVideoRecorderMime,
  verifyMediaFileAudio
} from '../utils/mediaProcessor';
import { stripMimeParams } from '../utils/video';

interface CameraRecorderModalProps {
  isOpen: boolean;
  onRecorded: (file: File) => void;
  onSwitchToAudioOnly: () => void;
  onClose: () => void;
}

const MAX_RECORD_SECONDS = 180;

const PRESET_CONFIG: Record<
  CameraResolutionPreset,
  { width: number; height: number; videoBitsPerSecond: number; label: string; desc: string }
> = {
  '360p': {
    width: 640,
    height: 360,
    videoBitsPerSecond: 550_000,
    label: '360p 초경량 (추천)',
    desc: '1분 약 4MB · 긴 촬영 후 구간 정리에 최적'
  },
  '480p': {
    width: 854,
    height: 480,
    videoBitsPerSecond: 900_000,
    label: '480p 표준',
    desc: '1분 약 7MB · 자막 병행'
  }
};

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function CameraRecorderModal({
  isOpen,
  onRecorded,
  onSwitchToAudioOnly,
  onClose
}: CameraRecorderModalProps) {
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterTrackRef = useRef<MediaStreamTrack | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);

  const [preset, setPreset] = useState<CameraResolutionPreset>('360p');
  const [isInitializing, setIsInitializing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hasAudioTrack, setHasAudioTrack] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [silentWarningFile, setSilentWarningFile] = useState<File | null>(null);

  const stopMeterOnly = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (meterTrackRef.current) {
      meterTrackRef.current.stop();
      meterTrackRef.current = null;
    }
    if (meterCtxRef.current && meterCtxRef.current.state !== 'closed') {
      void meterCtxRef.current.close().catch(() => undefined);
    }
    meterCtxRef.current = null;
  }, []);

  const stopCameraResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopMeterOnly();

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
  }, [stopMeterOnly]);

  const initCamera = useCallback(
    async (selectedPreset: CameraResolutionPreset) => {
      stopCameraResources();
      setErrorMsg(null);
      setSilentWarningFile(null);
      setIsRecording(false);
      setElapsedSec(0);
      setMicLevel(0);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        setErrorMsg(
          '현재 브라우저에서는 앱 내 저해상도 녹화를 지원하지 않습니다. "기본 카메라" 또는 "소리만 녹음"을 이용해 주세요.'
        );
        return;
      }

      const cfg = PRESET_CONFIG[selectedPreset];
      setIsInitializing(true);
      try {
        // Request standard `audio: true` so Android/iOS hardware mic routing works reliably
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: cfg.width },
            height: { ideal: cfg.height },
            frameRate: { ideal: 24, max: 30 }
          },
          audio: true
        });
        streamRef.current = stream;

        const audioTracks = stream.getAudioTracks();
        const audioReady =
          audioTracks.length > 0 &&
          audioTracks.some((t) => t.readyState === 'live' && t.enabled);
        setHasAudioTrack(audioReady);

        // Use a cloned audio track for pre-recording mic level check, stopped before MediaRecorder starts
        if (audioReady) {
          const AudioCtx =
            window.AudioContext ||
            (window as Window & { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext;
          if (AudioCtx) {
            try {
              const cloned = audioTracks[0].clone();
              meterTrackRef.current = cloned;
              const meterStream = new MediaStream([cloned]);
              const ctx = new AudioCtx();
              meterCtxRef.current = ctx;
              if (ctx.state === 'suspended') {
                await ctx.resume();
              }
              const src = ctx.createMediaStreamSource(meterStream);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 256;
              src.connect(analyser);
              const data = new Uint8Array(analyser.frequencyBinCount);

              const updateMeter = () => {
                if (!meterCtxRef.current || !streamRef.current) return;
                analyser.getByteTimeDomainData(data);
                let peak = 0;
                for (let i = 0; i < data.length; i++) {
                  const v = Math.abs(data[i] - 128) / 128;
                  if (v > peak) peak = v;
                }
                setMicLevel(Math.min(100, Math.round(peak * 220)));
                meterRafRef.current = requestAnimationFrame(updateMeter);
              };
              meterRafRef.current = requestAnimationFrame(updateMeter);
            } catch {
              // Optional meter only
            }
          }
        }

        // Attach ONLY video tracks to preview <video> so preview never contends with audio capture
        if (previewVideoRef.current) {
          const videoOnlyStream = new MediaStream(stream.getVideoTracks());
          previewVideoRef.current.srcObject = videoOnlyStream;
          await previewVideoRef.current.play().catch(() => undefined);
        }
      } catch {
        setErrorMsg(
          '카메라·마이크 권한이 거부되었거나 장치를 열 수 없습니다. 브라우저 권한을 허용하거나 "기본 카메라" 또는 "소리만 녹음"을 이용해 주세요.'
        );
      } finally {
        setIsInitializing(false);
      }
    },
    [stopCameraResources]
  );

  useEffect(() => {
    if (!isOpen) {
      cancelledRef.current = true;
      stopCameraResources();
      return;
    }
    cancelledRef.current = false;
    void initCamera(preset);

    return () => {
      cancelledRef.current = true;
      stopCameraResources();
    };
  }, [isOpen, preset, initCamera, stopCameraResources]);

  const handleClose = () => {
    cancelledRef.current = true;
    stopCameraResources();
    onClose();
  };

  const handleStartRecording = () => {
    const stream = streamRef.current;
    if (!stream || isRecording) return;

    // Release pre-recording mic meter so MediaRecorder gets exclusive mic ownership
    stopMeterOnly();
    setSilentWarningFile(null);
    setErrorMsg(null);

    const mimeType = pickSupportedVideoRecorderMime();
    const cfg = PRESET_CONFIG[preset];
    chunksRef.current = [];

    try {
      const recorder = new MediaRecorder(stream, {
        videoBitsPerSecond: cfg.videoBitsPerSecond,
        ...(mimeType ? { mimeType } : {})
      });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (cancelledRef.current) return;

        // Strip `;codecs=...` parameters so Gemini API & Media players receive clean base MIME
        const cleanMime = stripMimeParams(recorder.mimeType || mimeType || 'video/webm');
        const ext = cleanMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type: cleanMime });
        if (blob.size === 0) {
          setErrorMsg('녹화된 영상 데이터가 비어 있습니다. 다시 촬영해 주세요.');
          setIsRecording(false);
          return;
        }

        const now = new Date();
        const stamp = [
          now.getFullYear(),
          String(now.getMonth() + 1).padStart(2, '0'),
          String(now.getDate()).padStart(2, '0'),
          '-',
          String(now.getHours()).padStart(2, '0'),
          String(now.getMinutes()).padStart(2, '0'),
          String(now.getSeconds()).padStart(2, '0')
        ].join('');

        const file = new File([blob], `cliphear-${preset}-${stamp}.${ext}`, {
          type: cleanMime,
          lastModified: Date.now()
        });

        void verifyMediaFileAudio(file).then((check) => {
          if (cancelledRef.current) return;
          if (!check.hasAudioTrack || check.peakAmplitude <= 0.00015) {
            setIsRecording(false);
            setSilentWarningFile(file);
            return;
          }
          stopCameraResources();
          onRecorded(file);
          onClose();
        });
      };

      cancelledRef.current = false;
      recorder.start(250);
      setIsRecording(true);
      setElapsedSec(0);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORD_SECONDS && recorderRef.current?.state === 'recording') {
            recorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch {
      setErrorMsg('녹화를 시작하지 못했습니다. "기본 카메라" 또는 "소리만 녹음"을 이용해 주세요.');
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      setIsRecording(false);
      recorderRef.current.stop();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-recorder-title"
        className="w-full max-w-lg overflow-hidden rounded-t-3xl border border-slate-800 bg-surface-900 shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Video className="h-4 w-4 text-cyan-400" />
            <h2 id="camera-recorder-title" className="text-sm font-bold text-slate-100">
              저해상도 빠른 촬영 ({preset})
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="촬영 창 닫기"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-surface-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="relative aspect-video w-full bg-black">
          <video
            ref={previewVideoRef}
            muted
            playsInline
            autoPlay
            className="h-full w-full object-cover"
          />

          {isInitializing && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-slate-300">
              카메라와 마이크를 준비하고 있습니다...
            </div>
          )}

          {isRecording && (
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-rose-600/90 px-3 py-1 text-xs font-bold text-white shadow">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              <span>REC {formatClock(elapsedSec)}</span>
              <span className="text-[10px] font-normal text-rose-100">(최대 3분)</span>
            </div>
          )}

          {/* Live Mic Meter Badge (shown pre-recording) */}
          {!isInitializing && !errorMsg && !isRecording && (
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between rounded-xl bg-black/65 px-3 py-1.5 text-[11px] backdrop-blur-sm">
              <div className="flex items-center gap-1.5">
                {hasAudioTrack ? (
                  <>
                    <Mic className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-slate-200">마이크 대기 정상</span>
                  </>
                ) : (
                  <>
                    <MicOff className="h-3.5 w-3.5 text-rose-400" />
                    <span className="text-rose-200">마이크 미연결</span>
                  </>
                )}
              </div>
              {hasAudioTrack && (
                <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-700">
                  <div
                    className="h-full bg-emerald-400 transition-[width] duration-75"
                    style={{ width: `${micLevel}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {silentWarningFile && (
            <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
              <p>
                녹화된 파일에서 목소리(오디오)가 감지되지 않았습니다. 기기 브라우저가 동영상
                녹화 시 마이크를 차단했을 수 있습니다.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void initCamera(preset)}
                  className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                >
                  다시 촬영
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopCameraResources();
                    onClose();
                    onSwitchToAudioOnly();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-400"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>소리만 녹음(WAV)으로 전환</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const file = silentWarningFile;
                    stopCameraResources();
                    onRecorded(file);
                    onClose();
                  }}
                  className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  그래도 사용
                </button>
              </div>
            </div>
          )}

          {!hasAudioTrack && !errorMsg && !isInitializing && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              마이크 트랙이 감지되지 않았습니다. 브라우저 마이크 권한을 확인하거나 &quot;기본 카메라&quot;를 이용해 주세요.
            </div>
          )}

          {/* Resolution Preset Switch */}
          <div className="grid grid-cols-2 gap-2">
            {(['360p', '480p'] as CameraResolutionPreset[]).map((key) => {
              const active = preset === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={isRecording}
                  onClick={() => setPreset(key)}
                  className={`rounded-xl px-3 py-2 text-left transition disabled:opacity-50 ${
                    active
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/70'
                      : 'border border-slate-700/80 bg-surface-800 text-slate-300 hover:bg-surface-700'
                  }`}
                >
                  <div className="text-xs font-semibold">{PRESET_CONFIG[key].label}</div>
                  <div className="text-[10px] text-slate-400">{PRESET_CONFIG[key].desc}</div>
                </button>
              );
            })}
          </div>

          {/* Record Controls */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[46px] flex-1 rounded-xl border border-slate-700 bg-surface-800 text-sm font-medium text-slate-300 hover:bg-surface-700"
            >
              취소
            </button>

            {!isRecording ? (
              <button
                type="button"
                disabled={isInitializing || Boolean(errorMsg)}
                onClick={handleStartRecording}
                className="flex min-h-[46px] flex-[2] items-center justify-center gap-2 rounded-xl bg-rose-500 text-sm font-bold text-white shadow-md shadow-rose-500/20 transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Circle className="h-4 w-4 fill-current" />
                <span>녹화 시작</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopRecording}
                className="flex min-h-[46px] flex-[2] items-center justify-center gap-2 rounded-xl bg-cyan-500 text-sm font-bold text-slate-950 transition hover:bg-cyan-400"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>녹화 완료 ({formatClock(elapsedSec)})</span>
              </button>
            )}
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <Camera className="h-3.5 w-3.5 text-cyan-400" />
            <span>녹화 완료 시 목소리 포함 여부와 호환 포맷을 자동 검증합니다.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
