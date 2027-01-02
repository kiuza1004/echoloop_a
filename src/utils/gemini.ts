import type {
  AnalysisMode,
  AnalysisResult,
  GeminiModelId,
  LanguageOption,
  LoopRange
} from '../types';
import { blobToBase64, extractAudioWav } from './mediaProcessor';
import {
  fileToBase64,
  isAudioFile,
  MAX_INLINE_VIDEO_BYTES,
  stripMimeParams
} from './video';

export type GeminiErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'PAYLOAD_TOO_LARGE'
  | 'MODEL_NOT_FOUND'
  | 'RATE_LIMIT'
  | 'PARSE_ERROR'
  | 'EMPTY_RESPONSE'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

export class GeminiApiError extends Error {
  code: GeminiErrorCode;

  constructor(code: GeminiErrorCode, message: string) {
    super(message);
    this.name = 'GeminiApiError';
    this.code = code;
  }
}

function buildAnalysisPrompt(language: LanguageOption): string {
  const languageDirective =
    language === 'ja'
      ? '대상 언어는 일본어("ja")입니다. 일본 드라마·애니메이션·방송 대사의 실제 발화 속도, 탈락, 축약, 무성모음화 등을 반영해 분석하세요.'
      : language === 'en'
        ? '대상 언어는 영어("en")입니다. 영화·드라마 원어민 발화의 연음(linking), 탄설음(flapping), 약형(weak form), 탈락(elision) 등을 반영해 분석하세요.'
        : '영상 속 주요 대사가 일본어("ja")인지 영어("en")인지 자동으로 판별하고 해당 언어로 분석하세요.';

  return [
    '당신은 외국어 청취(리스닝) 전문 튜터입니다.',
    '사용자가 TV·모니터 화면을 스마트폰으로 짧게 촬영한 영상 클립 속 외국어 대사를 듣고, 안 들리는 부분을 귀에 들리는 그대로 풀어 설명해야 합니다.',
    languageDirective,
    '',
    '반드시 아래 JSON 스키마와 동일한 키를 가진 순수 JSON 객체 하나만 출력하세요. 마크다운 코드 블록(```)이나 추가 설명 문구는 절대 넣지 마세요.',
    '{',
    '  "language": "ja 또는 en",',
    '  "original": "원문 대사 (일본어/영어)",',
    '  "reading": "히라가나(일본어) 또는 IPA 발음기호(영어)",',
    '  "korean_syllables": "실제 귀에 들리는 대로의 한글 발음 (연음/축약 반영, 음절 또는 호흡 단위 띄어쓰기)",',
    '  "meaning": "자연스러운 한국어 뜻",',
    '  "listening_tips": ["안 들리기 쉬운 이유나 연음/축약 포인트 설명 배열 (2~4개)"]',
    '}',
    '',
    '작성 규칙:',
    '1. korean_syllables는 교과서식 직역 발음이 아니라 실제로 빠르게 발음될 때 귀에 들리는 연음·축약 소리를 한글로 생생하게 표기하세요. (예: 일본어 "〜てしまう" -> "〜ちゃう / 쨔우", 영어 "want to" -> "워너", "did you" -> "디쥬")',
    '2. reading에는 일본어면 전체 히라가나(띄어쓰기 포함), 영어면 IPA 발음기호를 적으세요.',
    '3. listening_tips는 한국인 학습자가 왜 이 문장을 놓치기 쉬운지 구체적 구절을 인용해 간결히 설명하세요.',
    '4. 영상 내 음성이 너무 작거나 대사가 불분명하더라도 들리는 음성을 최대한 정확히 추정해 위 JSON 구조를 유지해 반환하세요.'
  ].join('\n');
}

function stripMarkdownFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json|JSON)?\s*\n?([\s\S]*?)\n?```$/);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  return trimmed
    .replace(/^```(?:json|JSON)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export function parseGeminiJsonResponse(rawText: string): AnalysisResult {
  const cleaned = stripMarkdownFences(rawText);

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const candidate = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        parsed = JSON.parse(candidate);
      } catch {
        throw new GeminiApiError(
          'PARSE_ERROR',
          'AI 응답을 JSON으로 해석하지 못했습니다. 다시 분석을 시도해 주세요.'
        );
      }
    } else {
      throw new GeminiApiError(
        'PARSE_ERROR',
        'AI 응답 형식이 올바르지 않습니다. 다시 분석을 시도해 주세요.'
      );
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new GeminiApiError('PARSE_ERROR', 'AI 응답 데이터 구조가 올바르지 않습니다.');
  }

  const record = parsed as Record<string, unknown>;
  const normalizeStr = (val: unknown): string => (typeof val === 'string' ? val.trim() : '');

  const language = normalizeStr(record.language).toLowerCase() || 'auto';
  const original = normalizeStr(record.original);
  const reading = normalizeStr(record.reading);
  const koreanSyllables = normalizeStr(record.korean_syllables);
  const meaning = normalizeStr(record.meaning);

  let listeningTips: string[] = [];
  if (Array.isArray(record.listening_tips)) {
    listeningTips = record.listening_tips
      .map((item) => (typeof item === 'string' ? item.trim() : String(item ?? '').trim()))
      .filter(Boolean);
  } else if (typeof record.listening_tips === 'string' && record.listening_tips.trim()) {
    listeningTips = [record.listening_tips.trim()];
  }

  if (!original && !koreanSyllables && !meaning) {
    throw new GeminiApiError(
      'EMPTY_RESPONSE',
      '영상에서 인식된 대사가 없습니다. 소리가 잘 들리는 15초 이하 구간을 다시 촬영해 보세요.'
    );
  }

  return {
    language,
    original: original || '(인식된 원문 없음)',
    reading: reading || '-',
    korean_syllables: koreanSyllables || '-',
    meaning: meaning || '해석을 생성하지 못했습니다.',
    listening_tips:
      listeningTips.length > 0
        ? listeningTips
        : ['특별한 연음/축약 포인트가 추출되지 않았습니다.']
  };
}

interface AnalyzeClipParams {
  file: File;
  fallbackAudioBlob?: Blob | null;
  apiKey: string;
  language: LanguageOption;
  model: GeminiModelId;
  loopRange?: LoopRange;
  preferAudioOnly?: boolean;
  signal?: AbortSignal;
}

export interface AnalyzeClipResponse {
  result: AnalysisResult;
  mode: AnalysisMode;
  sentBytes: number;
}

export async function analyzeVideoClip({
  file,
  fallbackAudioBlob,
  apiKey,
  language,
  model,
  loopRange,
  preferAudioOnly = false,
  signal
}: AnalyzeClipParams): Promise<AnalyzeClipResponse> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new GeminiApiError('MISSING_API_KEY', 'Gemini API 키를 먼저 설정해 주세요.');
  }

  const hasLoopSlice =
    loopRange?.start !== null &&
    loopRange?.start !== undefined &&
    loopRange?.end !== null &&
    loopRange?.end !== undefined &&
    loopRange.end > loopRange.start;

  const fileIsAudio = isAudioFile(file);
  const shouldUseAudio =
    Boolean(fallbackAudioBlob) ||
    (!fileIsAudio && (preferAudioOnly || file.size > MAX_INLINE_VIDEO_BYTES));

  let base64: string;
  let mimeType: string;
  let mode: AnalysisMode;
  let sentBytes: number;

  if (fileIsAudio && !hasLoopSlice && !fallbackAudioBlob) {
    if (file.size > MAX_INLINE_VIDEO_BYTES) {
      throw new GeminiApiError(
        'PAYLOAD_TOO_LARGE',
        '오디오 파일 크기가 14.5MB를 초과합니다. [시작점 A]와 [종료점 B]를 지정해 짧은 구간만 분석해 주세요.'
      );
    }
    const encoded = await fileToBase64(file);
    base64 = encoded.base64;
    mimeType = encoded.mimeType;
    mode = 'audio';
    sentBytes = file.size;
  } else if (fileIsAudio && hasLoopSlice && !fallbackAudioBlob) {
    const extracted = await extractAudioWav(file, loopRange?.start, loopRange?.end);
    if (extracted.wavBytes > MAX_INLINE_VIDEO_BYTES) {
      throw new GeminiApiError(
        'PAYLOAD_TOO_LARGE',
        '선택 구간 오디오 용량이 14.5MB를 초과합니다. 구간을 15초 이내로 줄여 주세요.'
      );
    }
    base64 = extracted.base64;
    mimeType = extracted.mimeType;
    mode = 'audio';
    sentBytes = extracted.wavBytes;
  } else if (fallbackAudioBlob && !hasLoopSlice) {
    if (fallbackAudioBlob.size > MAX_INLINE_VIDEO_BYTES) {
      throw new GeminiApiError(
        'PAYLOAD_TOO_LARGE',
        '오디오 추출 용량이 14.5MB를 초과합니다. [시작점 A]와 [종료점 B]를 지정해 짧은 구간만 분석해 주세요.'
      );
    }
    base64 = await blobToBase64(fallbackAudioBlob);
    mimeType = stripMimeParams(fallbackAudioBlob.type || 'audio/wav') || 'audio/wav';
    mode = 'audio';
    sentBytes = fallbackAudioBlob.size;
  } else if (shouldUseAudio) {
    const audioSourceFile = fallbackAudioBlob
      ? new File([fallbackAudioBlob], 'fallback-audio.wav', {
          type: stripMimeParams(fallbackAudioBlob.type || 'audio/wav') || 'audio/wav'
        })
      : file;
    const extracted = await extractAudioWav(
      audioSourceFile,
      hasLoopSlice ? loopRange?.start : null,
      hasLoopSlice ? loopRange?.end : null
    );
    if (extracted.wavBytes > MAX_INLINE_VIDEO_BYTES) {
      throw new GeminiApiError(
        'PAYLOAD_TOO_LARGE',
        '오디오 추출 용량도 14.5MB를 초과합니다. [시작점 A]와 [종료점 B]를 지정해 짧은 구간만 분석하거나 [이 구간만 남기기]를 먼저 실행해 주세요.'
      );
    }
    base64 = extracted.base64;
    mimeType = extracted.mimeType;
    mode = 'audio';
    sentBytes = extracted.wavBytes;
  } else {
    const encoded = await fileToBase64(file);
    base64 = encoded.base64;
    mimeType = encoded.mimeType;
    mode = 'video';
    sentBytes = file.size;
  }

  // Gemini API returns HTTP 400 if mime_type contains codec parameters like `;codecs=vp8,opus`
  mimeType = stripMimeParams(mimeType);

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': trimmedKey
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64
                }
              },
              {
                text: buildAnalysisPrompt(language)
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2
        }
      }),
      signal
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new GeminiApiError(
      'NETWORK_ERROR',
      '네트워크 연결에 실패했습니다. 인터넷 연결 상태를 확인한 뒤 다시 시도해 주세요.'
    );
  }

  if (!response.ok) {
    let apiErrorMsg = '';
    try {
      const errJson = (await response.json()) as { error?: { message?: string; status?: string } };
      apiErrorMsg = errJson?.error?.message ?? '';
    } catch {
      // Ignore parse error on non-JSON error body
    }

    if (
      response.status === 401 ||
      response.status === 403 ||
      (response.status === 400 && /api[_ ]?key/i.test(apiErrorMsg))
    ) {
      throw new GeminiApiError(
        'INVALID_API_KEY',
        'Gemini API 키가 올바르지 않거나 권한이 없습니다. 설정에서 API 키를 다시 확인해 주세요.'
      );
    }

    if (response.status === 404) {
      throw new GeminiApiError(
        'MODEL_NOT_FOUND',
        `선택한 모델(${model})을 사용할 수 없습니다. 설정에서 다른 모델로 변경해 보세요.`
      );
    }

    if (response.status === 413) {
      throw new GeminiApiError(
        'PAYLOAD_TOO_LARGE',
        '영상 파일 크기가 API 요청 제한을 초과했습니다. 15초 이하의 짧은 영상으로 다시 시도해 주세요.'
      );
    }

    if (response.status === 429) {
      throw new GeminiApiError(
        'RATE_LIMIT',
        'API 요청 한도(무료 할당량)에 도달했습니다. 잠시 후 다시 시도하거나 설정에서 경량 모델로 변경해 보세요.'
      );
    }

    throw new GeminiApiError(
      'UNKNOWN_ERROR',
      apiErrorMsg
        ? `Gemini API 오류 (${response.status}): ${apiErrorMsg}`
        : `Gemini API 호출에 실패했습니다 (HTTP ${response.status}).`
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      finishReason?: string;
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
    promptFeedback?: {
      blockReason?: string;
    };
  };

  if (data.promptFeedback?.blockReason) {
    throw new GeminiApiError(
      'EMPTY_RESPONSE',
      `안전 정책으로 인해 응답이 제한되었습니다 (${data.promptFeedback.blockReason}).`
    );
  }

  const rawText =
    data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
      .trim() ?? '';

  if (!rawText) {
    throw new GeminiApiError(
      'EMPTY_RESPONSE',
      'Gemini AI가 빈 응답을 반환했습니다. 다른 짧은 구간으로 다시 시도해 주세요.'
    );
  }

  return {
    result: parseGeminiJsonResponse(rawText),
    mode,
    sentBytes
  };
}
