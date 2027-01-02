import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, AudioLines, Circle, Mic, Square, X } from 'lucide-react';
import {
  downsampleFloat32,
  encodeMonoPcmWavBlob
} from '../utils/mediaProcessor';

interface AudioRecorderModalProps {
  isOpen: boolean;
  onRecorded: (file: File) => void;
  onClose: () => void;
}

const MAX_RECORD_SECONDS = 180;
const TARGET_SAMPLE_RATE = 22050;

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function AudioRecorderModal({
  isOpen,
  onRecorded,
  onClose
}: AudioRecorderModalProps) {
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const isRecordingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const [isInitializing, setIsInitializing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopAudioResources = useCallback(() => {
    isRecordingRef.current = false;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => undefined);
    }
    audioCtxRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const initMic = useCallback(async () => {
    stopAudioResources();
    setErrorMsg(null);
    setIsRecording(false);
    setElapsedSec(0);
    setMicLevel(0);
    pcmChunksRef.current = [];

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('현재 브라우저에서는 마이크 녹음을 지원하지 않습니다.');
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setErrorMsg('현재 브라우저에서 Web Audio 녹음을 지원하지 않습니다.');
      return;
    }

    setIsInitializing(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      const zeroGain = ctx.createGain();
      zeroGain.gain.value = 0;

      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        let peak = 0;
        for (let i = 0; i < input.length; i += 8) {
          const abs = Math.abs(input[i]);
          if (abs > peak) peak = abs;
        }
        setMicLevel(Math.min(100, Math.round(peak * 220)));

        if (isRecordingRef.current) {
          pcmChunksRef.current.push(new Float32Array(input));
        }
      };

      source.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(ctx.destination);
    } catch {
      setErrorMsg(
        '마이크 권한이 거부되었거나 장치를 열 수 없습니다. 브라우저 마이크 권한을 허용해 주세요.'
      );
    } finally {
      setIsInitializing(false);
    }
  }, [stopAudioResources]);

  useEffect(() => {
    if (!isOpen) {
      stopAudioResources();
      return;
    }
    void initMic();
    return () => stopAudioResources();
  }, [isOpen, initMic, stopAudioResources]);

  const finishRecording = useCallback(() => {
    isRecordingRef.current = false;
    setIsRecording(false);
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const sampleRate = audioCtxRef.current?.sampleRate ?? 44100;
    const chunks = pcmChunksRef.current;
    const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
    if (totalLength === 0) {
      setErrorMsg('녹음된 소리가 없습니다. 마이크 상태를 확인하고 다시 시도해 주세요.');
      return;
    }

    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const downsampled = downsampleFloat32(merged, sampleRate, TARGET_SAMPLE_RATE);
    const { blob, peakAmplitude } = encodeMonoPcmWavBlob(downsampled, TARGET_SAMPLE_RATE);

    if (peakAmplitude <= 0.00015) {
      setErrorMsg(
        '녹음은 되었으나 소리 크기가 너무 작거나 무음입니다. TV·스피커 가까이에서 다시 녹음해 주세요.'
      );
      pcmChunksRef.current = [];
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

    const file = new File([blob], `cliphear-audio-${stamp}.wav`, {
      type: 'audio/wav',
      lastModified: Date.now()
    });

    stopAudioResources();
    onRecorded(file);
    onClose();
  }, [onRecorded, onClose, stopAudioResources]);

  const handleStart = async () => {
    if (isRecording) return;
    if (audioCtxRef.current?.state === 'suspended') {
      await audioCtxRef.current.resume();
    }
    pcmChunksRef.current = [];
    setErrorMsg(null);
    setElapsedSec(0);
    isRecordingRef.current = true;
    setIsRecording(true);

    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (next >= MAX_RECORD_SECONDS) {
          finishRecording();
        }
        return next;
      });
    }, 1000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="audio-recorder-title"
        className="w-full max-w-md overflow-hidden rounded-t-3xl border border-slate-800 bg-surface-900 shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <AudioLines className="h-4 w-4 text-cyan-400" />
            <h2 id="audio-recorder-title" className="text-sm font-bold text-slate-100">
              소리만 바로 녹음 (WAV · 초경량)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopAudioResources();
              onClose();
            }}
            aria-label="녹음 창 닫기"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-surface-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Visualizer Card */}
        <div className="space-y-4 p-5">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-surface-950 px-4 py-7">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-full transition ${
                isRecording
                  ? 'bg-rose-500/20 text-rose-400 ring-2 ring-rose-500/60'
                  : 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-400/30'
              }`}
            >
              <Mic className="h-7 w-7" />
            </div>

            <div className="mt-3 text-center">
              <p className="font-mono text-2xl font-bold text-slate-100">
                {formatClock(elapsedSec)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {isInitializing
                  ? '마이크를 준비하고 있습니다...'
                  : isRecording
                    ? '목소리 녹음 중 · 최대 3분 (15초 약 650KB)'
                    : '카메라 없이 음성만 선명한 WAV 파일로 저장합니다'}
              </p>
            </div>

            {/* Live Level Meter */}
            <div className="mt-4 h-2.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-[width] duration-75 ${
                  isRecording ? 'bg-rose-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${micLevel}%` }}
              />
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                stopAudioResources();
                onClose();
              }}
              className="min-h-[46px] flex-1 rounded-xl border border-slate-700 bg-surface-800 text-sm font-medium text-slate-300 hover:bg-surface-700"
            >
              취소
            </button>

            {!isRecording ? (
              <button
                type="button"
                disabled={isInitializing || Boolean(errorMsg && !streamRef.current)}
                onClick={() => void handleStart()}
                className="flex min-h-[46px] flex-[2] items-center justify-center gap-2 rounded-xl bg-rose-500 text-sm font-bold text-white shadow-md shadow-rose-500/20 transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Circle className="h-4 w-4 fill-current" />
                <span>소리 녹음 시작</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={finishRecording}
                className="flex min-h-[46px] flex-[2] items-center justify-center gap-2 rounded-xl bg-cyan-500 text-sm font-bold text-slate-950 transition hover:bg-cyan-400"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>녹음 완료 ({formatClock(elapsedSec)})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
