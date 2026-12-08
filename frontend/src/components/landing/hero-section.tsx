"use client";

import { useState } from "react";
import { ArrowRight, Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { VideoDropzone } from "~/components/video-dropzone";
import { CaptionStylePicker } from "~/components/caption-style-picker";
import { CaptionPreview } from "~/components/caption-preview";
import { SavedPresetsBar } from "~/components/saved-presets-bar";
import type { SavedPresetSettings } from "~/lib/saved-presets";
import { ProcessingView } from "~/components/processing-view";
import { submitCaptionJob } from "~/actions/captions";
import {
  CAPTION_STYLE_CONFIGS,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_CAPTION_POSITION,
} from "~/lib/caption-styles";
import {
  type CaptionStyle,
  type CaptionModeOption,
  type AutoEmojiOption,
  type FontWeightOption,
  type WeightTransitionOption,
  type FontStyleOption,
  type TextCasingOption,
  type TranscriptionLanguageOption,
  type WhisperModelTier,
  TRANSCRIPTION_LANGUAGES,
  WHISPER_MODEL_TIERS,
} from "~/types/caption";

type ViewState = "idle" | "uploading" | "processing" | "complete";

export function HeroSection() {
  const router = useRouter();

  const [viewState, setViewState] = useState<ViewState>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [fileDuration, setFileDuration] = useState<number>(0);
  const [selectedStyle, setSelectedStyle] =
    useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);
  const [customFont, setCustomFont] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState<number>(100);
  const [captionMode, setCaptionMode] = useState<CaptionModeOption>("phrase");
  const [autoEmojis, setAutoEmojis] = useState<AutoEmojiOption>("off");
  const [multiColor, setMultiColor] = useState<boolean>(false);
  const [fontWeight, setFontWeight] = useState<FontWeightOption>("default");
  const [weightTransition, setWeightTransition] =
    useState<WeightTransitionOption>("none");
  const [fontStyle, setFontStyle] = useState<FontStyleOption>("default");
  const [textCasing, setTextCasing] = useState<TextCasingOption>("default");
  const [primaryColor, setPrimaryColor] = useState<string | null>(null);
  const [highlightColor, setHighlightColor] = useState<string | null>(null);
  const [outlineColor, setOutlineColor] = useState<string | null>(null);
  const [outlineSize, setOutlineSize] = useState<number | null>(null);
  const [backgroundColor, setBackgroundColor] = useState<string | null>(null);
  const [captionPosition, setCaptionPosition] = useState(
    DEFAULT_CAPTION_POSITION,
  );
  const [transcriptionLanguage, setTranscriptionLanguage] =
    useState<TranscriptionLanguageOption>("auto");
  const [whisperModel, setWhisperModel] = useState<WhisperModelTier>("turbo");
  const [hotwords, setHotwords] = useState<string>("");
  const [showHotwords, setShowHotwords] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleStyleChange = (newStyle: CaptionStyle) => {
    setSelectedStyle(newStyle);
    setCustomFont(null);
    setFontSize(100);
    setCaptionMode("phrase");
    setAutoEmojis("off");
    setMultiColor(false);
    setFontWeight("default");
    setWeightTransition("none");
    setFontStyle("default");
    setTextCasing("default");
    setPrimaryColor(null);
    setHighlightColor(null);
    setOutlineColor(null);
    setOutlineSize(null);
    setBackgroundColor(null);
  };

  const handleFileSelect = (selectedFile: File, duration: number) => {
    setFile(selectedFile);
    setFileDuration(duration);
    setError(null);
  };

  const handleFileClear = () => {
    setFile(null);
    setFileDuration(0);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!file) return;

    setViewState("uploading");
    setUploadProgress(0);
    setError(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("captionStyle", selectedStyle);
    formData.append("captionPosition", String(captionPosition));
    formData.append("durationSeconds", String(fileDuration));
    if (customFont) formData.append("customFont", customFont);
    if (fontSize !== 100) formData.append("fontSize", String(fontSize));
    if (captionMode !== "phrase") formData.append("captionMode", captionMode);
    if (autoEmojis !== "off") formData.append("autoEmojis", autoEmojis);
    if (multiColor) formData.append("multiColor", "true");
    if (fontWeight !== "default") formData.append("fontWeight", fontWeight);
    if (weightTransition !== "none") formData.append("weightTransition", weightTransition);
    if (fontStyle !== "default") formData.append("fontStyle", fontStyle);
    if (textCasing !== "default") formData.append("textCasing", textCasing);
    if (primaryColor) formData.append("primaryColor", primaryColor);
    if (highlightColor) formData.append("highlightColor", highlightColor);
    if (outlineColor) formData.append("outlineColor", outlineColor);
    if (outlineSize !== null) formData.append("outlineSize", String(outlineSize));
    if (backgroundColor) formData.append("backgroundColor", backgroundColor);
    if (transcriptionLanguage !== "auto") {
      formData.append("transcriptionLanguage", transcriptionLanguage);
    }
    formData.append("whisperModel", whisperModel);
    if (hotwords.trim()) formData.append("hotwords", hotwords.trim());

    const progressInterval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev === null || prev >= 90) return prev;
        return prev + 10;
      });
    }, 300);

    const result = await submitCaptionJob(formData);
    clearInterval(progressInterval);

    if ("error" in result) {
      setError(result.error);
      setViewState("idle");
      setUploadProgress(null);
      return;
    }

    setUploadProgress(100);
    setJobId(result.jobId);
    setViewState("processing");
    setUploadProgress(null);
  };

  const handleProcessingComplete = (completedJobId: string) => {
    setViewState("complete");
    router.push(`/captions/${completedJobId}`);
  };

  const handleProcessingError = (errorMessage: string) => {
    setError(errorMessage);
    setViewState("idle");
    setFile(null);
    setFileDuration(0);
    setUploadProgress(null);
    setJobId(null);
  };

  const isUploading = viewState === "uploading";
  const isProcessing = viewState === "processing";
  const styleConfig = CAPTION_STYLE_CONFIGS[selectedStyle];

  if (isProcessing && jobId) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="surface-card p-6">
          <ProcessingView
            jobId={jobId}
            onComplete={handleProcessingComplete}
            onError={handleProcessingError}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {error && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-brick-500/30 bg-brick-500/10 px-4 py-2.5 text-xs text-brick-300">
          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brick-500 text-[10px] font-bold text-white">
            !
          </span>
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* Left: Video, Speech & Style Controls */}
        <div className="min-w-0 space-y-4">
          {/* Card 1: Source Video & Speech Recognition */}
          <div className="surface-card space-y-3 p-4">
            <VideoDropzone
              file={file}
              onFileSelect={handleFileSelect}
              onFileClear={handleFileClear}
              uploadProgress={uploadProgress}
              disabled={isUploading}
            />

            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-subtle">
                <Languages className="h-3.5 w-3.5 text-brand" />
                <span>Speech</span>
              </div>

              <select
                aria-label="Spoken language"
                value={transcriptionLanguage}
                onChange={(e) =>
                  setTranscriptionLanguage(
                    e.target.value as TranscriptionLanguageOption,
                  )
                }
                disabled={isUploading}
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs text-ink outline-none focus:border-brand"
              >
                {TRANSCRIPTION_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() =>
                  setTranscriptionLanguage(
                    transcriptionLanguage === "taglish" ? "auto" : "taglish",
                  )
                }
                disabled={isUploading}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  transcriptionLanguage === "taglish"
                    ? "border-brand bg-brand-wash text-brand"
                    : "border-line bg-surface-2 text-ink-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                {transcriptionLanguage === "taglish" ? "✓ Taglish" : "Taglish"}
              </button>

              <select
                aria-label="Whisper accuracy model"
                value={whisperModel}
                onChange={(e) =>
                  setWhisperModel(e.target.value as WhisperModelTier)
                }
                disabled={isUploading}
                className="rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs text-ink outline-none focus:border-brand"
              >
                {WHISPER_MODEL_TIERS.map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowHotwords((v) => !v)}
                className="ml-auto cursor-pointer text-[11px] font-medium text-ink-subtle transition-colors hover:text-ink"
              >
                {showHotwords ? "Hide boost words" : "+ Boost words"}
              </button>
            </div>

            {showHotwords && (
              <input
                type="text"
                value={hotwords}
                onChange={(e) => setHotwords(e.target.value)}
                disabled={isUploading}
                maxLength={300}
                placeholder="Boost words, slang or names (e.g. Sige, lodi, budol, brand names...)"
                className="w-full rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink placeholder:text-ink-faint outline-none focus:border-brand"
              />
            )}
          </div>

          {/* Card 2: Saved Presets */}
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
              weightTransition,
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
              setCaptionPosition(s.captionPosition);
              setCustomFont(s.customFont);
              setFontSize(s.fontSize);
              setCaptionMode(s.captionMode);
              setAutoEmojis(s.autoEmojis);
              setMultiColor(s.multiColor);
              setFontWeight(s.fontWeight);
              setWeightTransition(s.weightTransition ?? "none");
              setFontStyle(s.fontStyle);
              setTextCasing(s.textCasing);
              setPrimaryColor(s.primaryColor);
              setHighlightColor(s.highlightColor);
              setOutlineColor(s.outlineColor);
              setOutlineSize(s.outlineSize);
              setBackgroundColor(s.backgroundColor);
            }}
          />

          {/* Card 3: Style & Typography */}
          <div className="surface-card p-4">
            <CaptionStylePicker
              selectedStyle={selectedStyle}
              onStyleChange={handleStyleChange}
              customFont={customFont}
              onFontChange={setCustomFont}
              fontSize={fontSize}
              onFontSizeChange={setFontSize}
              captionMode={captionMode}
              onCaptionModeChange={setCaptionMode}
              autoEmojis={autoEmojis}
              onAutoEmojisChange={setAutoEmojis}
              multiColor={multiColor}
              onMultiColorChange={setMultiColor}
              fontWeight={fontWeight}
              onFontWeightChange={setFontWeight}
              weightTransition={weightTransition}
              onWeightTransitionChange={setWeightTransition}
              fontStyle={fontStyle}
              onFontStyleChange={setFontStyle}
              textCasing={textCasing}
              onTextCasingChange={setTextCasing}
              primaryColor={primaryColor}
              onPrimaryColorChange={setPrimaryColor}
              highlightColor={highlightColor}
              onHighlightColorChange={setHighlightColor}
              outlineColor={outlineColor}
              onOutlineColorChange={setOutlineColor}
              outlineSize={outlineSize}
              onOutlineSizeChange={setOutlineSize}
              backgroundColor={backgroundColor}
              onBackgroundColorChange={setBackgroundColor}
            />
          </div>
        </div>

        {/* Right: Sticky Live Preview + Primary Action */}
        <div className="space-y-3 lg:sticky lg:top-20">
          <CaptionPreview
            style={styleConfig}
            position={captionPosition}
            onPositionChange={setCaptionPosition}
            videoFile={file}
            customFont={customFont}
            fontSize={fontSize}
            captionMode={captionMode}
            autoEmojis={autoEmojis}
            multiColor={multiColor}
            fontWeight={fontWeight}
            weightTransition={weightTransition}
            fontStyle={fontStyle}
            textCasing={textCasing}
            customPrimaryColor={primaryColor}
            customHighlightColor={highlightColor}
            customOutlineColor={outlineColor}
            customOutlineSize={outlineSize}
            customBackgroundColor={backgroundColor}
          />

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!file || isUploading}
            className="btn-accent group flex w-full cursor-pointer items-center justify-center gap-2 py-3 text-sm"
          >
            {isUploading ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Uploading…
              </>
            ) : (
              <>
                Generate Captions
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </>
            )}
          </button>

          <p className="text-center text-[11px] text-ink-faint">
            Local processing · MP4, MOV, WebM up to 500 MB
          </p>
        </div>
      </div>
    </section>
  );
}
