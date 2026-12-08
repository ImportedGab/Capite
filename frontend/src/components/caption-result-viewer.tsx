"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Trash2,
  Loader2,
  Sparkles,
  FileText,
  Palette,
  Check,
  RefreshCw,
  Video,
  ChevronDown,
  Languages,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "~/components/ui/dropdown-menu";
import {
  deleteCaptionJob,
  getCaptionJobTranscript,
  rerenderCaptionJob,
  retranscribeCaptionJob,
  getCaptionJobStatus,
} from "~/actions/captions";
import { CAPTION_STYLE_CONFIGS } from "~/lib/caption-styles";
import { clientEnv } from "~/lib/env";
import { formatDuration, formatBytes } from "~/lib/utils";
import type {
  CaptionJob,
  CaptionStyle,
  CaptionModeOption,
  AutoEmojiOption,
  AnimationType,
  FontWeightOption,
  FontStyleOption,
  TextCasingOption,
  TranscriptionLanguageOption,
  WhisperModelTier,
  TranscriptData,
} from "~/types/caption";
import { TRANSCRIPTION_LANGUAGES, WHISPER_MODEL_TIERS } from "~/types/caption";
import { CapinnedMark } from "./header";
import { TranscriptEditor } from "./studio/transcript-editor";
import { StyleMotionEditor } from "./studio/style-motion-editor";
import { VideoOverlayPlayer } from "./studio/video-overlay-player";
import { SavedPresetsBar } from "~/components/saved-presets-bar";
import type { SavedPresetSettings } from "~/lib/saved-presets";
import {
  transcriptToSrt,
  transcriptToVtt,
  transcriptToTxt,
  downloadBlob,
} from "~/lib/subtitle-export";

interface CaptionResultViewerProps {
  job: CaptionJob;
}

export function CaptionResultViewer({ job }: CaptionResultViewerProps) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState<"transcript" | "style">("transcript");

  const [transcript, setTranscript] = useState<TranscriptData | null>(null);
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [selectedStyle, setSelectedStyle] = useState<CaptionStyle>(job.captionStyle);
  const [animationType, setAnimationType] = useState<AnimationType>(
    CAPTION_STYLE_CONFIGS[job.captionStyle]?.animationType || "pop",
  );
  const [customFont, setCustomFont] = useState<string | null>(job.customFont || null);
  const [fontSize, setFontSize] = useState<number>(job.fontSize || 100);
  const [captionMode, setCaptionMode] = useState<CaptionModeOption>(
    job.captionMode || "phrase",
  );
  const [autoEmojis, setAutoEmojis] = useState<AutoEmojiOption>(
    job.autoEmojis || "off",
  );
  const [multiColor, setMultiColor] = useState<boolean>(Boolean(job.multiColor));
  const [fontWeight, setFontWeight] = useState<FontWeightOption>(
    (job.fontWeight as FontWeightOption) || "default",
  );
  const [fontStyle, setFontStyle] = useState<FontStyleOption>(
    (job.fontStyle as FontStyleOption) || "default",
  );
  const [textCasing, setTextCasing] = useState<TextCasingOption>(
    (job.textCasing as TextCasingOption) || "default",
  );
  const [primaryColor, setPrimaryColor] = useState<string | null>(job.primaryColor || null);
  const [highlightColor, setHighlightColor] = useState<string | null>(job.highlightColor || null);
  const [outlineColor, setOutlineColor] = useState<string | null>(job.outlineColor || null);
  const [outlineSize, setOutlineSize] = useState<number | null>(job.outlineSize ?? null);
  const [backgroundColor, setBackgroundColor] = useState<string | null>(job.backgroundColor || null);
  const [captionPosition, setCaptionPosition] = useState<number>(job.captionPosition || 10);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(job.durationSeconds || 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [autoScroll, setAutoScroll] = useState(true);
  const [videoVersion, setVideoVersion] = useState<number>(0);

  const [isRerendering, setIsRerendering] = useState(false);
  const [rerenderSuccess, setRerenderSuccess] = useState(false);
  const [rerenderError, setRerenderError] = useState<string | null>(null);

  const [showRetranscribe, setShowRetranscribe] = useState(false);
  const [isRetranscribing, setIsRetranscribing] = useState(false);
  const [retranscribeLang, setRetranscribeLang] =
    useState<TranscriptionLanguageOption>(
      (job.transcriptionLanguage as TranscriptionLanguageOption) || "taglish",
    );
  const [retranscribeModel, setRetranscribeModel] = useState<WhisperModelTier>(
    job.whisperModel === "large-v3"
      ? "accurate"
      : job.whisperModel === "base"
        ? "fast"
        : "turbo",
  );
  const [retranscribeHotwords, setRetranscribeHotwords] = useState<string>(
    job.hotwords || "",
  );
  const [detectedLanguage, setDetectedLanguage] = useState<string>(
    job.language || "en",
  );
  const [isLivePreview, setIsLivePreview] = useState(false);

  const backendBaseUrl = clientEnv.NEXT_PUBLIC_BACKEND_URL;
  const currentStyleConfig = CAPTION_STYLE_CONFIGS[selectedStyle] || CAPTION_STYLE_CONFIGS.hormozi;
  const downloadFileName = `captioned-${job.originalFileName || "video.mp4"}`;

  const videoUrl = job.backendJobId
    ? `${backendBaseUrl}/api/video/${job.backendJobId}?type=${isLivePreview ? "original" : "captioned"}&v=${videoVersion}`
    : "";
  const downloadUrl = job.backendJobId
    ? `${backendBaseUrl}/api/download/${job.backendJobId}`
    : null;

  useEffect(() => {
    let isMounted = true;
    async function loadTranscript() {
      setIsLoadingTranscript(true);
      const data = await getCaptionJobTranscript(job.id);
      if (isMounted) {
        setTranscript(
          data && data.segments
            ? data
            : { language: job.language || "en", segments: [] },
        );
        setIsLoadingTranscript(false);
      }
    }
    void loadTranscript();
    return () => {
      isMounted = false;
    };
  }, [job.id, job.language]);

  const activeSegmentIndex = transcript?.segments
    ? transcript.segments.findIndex(
        (seg) => currentTime >= seg.start && currentTime <= seg.end,
      )
    : -1;

  const handleTogglePlay = useCallback(() => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      void videoRef.current.play();
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          (e.target as HTMLElement).isContentEditable
        )
      ) {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleTogglePlay]);

  const handleSeek = (time: number) => {
    setCurrentTime(time);
    if (videoRef.current) videoRef.current.currentTime = time;
  };

  const handleSelectStyle = (newStyle: CaptionStyle) => {
    setSelectedStyle(newStyle);
    const newConfig = CAPTION_STYLE_CONFIGS[newStyle];
    if (newConfig) {
      setAnimationType(newConfig.animationType);
      setPrimaryColor(null);
      setHighlightColor(null);
      setOutlineColor(null);
      setOutlineSize(null);
      setBackgroundColor(null);
    }
    setHasUnsavedChanges(true);
  };

  const handleResetDefaults = () => {
    const origConfig = CAPTION_STYLE_CONFIGS[selectedStyle];
    if (origConfig) {
      setAnimationType(origConfig.animationType);
      setCustomFont(null);
      setFontSize(100);
      setCaptionMode("phrase");
      setAutoEmojis("off");
      setMultiColor(false);
      setFontWeight("default");
      setFontStyle("default");
      setTextCasing("default");
      setPrimaryColor(null);
      setHighlightColor(null);
      setOutlineColor(null);
      setOutlineSize(null);
      setBackgroundColor(null);
      setCaptionPosition(job.captionPosition || 10);
      setHasUnsavedChanges(true);
    }
  };

  const handleRerender = async (): Promise<boolean> => {
    if (!transcript) return false;
    setIsRerendering(true);
    setRerenderError(null);
    setRerenderSuccess(false);

    try {
      const res = await rerenderCaptionJob(job.id, {
        transcript,
        captionStyle: selectedStyle,
        captionPosition,
        customFont,
        fontSize,
        captionMode,
        autoEmojis,
        multiColor,
        fontWeight,
        fontStyle,
        textCasing,
        primaryColor,
        highlightColor,
        outlineColor,
        outlineSize,
        backgroundColor,
      });

      if (!res.success) {
        setRerenderError(res.error || "Re-render failed");
        setIsRerendering(false);
        return false;
      }

      return await new Promise<boolean>((resolve) => {
        let attempts = 0;
        const interval = setInterval(async () => {
          attempts++;
          const status = await getCaptionJobStatus(job.id, true);
          if (status && status.status === "completed") {
            clearInterval(interval);
            setIsRerendering(false);
            setHasUnsavedChanges(false);
            setRerenderSuccess(true);
            setIsLivePreview(false);
            setVideoVersion(Date.now());
            setTimeout(() => setRerenderSuccess(false), 4000);
            resolve(true);
          } else if (status && status.status === "failed") {
            clearInterval(interval);
            setIsRerendering(false);
            setRerenderError(status.errorMessage || "Re-render failed");
            resolve(false);
          } else if (attempts >= 120) {
            clearInterval(interval);
            setIsRerendering(false);
            setRerenderError("Re-render timed out.");
            resolve(false);
          }
        }, 1000);
      });
    } catch (err) {
      setIsRerendering(false);
      setRerenderError(err instanceof Error ? err.message : "Re-render failed");
      return false;
    }
  };

  const handleRetranscribe = async (): Promise<boolean> => {
    setIsRetranscribing(true);
    setRerenderError(null);
    setRerenderSuccess(false);

    try {
      const res = await retranscribeCaptionJob(job.id, {
        transcriptionLanguage: retranscribeLang,
        whisperModel: retranscribeModel,
        hotwords: retranscribeHotwords.trim() || null,
      });

      if (!res.success) {
        setRerenderError(res.error || "Re-transcription failed");
        setIsRetranscribing(false);
        return false;
      }

      return await new Promise<boolean>((resolve) => {
        let attempts = 0;
        const interval = setInterval(async () => {
          attempts++;
          const status = await getCaptionJobStatus(job.id, true);
          if (status && status.status === "completed") {
            clearInterval(interval);
            const freshTranscript = await getCaptionJobTranscript(job.id);
            if (freshTranscript && freshTranscript.segments) {
              setTranscript(freshTranscript);
            }
            if (status.language) setDetectedLanguage(status.language);
            setIsRetranscribing(false);
            setShowRetranscribe(false);
            setHasUnsavedChanges(false);
            setRerenderSuccess(true);
            setIsLivePreview(false);
            setVideoVersion(Date.now());
            setTimeout(() => setRerenderSuccess(false), 4000);
            resolve(true);
          } else if (status && status.status === "failed") {
            clearInterval(interval);
            setIsRetranscribing(false);
            setRerenderError(status.errorMessage || "Re-transcription failed");
            resolve(false);
          } else if (attempts >= 240) {
            clearInterval(interval);
            setIsRetranscribing(false);
            setRerenderError("Re-transcription timed out.");
            resolve(false);
          }
        }, 1000);
      });
    } catch (err) {
      setIsRetranscribing(false);
      setRerenderError(err instanceof Error ? err.message : "Re-transcription failed");
      return false;
    }
  };

  const handleDownloadVideo = async (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!job.backendJobId) return;

    if (hasUnsavedChanges) {
      const success = await handleRerender();
      if (!success) return;
    }

    const a = document.createElement("a");
    a.href = `${backendBaseUrl}/api/download/${job.backendJobId}?v=${Date.now()}`;
    a.download = downloadFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleExportSubtitle = (format: "srt" | "vtt" | "txt") => {
    if (!transcript) return;
    const baseName = job.originalFileName?.replace(/\.[^/.]+$/, "") || "subtitles";
    if (format === "srt") downloadBlob(transcriptToSrt(transcript), `${baseName}.srt`, "text/plain");
    else if (format === "vtt") downloadBlob(transcriptToVtt(transcript), `${baseName}.vtt`, "text/vtt");
    else downloadBlob(transcriptToTxt(transcript), `${baseName}.txt`, "text/plain");
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteCaptionJob(job.id);
      router.push("/history");
    } catch {
      setIsDeleting(false);
    }
  };

  if (job.status === "processing" || job.status === "uploading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-canvas p-6">
        <div className="flex h-[52px] w-[104px] items-center justify-center">
          <div className="watermelon-loader scale-125" role="status" aria-label="Processing video" />
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-ink">Processing video…</p>
          <p className="mt-1 text-xs text-ink-subtle">Transcribing &amp; burning your captions locally</p>
        </div>
        <Link href="/" className="text-xs text-brand hover:underline">
          Back to Studio
        </Link>
      </div>
    );
  }

  if (job.status === "failed") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas p-6">
        <div className="surface-card max-w-md p-6 text-center">
          <p className="text-sm font-semibold text-brick-400">Processing failed</p>
          <p className="mt-1.5 text-xs text-ink-subtle">
            {job.errorMessage ?? "An unknown error occurred."}
          </p>
        </div>
        <Link href="/history" className="text-xs text-brand hover:underline">
          Back to History
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      {/* Slim Studio Top Bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/history"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface text-ink-subtle transition-colors hover:border-line-strong hover:text-ink"
              title="Back to History"
              aria-label="Back to History"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link href="/" className="hidden sm:inline-flex" aria-label="Capinned Studio">
              <CapinnedMark className="h-7 w-7" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold text-ink" title={job.originalFileName}>
                  {job.originalFileName}
                </h1>
                {hasUnsavedChanges && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-lemon-400/15 px-2 py-0.5 text-[10px] font-medium text-lemon-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-lemon-400" />
                    Unsaved
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRerender()}
              disabled={isRerendering || isRetranscribing}
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                hasUnsavedChanges
                  ? "bg-brand text-brand-ink hover:bg-brand-hover"
                  : "border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"
              }`}
            >
              {isRerendering ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {isRerendering ? "Burning…" : "Re-render"}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => void handleDownloadVideo(e)}
              disabled={isRerendering || isRetranscribing}
              className="btn-accent flex cursor-pointer items-center gap-1.5 px-3.5 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{hasUnsavedChanges ? "Save & Download" : "Download"}</span>
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger className="flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink">
                Export
                <ChevronDown className="h-3 w-3 opacity-70" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 p-1">
                <DropdownMenuItem
                  onClick={(e) => void handleDownloadVideo(e)}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs"
                >
                  <Video className="h-3.5 w-3.5 text-brand" />
                  <span>Video (.mp4)</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => handleExportSubtitle("srt")}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 text-ink-subtle" />
                  <span>SubRip (.srt)</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => handleExportSubtitle("vtt")}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 text-ink-subtle" />
                  <span>WebVTT (.vtt)</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => handleExportSubtitle("txt")}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 text-ink-subtle" />
                  <span>Plain Text (.txt)</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    window.open(
                      `${backendBaseUrl}/api/export/${job.backendJobId}?format=ass&v=${videoVersion}`,
                      "_blank",
                    );
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5 text-highlight" />
                  <span>SubStation Alpha (.ass)</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <AlertDialog>
              <AlertDialogTrigger
                disabled={isDeleting}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-ink-subtle transition-colors hover:bg-brick-500/15 hover:text-brick-400"
                title="Delete project"
                aria-label="Delete project"
              >
                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this video project?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently removes the video, transcript, and rendered output.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => void handleDelete()}
                    className="bg-brick-500 text-white hover:bg-brick-600"
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {rerenderSuccess && (
          <div className="flex items-center justify-center gap-2 border-t border-moss-500/20 bg-moss-500/10 px-4 py-1.5 text-xs font-medium text-moss-400">
            <Check className="h-3.5 w-3.5" />
            <span>Video updated successfully.</span>
          </div>
        )}
        {rerenderError && (
          <div className="border-t border-brick-500/25 bg-brick-500/10 px-4 py-1.5 text-center text-xs text-brick-300">
            {rerenderError}
          </div>
        )}
      </header>

      {/* Main Studio Split */}
      <main className="mx-auto max-w-7xl p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Left: Video Player (7 cols) */}
          <div className="space-y-2.5 lg:col-span-7">
            <VideoOverlayPlayer
              videoUrl={videoUrl}
              downloadUrl={downloadUrl}
              downloadFileName={downloadFileName}
              onDownload={() => void handleDownloadVideo()}
              isRerendering={isRerendering}
              isLivePreview={isLivePreview}
              onToggleLivePreview={(enabled) => setIsLivePreview(enabled)}
              transcript={transcript}
              currentTime={currentTime}
              duration={videoDuration}
              isPlaying={isPlaying}
              onTimeUpdate={(t) => setCurrentTime(t)}
              onDurationChange={(d) => setVideoDuration(d)}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              playbackSpeed={playbackSpeed}
              onChangeSpeed={(s) => setPlaybackSpeed(s)}
              styleConfig={currentStyleConfig}
              animationType={animationType}
              customFont={customFont}
              fontSize={fontSize}
              captionMode={captionMode}
              autoEmojis={autoEmojis}
              multiColor={multiColor}
              fontWeight={fontWeight}
              primaryColor={primaryColor}
              highlightColor={highlightColor}
              outlineColor={outlineColor}
              outlineSize={outlineSize}
              backgroundColor={backgroundColor}
              captionPosition={captionPosition}
              textCasing={textCasing}
              videoRef={videoRef}
            />

            {/* Minimal 1-line metadata bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-faint">
              <div className="flex items-center gap-2">
                <span className="numeric">{formatDuration(job.durationSeconds || 0)}</span>
                <span>·</span>
                <span className="uppercase">{detectedLanguage}</span>
                <span>·</span>
                <span>{formatBytes(job.fileSize)}</span>
                <span>·</span>
                <span>{currentStyleConfig?.name || job.captionStyle}</span>
              </div>
              <span className="font-mono text-[10px]">Space to play / pause</span>
            </div>
          </div>

          {/* Right: Transcript & Style Inspector (5 cols) */}
          <div className="surface-card overflow-hidden lg:col-span-5">
            <div className="flex border-b border-line bg-surface-2/60 p-1">
              <button
                type="button"
                onClick={() => setActiveTab("transcript")}
                className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  activeTab === "transcript"
                    ? "bg-surface-3 text-ink"
                    : "text-ink-subtle hover:text-ink"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Transcript
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("style")}
                className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  activeTab === "style"
                    ? "bg-surface-3 text-ink"
                    : "text-ink-subtle hover:text-ink"
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                Style
              </button>
            </div>

            {activeTab === "transcript" &&
              (isLoadingTranscript ? (
                <div className="flex h-72 flex-col items-center justify-center gap-2.5 p-6">
                  <Loader2 className="h-5 w-5 animate-spin text-brand" />
                  <p className="text-xs text-ink-subtle">Loading transcript…</p>
                </div>
              ) : transcript ? (
                <div>
                  {/* Compact Re-transcribe Bar */}
                  <div className="border-b border-line bg-surface-2/40 px-3.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] text-ink-subtle">
                        <Languages className="h-3.5 w-3.5 text-brand" />
                        Language:{" "}
                        <strong className="uppercase text-ink">{detectedLanguage}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowRetranscribe((v) => !v)}
                        disabled={isRetranscribing || isRerendering}
                        className="cursor-pointer rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink disabled:opacity-40"
                      >
                        {showRetranscribe ? "Close" : "Re-transcribe"}
                      </button>
                    </div>

                    {showRetranscribe && (
                      <div className="mt-2.5 space-y-2 rounded-xl border border-line bg-surface p-3">
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            aria-label="Language mode"
                            value={retranscribeLang}
                            onChange={(e) =>
                              setRetranscribeLang(
                                e.target.value as TranscriptionLanguageOption,
                              )
                            }
                            disabled={isRetranscribing}
                            className="rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink outline-none focus:border-brand"
                          >
                            {TRANSCRIPTION_LANGUAGES.map((lang) => (
                              <option key={lang.id} value={lang.id}>
                                {lang.label}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Accuracy model"
                            value={retranscribeModel}
                            onChange={(e) =>
                              setRetranscribeModel(e.target.value as WhisperModelTier)
                            }
                            disabled={isRetranscribing}
                            className="rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink outline-none focus:border-brand"
                          >
                            {WHISPER_MODEL_TIERS.map((tier) => (
                              <option key={tier.id} value={tier.id}>
                                {tier.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          type="text"
                          value={retranscribeHotwords}
                          onChange={(e) => setRetranscribeHotwords(e.target.value)}
                          disabled={isRetranscribing}
                          maxLength={300}
                          placeholder="Boost words (e.g. Sige, lodi, budol, names…)"
                          className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-faint outline-none focus:border-brand"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleRetranscribe()}
                            disabled={isRetranscribing || isRerendering}
                            className="btn-brand flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs"
                          >
                            {isRetranscribing ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            {isRetranscribing ? "Transcribing…" : "Re-transcribe & Burn"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <TranscriptEditor
                    transcript={transcript}
                    currentTime={currentTime}
                    activeSegmentIndex={activeSegmentIndex}
                    onSeek={handleSeek}
                    onChangeTranscript={(newTranscript) => {
                      setTranscript(newTranscript);
                      setHasUnsavedChanges(true);
                    }}
                    autoScroll={autoScroll}
                    onToggleAutoScroll={() => setAutoScroll(!autoScroll)}
                  />
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-ink-faint">
                  Transcript unavailable.
                </div>
              ))}

            {activeTab === "style" && (
              <div>
                <div className="border-b border-line p-3">
                  <SavedPresetsBar
                    currentSettings={{
                      captionStyle: selectedStyle,
                      captionPosition,
                      customFont,
                      fontSize,
                      captionMode,
                      autoEmojis,
                      multiColor,
                      fontWeight,
                      fontStyle,
                      textCasing,
                      primaryColor,
                      highlightColor,
                      outlineColor,
                      outlineSize,
                      backgroundColor,
                    }}
                    onApplyPreset={(s: SavedPresetSettings) => {
                      setSelectedStyle(s.captionStyle);
                      const cfg = CAPTION_STYLE_CONFIGS[s.captionStyle];
                      if (cfg) setAnimationType(cfg.animationType);
                      setCaptionPosition(s.captionPosition);
                      setCustomFont(s.customFont);
                      setFontSize(s.fontSize);
                      setCaptionMode(s.captionMode);
                      setAutoEmojis(s.autoEmojis);
                      setMultiColor(s.multiColor);
                      setFontWeight(s.fontWeight);
                      setFontStyle(s.fontStyle);
                      setTextCasing(s.textCasing);
                      setPrimaryColor(s.primaryColor);
                      setHighlightColor(s.highlightColor);
                      setOutlineColor(s.outlineColor);
                      setOutlineSize(s.outlineSize);
                      setBackgroundColor(s.backgroundColor);
                      setHasUnsavedChanges(true);
                    }}
                  />
                </div>
                <StyleMotionEditor
                  selectedStyle={selectedStyle}
                  onSelectStyle={handleSelectStyle}
                  animationType={animationType}
                  onChangeAnimationType={(anim) => {
                    setAnimationType(anim);
                    setHasUnsavedChanges(true);
                  }}
                  customFont={customFont}
                  onChangeFont={(f) => {
                    setCustomFont(f);
                    setHasUnsavedChanges(true);
                  }}
                  fontSize={fontSize}
                  onChangeFontSize={(s) => {
                    setFontSize(s);
                    setHasUnsavedChanges(true);
                  }}
                  captionMode={captionMode}
                  onChangeCaptionMode={(m) => {
                    setCaptionMode(m);
                    setHasUnsavedChanges(true);
                  }}
                  autoEmojis={autoEmojis}
                  onChangeAutoEmojis={(m) => {
                    setAutoEmojis(m);
                    setHasUnsavedChanges(true);
                  }}
                  multiColor={multiColor}
                  onChangeMultiColor={(enabled) => {
                    setMultiColor(enabled);
                    setHasUnsavedChanges(true);
                  }}
                  fontWeight={fontWeight}
                  onChangeFontWeight={(w) => {
                    setFontWeight(w);
                    setHasUnsavedChanges(true);
                  }}
                  fontStyle={fontStyle}
                  onChangeFontStyle={(s) => {
                    setFontStyle(s);
                    setHasUnsavedChanges(true);
                  }}
                  textCasing={textCasing}
                  onChangeTextCasing={(c) => {
                    setTextCasing(c);
                    setHasUnsavedChanges(true);
                  }}
                  primaryColor={primaryColor}
                  onChangePrimaryColor={(c) => {
                    setPrimaryColor(c);
                    setHasUnsavedChanges(true);
                  }}
                  highlightColor={highlightColor}
                  onChangeHighlightColor={(c) => {
                    setHighlightColor(c);
                    setHasUnsavedChanges(true);
                  }}
                  outlineColor={outlineColor}
                  onChangeOutlineColor={(c) => {
                    setOutlineColor(c);
                    setHasUnsavedChanges(true);
                  }}
                  outlineSize={outlineSize}
                  onChangeOutlineSize={(s) => {
                    setOutlineSize(s);
                    setHasUnsavedChanges(true);
                  }}
                  backgroundColor={backgroundColor}
                  onChangeBackgroundColor={(c) => {
                    setBackgroundColor(c);
                    setHasUnsavedChanges(true);
                  }}
                  captionPosition={captionPosition}
                  onChangeCaptionPosition={(pos) => {
                    setCaptionPosition(pos);
                    setHasUnsavedChanges(true);
                  }}
                  onResetDefaults={handleResetDefaults}
                />
              </div>
            )}
          </div>
        </div>
      </main>

      {(isRerendering || isRetranscribing) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="surface-card flex w-full max-w-xs flex-col items-center gap-4 px-6 py-7 text-center shadow-xl">
            <div className="flex h-[48px] w-[96px] items-center justify-center">
              <div
                className="watermelon-loader scale-110"
                role="status"
                aria-label={isRetranscribing ? "Re-transcribing audio" : "Burning captions"}
              />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-ink">
                {isRetranscribing ? "Re-transcribing Audio" : "Burning Captions"}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-subtle">
                {isRetranscribing
                  ? "Running Whisper on GPU and re-burning subtitles…"
                  : "Encoding your updated captions into MP4…"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
