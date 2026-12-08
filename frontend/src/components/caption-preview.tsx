"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Moon, Sun, Grid3X3 } from "lucide-react";
import { cn } from "~/lib/utils";
import { CAPTION_POSITION_MIN, CAPTION_POSITION_MAX } from "~/lib/caption-styles";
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

type BackdropScene = "dark" | "light" | "grid";

const BACKDROP_SCENES = [
  { id: "dark" as const, label: "Dark", icon: Moon },
  { id: "light" as const, label: "Light", icon: Sun },
  { id: "grid" as const, label: "Grid", icon: Grid3X3 },
];

const DEMO_EMOJIS = [
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif",
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f4b8/512.gif",
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f3c6/512.gif",
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f3af/512.gif",
];

function buildLibassTextShadow(
  outlineColor: string,
  outlineSize: number,
  shadowDepth: number,
  isGlow?: boolean,
  glowColor?: string,
  shadowBlur?: number,
): string {
  if (!outlineColor || outlineColor.toLowerCase() === "none") {
    return "none";
  }
  if (outlineSize <= 0) {
    if (shadowDepth <= 0) return "none";
    const blur =
      shadowBlur && shadowBlur > 0
        ? +(Math.max(shadowBlur * 2.5, 4)).toFixed(1)
        : +(shadowDepth * 2).toFixed(1);
    const innerY = Math.max(1, +(shadowDepth * 0.45).toFixed(1));
    const innerBlur = Math.max(2, +(blur * 0.45).toFixed(1));
    return `0 ${shadowDepth}px ${blur}px rgba(0,0,0,0.72), 0 ${innerY}px ${innerBlur}px rgba(0,0,0,0.45)`;
  }

  const r = outlineSize;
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
    `0 ${shadowDepth}px ${shadowDepth * 2}px rgba(0,0,0,0.6)`,
  ];

  if (isGlow && glowColor && glowColor.toLowerCase() !== "none") {
    shadows.push(`0 0 ${Math.max(shadowDepth * 2, 8)}px ${glowColor}`);
    shadows.push(`0 0 ${Math.max(shadowDepth * 4, 16)}px ${glowColor}`);
  }

  return shadows.join(", ");
}

export function CaptionPreview({
  style,
  position,
  onPositionChange,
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
  const [isDragging, setIsDragging] = useState(false);
  const isDraggingRef = useRef(false);
  const [activeBackdrop, setActiveBackdrop] = useState<BackdropScene>("dark");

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

  const resolvedOutlineSize =
    customOutlineSize !== null && customOutlineSize !== undefined
      ? +(customOutlineSize * 0.45).toFixed(1)
      : style.previewOutlineSize;

  const outlineTextShadow = buildLibassTextShadow(
    activeOutlineColor,
    resolvedOutlineSize,
    style.previewShadowDepth,
    style.animationType === "glow" || style.id === "cyberpunk",
    activeHighlightColor,
    style.previewShadowBlur,
  );

  // Stage renders slightly wider (~256px) than old 180px phone, scale typography gently
  const stageFontPx = +(style.previewFontSize * 1.25 * (fontSize / 100)).toFixed(1);

  return (
    <div className="surface-card space-y-2.5 p-3">
      {/* Stage header */}
      <div className="flex items-center justify-between">
        <span className="text-eyebrow text-ink-subtle">9:16 Live Preview</span>
        <div className="flex items-center gap-0.5 rounded-md border border-line bg-surface-2 p-0.5">
          {BACKDROP_SCENES.map((scene) => {
            const Icon = scene.icon;
            const isSelected = activeBackdrop === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => setActiveBackdrop(scene.id)}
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

      {/* Clean frameless 9:16 matte stage */}
      <div
        ref={screenRef}
        className="relative w-full overflow-hidden rounded-xl border border-line select-none"
        style={{ aspectRatio: "9 / 16" }}
      >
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

        {/* Center alignment guide while dragging */}
        {isDragging && (
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-brand/60" style={{ bottom: `${position}%` }} />
        )}

        {/* Draggable caption overlay */}
        <div
          className={cn(
            "absolute right-0 left-0 flex flex-col items-center justify-center px-3 transition-[bottom] duration-75 touch-none select-none",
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
              className="pointer-events-none mb-1.5 select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              style={{
                width: `${Math.max(24, Math.round(32 * (fontSize / 100)))}px`,
                height: `${Math.max(24, Math.round(32 * (fontSize / 100)))}px`,
              }}
            />
          )}

          <span
            className="pointer-events-none flex max-w-[92%] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-center leading-tight"
            style={{
              fontFamily: `"${resolvedFontName}", "${style.fontNameFallback}", sans-serif`,
              fontStyle: resolvedFontStyle,
              fontSize: `${stageFontPx}px`,
              letterSpacing: `${style.previewLetterSpacing}px`,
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
                      className="inline-block scale-105 transition-transform duration-150"
                      style={{
                        backgroundColor: activeBackgroundColor,
                        color: activePrimaryColor,
                        padding: "2px 6px",
                        borderRadius: "4px",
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
                    ? "translateY(-4px) scale(1.1)"
                    : style.animationType === "scale" || style.animationType === "pop"
                      ? "scale(1.12)"
                      : "scale(1.04)";

                const resolvedActiveHighlight = multiColor
                  ? (["#EF4444", "#22C55E", "#FACC15"][activeWordIndex % 3] ?? activeHighlightColor)
                  : activeHighlightColor;

                const activeGlowFilter =
                  style.animationType === "glow" || style.id === "cyberpunk"
                    ? `drop-shadow(0 0 8px ${resolvedActiveHighlight})`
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
              className="pointer-events-none mt-1.5 select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              style={{
                width: `${Math.max(24, Math.round(32 * (fontSize / 100)))}px`,
                height: `${Math.max(24, Math.round(32 * (fontSize / 100)))}px`,
              }}
            />
          )}
        </div>

        <span className="pointer-events-none absolute right-2 bottom-2 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] text-white/65">
          {isDragging ? `${position}%` : "Drag caption"}
        </span>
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
