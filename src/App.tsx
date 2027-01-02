import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalysisSection } from './components/AnalysisSection';
import { AudioRecorderModal } from './components/AudioRecorderModal';
import { CameraRecorderModal } from './components/CameraRecorderModal';
import { GuideModal } from './components/GuideModal';
import { Header } from './components/Header';
import { SavedClipsSection } from './components/SavedClipsSection';
import { SettingsModal } from './components/SettingsModal';
import { VideoInputBar } from './components/VideoInputBar';
import { VideoPlayer } from './components/VideoPlayer';
import type {
  AnalysisMode,
  AnalysisResult,
  GeminiSettings,
  LoopRange,
  PlaybackSpeed,
  SavedClip,
  VideoMeta
} from './types';
import { analyzeVideoClip, GeminiApiError, type GeminiErrorCode } from './utils/gemini';
import {
  deleteSavedClip,
  listSavedClips,
  saveClipToLibrary
} from './utils/libraryDb';
import {
  canTrimVideoInBrowser,
  computeEffectiveTrimRange,
  extractAudioWavBlob,
  MAX_TRIM_DURATION_SEC,
  trimAndCompressVideo
} from './utils/mediaProcessor';
import { loadSettings, saveSettings } from './utils/storage';
import { inferVideoMimeType, isAudioFile } from './utils/video';

export default function App() {
  const [settings, setSettings] = useState<GeminiSettings>(() => loadSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isLowResCameraOpen, setIsLowResCameraOpen] = useState(false);
  const [isAudioRecorderOpen, setIsAudioRecorderOpen] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [fallbackAudioBlob, setFallbackAudioBlob] = useState<Blob | null>(null);
  const [fallbackAudioUrl, setFallbackAudioUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [loopRange, setLoopRange] = useState<LoopRange>({ start: null, end: null });
  const [playbackRate, setPlaybackRate] = useState<PlaybackSpeed>(1.0);
  const [isConvertingAudio, setIsConvertingAudio] = useState(false);

  const [isTrimming, setIsTrimming] = useState(false);
  const [trimProgress, setTrimProgress] = useState(0);
  const [trimError, setTrimError] = useState<string | null>(null);

  const [preferAudioOnly, setPreferAudioOnly] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode | null>(null);
  const [sentBytes, setSentBytes] = useState<number | null>(null);
  const [analysisError, setAnalysisError] = useState<{
    message: string;
    code?: GeminiErrorCode;
  } | null>(null);

  const [savedClips, setSavedClips] = useState<SavedClip[]>([]);
  const [activeSavedClipId, setActiveSavedClipId] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [audioWarning, setAudioWarning] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const trimAbortRef = useRef<AbortController | null>(null);
  const browserCanTrimVideo = useMemo(() => canTrimVideoInBrowser(), []);

  useEffect(() => {
    void listSavedClips()
      .then(setSavedClips)
      .catch(() => {
        // IndexedDB unavailable in restricted mode
      });
  }, []);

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

  useEffect(() => {
    if (!fallbackAudioBlob) {
      setFallbackAudioUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(fallbackAudioBlob);
    setFallbackAudioUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [fallbackAudioBlob]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      trimAbortRef.current?.abort();
    };
  }, []);

  const currentIsAudio = useMemo(
    () => (selectedFile ? isAudioFile(selectedFile) : false),
    [selectedFile]
  );

  const videoMeta: VideoMeta | null = useMemo(() => {
    if (!selectedFile || !videoUrl) return null;
    return {
      file: selectedFile,
      url: videoUrl,
      name: selectedFile.name || (currentIsAudio ? '녹음한 음성.wav' : '촬영한 영상.mp4'),
      sizeBytes: selectedFile.size,
      duration: videoDuration
    };
  }, [selectedFile, videoUrl, videoDuration, currentIsAudio]);

  const applySelectedFile = useCallback((file: File, notice: string | null = null) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    trimAbortRef.current?.abort();
    trimAbortRef.current = null;

    setSelectedFile(file);
    setFallbackAudioBlob(null);
    setVideoDuration(null);
    setLoopRange({ start: null, end: null });
    setPlaybackRate(1.0);
    setActiveSavedClipId(null);
    setIsTrimming(false);
    setTrimProgress(0);
    setTrimError(null);
    setIsAnalyzing(false);
    setAnalysisResult(null);
    setAnalysisMode(null);
    setSentBytes(null);
    setAnalysisError(null);
    setSaveFeedback(notice);
    setAudioWarning(null);
  }, []);

  const handleSelectFile = useCallback(
    async (file: File) => {
      // When "audioOnlyCapture" is ON and user picks a video file, extract only 22.05kHz WAV audio
      if (settings.audioOnlyCapture && !isAudioFile(file)) {
        setIsConvertingAudio(true);
        setAudioWarning(null);
        setSaveFeedback(null);
        try {
          const extracted = await extractAudioWavBlob(file, null, null, 22050);
          const baseName = file.name.replace(/\.[^/.]+$/, '') || 'cliphear-audio';
          const audioFile = new File([extracted.blob], `${baseName}.wav`, {
            type: 'audio/wav',
            lastModified: Date.now()
          });
          applySelectedFile(
            audioFile,
            '소리만 등록 모드가 켜져 있어 영상에서 음성(WAV)만 가볍게 추출해 등록했습니다.'
          );
          if (extracted.peakAmplitude <= 0.00015) {
            setAudioWarning('선택한 영상의 오디오 소리가 매우 작거나 무음입니다.');
          }
        } catch (err) {
          applySelectedFile(file);
          setAudioWarning(
            err instanceof Error
              ? `${err.message} 원본 파일로 불러왔습니다.`
              : '음성만 추출하지 못해 원본 파일로 불러왔습니다.'
          );
        } finally {
          setIsConvertingAudio(false);
        }
        return;
      }

      applySelectedFile(file);
    },
    [settings.audioOnlyCapture, applySelectedFile]
  );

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

  const handleToggleAudioOnlyCapture = useCallback(
    (next: boolean) => {
      const updated: GeminiSettings = { ...settings, audioOnlyCapture: next };
      saveSettings(updated);
      setSettings(updated);
    },
    [settings]
  );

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
      const response = await analyzeVideoClip({
        file: selectedFile,
        fallbackAudioBlob,
        apiKey: settings.apiKey,
        language: settings.language,
        model: settings.model,
        loopRange,
        preferAudioOnly,
        signal: controller.signal
      });
      setAnalysisResult(response.result);
      setAnalysisMode(response.mode);
      setSentBytes(response.sentBytes);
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
  }, [selectedFile, fallbackAudioBlob, settings, loopRange, preferAudioOnly, handleOpenSettings]);

  const handleTrimToLoop = useCallback(
    async ({
      keepOriginal,
      includePadding
    }: {
      keepOriginal: boolean;
      includePadding: boolean;
    }) => {
      if (!selectedFile || loopRange.start === null || loopRange.end === null) return;

      const rawDuration = loopRange.end - loopRange.start;
      if (rawDuration > MAX_TRIM_DURATION_SEC) {
        setTrimError(
          `선택된 구간(${rawDuration.toFixed(1)}초)이 허용 범위(${MAX_TRIM_DURATION_SEC}초 이하)를 초과했습니다. [15초로 맞추기]를 눌러 범위를 줄여 주세요.`
        );
        return;
      }

      const effective = computeEffectiveTrimRange(
        loopRange.start,
        loopRange.end,
        videoDuration,
        includePadding
      );

      trimAbortRef.current?.abort();
      const controller = new AbortController();
      trimAbortRef.current = controller;

      setIsTrimming(true);
      setTrimProgress(0);
      setTrimError(null);
      setAudioWarning(null);

      try {
        const trimmed = await trimAndCompressVideo({
          file: selectedFile,
          startSec: effective.startSec,
          endSec: effective.endSec,
          preset: '360p',
          onProgress: setTrimProgress,
          signal: controller.signal
        });

        if (keepOriginal) {
          const clipId =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `clip-${Date.now()}`;
          const baseName = selectedFile.name.replace(/\.[^/.]+$/, '').slice(0, 24) || 'clip';
          const clipTitle = `${baseName} (${effective.startSec.toFixed(1)}~${effective.endSec.toFixed(1)}s)`;

          const extractedClip: SavedClip = {
            id: clipId,
            title: clipTitle,
            fileName: trimmed.file.name,
            mimeType: inferVideoMimeType(trimmed.file),
            sizeBytes: trimmed.file.size + (trimmed.fallbackAudioBlob?.size ?? 0),
            duration: effective.durationSec,
            blob: trimmed.file,
            fallbackAudioBlob: trimmed.fallbackAudioBlob,
            loopRange: { start: null, end: null },
            playbackRate,
            analysisResult: null,
            createdAt: Date.now()
          };

          await saveClipToLibrary(extractedClip);
          const updated = await listSavedClips();
          setSavedClips(updated);
          setAudioWarning(trimmed.audioWarning);
          setSaveFeedback(
            `"${clipTitle}" 구간만 보관함에 추출 저장했습니다. 원본에서 다른 구간도 계속 정리할 수 있습니다.`
          );
        } else {
          setSelectedFile(trimmed.file);
          setFallbackAudioBlob(trimmed.fallbackAudioBlob);
          setVideoDuration(null);
          setLoopRange({ start: null, end: null });
          setActiveSavedClipId(null);
          setAnalysisResult(null);
          setAnalysisMode(null);
          setSentBytes(null);
          setAnalysisError(null);
          setAudioWarning(trimmed.audioWarning);
          setSaveFeedback(
            `선택 구간(${effective.startSec.toFixed(1)}~${effective.endSec.toFixed(1)}s)만 남기고 정리했습니다.`
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setTrimError(
          err instanceof Error
            ? err.message
            : '구간 정리에 실패했습니다. [AI 음절/뜻 분석] 시 A-B 오디오 추출을 이용해 보세요.'
        );
      } finally {
        if (trimAbortRef.current === controller) {
          trimAbortRef.current = null;
        }
        setIsTrimming(false);
      }
    },
    [selectedFile, loopRange, videoDuration, playbackRate]
  );

  const handleCancelTrim = useCallback(() => {
    trimAbortRef.current?.abort();
    trimAbortRef.current = null;
    setIsTrimming(false);
  }, []);

  const handleSaveToLibrary = useCallback(async () => {
    if (!selectedFile) return;

    const id =
      activeSavedClipId ??
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `clip-${Date.now()}`);

    const existing = activeSavedClipId
      ? savedClips.find((item) => item.id === activeSavedClipId)
      : undefined;

    const defaultTitle =
      analysisResult?.original && analysisResult.original !== '(인식된 원문 없음)'
        ? analysisResult.original.slice(0, 42)
        : selectedFile.name.replace(/\.[^/.]+$/, '');

    const cleanMime = inferVideoMimeType(selectedFile);
    const clip: SavedClip = {
      id,
      title: existing?.title && !analysisResult ? existing.title : defaultTitle,
      fileName: selectedFile.name || (currentIsAudio ? 'cliphear.wav' : 'cliphear.mp4'),
      mimeType: cleanMime,
      sizeBytes: selectedFile.size + (fallbackAudioBlob?.size ?? 0),
      duration: videoDuration,
      blob: selectedFile,
      fallbackAudioBlob,
      loopRange,
      playbackRate,
      analysisResult,
      createdAt: existing?.createdAt ?? Date.now()
    };

    try {
      await saveClipToLibrary(clip);
      const updated = await listSavedClips();
      setSavedClips(updated);
      setActiveSavedClipId(id);
      setSaveFeedback(
        existing
          ? '보관함 항목(구간·배속·분석 결과)이 업데이트되었습니다.'
          : '내 학습 보관함에 저장되었습니다. 언제든 다시 꺼내 반복할 수 있습니다.'
      );
    } catch (err) {
      setSaveFeedback(
        err instanceof Error ? err.message : '보관함에 저장하지 못했습니다.'
      );
    }
  }, [
    selectedFile,
    currentIsAudio,
    fallbackAudioBlob,
    activeSavedClipId,
    savedClips,
    analysisResult,
    videoDuration,
    loopRange,
    playbackRate
  ]);

  const handleLoadSavedClip = useCallback((clip: SavedClip) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    trimAbortRef.current?.abort();
    trimAbortRef.current = null;

    const cleanMime = (clip.mimeType || clip.blob.type || 'video/mp4').split(';')[0].trim();
    const file = new File([clip.blob], clip.fileName, {
      type: cleanMime,
      lastModified: clip.createdAt
    });

    setSelectedFile(file);
    setFallbackAudioBlob(clip.fallbackAudioBlob ?? null);
    setVideoDuration(clip.duration);
    setLoopRange(clip.loopRange);
    setPlaybackRate(clip.playbackRate);
    setActiveSavedClipId(clip.id);
    setAnalysisResult(clip.analysisResult);
    setAnalysisMode(null);
    setSentBytes(null);
    setAnalysisError(null);
    setTrimError(null);
    setAudioWarning(
      clip.fallbackAudioBlob
        ? '이 클립은 별도 추출된 WAV 오디오와 함께 동기화되어 재생됩니다.'
        : null
    );
    setSaveFeedback(`"${clip.title}" 클립을 불러왔습니다.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleDeleteSavedClip = useCallback(
    async (id: string) => {
      try {
        await deleteSavedClip(id);
        setSavedClips((prev) => prev.filter((item) => item.id !== id));
        if (activeSavedClipId === id) {
          setActiveSavedClipId(null);
        }
      } catch {
        // Ignore deletion errors
      }
    },
    [activeSavedClipId]
  );

  const handleDownloadCurrent = useCallback(() => {
    if (!selectedFile || !videoUrl) return;
    const link = document.createElement('a');
    link.href = videoUrl;
    link.download = selectedFile.name || (currentIsAudio ? 'cliphear.wav' : 'cliphear.mp4');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [selectedFile, videoUrl, currentIsAudio]);

  return (
    <div className="min-h-screen bg-surface-950 text-slate-100">
      <Header
        hasApiKey={Boolean(settings.apiKey.trim())}
        onOpenSettings={() => handleOpenSettings(null)}
        onOpenGuide={() => setIsGuideOpen(true)}
      />

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pb-12 pt-4">
        <VideoInputBar
          videoMeta={videoMeta}
          audioOnlyCapture={settings.audioOnlyCapture}
          isConvertingAudio={isConvertingAudio}
          onSelectFile={(file) => void handleSelectFile(file)}
          onOpenLowResCamera={() => setIsLowResCameraOpen(true)}
          onOpenAudioRecorder={() => setIsAudioRecorderOpen(true)}
          onToggleAudioOnlyCapture={handleToggleAudioOnlyCapture}
        />

        {saveFeedback && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
            {saveFeedback}
          </div>
        )}

        {audioWarning && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs leading-relaxed text-amber-200">
            {audioWarning}
          </div>
        )}

        {videoUrl && selectedFile && (
          <VideoPlayer
            videoUrl={videoUrl}
            isAudioOnly={currentIsAudio}
            fallbackAudioUrl={fallbackAudioUrl}
            fileName={selectedFile.name}
            loopRange={loopRange}
            playbackRate={playbackRate}
            isTrimming={isTrimming}
            trimProgress={trimProgress}
            trimError={trimError}
            canTrim={browserCanTrimVideo || currentIsAudio}
            isSavedToLibrary={Boolean(activeSavedClipId)}
            onLoopRangeChange={setLoopRange}
            onPlaybackRateChange={setPlaybackRate}
            onDurationDetected={setVideoDuration}
            onTrimToLoop={(opts) => void handleTrimToLoop(opts)}
            onCancelTrim={handleCancelTrim}
            onSaveToLibrary={() => void handleSaveToLibrary()}
            onDownloadCurrent={handleDownloadCurrent}
          />
        )}

        <AnalysisSection
          hasVideo={Boolean(selectedFile && videoUrl)}
          isAudioOnly={currentIsAudio}
          fileSizeBytes={selectedFile?.size ?? 0}
          loopRange={loopRange}
          preferAudioOnly={preferAudioOnly}
          isAnalyzing={isAnalyzing}
          result={analysisResult}
          analysisMode={analysisMode}
          sentBytes={sentBytes}
          error={analysisError}
          onTogglePreferAudioOnly={setPreferAudioOnly}
          onAnalyze={() => void handleAnalyze()}
          onCancel={handleCancelAnalysis}
          onOpenSettings={() => handleOpenSettings(null)}
        />

        <SavedClipsSection
          clips={savedClips}
          activeClipId={activeSavedClipId}
          onLoadClip={handleLoadSavedClip}
          onDeleteClip={(id) => void handleDeleteSavedClip(id)}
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

      <GuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />

      <CameraRecorderModal
        isOpen={isLowResCameraOpen}
        onRecorded={(file) => void handleSelectFile(file)}
        onSwitchToAudioOnly={() => {
          handleToggleAudioOnlyCapture(true);
          setIsAudioRecorderOpen(true);
        }}
        onClose={() => setIsLowResCameraOpen(false)}
      />

      <AudioRecorderModal
        isOpen={isAudioRecorderOpen}
        onRecorded={(file) => applySelectedFile(file, '소리(WAV) 녹음이 완료되어 바로 등록되었습니다.')}
        onClose={() => setIsAudioRecorderOpen(false)}
      />
    </div>
  );
}
