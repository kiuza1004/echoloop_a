export const MAX_RECOMMENDED_DURATION_SEC = 15;
export const MAX_WARN_FILE_BYTES = 10 * 1024 * 1024;
// Gemini inline_data request payload limit is 20MB (base64 adds ~33% overhead)
export const MAX_INLINE_VIDEO_BYTES = 14.5 * 1024 * 1024;

const EXT_TO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  qt: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/avi',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
  '3gp': 'video/3gpp',
  wav: 'audio/wav',
  mp3: 'audio/mp3',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
  weba: 'audio/webm'
};

const AUDIO_EXT_SET = new Set(['wav', 'mp3', 'm4a', 'aac', 'ogg', 'opus', 'flac', 'weba']);

export function stripMimeParams(mime: string): string {
  return mime.split(';')[0].trim().toLowerCase();
}

export function isAudioFile(file: { name: string; type?: string }): boolean {
  const cleanType = stripMimeParams(file.type ?? '');
  if (cleanType.startsWith('audio/')) return true;
  if (cleanType.startsWith('video/')) return false;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return AUDIO_EXT_SET.has(ext);
}

/**
 * Infers a clean base MIME type without `;codecs=...` parameters
 * (Gemini API rejects MIME types containing codec parameter suffixes).
 */
export function inferVideoMimeType(file: File): string {
  const rawType = stripMimeParams(file.type ?? '');
  if (rawType && (rawType.startsWith('video/') || rawType.startsWith('audio/'))) {
    if (rawType === 'video/x-m4v') return 'video/mp4';
    if (rawType === 'audio/x-wav' || rawType === 'audio/wave') return 'audio/wav';
    if (rawType === 'audio/mpeg') return 'audio/mp3';
    if (rawType === 'audio/x-m4a') return 'audio/mp4';
    return rawType;
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_MIME[ext] ?? 'video/mp4';
}

export function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('영상 데이터를 문자열로 읽지 못했습니다.'));
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('올바른 Base64 데이터 형식이 아닙니다.'));
        return;
      }
      resolve({
        base64: reader.result.slice(commaIdx + 1),
        mimeType: inferVideoMimeType(file)
      });
    };
    reader.onerror = () => {
      reject(new Error('영상 파일을 읽는 중 오류가 발생했습니다.'));
    };
    reader.readAsDataURL(file);
  });
}

type PitchPreservingVideo = HTMLVideoElement & {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

export function applyPitchPreservation(video: HTMLVideoElement | null): void {
  if (!video) return;
  const target = video as PitchPreservingVideo;
  if ('preservesPitch' in target) {
    target.preservesPitch = true;
  }
  if ('mozPreservesPitch' in target) {
    target.mozPreservesPitch = true;
  }
  if ('webkitPreservesPitch' in target) {
    target.webkitPreservesPitch = true;
  }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
