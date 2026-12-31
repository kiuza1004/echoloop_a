import type { CameraResolutionPreset } from '../types';
import { inferVideoMimeType } from './video';

export function pickSupportedVideoRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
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
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('quicktime')) return 'mov';
  return 'webm';
}

export function buildTrimmedFileName(originalName: string, mimeType: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').slice(0, 32) || 'cliphear';
  const ext = getExtensionForMime(mimeType);
  return `${base}_trimmed.${ext}`;
}

interface TrimCompressParams {
  file: File;
  startSec: number;
  endSec: number;
  preset?: CameraResolutionPreset;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

/**
 * Trims a clip to [startSec, endSec] and downscales resolution + bitrate in browser
 * without uploading anything to a server.
 */
export async function trimAndCompressVideo({
  file,
  startSec,
  endSec,
  preset = '360p',
  onProgress,
  signal
}: TrimCompressParams): Promise<File> {
  if (!canTrimVideoInBrowser()) {
    throw new Error('현재 브라우저에서는 구간 잘라내기/압축을 지원하지 않습니다.');
  }

  const maxLongEdge = preset === '360p' ? 640 : 854;
  const videoBitsPerSecond = preset === '360p' ? 550_000 : 900_000;
  const clipDuration = Math.max(0.2, endSec - startSec);

  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.muted = false;

  const objectUrl = URL.createObjectURL(file);
  video.src = objectUrl;

  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let rafId: number | null = null;
  let recorder: MediaRecorder | null = null;

  const cleanup = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    canvasStream?.getTracks().forEach((t) => t.stop());
    audioDest?.stream.getTracks().forEach((t) => t.stop());
    if (audioCtx && audioCtx.state !== 'closed') {
      void audioCtx.close().catch(() => undefined);
    }
    video.pause();
    video.removeAttribute('src');
    video.load();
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

    const safeEnd = Math.min(video.duration || endSec, endSec);
    const safeStart = Math.max(0, Math.min(startSec, safeEnd - 0.15));

    const srcW = video.videoWidth || 640;
    const srcH = video.videoHeight || 360;
    const scale = Math.min(1, maxLongEdge / Math.max(srcW, srcH));
    // Ensure even pixel dimensions for hardware/software video encoders
    const outW = Math.max(2, Math.floor((srcW * scale) / 2) * 2);
    const outH = Math.max(2, Math.floor((srcH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('캔버스 그래픽 컨텍스트를 초기화하지 못했습니다.');
    }

    // Seek cleanly to startSec before starting recording
    video.currentTime = safeStart;
    await new Promise<void>((resolve) => {
      video.addEventListener('seeked', () => resolve(), { once: true });
    });

    canvasStream = canvas.captureStream(24);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Route element audio into MediaStreamDestination without playing aloud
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
        const audioTracks = audioDest.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          tracks.push(...audioTracks);
        }
      } catch {
        // Fallback cleanly if audio graph creation fails on silent/restricted video
      }
    }

    const combinedStream = new MediaStream(tracks);
    const mimeType = pickSupportedVideoRecorderMime();
    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond,
      audioBitsPerSecond: 64_000,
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
        const actualMime = recorder?.mimeType || mimeType || inferVideoMimeType(file);
        resolve(new Blob(chunks, { type: actualMime }));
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

      recorder.start(200);
      ctx.drawImage(video, 0, 0, outW, outH);
      void video
        .play()
        .then(() => {
          rafId = requestAnimationFrame(renderFrame);
        })
        .catch((err) => {
          if (recorder && recorder.state !== 'inactive') {
            recorder.stop();
          }
          reject(err instanceof Error ? err : new Error('영상을 재생할 수 없습니다.'));
        });
    });

    const outMime = resultBlob.type || mimeType || 'video/webm';
    return new File([resultBlob], buildTrimmedFileName(file.name, outMime), {
      type: outMime,
      lastModified: Date.now()
    });
  } finally {
    cleanup();
  }
}

/**
 * Extracts and downsamples audio from a video file (or [startSec, endSec] slice)
 * into a compact 16kHz mono PCM WAV Blob (~32KB/sec) so huge videos can still be analyzed by Gemini.
 */
export async function extractAudioWav(
  file: File,
  startSec?: number | null,
  endSec?: number | null
): Promise<{ base64: string; mimeType: string; wavBytes: number }> {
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
      '이 영상 포맷의 오디오 트랙을 브라우저에서 디코딩하지 못했습니다. 앱 내 저해상도 촬영이나 A-B 구간 자르기를 이용해 보세요.'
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

  const targetRate = 16000;
  const targetLength = Math.max(1, Math.ceil(sliceDuration * targetRate));
  const offlineCtx = new OfflineAudioContext(1, targetLength, targetRate);

  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;
  source.connect(offlineCtx.destination);
  source.start(0, safeStart, sliceDuration);

  const rendered = await offlineCtx.startRendering();
  const pcm = rendered.getChannelData(0);

  // Encode 16-bit PCM mono WAV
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < pcm.length; i++) {
    const sample = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('오디오 인코딩에 실패했습니다.'));
        return;
      }
      const idx = reader.result.indexOf(',');
      resolve(idx === -1 ? '' : reader.result.slice(idx + 1));
    };
    reader.onerror = () => reject(new Error('오디오 인코딩 중 오류가 발생했습니다.'));
    reader.readAsDataURL(wavBlob);
  });

  return {
    base64,
    mimeType: 'audio/wav',
    wavBytes: wavBlob.size
  };
}
