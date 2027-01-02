import { useEffect, useState } from 'react';
import { ExternalLink, Eye, EyeOff, KeyRound, Trash2, X } from 'lucide-react';
import type { GeminiModelId, GeminiSettings, LanguageOption } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  settings: GeminiSettings;
  noticeMessage?: string | null;
  onSave: (nextSettings: GeminiSettings) => void;
  onClose: () => void;
}

const LANGUAGE_CHOICES: Array<{ value: LanguageOption; label: string; desc: string }> = [
  { value: 'auto', label: '자동 감지', desc: '일본어/영어 자동 판별' },
  { value: 'ja', label: '일본어 (JA)', desc: '일드 · 애니 특화' },
  { value: 'en', label: '영어 (EN)', desc: '미드 · 영화 연음 특화' }
];

const MODEL_CHOICES: Array<{ value: GeminiModelId; label: string }> = [
  { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash (기본 · 정확도 균형)' },
  { value: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite (빠름 · 경량)' },
  { value: 'gemini-2.0-flash', label: 'gemini-2.0-flash (대체 호환 모델)' }
];

export function SettingsModal({
  isOpen,
  settings,
  noticeMessage,
  onSave,
  onClose
}: SettingsModalProps) {
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [language, setLanguage] = useState<LanguageOption>(settings.language);
  const [model, setModel] = useState<GeminiModelId>(settings.model);
  const [audioOnlyCapture, setAudioOnlyCapture] = useState(settings.audioOnlyCapture);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setApiKey(settings.apiKey);
      setLanguage(settings.language);
      setModel(settings.model);
      setAudioOnlyCapture(settings.audioOnlyCapture);
      setShowKey(false);
    }
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      apiKey: apiKey.trim(),
      language,
      model,
      audioOnlyCapture
    });
    onClose();
  };

  const handleClearKey = () => {
    setApiKey('');
    onSave({
      apiKey: '',
      language,
      model,
      audioOnlyCapture
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl border border-slate-800 bg-surface-900 p-5 shadow-2xl sm:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-cyan-400" />
            <h2 id="settings-modal-title" className="text-base font-bold text-slate-100">
              AI 분석 및 언어 설정
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="설정 창 닫기"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-surface-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {noticeMessage && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200">
            {noticeMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* API Key Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="gemini-api-key" className="text-xs font-semibold text-slate-200">
                Gemini API Key
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-400 hover:underline"
              >
                <span>키 발급 (Google AI Studio)</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="relative flex items-center">
              <input
                id="gemini-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIza... 형태의 API 키 입력"
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-xl border border-slate-700 bg-surface-950 py-2.5 pl-3.5 pr-20 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
              />
              <div className="absolute right-2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'API 키 숨기기' : 'API 키 보기'}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-surface-800 hover:text-slate-200"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                {apiKey && (
                  <button
                    type="button"
                    onClick={handleClearKey}
                    aria-label="저장된 API 키 삭제"
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              API 키는 내 브라우저(<code className="text-slate-300">localStorage</code>)에만 저장되며 Google Gemini API와 직접 통신합니다. 무료 등급(Free Tier) 내에서는 무료이나, 유료 결제 계정이 연결된 키는 사용량에 따라 요금이 발생할 수 있습니다.
            </p>
          </div>

          {/* Language Option */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-200">학습 대상 언어</span>
            <div className="grid grid-cols-3 gap-2">
              {LANGUAGE_CHOICES.map((item) => {
                const selected = language === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setLanguage(item.value)}
                    className={`rounded-xl px-2 py-2.5 text-center transition ${
                      selected
                        ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/70'
                        : 'border border-slate-700/80 bg-surface-800 text-slate-300 hover:bg-surface-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{item.label}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model Selection */}
          <div className="space-y-1.5">
            <label htmlFor="gemini-model" className="block text-xs font-semibold text-slate-200">
              Gemini 멀티모달 모델
            </label>
            <select
              id="gemini-model"
              value={model}
              onChange={(e) => setModel(e.target.value as GeminiModelId)}
              className="w-full rounded-xl border border-slate-700 bg-surface-950 px-3 py-2.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
            >
              {MODEL_CHOICES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {/* Audio-only capture mode */}
          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-700/80 bg-surface-800/80 p-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">
                영상 없이 소리만 등록 모드
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                카메라 영상 없이 음성(WAV)만 녹음하거나 선택한 영상에서 소리만 추출해
                등록합니다. 용량이 1/20 이하로 줄고 목소리가 안정적으로 저장됩니다.
              </p>
            </div>
            <input
              type="checkbox"
              checked={audioOnlyCapture}
              onChange={(e) => setAudioOnlyCapture(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 bg-surface-950 accent-cyan-500"
            />
          </label>

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border border-slate-700 bg-surface-800 text-sm font-medium text-slate-300 transition hover:bg-surface-700"
            >
              닫기
            </button>
            <button
              type="submit"
              className="min-h-[44px] flex-1 rounded-xl bg-cyan-500 text-sm font-bold text-slate-950 transition hover:bg-cyan-400"
            >
              저장하기
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
