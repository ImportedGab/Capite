"use client";

import {
  Sparkles,
  Type,
  Palette,
  SlidersHorizontal,
  Flame,
  RotateCcw,
} from "lucide-react";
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

const ANIMATION_TYPES: { id: AnimationType; name: string; desc: string }[] = [
  { id: "pop", name: "Pop / Spring", desc: "Punchy bouncy scale on active word" },
  { id: "karaoke", name: "Karaoke Wipe", desc: "Smooth color fill from left to right" },
  { id: "glow", name: "Neon Glow", desc: "Radiant electric glow around word" },
  { id: "box", name: "Box / Pill", desc: "Solid colored pill highlight behind word" },
  { id: "bounce", name: "Jump Bounce", desc: "Playful spring bounce on active word" },
  { id: "scale", name: "Smooth Zoom", desc: "Gentle enlargement on active word" },
  { id: "highlight", name: "Color Highlight", desc: "Clean active word color switch" },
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
  const effectiveBg = backgroundColor || currentConfig.backgroundColor || currentConfig.highlightColor;

  return (
    <div className="space-y-6 p-5 overflow-y-auto" style={{ maxHeight: "calc(70vh - 40px)" }}>
      {/* Section 1: Style Presets */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
            <Flame className="h-3.5 w-3.5 text-highlight" />
            Motion Style Presets
          </label>
          <button
            onClick={onResetDefaults}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            title="Reset customizations to style defaults"
          >
            <RotateCcw className="h-3 w-3" />
            Reset to default
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CAPTION_STYLES.map((styleKey) => {
            const config = CAPTION_STYLE_CONFIGS[styleKey];
            const isSelected = selectedStyle === styleKey;

            return (
              <button
                key={styleKey}
                onClick={() => onSelectStyle(styleKey)}
                className={`relative flex flex-col items-start rounded-xl border p-2.5 text-left transition-all ${
                  isSelected
                    ? "border-brand bg-brand/5 shadow-sm ring-2 ring-brand/20 dark:bg-brand/10 dark:ring-brand/30"
                    : "border-gray-200 bg-white hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1.5 mb-1.5">
                  <span className="truncate text-xs font-bold text-ink">
                    {config.name}
                  </span>
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-black/10"
                    style={{
                      background: `linear-gradient(135deg, ${config.primaryColor} 50%, ${config.highlightColor} 50%)`,
                    }}
                  />
                </div>
                <p className="line-clamp-1 text-[10px] text-ink-subtle">
                  {config.bestFor}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 2: Motion / Animation Type */}
      <div>
        <label className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
          <Sparkles className="h-3.5 w-3.5 text-brand" />
          Motion Animation
        </label>
        <div className="grid grid-cols-2 gap-2">
          {ANIMATION_TYPES.map((anim) => {
            const isSelected = animationType === anim.id;
            return (
              <button
                key={anim.id}
                onClick={() => onChangeAnimationType(anim.id)}
                className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-all ${
                  isSelected
                    ? "border-brand bg-brand/10 text-brand shadow-sm ring-1 ring-brand"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
                }`}
              >
                <span className="text-xs font-bold">{anim.name}</span>
                <span className="text-[10px] text-ink-subtle">{anim.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 3: Typography */}
      <div>
        <label className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
          <Type className="h-3.5 w-3.5 text-sky-400" />
          Typography
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Font Family */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Font Family
            </label>
            <select
              value={customFont || currentConfig.fontName}
              onChange={(e) => onChangeFont(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 outline-none focus:border-brand dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            >
              {TOP_CAPTION_FONTS.map((f) => (
                <option key={f.name} value={f.family}>
                  {f.name} ({f.category})
                </option>
              ))}
            </select>
          </div>

          {/* Text Casing */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Casing
            </label>
            <select
              value={textCasing}
              onChange={(e) => onChangeTextCasing(e.target.value as TextCasingOption)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 outline-none focus:border-brand dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            >
              <option value="uppercase">UPPERCASE (TikTok Standard)</option>
              <option value="title">Title Case</option>
              <option value="original">Original As-Spoken</option>
              <option value="default">Style Default</option>
            </select>
          </div>

          {/* Font Size */}
          <div className="sm:col-span-2">
            <div className="mb-1 flex items-center justify-between">
              <label className="text-[11px] font-medium text-ink-muted">
                Font Size
              </label>
              <span className="font-mono text-[11px] font-semibold text-brand">
                {fontSize}%
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={50}
                max={200}
                step={5}
                value={fontSize}
                onChange={(e) => onChangeFontSize(Number(e.target.value))}
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-gray-200 accent-brand dark:bg-gray-700"
                aria-label="Caption font size"
              />
              <div className="flex items-center gap-1">
                {[75, 100, 125, 150].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeFontSize(preset)}
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-all ${
                      fontSize === preset
                        ? "border-brand bg-brand/15 text-brand font-semibold"
                        : "border-gray-300 text-gray-500 hover:border-brand/50 hover:text-gray-900 dark:border-gray-700 dark:text-gray-400 dark:hover:text-white"
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Caption Display Mode */}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Caption Display
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "phrase" as const, label: "Multi-word Phrase" },
                  { id: "word" as const, label: "One Word at a Time" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeCaptionMode(opt.id)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-all ${
                    captionMode === opt.id
                      ? "border-brand bg-brand/15 text-brand"
                      : "border-gray-300 bg-white text-gray-700 hover:border-brand/50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Emoji Narration & Multi-Color Highlights */}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Emoji Narration & Highlights
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(
                [
                  { id: "off" as const, label: "Emojis Off" },
                  { id: "above" as const, label: "Emoji Above" },
                  { id: "below" as const, label: "Emoji Below" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeAutoEmojis(opt.id)}
                  className={`rounded-lg border px-2 py-2 text-[11px] font-semibold transition-all ${
                    autoEmojis === opt.id
                      ? "border-brand bg-brand/15 text-brand"
                      : "border-gray-300 bg-white text-gray-700 hover:border-brand/50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onChangeMultiColor(!multiColor)}
                className={`rounded-lg border px-2 py-2 text-[11px] font-semibold transition-all ${
                  multiColor
                    ? "border-brand bg-brand/15 text-brand"
                    : "border-gray-300 bg-white text-gray-700 hover:border-brand/50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                }`}
              >
                Multi-Color {multiColor ? "ON" : "OFF"}
              </button>
            </div>
          </div>

          {/* Font Weight */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Font Weight
            </label>
            <select
              value={fontWeight}
              onChange={(e) => onChangeFontWeight(e.target.value as FontWeightOption)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 outline-none focus:border-brand dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            >
              <option value="default">Default</option>
              <option value="bold">Bold (700)</option>
              <option value="extra-bold">Extra Bold (900)</option>
              <option value="medium">Medium (500)</option>
              <option value="regular">Regular (400)</option>
            </select>
          </div>

          {/* Font Style */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Style (Italic / Normal)
            </label>
            <select
              value={fontStyle}
              onChange={(e) => onChangeFontStyle(e.target.value as FontStyleOption)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 outline-none focus:border-brand dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            >
              <option value="default">Default</option>
              <option value="italic">Italic</option>
              <option value="normal">Normal</option>
            </select>
          </div>
        </div>
      </div>

      {/* Section 4: Colors */}
      <div>
        <label className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
          <Palette className="h-3.5 w-3.5 text-iris-400" />
          Color Palette
        </label>
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onChangePrimaryColor("#FFFFFF");
              onChangeHighlightColor("#FFFFFF");
              onChangeOutlineColor("#000000");
              onChangeOutlineSize(8);
            }}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-800 hover:border-brand dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
          >
            White + Thick Black Outline
          </button>
          <span className="ml-1 text-[11px] text-ink-muted">Outline:</span>
          {(
            [
              { label: "Default", value: null },
              { label: "None", value: 0 },
              { label: "Thin", value: 2 },
              { label: "Medium", value: 5 },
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
              className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition-all ${
                outlineSize === opt.value
                  ? "border-brand bg-brand/15 text-brand font-semibold"
                  : "border-gray-300 text-gray-600 hover:border-brand/50 dark:border-gray-700 dark:text-gray-400"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {/* Primary Text */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Main Text
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={effectivePrimary}
                onChange={(e) => onChangePrimaryColor(e.target.value)}
                className="h-8 w-8 cursor-pointer rounded-lg border border-gray-300 p-0.5 dark:border-gray-700"
              />
              <span className="text-xs font-mono text-ink-muted">
                {effectivePrimary}
              </span>
            </div>
          </div>

          {/* Highlight Color */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Active Word
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={effectiveHighlight}
                onChange={(e) => onChangeHighlightColor(e.target.value)}
                className="h-8 w-8 cursor-pointer rounded-lg border border-gray-300 p-0.5 dark:border-gray-700"
              />
              <span className="text-xs font-mono text-ink-muted">
                {effectiveHighlight}
              </span>
            </div>
          </div>

          {/* Outline Color */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Outline
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={effectiveOutline}
                onChange={(e) => onChangeOutlineColor(e.target.value)}
                className="h-8 w-8 cursor-pointer rounded-lg border border-gray-300 p-0.5 dark:border-gray-700"
              />
              <span className="text-xs font-mono text-ink-muted">
                {effectiveOutline}
              </span>
            </div>
          </div>

          {/* Box / Background */}
          <div>
            <label className="mb-1 block text-[11px] font-medium text-ink-muted">
              Box / Pill
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={effectiveBg}
                onChange={(e) => onChangeBackgroundColor(e.target.value)}
                className="h-8 w-8 cursor-pointer rounded-lg border border-gray-300 p-0.5 dark:border-gray-700"
              />
              <span className="text-xs font-mono text-ink-muted">
                {effectiveBg}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 5: Caption Position Slider */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
            <SlidersHorizontal className="h-3.5 w-3.5 text-moss-500" />
            Vertical Position: {captionPosition}%
          </label>
          <span className="text-[11px] text-gray-400">from bottom</span>
        </div>
        <input
          type="range"
          min={CAPTION_POSITION_MIN}
          max={CAPTION_POSITION_MAX}
          value={captionPosition}
          onChange={(e) => onChangeCaptionPosition(Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-brand"
        />
        <div className="mt-1 flex justify-between text-[10px] text-gray-400">
          <span>Lower third (5%)</span>
          <span>Middle (25%)</span>
          <span>Center (50%)</span>
        </div>
      </div>
    </div>
  );
}
