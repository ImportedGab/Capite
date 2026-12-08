"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Film, Moon, Sun, Grid3X3 } from "lucide-react";
import { cn } from "~/lib/utils";
import {
  CAPTION_POSITION_MIN,
  CAPTION_POSITION_MAX,
  computeCalibratedPreviewMetrics,
} from "~/lib/caption-styles";
import type {
  CaptionStyleConfig,
  CaptionModeOption,
  AutoEmojiOption,
  FontWeightOption,
  WeightTransitionOption,
  FontStyleOption,
  TextCasingOption,
} from "~/types/caption";

interface CaptionPreviewProps {
  style: CaptionStyleConfig;
  position: number;
  onPositionChange: (position: number) => void;
  videoFile?: File | null;
  customFont?: string | null;
  fontSize?: number;
  captionMode?: CaptionModeOption;
  autoEmojis?: AutoEmojiOption;
  multiColor?: boolean;
  fontWeight?: FontWeightOption | null;
  weightTransition?: WeightTransitionOption | null;
  fontStyle?: FontStyleOption | null;
  textCasing?: TextCasingOption | null;
  customPrimaryColor?: string | null;
  customHighlightColor?: string | null;
  customOutlineColor?: string | null;
  customOutlineSize?: number | null;
  customBackgroundColor?: string | null;
}

const POSITION_PRESETS = [
  { label: "Bottom", value: 10 },
  { label: "Middle", value: 30 },
  { label: "Top", value: 45 },
] as const;

type BackdropScene = "video" | "dark" | "light" | "grid";

const DEMO_EMOJIS = [
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif",
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f4b8/512.gif",
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f3c6/512.gif",
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f3af/512.gif",
];

function buildCalibratedTextShadow(
  outlineColor: string,
  outlinePx: number,
  shadowDepthPx: number,
  isGlow?: boolean,
  glowColor?: string,
  shadowBlurPx?: number,
): string {
  if (!outlineColor || outlineColor.toLowerCase() === "none") {
    return "none";
  }
  if (outlinePx <= 0.05) {
    if (shadowDepthPx <= 0.05) return "none";
    const blur =
      shadowBlurPx && shadowBlurPx > 0
        ? +(Math.max(shadowBlurPx * 2.2, 2.5)).toFixed(2)
        : +(Math.max(shadowDepthPx * 1.8, 2)).toFixed(2);
    const innerY = +(Math.max(0.6, shadowDepthPx * 0.45)).toFixed(2);
    const innerBlur = +(Math.max(1.2, blur * 0.45)).toFixed(2);
    return `0 ${shadowDepthPx}px ${blur}px rgba(0,0,0,0.75), 0 ${innerY}px ${innerBlur}px rgba(0,0,0,0.48)`;
  }

  const r = outlinePx;
  const diag = +(r * 0.7071).toFixed(2);
  const shadows = [
    `${r}px 0 0 ${outlineColor}`,
    `-${r}px 0 0 ${outlineColor}`,
    `0 ${r}px 0 ${outlineColor}`,
    `0 -${r}px 0 ${outlineColor}`,
    `${diag}px ${diag}px 0 ${outlineColor}`,
    `-${diag}px ${diag}px 0 ${outlineColor}`,
    `${diag}px -${diag}px 0 ${outlineColor}`,
    `-${diag}px -${diag}px 0 ${outlineColor}`,
    `0 ${shadowDepthPx}px ${+(shadowDepthPx * 1.8).toFixed(2)}px rgba(0,0,0,0.62)`,
  ];

  if (isGlow && glowColor && glowColor.toLowerCase() !== "none") {
    shadows.push(`0 0 ${Math.max(shadowDepthPx * 2, 6)}px ${glowColor}`);
    shadows.push(`0 0 ${Math.max(shadowDepthPx * 3.5, 12)}px ${glowColor}`);
  }

  return shadows.join(", ");
}

function formatAspectLabel(w: number, h: number): string {
  const ratio = w / h;
  if (Math.abs(ratio - 9 / 16) < 0.08) return "9:16";
  if (Math.abs(ratio - 16 / 9) < 0.12) return "16:9";
  if (Math.abs(ratio - 1) < 0.08) return "1:1";
  if (Math.abs(ratio - 4 / 5) < 0.08) return "4:5";
  return `${w}×${h}`;
}

export function CaptionPreview({
  style,
  position,
  onPositionChange,
  videoFile = null,
  customFont,
  fontSize = 100,
  captionMode = "phrase",
  autoEmojis = "off",
  multiColor = false,
  fontWeight,
  weightTransition = "none",
  fontStyle,
  textCasing,
  customPrimaryColor,
  customHighlightColor,
  customOutlineColor,
  customOutlineSize = null,
  customBackgroundColor,
}: CaptionPreviewProps) {
  const screenRef = useRef<HTMLDivElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const isDraggingRef = useRef(false);
  const [backdropChoice, setBackdropChoice] = useState<{
    forUrl: string | null;
    scene: BackdropScene;
  } | null>(null);
  const [stageHeight, setStageHeight] = useState<number>(450);

  // Static uploaded video object URL (revoked cleanly on change/unmount)
  const videoUrl = useMemo(
    () => (videoFile ? URL.createObjectURL(videoFile) : null),
    [videoFile],
  );

  useEffect(() => {
    if (!videoUrl) return;
    return () => {
      URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const [videoDims, setVideoDims] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const activeDims =
    videoUrl && videoDims?.url === videoUrl
      ? { width: videoDims.width, height: videoDims.height }
      : null;

  // Measure actual rendered preview frame height for 1:1 libass calibration
  useEffect(() => {
    const el = screenRef.current;
    if (!el) return;
    const update = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 40) setStageHeight(h);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeDims?.width, activeDims?.height]);

  const activeBackdrop: BackdropScene =
    backdropChoice && backdropChoice.forUrl === videoUrl
      ? backdropChoice.scene === "video" && !videoUrl
        ? "dark"
        : backdropChoice.scene
      : videoUrl
        ? "video"
        : "dark";

  const activePrimaryColor = customPrimaryColor || style.primaryColor;
  const activeHighlightColor = customHighlightColor || style.highlightColor;
  const activeOutlineColor =
    customOutlineColor !== undefined && customOutlineColor !== null
      ? customOutlineColor
      : style.outlineColor;

  const isBoxStyle = style.animationType === "box" || style.id === "crimson-pop";
  const activeBackgroundColor =
    customBackgroundColor !== undefined && customBackgroundColor !== null
      ? customBackgroundColor
      : isBoxStyle
        ? style.highlightColor
        : "none";

  const resolvedFontName = customFont || style.fontName;
  const resolvedFontStyle =
    fontStyle === "italic"
      ? "italic"
      : fontStyle === "normal"
        ? "normal"
        : style.italic
          ? "italic"
          : "normal";

  const formatWordCasing = (w: string) => {
    const effectiveCasing =
      !textCasing || textCasing === "default"
        ? style.textCasing || "uppercase"
        : textCasing;
    switch (effectiveCasing) {
      case "title":
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      case "original":
        return w;
      default:
        return w.toUpperCase();
    }
  };

  const resolvedFontWeight = (() => {
    switch (fontWeight) {
      case "light":
        return 300;
      case "regular":
        return 400;
      case "medium":
        return 500;
      case "bold":
        return 700;
      case "extra-bold":
        return 900;
      default:
        return style.bold ? 700 : 400;
    }
  })();

  const words = (style.previewText || "This is a styled caption").trim().split(/\s+/);
  const [activeWordIndex, setActiveWordIndex] = useState(0);

  useEffect(() => {
    if (words.length <= 1) return;
    const interval = setInterval(() => {
      setActiveWordIndex((prev) => (prev + 1) % words.length);
    }, 750);
    return () => clearInterval(interval);
  }, [words.length]);

  const clientYToPosition = useCallback(
    (clientY: number) => {
      if (!screenRef.current) return position;
      const rect = screenRef.current.getBoundingClientRect();
      const relativeY = rect.bottom - clientY;
      const percentage = (relativeY / rect.height) * 100;
      return Math.round(
        Math.max(CAPTION_POSITION_MIN, Math.min(CAPTION_POSITION_MAX, percentage)),
      );
    },
    [position],
  );

  const handleDragStart = useCallback(() => {
    setIsDragging(true);
    isDraggingRef.current = true;
  }, []);

  useEffect(() => {
    const handleDragMove = (e: MouseEvent | TouchEvent) => {
      if (!isDraggingRef.current) return;
      const clientY = "touches" in e ? (e.touches[0]?.clientY ?? 0) : e.clientY;
      onPositionChange(clientYToPosition(clientY));
    };

    const handleDragEnd = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      setIsDragging(false);
    };

    window.addEventListener("mousemove", handleDragMove);
    window.addEventListener("mouseup", handleDragEnd);
    window.addEventListener("touchmove", handleDragMove);
    window.addEventListener("touchend", handleDragEnd);
    return () => {
      window.removeEventListener("mousemove", handleDragMove);
      window.removeEventListener("mouseup", handleDragEnd);
      window.removeEventListener("touchmove", handleDragMove);
      window.removeEventListener("touchend", handleDragEnd);
    };
  }, [clientYToPosition, onPositionChange]);

  const metrics = computeCalibratedPreviewMetrics(
    style,
    stageHeight,
    fontSize,
    customOutlineSize,
  );

  const outlineTextShadow = buildCalibratedTextShadow(
    activeOutlineColor,
    metrics.outlinePx,
    metrics.shadowDepthPx,
    style.animationType === "glow" || style.id === "cyberpunk",
    activeHighlightColor,
    metrics.shadowBlurPx,
  );

  const aspectW = activeDims?.width ?? 9;
  const aspectH = activeDims?.height ?? 16;
  const aspectLabel = activeDims ? formatAspectLabel(aspectW, aspectH) : "9:16";

  const backdropButtons = [
    ...(videoUrl ? [{ id: "video" as const, label: "Video Frame", icon: Film }] : []),
    { id: "dark" as const, label: "Dark", icon: Moon },
    { id: "light" as const, label: "Light", icon: Sun },
    { id: "grid" as const, label: "Grid", icon: Grid3X3 },
  ];

  return (
    <div className="surface-card space-y-2.5 p-3">
      {/* Stage header */}
      <div className="flex items-center justify-between">
        <span className="text-eyebrow text-ink-subtle">
          {aspectLabel} Preview
        </span>
        <div className="flex items-center gap-0.5 rounded-md border border-line bg-surface-2 p-0.5">
          {backdropButtons.map((scene) => {
            const Icon = scene.icon;
            const isSelected = activeBackdrop === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => setBackdropChoice({ forUrl: videoUrl, scene: scene.id })}
                className={cn(
                  "grid h-6 w-6 cursor-pointer place-items-center rounded transition-colors",
                  isSelected
                    ? "bg-surface-3 text-ink"
                    : "text-ink-faint hover:text-ink-muted",
                )}
                title={`${scene.label} backdrop`}
                aria-label={`${scene.label} backdrop`}
              >
                <Icon className="h-3 w-3" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Exact-aspect matte stage with optional static uploaded video frame */}
      <div className="flex w-full justify-center">
        <div
          ref={screenRef}
          className="relative w-full max-h-[460px] overflow-hidden rounded-xl border border-line bg-black select-none"
          style={{ aspectRatio: `${aspectW} / ${aspectH}` }}
        >
          {/* Static frame from uploaded video (always mounted when file selected so metadata loads) */}
          {videoUrl && (
            <video
              ref={previewVideoRef}
              key={videoUrl}
              src={videoUrl}
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth > 0 && v.videoHeight > 0) {
                  setVideoDims({
                    url: videoUrl,
                    width: v.videoWidth,
                    height: v.videoHeight,
                  });
                }
                // Seek slightly past t=0 to avoid black fade-in frames, then stay static
                const targetTime =
                  Number.isFinite(v.duration) && v.duration > 0.2
                    ? Math.min(1.0, v.duration * 0.15)
                    : 0;
                if (targetTime > 0) {
                  v.currentTime = targetTime;
                }
                v.pause();
              }}
              onSeeked={(e) => {
                e.currentTarget.pause();
              }}
              className={cn(
                "pointer-events-none absolute inset-0 h-full w-full object-contain",
                activeBackdrop === "video" ? "opacity-100" : "opacity-0",
              )}
            />
          )}

          {activeBackdrop === "dark" && (
            <div className="absolute inset-0 bg-gradient-to-b from-zinc-900 via-[#0e0e11] to-black" />
          )}
          {activeBackdrop === "light" && (
            <div className="absolute inset-0 bg-gradient-to-b from-zinc-200 via-zinc-300 to-zinc-400" />
          )}
          {activeBackdrop === "grid" && (
            <div
              className="absolute inset-0 bg-zinc-900"
              style={{
                backgroundImage:
                  "linear-gradient(45deg, #27272a 25%, transparent 25%), linear-gradient(-45deg, #27272a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #27272a 75%), linear-gradient(-45deg, transparent 75%, #27272a 75%)",
                backgroundSize: "18px 18px",
                backgroundPosition: "0 0, 0 9px, 9px -9px, -9px 0",
              }}
            />
          )}

          {/* Baseline guide while dragging */}
          {isDragging && (
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-brand/70"
              style={{ bottom: `${position}%` }}
            />
          )}

          {/* Calibrated draggable caption overlay */}
          <div
            className={cn(
              "absolute right-0 left-0 flex flex-col items-center justify-center px-[4%] transition-[bottom] duration-75 touch-none select-none",
              isDragging ? "cursor-grabbing" : "cursor-grab",
            )}
            style={{ bottom: `${position}%` }}
            onMouseDown={handleDragStart}
            onTouchStart={handleDragStart}
          >
            {autoEmojis === "above" && (
              <img
                src={DEMO_EMOJIS[activeWordIndex % DEMO_EMOJIS.length]}
                alt=""
                className="pointer-events-none mb-1 select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                style={{
                  width: `${metrics.emojiPx}px`,
                  height: `${metrics.emojiPx}px`,
                }}
              />
            )}

            <span
              className="pointer-events-none flex max-w-full flex-wrap items-center justify-center gap-x-[0.28em] gap-y-[0.06em] text-center leading-[1.12]"
              style={{
                fontFamily: `"${resolvedFontName}", "${style.fontNameFallback}", sans-serif`,
                fontStyle: resolvedFontStyle,
                fontSize: `${metrics.fontPx}px`,
                letterSpacing: `${metrics.letterSpacingPx}px`,
              }}
            >
              {(captionMode === "word"
                ? [{ word: words[activeWordIndex] ?? words[0] ?? "", i: activeWordIndex }]
                : words.map((word, i) => ({ word, i }))
              ).map(({ word, i }) => {
                const isActive = i === activeWordIndex;
                const displayWord = formatWordCasing(word);

                const wordWeight =
                  weightTransition === "light-to-bold"
                    ? isActive ? 900 : 300
                    : weightTransition === "bold-to-light"
                      ? isActive ? 300 : 900
                      : resolvedFontWeight;

                const hasBox = isBoxStyle && activeBackgroundColor.toLowerCase() !== "none";

                if (isActive) {
                  if (hasBox) {
                    return (
                      <span
                        key={`${word}-${i}`}
                        className="inline-block scale-[1.05] transition-transform duration-150"
                        style={{
                          backgroundColor: activeBackgroundColor,
                          color: activePrimaryColor,
                          padding: "0.08em 0.25em",
                          borderRadius: "0.16em",
                          fontWeight: wordWeight,
                          textShadow: "none",
                        }}
                      >
                        {displayWord}
                      </span>
                    );
                  }

                  const activeTransform =
                    style.animationType === "bounce"
                      ? "translateY(-3px) scale(1.12)"
                      : style.animationType === "scale" || style.animationType === "pop"
                        ? "scale(1.1)"
                        : undefined;

                  const resolvedActiveHighlight = multiColor
                    ? (["#EF4444", "#22C55E", "#FACC15"][activeWordIndex % 3] ?? activeHighlightColor)
                    : activeHighlightColor;

                  const activeGlowFilter =
                    style.animationType === "glow" || style.id === "cyberpunk"
                      ? `drop-shadow(0 0 6px ${resolvedActiveHighlight})`
                      : undefined;

                  return (
                    <span
                      key={`${word}-${i}`}
                      className="inline-block transition-all duration-150"
                      style={{
                        color: resolvedActiveHighlight,
                        fontWeight: wordWeight,
                        transform: activeTransform,
                        textShadow: outlineTextShadow,
                        filter: activeGlowFilter,
                      }}
                    >
                      {displayWord}
                    </span>
                  );
                }

                return (
                  <span
                    key={`${word}-${i}`}
                    className="inline-block"
                    style={{
                      color: activePrimaryColor,
                      fontWeight: wordWeight,
                      textShadow: outlineTextShadow,
                    }}
                  >
                    {displayWord}
                  </span>
                );
              })}
            </span>

            {autoEmojis === "below" && (
              <img
                src={DEMO_EMOJIS[activeWordIndex % DEMO_EMOJIS.length]}
                alt=""
                className="pointer-events-none mt-1 select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                style={{
                  width: `${metrics.emojiPx}px`,
                  height: `${metrics.emojiPx}px`,
                }}
              />
            )}
          </div>

          <span className="pointer-events-none absolute right-2 bottom-2 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-white/75 backdrop-blur-xs">
            {isDragging ? `${position}%` : "Drag caption"}
          </span>
        </div>
      </div>

      {/* Compact position controls */}
      <div className="flex items-center gap-1.5">
        {POSITION_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onPositionChange(preset.value)}
            className={cn(
              "flex-1 cursor-pointer rounded-lg border py-1 text-[11px] font-medium transition-colors",
              position === preset.value
                ? "border-brand bg-brand-wash text-brand"
                : "border-line bg-surface-2 text-ink-subtle hover:border-line-strong hover:text-ink",
            )}
          >
            {preset.label}
          </button>
        ))}
        <span className="numeric w-9 text-right font-mono text-[11px] text-ink-subtle">
          {position}%
        </span>
      </div>
    </div>
  );
}
