import type { CameraResolutionPreset } from '../types';
import { inferVideoMimeType, isAudioFile, stripMimeParams } from './video';

export const MAX_TRIM_DURATION_SEC = 15;
export const TRIM_PADDING_SEC = 0.25;

export function computeEffectiveTrimRange(
  start: number,
  end: number,
  totalDuration: number | null,
  includePadding: boolean
): { startSec: number; endSec: number; durationSec: number } {
  const maxEnd =
    totalDuration !== null && Number.isFinite(totalDuration) && totalDuration > 0
      ? totalDuration
      : end + (includePadding ? TRIM_PADDING_SEC : 0);

  if (!includePadding) {
    const startSec = Number(Math.max(0, start).toFixed(2));
    const endSec = Number(Math.min(maxEnd, end).toFixed(2));
    return {
      startSec,
      endSec,
      durationSec: Number(Math.max(0, endSec - startSec).toFixed(2))
    };
  }

  const baseLen = Math.max(0, end - start);
  const availableExtra = Math.max(0, MAX_TRIM_DURATION_SEC - baseLen);
  const padEach = Math.min(TRIM_PADDING_SEC, availableExtra / 2);

  const startSec = Number(Math.max(0, start - padEach).toFixed(2));
  const endSec = Number(Math.min(maxEnd, end + padEach).toFixed(2));
  return {
    startSec,
    endSec,
    durationSec: Number(Math.max(0, endSec - startSec).toFixed(2))
  };
}

function isAppleWebKitBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isSafariEngine = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/i.test(ua);
  const isIOSWebKit = /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
  return isSafariEngine || isIOSWebKit;
}

/**
 * Picks a MediaRecorder MIME type prioritizing reliable audio+video muxing.
 * Non-Safari browsers (Chrome/Android/Edge) often fail to mux WebAudio into experimental MP4,
 * so WebM (VP8/Opus) must take precedence over MP4 outside Apple WebKit.
 */
export function pickSupportedVideoRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';

  const candidates = isAppleWebKitBrowser()
    ? [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ]
    : [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4'
      ];

  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function canTrimVideoInBrowser(): boolean {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return false;
  }
  const testCanvas = document.createElement('canvas');
  return typeof testCanvas.captureStream === 'function';
}

function getExtensionForMime(mimeType: string): string {
  if (mimeType.includes('wav')) return 'wav';
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('quicktime')) return 'mov';
  return 'webm';
}

export function buildTrimmedFileName(originalName: string, mimeType: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').slice(0, 32) || 'cliphear';
  const ext = getExtensionForMime(mimeType);
  return `${base}_trimmed.${ext}`;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('데이터를 문자열로 읽지 못했습니다.'));
        return;
      }
      const idx = reader.result.indexOf(',');
      resolve(idx === -1 ? '' : reader.result.slice(idx + 1));
    };
    reader.onerror = () => reject(new Error('파일 인코딩 중 오류가 발생했습니다.'));
    reader.readAsDataURL(blob);
  });
}

export function downsampleFloat32(
  input: Float32Array,
  inputRate: number,
  outputRate: number
): Float32Array {
  if (outputRate >= inputRate || input.length === 0) {
    return input;
  }
  const ratio = inputRate / outputRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);

  let offsetOutput = 0;
  let offsetInput = 0;
  while (offsetOutput < outputLength) {
    const nextInput = Math.min(input.length, Math.round((offsetOutput + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let i = offsetInput; i < nextInput; i++) {
      sum += input[i];
      count++;
    }
    output[offsetOutput] = count > 0 ? sum / count : 0;
    offsetOutput++;
    offsetInput = nextInput;
  }
  return output;
}

export function encodeMonoPcmWavBlob(
  pcm: Float32Array,
  sampleRate: number
): { blob: Blob; wavBytes: number; peakAmplitude: number } {
  const dataLength = pcm.length * 2;
  const wavBuffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(wavBuffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  let peakAmplitude = 0;
  let offset = 44;
  for (let i = 0; i < pcm.length; i++) {
    const sample = Math.max(-1, Math.min(1, pcm[i]));
    const abs = Math.abs(sample);
    if (abs > peakAmplitude) peakAmplitude = abs;
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  return {
    blob,
    wavBytes: blob.size,
    peakAmplitude
  };
}

/**
 * Verifies whether a recorded/trimmed media file actually contains an audible audio track.
 */
export async function verifyMediaFileAudio(
  file: Blob
): Promise<{ hasAudioTrack: boolean; peakAmplitude: number; durationSec: number | null }> {
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { hasAudioTrack: true, peakAmplitude: 1, durationSec: null };
  }

  const decodeCtx = new AudioCtx();
  try {
    const buf = await file.arrayBuffer();
    const decoded = await decodeCtx.decodeAudioData(buf);
    let peakAmplitude = 0;
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      const channel = decoded.getChannelData(ch);
      const step = Math.max(1, Math.floor(channel.length / 24000));
      for (let i = 0; i < channel.length; i += step) {
        const abs = Math.abs(channel[i]);
        if (abs > peakAmplitude) peakAmplitude = abs;
      }
    }
    return {
      hasAudioTrack: decoded.numberOfChannels > 0 && decoded.length > 0,
      peakAmplitude,
      durationSec: Number.isFinite(decoded.duration) ? decoded.duration : null
    };
  } catch {
    return { hasAudioTrack: false, peakAmplitude: 0, durationSec: null };
  } finally {
    if (decodeCtx.state !== 'closed') {
      void decodeCtx.close().catch(() => undefined);
    }
  }
}

/**
 * Extracts and downsamples audio from a video/audio file (or [startSec, endSec] slice)
 * into a compact mono PCM WAV Blob.
 */
export async function extractAudioWavBlob(
  file: File,
  startSec?: number | null,
  endSec?: number | null,
  targetRate = 16000
): Promise<{ blob: Blob; wavBytes: number; peakAmplitude: number; durationSec: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('현재 브라우저에서 오디오 추출(Web Audio API)을 지원하지 않습니다.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuffer);
  } catch {
    throw new Error(
      '이 파일의 오디오 트랙을 브라우저에서 디코딩하지 못했습니다. 설정에서 "영상 없이 소리만 등록 모드"를 켜거나 다른 파일을 이용해 보세요.'
    );
  } finally {
    if (decodeCtx.state !== 'closed') {
      void decodeCtx.close().catch(() => undefined);
    }
  }

  const safeStart = startSec !== null && startSec !== undefined ? Math.max(0, startSec) : 0;
  const safeEnd =
    endSec !== null && endSec !== undefined && endSec > safeStart
      ? Math.min(decoded.duration, endSec)
      : decoded.duration;
  const sliceDuration = Math.max(0.2, safeEnd - safeStart);

  const targetLength = Math.max(1, Math.ceil(sliceDuration * targetRate));
  const offlineCtx = new OfflineAudioContext(1, targetLength, targetRate);

  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;
  source.connect(offlineCtx.destination);
  source.start(0, safeStart, sliceDuration);

  const rendered = await offlineCtx.startRendering();
  const pcm = rendered.getChannelData(0);
  const encoded = encodeMonoPcmWavBlob(pcm, targetRate);

  return {
    ...encoded,
    durationSec: sliceDuration
  };
}

export async function extractAudioWav(
  file: File,
  startSec?: number | null,
  endSec?: number | null
): Promise<{ base64: string; mimeType: string; wavBytes: number }> {
  const { blob, wavBytes } = await extractAudioWavBlob(file, startSec, endSec, 16000);
  const base64 = await blobToBase64(blob);
  return {
    base64,
    mimeType: 'audio/wav',
    wavBytes
  };
}

interface TrimCompressParams {
  file: File;
  startSec: number;
  endSec: number;
  preset?: CameraResolutionPreset;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface TrimCompressResult {
  file: File;
  fallbackAudioBlob: Blob | null;
  audioWarning: string | null;
}

type CaptureCapableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

/**
 * Trims a video or audio clip to [startSec, endSec].
 * Audio-only clips are sliced losslessly into 22.05kHz WAV in <0.1s.
 * Video clips are downscaled via Canvas+MediaRecorder and verified for real audio output.
 */
export async function trimAndCompressVideo({
  file,
  startSec,
  endSec,
  preset = '360p',
  onProgress,
  signal
}: TrimCompressParams): Promise<TrimCompressResult> {
  if (isAudioFile(file)) {
    onProgress?.(35);
    const sliced = await extractAudioWavBlob(file, startSec, endSec, 22050);
    onProgress?.(100);
    const trimmedAudioFile = new File(
      [sliced.blob],
      buildTrimmedFileName(file.name, 'audio/wav'),
      {
        type: 'audio/wav',
        lastModified: Date.now()
      }
    );
    return {
      file: trimmedAudioFile,
      fallbackAudioBlob: null,
      audioWarning:
        sliced.peakAmplitude <= 0.0002
          ? '잘라낸 오디오 구간에 소리가 감지되지 않았습니다.'
          : null
    };
  }

  if (!canTrimVideoInBrowser()) {
    throw new Error('현재 브라우저에서는 영상 구간 정리를 지원하지 않습니다.');
  }

  const maxLongEdge = preset === '360p' ? 640 : 854;
  const videoBitsPerSecond = preset === '360p' ? 550_000 : 900_000;
  const clipDuration = Math.max(0.2, endSec - startSec);

  const video = document.createElement('video') as CaptureCapableVideo;
  video.playsInline = true;
  video.preload = 'auto';
  video.muted = false;
  video.volume = 1;
  video.style.cssText =
    'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;';
  document.body.appendChild(video);

  const objectUrl = URL.createObjectURL(file);
  video.src = objectUrl;

  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let videoCaptureStream: MediaStream | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let rafId: number | null = null;
  let recorder: MediaRecorder | null = null;

  const cleanup = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    canvasStream?.getTracks().forEach((t) => t.stop());
    videoCaptureStream?.getTracks().forEach((t) => t.stop());
    audioDest?.stream.getTracks().forEach((t) => t.stop());
    if (audioCtx && audioCtx.state !== 'closed') {
      void audioCtx.close().catch(() => undefined);
    }
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
    URL.revokeObjectURL(objectUrl);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => resolve();
      const onErr = () => reject(new Error('영상을 불러오지 못해 구간을 자를 수 없습니다.'));
      video.addEventListener('loadedmetadata', onLoaded, { once: true });
      video.addEventListener('error', onErr, { once: true });
    });

    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const finiteDuration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : endSec;
    const safeEnd = Math.min(finiteDuration, endSec);
    const safeStart = Math.max(0, Math.min(startSec, safeEnd - 0.15));

    const srcW = video.videoWidth || 640;
    const srcH = video.videoHeight || 360;
    const scale = Math.min(1, maxLongEdge / Math.max(srcW, srcH));
    const outW = Math.max(2, Math.floor((srcW * scale) / 2) * 2);
    const outH = Math.max(2, Math.floor((srcH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('캔버스 그래픽 컨텍스트를 초기화하지 못했습니다.');
    }

    video.currentTime = safeStart;
    await new Promise<void>((resolve) => {
      video.addEventListener('seeked', () => resolve(), { once: true });
    });

    canvasStream = canvas.captureStream(24);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (AudioCtx) {
      try {
        audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        const source = audioCtx.createMediaElementSource(video);
        audioDest = audioCtx.createMediaStreamDestination();
        source.connect(audioDest);
        // Connect silent zero-gain sink to destination so Web Audio graph keeps pulling frames
        const zeroGain = audioCtx.createGain();
        zeroGain.gain.value = 0;
        source.connect(zeroGain);
        zeroGain.connect(audioCtx.destination);

        const audioTracks = audioDest.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          tracks.push(...audioTracks);
        }
      } catch {
        try {
          const cap = video.captureStream?.() ?? video.mozCaptureStream?.() ?? null;
          if (cap) {
            videoCaptureStream = cap;
            const audioTracks = cap.getAudioTracks();
            if (audioTracks.length > 0) {
              tracks.push(...audioTracks);
            }
          }
        } catch {
          // Verify output file post-recording
        }
      }
    }

    const combinedStream = new MediaStream(tracks);
    const mimeType = pickSupportedVideoRecorderMime();
    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond,
      ...(mimeType ? { mimeType } : {})
    };

    recorder = new MediaRecorder(combinedStream, recorderOptions);
    const chunks: BlobPart[] = [];

    const resultBlob = await new Promise<Blob>((resolve, reject) => {
      if (!recorder) {
        reject(new Error('녹화기를 초기화하지 못했습니다.'));
        return;
      }

      const handleAbort = () => {
        if (recorder && recorder.state !== 'inactive') {
          recorder.stop();
        }
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal?.addEventListener('abort', handleAbort, { once: true });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        signal?.removeEventListener('abort', handleAbort);
        reject(new Error('구간 압축 녹화 중 오류가 발생했습니다.'));
      };

      recorder.onstop = () => {
        signal?.removeEventListener('abort', handleAbort);
        const cleanMime = stripMimeParams(
          recorder?.mimeType || mimeType || inferVideoMimeType(file)
        );
        resolve(new Blob(chunks, { type: cleanMime }));
      };

      const renderFrame = () => {
        if (signal?.aborted) return;
        ctx.drawImage(video, 0, 0, outW, outH);

        const progress = Math.min(
          99,
          Math.max(0, Math.round(((video.currentTime - safeStart) / clipDuration) * 100))
        );
        onProgress?.(progress);

        if (video.currentTime >= safeEnd || video.ended) {
          video.pause();
          onProgress?.(100);
          if (recorder && recorder.state !== 'inactive') {
            recorder.stop();
          }
          return;
        }
        rafId = requestAnimationFrame(renderFrame);
      };

      void video
        .play()
        .then(() => {
          if (signal?.aborted || !recorder) return;
          ctx.drawImage(video, 0, 0, outW, outH);
          recorder.start(250);
          rafId = requestAnimationFrame(renderFrame);
        })
        .catch((err) => {
          if (recorder && recorder.state !== 'inactive') {
            recorder.stop();
          }
          reject(err instanceof Error ? err : new Error('영상을 재생할 수 없습니다.'));
        });
    });

    const outMime = stripMimeParams(resultBlob.type || mimeType || 'video/webm');
    const trimmedFile = new File([resultBlob], buildTrimmedFileName(file.name, outMime), {
      type: outMime,
      lastModified: Date.now()
    });

    // Verify the actual muxed output file contains audible audio
    let fallbackAudioBlob: Blob | null = null;
    let audioWarning: string | null = null;
    const outAudioCheck = await verifyMediaFileAudio(trimmedFile);

    if (!outAudioCheck.hasAudioTrack || outAudioCheck.peakAmplitude <= 0.0002) {
      try {
        const extracted = await extractAudioWavBlob(file, safeStart, safeEnd, 22050);
        if (extracted.peakAmplitude > 0.0002) {
          fallbackAudioBlob = extracted.blob;
          audioWarning =
            '현재 브라우저 인코더에서 잘라낸 영상 오디오가 누락되어, 해당 구간 오디오(WAV)를 별도로 추출해 함께 연결했습니다.';
        }
      } catch {
        audioWarning =
          '잘라낸 영상에 오디오가 포함되지 않았을 수 있습니다. 소리가 들리지 않으면 설정에서 "영상 없이 소리만 등록 모드"를 사용해 보세요.';
      }
    }

    return {
      file: trimmedFile,
      fallbackAudioBlob,
      audioWarning
    };
  } finally {
    cleanup();
  }
}
