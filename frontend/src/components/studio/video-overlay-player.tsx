"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Sparkles,
  Gauge,
  FastForward,
  Rewind,
  Download,
  Loader2,
} from "lucide-react";
import { computeCalibratedPreviewMetrics } from "~/lib/caption-styles";
import type {
  TranscriptData,
  CaptionStyleConfig,
  CaptionModeOption,
  AutoEmojiOption,
  AnimationType,
  TextCasingOption,
  FontWeightOption,
} from "~/types/caption";

interface VideoOverlayPlayerProps {
  videoUrl: string;
  downloadUrl?: string | null;
  downloadFileName?: string;
  onDownload?: () => void;
  isRerendering?: boolean;
  transcript: TranscriptData | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onTimeUpdate: (time: number) => void;
  onDurationChange: (duration: number) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  playbackSpeed: number;
  onChangeSpeed: (speed: number) => void;
  styleConfig: CaptionStyleConfig;
  animationType: AnimationType;
  customFont: string | null;
  fontSize?: number;
  captionMode?: CaptionModeOption;
  autoEmojis?: AutoEmojiOption;
  multiColor?: boolean;
  fontWeight: FontWeightOption;
  primaryColor: string | null;
  highlightColor: string | null;
  outlineColor: string | null;
  outlineSize?: number | null;
  backgroundColor: string | null;
  captionPosition: number;
  textCasing: TextCasingOption;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isLivePreview?: boolean;
  onToggleLivePreview?: (enabled: boolean) => void;
}

function formatDurationDisplay(sec: number): string {
  if (isNaN(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function VideoOverlayPlayer({
  videoUrl,
  downloadUrl,
  downloadFileName,
  onDownload,
  isRerendering,
  transcript,
  currentTime,
  duration,
  isPlaying,
  onTimeUpdate,
  onDurationChange,
  onTogglePlay,
  onSeek,
  playbackSpeed,
  onChangeSpeed,
  styleConfig,
  animationType,
  customFont,
  fontSize = 100,
  captionMode = "phrase",
  multiColor = false,
  fontWeight,
  primaryColor,
  highlightColor,
  outlineColor,
  outlineSize = null,
  backgroundColor,
  captionPosition,
  textCasing,
  videoRef,
  isLivePreview: controlledLivePreview,
  onToggleLivePreview,
}: VideoOverlayPlayerProps) {
  // Default to false so completed videos with burned-in captions do not show duplicate HTML captions
  const [internalLiveOverlay, setInternalLiveOverlay] = useState(false);
  const showLiveOverlay =
    controlledLivePreview !== undefined ? controlledLivePreview : internalLiveOverlay;

  const handleToggleLiveOverlay = () => {
    const nextVal = !showLiveOverlay;
    if (onToggleLivePreview) {
      onToggleLivePreview(nextVal);
    } else {
      setInternalLiveOverlay(nextVal);
    }
  };

  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [renderedVideoBox, setRenderedVideoBox] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const updateRenderedVideoBox = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const rect = v.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const vw = v.videoWidth || 1080;
    const vh = v.videoHeight || 1920;
    const boxRatio = rect.width / rect.height;
    const vidRatio = vw / vh;

    if (vidRatio > boxRatio) {
      // Letterboxed top/bottom
      setRenderedVideoBox({
        width: rect.width,
        height: rect.width / vidRatio,
      });
    } else {
      // Pillarboxed left/right (e.g. 9:16 vertical inside 16:9 container)
      setRenderedVideoBox({
        width: rect.height * vidRatio,
        height: rect.height,
      });
    }
  }, [videoRef]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
      requestAnimationFrame(updateRenderedVideoBox);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [updateRenderedVideoBox]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    updateRenderedVideoBox();
    const ro = new ResizeObserver(updateRenderedVideoBox);
    ro.observe(v);
    return () => ro.disconnect();
  }, [videoRef, updateRenderedVideoBox, isFullscreen]);

  // Compute active segment and active word
  const activeSegment = transcript?.segments?.find(
    (seg) => currentTime >= seg.start && currentTime <= seg.end
  );

  const activeWordIndex = activeSegment?.words?.findIndex(
    (w) => currentTime >= w.start && currentTime <= w.end
  );

  // Toggle fullscreen
  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void containerRef.current.requestFullscreen();
    }
  };

  // Toggle Mute
  const handleToggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  // Skip time
  const handleSkip = (delta: number) => {
    if (!videoRef.current) return;
    const newTime = Math.max(0, Math.min(duration, currentTime + delta));
    videoRef.current.currentTime = newTime;
    onSeek(newTime);
  };

  // Colors & styling
  const effectivePrimary = primaryColor || styleConfig.primaryColor;
  const effectiveHighlight = highlightColor || styleConfig.highlightColor;
  const effectiveOutline = outlineColor || styleConfig.outlineColor;
  const effectiveBg = backgroundColor || styleConfig.backgroundColor || effectiveHighlight;

  const fontFam = customFont || styleConfig.fontName;
  const isBold =
    fontWeight === "bold" || fontWeight === "extra-bold"
      ? true
      : fontWeight === "light" || fontWeight === "regular"
      ? false
      : styleConfig.bold;

  // Casing transformation helper
  const transformWordText = (word: string): string => {
    const effectiveCasing =
      !textCasing || textCasing === "default"
        ? styleConfig.textCasing || "uppercase"
        : textCasing;
    if (effectiveCasing === "title") {
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    }
    if (effectiveCasing === "original") {
      return word;
    }
    return word.toUpperCase();
  };

  // Calibrated libass-accurate metrics based on the actual rendered video height
  const effectiveVideoHeight = renderedVideoBox?.height ?? 480;
  const calibrated = computeCalibratedPreviewMetrics(
    styleConfig,
    effectiveVideoHeight,
    fontSize,
    outlineSize,
  );

  // Outline & shadow string matching libass rendering
  const strokeColor = effectiveOutline || "#000000";
  const strokePx = calibrated.outlinePx;
  const softShadowBlur = calibrated.shadowBlurPx > 0
    ? +(Math.max(calibrated.shadowBlurPx * 2.2, 2.5)).toFixed(2)
    : +(Math.max(calibrated.shadowDepthPx * 1.8, 2)).toFixed(2);
  const softShadowY = calibrated.shadowDepthPx;
  const diag = +(strokePx * 0.7071).toFixed(2);
  const textShadowStyle =
    strokeColor.toLowerCase() === "none"
      ? "none"
      : strokePx <= 0.05
      ? softShadowY > 0.05
        ? `0 ${softShadowY}px ${softShadowBlur}px rgba(0,0,0,0.75), 0 ${+(Math.max(0.6, softShadowY * 0.45)).toFixed(2)}px ${+(Math.max(1.2, softShadowBlur * 0.45)).toFixed(2)}px rgba(0,0,0,0.48)`
        : "none"
      : `
    -${diag}px -${diag}px 0 ${strokeColor},
     ${diag}px -${diag}px 0 ${strokeColor},
    -${diag}px  ${diag}px 0 ${strokeColor},
     ${diag}px  ${diag}px 0 ${strokeColor},
     0 -${strokePx}px 0 ${strokeColor},
     0  ${strokePx}px 0 ${strokeColor},
    -${strokePx}px  0 0 ${strokeColor},
     ${strokePx}px  0 0 ${strokeColor},
     0 ${softShadowY}px ${+(softShadowY * 1.8).toFixed(2)}px rgba(0,0,0,0.62)
  `;

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col overflow-hidden bg-black shadow-xl ${
        isFullscreen ? "h-screen w-screen rounded-none" : "rounded-2xl"
      }`}
    >
      {/* Video Container */}
      <div
        className={`relative flex w-full items-center justify-center bg-black ${
          isFullscreen ? "min-h-0 flex-1" : "aspect-video max-h-[65vh]"
        }`}
      >
        <video
          ref={videoRef}
          src={videoUrl}
          playsInline
          className="h-full w-full object-contain cursor-pointer"
          onClick={onTogglePlay}
          onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            onDurationChange(e.currentTarget.duration);
            if (videoRef.current) {
              videoRef.current.playbackRate = playbackSpeed;
            }
            updateRenderedVideoBox();
          }}
          onEnded={() => {
            if (videoRef.current) videoRef.current.currentTime = 0;
          }}
        />

        {/* Live Motion Subtitle Overlay anchored to the exact rendered video frame */}
        {showLiveOverlay && activeSegment && (
          <div
            className="pointer-events-none absolute z-20"
            style={{
              width: renderedVideoBox ? `${renderedVideoBox.width}px` : "100%",
              height: renderedVideoBox ? `${renderedVideoBox.height}px` : "100%",
            }}
          >
            <div
              className="absolute right-0 left-0 flex justify-center px-[4%] transition-all duration-100"
              style={{
                bottom: `${captionPosition}%`,
              }}
            >
              <div
                className="flex max-w-full flex-wrap items-center justify-center gap-x-[0.28em] gap-y-[0.06em] text-center leading-[1.12]"
                style={{
                  fontFamily: `"${fontFam}", "${styleConfig.fontNameFallback}", sans-serif`,
                  fontWeight: isBold ? 700 : 400,
                  fontSize: `${calibrated.fontPx}px`,
                  letterSpacing: `${calibrated.letterSpacingPx}px`,
                  textShadow: textShadowStyle,
                }}
              >
              {(() => {
                const words = activeSegment.words;
                if (!words || words.length === 0) {
                  return (
                    <span style={{ color: effectivePrimary }}>
                      {transformWordText(activeSegment.text)}
                    </span>
                  );
                }

                // Show either 1 active word or a 4-5 word window around active word
                const currentIdx =
                  activeWordIndex !== undefined && activeWordIndex >= 0 ? activeWordIndex : 0;
                let startIdx = currentIdx;
                let visibleWordSlice = words.slice(currentIdx, currentIdx + 1);
                if (captionMode !== "word") {
                  const windowSize = 5;
                  startIdx = Math.max(0, currentIdx - 2);
                  const endIdx = Math.min(words.length, startIdx + windowSize);
                  if (endIdx - startIdx < windowSize) {
                    startIdx = Math.max(0, endIdx - windowSize);
                  }
                  visibleWordSlice = words.slice(startIdx, endIdx);
                }

                return visibleWordSlice.map((w, sliceIdx) => {
                  const actualIdx = startIdx + sliceIdx;
                  const isActive =
                    actualIdx === activeWordIndex ||
                    (activeWordIndex === -1 && currentTime >= w.start && currentTime <= w.end);

                  let activeMotionClass = "";
                  if (isActive) {
                    if (animationType === "pop") activeMotionClass = "caption-word-active-pop";
                    else if (animationType === "bounce") activeMotionClass = "caption-word-active-bounce";
                    else if (animationType === "scale") activeMotionClass = "caption-word-active-scale";
                    else if (animationType === "glow") activeMotionClass = "caption-word-active-glow";
                    else if (animationType === "box") activeMotionClass = "caption-word-active-box";
                  }

                  const resolvedHighlight = multiColor
                    ? (["#EF4444", "#22C55E", "#FACC15"][actualIdx % 3] ?? effectiveHighlight)
                    : effectiveHighlight;
                  const activeColor = isActive ? resolvedHighlight : effectivePrimary;

                  return (
                    <span
                      key={actualIdx}
                      className={`${activeMotionClass} transition-colors duration-100 rounded`}
                      style={{
                        backgroundColor:
                          isActive && animationType === "box" ? effectiveBg : "transparent",
                        padding:
                          isActive && animationType === "box" ? "0.08em 0.25em" : undefined,
                        color:
                          isActive && animationType === "box"
                            ? effectivePrimary
                            : activeColor,
                      }}
                    >
                      {transformWordText(w.word)}
                    </span>
                  );
                });
              })()}
              </div>
            </div>
          </div>
        )}

        {/* Big Play overlay button when paused */}
        {!isPlaying && (
          <button
            onClick={onTogglePlay}
            className="absolute inset-0 z-10 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-transform hover:scale-110 active:scale-95"
            title="Play video"
          >
            <Play className="h-7 w-7 fill-white translate-x-0.5" />
          </button>
        )}
      </div>

      {/* Control Bar */}
      <div className="flex shrink-0 flex-col gap-2 border-t border-white/10 bg-gray-950/95 px-4 py-3 text-white backdrop-blur-md">
        {/* Scrub Timeline */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-gray-400">
            {formatDurationDisplay(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.05}
            value={currentTime}
            onChange={(e) => {
              const newTime = Number(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = newTime;
              onSeek(newTime);
            }}
            className="h-1.5 flex-1 cursor-pointer accent-brand"
          />
          <span className="text-xs font-mono text-gray-400">
            {formatDurationDisplay(duration)}
          </span>
        </div>

        {/* Buttons Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {/* Play/Pause */}
            <button
              onClick={onTogglePlay}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-white" />}
            </button>

            {/* Skip -5s */}
            <button
              onClick={() => handleSkip(-5)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
              title="Rewind 5 seconds"
            >
              <Rewind className="h-4 w-4" />
            </button>

            {/* Skip +5s */}
            <button
              onClick={() => handleSkip(5)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
              title="Skip 5 seconds"
            >
              <FastForward className="h-4 w-4" />
            </button>

            {/* Mute toggle */}
            <button
              onClick={handleToggleMute}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
              title={isMuted ? "Unmute" : "Mute"}
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-brick-400" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {/* Playback speed selector */}
            <div className="flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-xs">
              <Gauge className="h-3 w-3 text-gray-400" />
              {[0.75, 1, 1.25, 1.5].map((speed) => (
                <button
                  key={speed}
                  onClick={() => {
                    onChangeSpeed(speed);
                    if (videoRef.current) videoRef.current.playbackRate = speed;
                  }}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    playbackSpeed === speed
                      ? "bg-brand text-white"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Caption Overlay toggle */}
            <button
              onClick={handleToggleLiveOverlay}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                showLiveOverlay
                  ? "bg-brand/20 text-brand border border-brand/30"
                  : "bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white"
              }`}
              title="Toggle real-time animated caption overlay"
            >
              <Sparkles className="h-3 w-3" />
              Live Preview: {showLiveOverlay ? "ON" : "OFF"}
            </button>

            {/* Fullscreen */}
            <button
              onClick={handleFullscreen}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>

            {/* Download Video */}
            {onDownload ? (
              <button
                type="button"
                onClick={onDownload}
                disabled={isRerendering}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                title={isRerendering ? "Burning Video..." : "Download Video (.mp4)"}
              >
                {isRerendering ? (
                  <Loader2 className="h-4 w-4 animate-spin text-brand" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
              </button>
            ) : downloadUrl ? (
              <a
                href={downloadUrl}
                download={downloadFileName || "captioned-video.mp4"}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
                title="Download video (.mp4)"
              >
                <Download className="h-4 w-4" />
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
