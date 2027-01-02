export type LanguageOption = 'auto' | 'ja' | 'en';

export type PlaybackSpeed = 0.5 | 0.7 | 0.85 | 1.0;

export type GeminiModelId =
  | 'gemini-2.5-flash'
  | 'gemini-2.5-flash-lite'
  | 'gemini-2.0-flash';

export type CameraResolutionPreset = '360p' | '480p';

export type AnalysisMode = 'video' | 'audio';

export interface GeminiSettings {
  apiKey: string;
  language: LanguageOption;
  model: GeminiModelId;
  audioOnlyCapture: boolean;
}

export interface LoopRange {
  start: number | null;
  end: number | null;
}

export interface AnalysisResult {
  language: string;
  original: string;
  reading: string;
  korean_syllables: string;
  meaning: string;
  listening_tips: string[];
}

export interface VideoMeta {
  file: File;
  url: string;
  name: string;
  sizeBytes: number;
  duration: number | null;
}

export interface SavedClip {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  duration: number | null;
  blob: Blob;
  fallbackAudioBlob?: Blob | null;
  loopRange: LoopRange;
  playbackRate: PlaybackSpeed;
  analysisResult: AnalysisResult | null;
  createdAt: number;
}
