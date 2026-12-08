"use client";

import { RotateCcw } from "lucide-react";
import {
  CAPTION_STYLES,
  CAPTION_STYLE_CONFIGS,
  CAPTION_POSITION_MIN,
  CAPTION_POSITION_MAX,
} from "~/lib/caption-styles";
import {
  type CaptionStyle,
  type CaptionModeOption,
  type AutoEmojiOption,
  type AnimationType,
  type FontWeightOption,
  type FontStyleOption,
  type TextCasingOption,
  TOP_CAPTION_FONTS,
} from "~/types/caption";

interface StyleMotionEditorProps {
  selectedStyle: CaptionStyle;
  onSelectStyle: (style: CaptionStyle) => void;
  animationType: AnimationType;
  onChangeAnimationType: (anim: AnimationType) => void;
  customFont: string | null;
  onChangeFont: (font: string | null) => void;
  fontSize: number;
  onChangeFontSize: (size: number) => void;
  captionMode: CaptionModeOption;
  onChangeCaptionMode: (mode: CaptionModeOption) => void;
  autoEmojis: AutoEmojiOption;
  onChangeAutoEmojis: (mode: AutoEmojiOption) => void;
  multiColor: boolean;
  onChangeMultiColor: (enabled: boolean) => void;
  fontWeight: FontWeightOption;
  onChangeFontWeight: (weight: FontWeightOption) => void;
  fontStyle: FontStyleOption;
  onChangeFontStyle: (style: FontStyleOption) => void;
  textCasing: TextCasingOption;
  onChangeTextCasing: (casing: TextCasingOption) => void;
  primaryColor: string | null;
  onChangePrimaryColor: (color: string | null) => void;
  highlightColor: string | null;
  onChangeHighlightColor: (color: string | null) => void;
  outlineColor: string | null;
  onChangeOutlineColor: (color: string | null) => void;
  outlineSize: number | null;
  onChangeOutlineSize: (size: number | null) => void;
  backgroundColor: string | null;
  onChangeBackgroundColor: (color: string | null) => void;
  captionPosition: number;
  onChangeCaptionPosition: (pos: number) => void;
  onResetDefaults: () => void;
}

const ANIMATION_TYPES: { id: AnimationType; label: string }[] = [
  { id: "pop", label: "Pop" },
  { id: "highlight", label: "Highlight" },
  { id: "scale", label: "Zoom" },
  { id: "bounce", label: "Bounce" },
  { id: "karaoke", label: "Karaoke" },
  { id: "glow", label: "Glow" },
  { id: "box", label: "Box" },
];

export function StyleMotionEditor({
  selectedStyle,
  onSelectStyle,
  animationType,
  onChangeAnimationType,
  customFont,
  onChangeFont,
  fontSize,
  onChangeFontSize,
  captionMode,
  onChangeCaptionMode,
  autoEmojis,
  onChangeAutoEmojis,
  multiColor,
  onChangeMultiColor,
  fontWeight,
  onChangeFontWeight,
  fontStyle,
  onChangeFontStyle,
  textCasing,
  onChangeTextCasing,
  primaryColor,
  onChangePrimaryColor,
  highlightColor,
  onChangeHighlightColor,
  outlineColor,
  onChangeOutlineColor,
  outlineSize,
  onChangeOutlineSize,
  backgroundColor,
  onChangeBackgroundColor,
  captionPosition,
  onChangeCaptionPosition,
  onResetDefaults,
}: StyleMotionEditorProps) {
  const currentConfig = CAPTION_STYLE_CONFIGS[selectedStyle];
  const effectivePrimary = primaryColor || currentConfig.primaryColor;
  const effectiveHighlight = highlightColor || currentConfig.highlightColor;
  const effectiveOutline = outlineColor || currentConfig.outlineColor;
  const effectiveBg =
    backgroundColor || currentConfig.backgroundColor || currentConfig.highlightColor;

  return (
    <div
      className="space-y-5 overflow-y-auto p-4"
      style={{ maxHeight: "calc(72vh - 52px)" }}
    >
      {/* Presets */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-eyebrow text-ink-subtle">Preset</span>
          <button
            type="button"
            onClick={onResetDefaults}
            className="flex cursor-pointer items-center gap-1 text-[11px] text-ink-subtle hover:text-ink"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
          {CAPTION_STYLES.map((styleKey) => {
            const config = CAPTION_STYLE_CONFIGS[styleKey];
            const isSelected = selectedStyle === styleKey;
            return (
              <button
                key={styleKey}
                type="button"
                onClick={() => onSelectStyle(styleKey)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  isSelected
                    ? "border-brand bg-brand-wash text-ink"
                    : "border-line bg-surface-2/60 text-ink-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                <span
                  className="truncate text-xs"
                  style={{
                    fontFamily: `"${config.fontName}", sans-serif`,
                    fontStyle: config.italic ? "italic" : "normal",
                  }}
                >
                  {config.name}
                </span>
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/15"
                  style={{
                    background: `linear-gradient(135deg, ${config.primaryColor} 50%, ${config.highlightColor} 50%)`,
                  }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Motion Animation */}
      <div>
        <span className="text-eyebrow mb-2 block text-ink-subtle">Animation</span>
        <div className="flex flex-wrap gap-1.5">
          {ANIMATION_TYPES.map((anim) => (
            <button
              key={anim.id}
              type="button"
              onClick={() => onChangeAnimationType(anim.id)}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                animationType === anim.id
                  ? "border-brand bg-brand-wash text-brand"
                  : "border-line bg-surface-2 text-ink-muted hover:text-ink"
              }`}
            >
              {anim.label}
            </button>
          ))}
        </div>
      </div>

      {/* Typography */}
      <div className="space-y-3">
        <span className="text-eyebrow block text-ink-subtle">Typography</span>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] text-ink-faint">Font</label>
            <select
              value={customFont || currentConfig.fontName}
              onChange={(e) => onChangeFont(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
            >
              {TOP_CAPTION_FONTS.map((f) => (
                <option key={f.name} value={f.family}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-ink-faint">Casing</label>
            <select
              value={textCasing}
              onChange={(e) => onChangeTextCasing(e.target.value as TextCasingOption)}
              className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
            >
              <option value="default">Style Default</option>
              <option value="original">Natural (As Spoken)</option>
              <option value="title">Title Case</option>
              <option value="uppercase">UPPERCASE</option>
            </select>
          </div>
        </div>

        {/* Size */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-ink-faint">Font Size</span>
            <span className="numeric font-mono text-brand">{fontSize}%</span>
          </div>
          <input
            type="range"
            min={50}
            max={200}
            step={5}
            value={fontSize}
            onChange={(e) => onChangeFontSize(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-brand"
          />
        </div>

        {/* Display Mode */}
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: "phrase" as const, label: "Multi-word Phrase" },
              { id: "word" as const, label: "One Word" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeCaptionMode(opt.id)}
              className={`cursor-pointer rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                captionMode === opt.id
                  ? "border-brand bg-brand-wash text-brand"
                  : "border-line bg-surface-2 text-ink-muted hover:text-ink"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Emojis & Multi-Color */}
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { id: "off" as const, label: "No Emoji" },
              { id: "above" as const, label: "Above" },
              { id: "below" as const, label: "Below" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeAutoEmojis(opt.id)}
              className={`cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
                autoEmojis === opt.id
                  ? "border-brand bg-brand-wash text-brand"
                  : "border-line bg-surface-2 text-ink-muted hover:text-ink"
              }`}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChangeMultiColor(!multiColor)}
            className={`cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
              multiColor
                ? "border-brand bg-brand-wash text-brand"
                : "border-line bg-surface-2 text-ink-muted hover:text-ink"
            }`}
          >
            Multi {multiColor ? "ON" : "OFF"}
          </button>
        </div>

        {/* Weight & Posture */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] text-ink-faint">Weight</label>
            <select
              value={fontWeight}
              onChange={(e) => onChangeFontWeight(e.target.value as FontWeightOption)}
              className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
            >
              <option value="default">Default</option>
              <option value="regular">Regular (400)</option>
              <option value="medium">Medium (500)</option>
              <option value="bold">Bold (700)</option>
              <option value="extra-bold">Extra Bold (900)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-ink-faint">Posture</label>
            <select
              value={fontStyle}
              onChange={(e) => onChangeFontStyle(e.target.value as FontStyleOption)}
              className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
            >
              <option value="default">Default</option>
              <option value="normal">Normal</option>
              <option value="italic">Italic</option>
            </select>
          </div>
        </div>
      </div>

      {/* Colors & Outline */}
      <div className="space-y-3">
        <span className="text-eyebrow block text-ink-subtle">Colors &amp; Outline</span>

        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "Text", value: effectivePrimary, onChange: onChangePrimaryColor },
            { label: "Active", value: effectiveHighlight, onChange: onChangeHighlightColor },
            { label: "Outline", value: effectiveOutline, onChange: onChangeOutlineColor },
            { label: "Box", value: effectiveBg, onChange: onChangeBackgroundColor },
          ].map((c) => (
            <div
              key={c.label}
              className="flex items-center justify-between rounded-lg border border-line bg-surface-2 px-2.5 py-1.5"
            >
              <span className="text-[11px] text-ink-subtle">{c.label}</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] uppercase text-ink-faint">
                  {c.value}
                </span>
                <input
                  type="color"
                  value={c.value.startsWith("#") ? c.value : "#000000"}
                  onChange={(e) => c.onChange(e.target.value)}
                  className="h-5 w-5 cursor-pointer rounded border border-line bg-transparent p-0"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-[11px] text-ink-faint">Stroke:</span>
          {(
            [
              { label: "Auto", value: null },
              { label: "None", value: 0 },
              { label: "Thin", value: 2 },
              { label: "Med", value: 5 },
              { label: "Thick", value: 8 },
              { label: "Heavy", value: 11 },
            ] as const
          ).map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => {
                onChangeOutlineSize(opt.value);
                if (opt.value && opt.value > 0 && outlineColor?.toLowerCase() === "none") {
                  onChangeOutlineColor("#000000");
                }
              }}
              className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                outlineSize === opt.value
                  ? "border-brand bg-brand-wash text-brand"
                  : "border-line bg-surface-2 text-ink-subtle hover:text-ink"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Vertical Position */}
      <div>
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="text-eyebrow text-ink-subtle">Position</span>
          <span className="numeric font-mono text-ink-muted">{captionPosition}%</span>
        </div>
        <input
          type="range"
          min={CAPTION_POSITION_MIN}
          max={CAPTION_POSITION_MAX}
          value={captionPosition}
          onChange={(e) => onChangeCaptionPosition(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer accent-brand"
        />
      </div>
    </div>
  );
}
