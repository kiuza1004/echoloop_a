import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalysisSection } from './components/AnalysisSection';
import { Header } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
import { VideoInputBar } from './components/VideoInputBar';
import { VideoPlayer } from './components/VideoPlayer';
import type { AnalysisResult, GeminiSettings, VideoMeta } from './types';
import { analyzeVideoClip, GeminiApiError, type GeminiErrorCode } from './utils/gemini';
import { loadSettings, saveSettings } from './utils/storage';
import { MAX_INLINE_VIDEO_BYTES } from './utils/video';

export default function App() {
  const [settings, setSettings] = useState<GeminiSettings>(() => loadSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<{
    message: string;
    code?: GeminiErrorCode;
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  // StrictMode-safe object URL lifecycle (zero server upload, client-memory only)
  useEffect(() => {
    if (!selectedFile) {
      setVideoUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setVideoUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  // Cancel any pending API request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const videoMeta: VideoMeta | null = useMemo(() => {
    if (!selectedFile || !videoUrl) return null;
    return {
      file: selectedFile,
      url: videoUrl,
      name: selectedFile.name || '촬영한 영상.mp4',
      sizeBytes: selectedFile.size,
      duration: videoDuration
    };
  }, [selectedFile, videoUrl, videoDuration]);

  const handleSelectFile = useCallback((file: File) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    setSelectedFile(file);
    setVideoDuration(null);
    setIsAnalyzing(false);
    setAnalysisResult(null);
    setAnalysisError(null);
  }, []);

  const handleOpenSettings = useCallback((notice: string | null = null) => {
    setSettingsNotice(notice);
    setIsSettingsOpen(true);
  }, []);

  const handleSaveSettings = useCallback((nextSettings: GeminiSettings) => {
    saveSettings(nextSettings);
    setSettings(nextSettings);
    setSettingsNotice(null);
    setAnalysisError((prev) =>
      prev?.code === 'MISSING_API_KEY' || prev?.code === 'INVALID_API_KEY' ? null : prev
    );
  }, []);

  const handleCancelAnalysis = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsAnalyzing(false);
  }, []);

  const handleAnalyze = useCallback(async () => {
    if (!selectedFile) return;

    if (!settings.apiKey.trim()) {
      handleOpenSettings(
        'AI 음절 분석을 위해 본인의 Gemini API 키를 먼저 입력해 주세요. (브라우저에만 안전하게 저장됩니다)'
      );
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      const result = await analyzeVideoClip({
        file: selectedFile,
        apiKey: settings.apiKey,
        language: settings.language,
        model: settings.model,
        signal: controller.signal
      });
      setAnalysisResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof GeminiApiError) {
        setAnalysisError({ message: err.message, code: err.code });
        if (err.code === 'MISSING_API_KEY') {
          handleOpenSettings(err.message);
        }
      } else {
        setAnalysisError({
          message:
            err instanceof Error
              ? err.message
              : '알 수 없는 오류가 발생했습니다. 다시 시도해 주세요.'
        });
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsAnalyzing(false);
    }
  }, [selectedFile, settings, handleOpenSettings]);

  const isPayloadTooLarge = selectedFile ? selectedFile.size > MAX_INLINE_VIDEO_BYTES : false;

  return (
    <div className="min-h-screen bg-surface-950 text-slate-100">
      <Header
        hasApiKey={Boolean(settings.apiKey.trim())}
        onOpenSettings={() => handleOpenSettings(null)}
      />

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-12 pt-4">
        <VideoInputBar videoMeta={videoMeta} onSelectFile={handleSelectFile} />

        {videoUrl && (
          <VideoPlayer videoUrl={videoUrl} onDurationDetected={setVideoDuration} />
        )}

        <AnalysisSection
          hasVideo={Boolean(selectedFile && videoUrl)}
          isAnalyzing={isAnalyzing}
          result={analysisResult}
          error={analysisError}
          isPayloadTooLarge={isPayloadTooLarge}
          onAnalyze={() => void handleAnalyze()}
          onCancel={handleCancelAnalysis}
          onOpenSettings={() => handleOpenSettings(null)}
        />
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        noticeMessage={settingsNotice}
        onSave={handleSaveSettings}
        onClose={() => {
          setIsSettingsOpen(false);
          setSettingsNotice(null);
        }}
      />
    </div>
  );
}
