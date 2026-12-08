"use client";

import { useState } from "react";
import {
  Layers,
  Type,
  Palette,
  RotateCcw,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Ban,
} from "lucide-react";
import { cn } from "~/lib/utils";
import { CAPTION_STYLES, CAPTION_STYLE_CONFIGS } from "~/lib/caption-styles";
import {
  type CaptionStyle,
  type CaptionCategory,
  type CaptionModeOption,
  type AutoEmojiOption,
  type FontWeightOption,
  type WeightTransitionOption,
  type FontStyleOption,
  type TextCasingOption,
  TOP_CAPTION_FONTS,
} from "~/types/caption";

interface CaptionStylePickerProps {
  selectedStyle: CaptionStyle;
  onStyleChange: (style: CaptionStyle) => void;
  customFont?: string | null;
  onFontChange?: (font: string | null) => void;
  fontSize?: number;
  onFontSizeChange?: (size: number) => void;
  captionMode?: CaptionModeOption;
  onCaptionModeChange?: (mode: CaptionModeOption) => void;
  autoEmojis?: AutoEmojiOption;
  onAutoEmojisChange?: (mode: AutoEmojiOption) => void;
  multiColor?: boolean;
  onMultiColorChange?: (enabled: boolean) => void;
  fontWeight?: FontWeightOption;
  onFontWeightChange?: (weight: FontWeightOption) => void;
  weightTransition?: WeightTransitionOption;
  onWeightTransitionChange?: (transition: WeightTransitionOption) => void;
  fontStyle?: FontStyleOption;
  onFontStyleChange?: (fontStyle: FontStyleOption) => void;
  textCasing?: TextCasingOption;
  onTextCasingChange?: (textCasing: TextCasingOption) => void;
  primaryColor?: string | null;
  onPrimaryColorChange?: (color: string | null) => void;
  highlightColor?: string | null;
  onHighlightColorChange?: (color: string | null) => void;
  outlineColor?: string | null;
  onOutlineColorChange?: (color: string | null) => void;
  outlineSize?: number | null;
  onOutlineSizeChange?: (size: number | null) => void;
  backgroundColor?: string | null;
  onBackgroundColorChange?: (color: string | null) => void;
}

const CATEGORIES: { id: CaptionCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "trending", label: "Trending" },
  { id: "clean-tech", label: "Clean" },
  { id: "editorial-film", label: "Editorial" },
  { id: "pop-expressive", label: "Pop" },
];

const QUICK_PALETTES = [
  { name: "Clean White", primary: "#FFFFFF", highlight: "#FFFFFF", outline: "#000000" },
  { name: "Gold Pop", primary: "#FFFFFF", highlight: "#FACC15", outline: "#000000" },
  { name: "Hormozi", primary: "#FFFFFF", highlight: "#00FFFF", outline: "#000000" },
  { name: "Crimson", primary: "#FFFFFF", highlight: "#E11D48", outline: "#000000" },
  { name: "Emerald", primary: "#FFFFFF", highlight: "#22C55E", outline: "#000000" },
  { name: "Violet", primary: "#FFFFFF", highlight: "#A855F7", outline: "#000000" },
];

export function CaptionStylePicker({
  selectedStyle,
  onStyleChange,
  customFont = null,
  onFontChange,
  fontSize = 100,
  onFontSizeChange,
  captionMode = "phrase",
  onCaptionModeChange,
  autoEmojis = "off",
  onAutoEmojisChange,
  multiColor = false,
  onMultiColorChange,
  fontWeight = "default",
  onFontWeightChange,
  weightTransition = "none",
  onWeightTransitionChange,
  fontStyle = "default",
  onFontStyleChange,
  textCasing = "default",
  onTextCasingChange,
  primaryColor = null,
  onPrimaryColorChange,
  highlightColor = null,
  onHighlightColorChange,
  outlineColor = null,
  onOutlineColorChange,
  outlineSize = null,
  onOutlineSizeChange,
  backgroundColor = null,
  onBackgroundColorChange,
}: CaptionStylePickerProps) {
  const [activeTab, setActiveTab] = useState<"presets" | "typography" | "colors">("presets");
  const [activeCategory, setActiveCategory] = useState<CaptionCategory>("all");
  const [showAdvancedType, setShowAdvancedType] = useState(false);

  const selectedConfig = CAPTION_STYLE_CONFIGS[selectedStyle];
  const effectivePrimary = primaryColor || selectedConfig.primaryColor;
  const effectiveHighlight = highlightColor || selectedConfig.highlightColor;
  const effectiveOutline = outlineColor !== null ? outlineColor : selectedConfig.outlineColor;
  const isBoxStyle = selectedConfig.animationType === "box" || selectedConfig.id === "crimson-pop";
  const effectiveBackground =
    backgroundColor !== null
      ? backgroundColor
      : isBoxStyle
        ? selectedConfig.highlightColor
        : "none";

  const filteredStyles = CAPTION_STYLES.filter(
    (s) => activeCategory === "all" || CAPTION_STYLE_CONFIGS[s].category === activeCategory,
  );

  const isTypographyCustomized =
    customFont !== null ||
    fontSize !== 100 ||
    captionMode !== "phrase" ||
    autoEmojis !== "off" ||
    multiColor ||
    fontWeight !== "default" ||
    weightTransition !== "none" ||
    fontStyle !== "default" ||
    textCasing !== "default";
  const isColorCustomized =
    primaryColor !== null ||
    highlightColor !== null ||
    outlineColor !== null ||
    outlineSize !== null ||
    backgroundColor !== null;
  const isCustomized = isTypographyCustomized || isColorCustomized;

  const handleReset = () => {
    onFontChange?.(null);
    onFontSizeChange?.(100);
    onCaptionModeChange?.("phrase");
    onAutoEmojisChange?.("off");
    onMultiColorChange?.(false);
    onFontWeightChange?.("default");
    onWeightTransitionChange?.("none");
    onFontStyleChange?.("default");
    onTextCasingChange?.("default");
    onPrimaryColorChange?.(null);
    onHighlightColorChange?.(null);
    onOutlineColorChange?.(null);
    onOutlineSizeChange?.(null);
    onBackgroundColorChange?.(null);
  };

  return (
    <div className="space-y-4">
      {/* Segmented mode tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5">
          {(
            [
              { id: "presets" as const, label: "Presets", icon: Layers, dot: false },
              { id: "typography" as const, label: "Typography", icon: Type, dot: isTypographyCustomized },
              { id: "colors" as const, label: "Colors", icon: Palette, dot: isColorCustomized },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  activeTab === tab.id
                    ? "bg-surface-3 text-ink"
                    : "text-ink-subtle hover:text-ink",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {tab.dot && <span className="h-1.5 w-1.5 rounded-full bg-brand" />}
              </button>
            );
          })}
        </div>

        {isCustomized && (
          <button
            type="button"
            onClick={handleReset}
            className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-ink-subtle transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      {/* TAB 1: PRESETS */}
      {activeTab === "presets" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  activeCategory === cat.id
                    ? "bg-brand-wash text-brand"
                    : "text-ink-subtle hover:bg-surface-2 hover:text-ink",
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
            {filteredStyles.map((style) => {
              const config = CAPTION_STYLE_CONFIGS[style];
              const isSelected = selectedStyle === style;
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => onStyleChange(style)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
                    isSelected
                      ? "border-brand bg-brand-wash text-ink"
                      : "border-line bg-surface-2/60 text-ink-muted hover:border-line-strong hover:bg-surface-2 hover:text-ink",
                  )}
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
                    className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/15"
                    style={{
                      background: `linear-gradient(135deg, ${config.primaryColor} 50%, ${config.highlightColor} 50%)`,
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-line pt-2.5 text-[11px] text-ink-subtle">
            <span className="truncate">{selectedConfig.description}</span>
            <span className="shrink-0 pl-3 font-mono text-[10px] text-ink-faint">
              {customFont || selectedConfig.fontName} · {selectedConfig.animationType}
            </span>
          </div>
        </div>
      )}

      {/* TAB 2: TYPOGRAPHY */}
      {activeTab === "typography" && (
        <div className="space-y-4">
          {/* Font & Size row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-ink-subtle">
                Font Family
              </label>
              <select
                value={customFont ?? ""}
                onChange={(e) => onFontChange?.(e.target.value || null)}
                className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-xs text-ink outline-none focus:border-brand"
              >
                <option value="">Preset Default ({selectedConfig.fontName})</option>
                {TOP_CAPTION_FONTS.map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-medium text-ink-subtle">Size</span>
                <span className="numeric font-mono text-brand">{fontSize}%</span>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="range"
                  min={50}
                  max={200}
                  step={5}
                  value={fontSize}
                  onChange={(e) => onFontSizeChange?.(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-brand"
                />
                {[100, 125, 150].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onFontSizeChange?.(val)}
                    className={cn(
                      "cursor-pointer rounded border px-1.5 py-0.5 text-[10px]",
                      fontSize === val
                        ? "border-brand bg-brand-wash text-brand"
                        : "border-line text-ink-subtle hover:text-ink",
                    )}
                  >
                    {val}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Display Mode & Casing */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-[11px] font-medium text-ink-subtle">
                Display Mode
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "phrase" as const, label: "Phrase" },
                    { id: "word" as const, label: "One Word" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onCaptionModeChange?.(opt.id)}
                    className={cn(
                      "cursor-pointer rounded-lg border py-1.5 text-xs font-medium transition-colors",
                      captionMode === opt.id
                        ? "border-brand bg-brand-wash text-brand"
                        : "border-line bg-surface-2 text-ink-muted hover:text-ink",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-[11px] font-medium text-ink-subtle">
                Casing
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: "default" as const, label: "Auto" },
                    { id: "uppercase" as const, label: "CAPS" },
                    { id: "title" as const, label: "Title" },
                    { id: "original" as const, label: "Natural" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onTextCasingChange?.(opt.id)}
                    className={cn(
                      "cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors",
                      textCasing === opt.id
                        ? "border-brand bg-brand-wash text-brand"
                        : "border-line bg-surface-2 text-ink-muted hover:text-ink",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Emojis & Multi-Color */}
          <div>
            <span className="mb-1.5 block text-[11px] font-medium text-ink-subtle">
              Emojis &amp; Word Colors
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: "off" as const, label: "Emojis Off" },
                  { id: "above" as const, label: "Above" },
                  { id: "below" as const, label: "Below" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onAutoEmojisChange?.(opt.id)}
                  className={cn(
                    "cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors",
                    autoEmojis === opt.id
                      ? "border-brand bg-brand-wash text-brand"
                      : "border-line bg-surface-2 text-ink-muted hover:text-ink",
                  )}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onMultiColorChange?.(!multiColor)}
                className={cn(
                  "cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium transition-colors",
                  multiColor
                    ? "border-brand bg-brand-wash text-brand"
                    : "border-line bg-surface-2 text-ink-muted hover:text-ink",
                )}
              >
                Multi-Color {multiColor ? "ON" : "OFF"}
              </button>
            </div>
          </div>

          {/* Collapsible Advanced Typography */}
          <div className="border-t border-line pt-2.5">
            <button
              type="button"
              onClick={() => setShowAdvancedType((v) => !v)}
              className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-ink-subtle hover:text-ink"
            >
              {showAdvancedType ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              Weight &amp; Posture
            </button>

            {showAdvancedType && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[10.5px] text-ink-faint">Weight</label>
                  <select
                    value={fontWeight}
                    onChange={(e) => onFontWeightChange?.(e.target.value as FontWeightOption)}
                    className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink outline-none focus:border-brand"
                  >
                    <option value="default">Default</option>
                    <option value="light">Light (300)</option>
                    <option value="regular">Regular (400)</option>
                    <option value="medium">Medium (500)</option>
                    <option value="bold">Bold (700)</option>
                    <option value="extra-bold">Extra Bold (900)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10.5px] text-ink-faint">Posture</label>
                  <select
                    value={fontStyle}
                    onChange={(e) => onFontStyleChange?.(e.target.value as FontStyleOption)}
                    className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink outline-none focus:border-brand"
                  >
                    <option value="default">Default</option>
                    <option value="normal">Normal</option>
                    <option value="italic">Italic</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10.5px] text-ink-faint">Weight Pop</label>
                  <select
                    value={weightTransition}
                    onChange={(e) => onWeightTransitionChange?.(e.target.value as WeightTransitionOption)}
                    className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink outline-none focus:border-brand"
                  >
                    <option value="none">Uniform</option>
                    <option value="light-to-bold">Light → Bold</option>
                    <option value="bold-to-light">Bold → Light</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COLORS */}
      {activeTab === "colors" && (
        <div className="space-y-4">
          {/* Quick palettes */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-ink-subtle">Quick Palettes</span>
              <button
                type="button"
                onClick={() => {
                  onPrimaryColorChange?.(effectiveHighlight);
                  onHighlightColorChange?.(effectivePrimary);
                }}
                className="flex cursor-pointer items-center gap-1 text-brand hover:underline"
              >
                <ArrowRightLeft className="h-3 w-3" />
                Swap
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PALETTES.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    onPrimaryColorChange?.(p.primary);
                    onHighlightColorChange?.(p.highlight);
                    onOutlineColorChange?.(p.outline);
                  }}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-[11px] text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
                >
                  <span
                    className="h-3 w-3 rounded-full ring-1 ring-white/15"
                    style={{ background: `linear-gradient(135deg, ${p.primary} 50%, ${p.highlight} 50%)` }}
                  />
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* 4 Color pickers */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Text", val: effectivePrimary, fallback: "#FFFFFF", onChange: onPrimaryColorChange, allowNone: false },
              { label: "Active Word", val: effectiveHighlight, fallback: "#FACC15", onChange: onHighlightColorChange, allowNone: false },
              { label: "Outline", val: effectiveOutline, fallback: "#000000", onChange: onOutlineColorChange, allowNone: true },
              { label: "Box Pill", val: effectiveBackground, fallback: "#E11D48", onChange: onBackgroundColorChange, allowNone: true },
            ].map((item) => {
              const isNone = item.val.toLowerCase() === "none";
              return (
                <div key={item.label} className="rounded-lg border border-line bg-surface-2 p-2.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-ink-subtle">{item.label}</span>
                    {item.allowNone && (
                      <button
                        type="button"
                        onClick={() => item.onChange?.(isNone ? null : "none")}
                        className={cn(
                          "cursor-pointer text-[10px]",
                          isNone ? "text-brick-400" : "text-ink-faint hover:text-ink",
                        )}
                        title="Disable"
                      >
                        {isNone ? "Off" : <Ban className="h-3 w-3" />}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={item.val.startsWith("#") ? item.val : item.fallback}
                      onChange={(e) => item.onChange?.(e.target.value)}
                      className="h-6 w-6 cursor-pointer rounded border border-line bg-transparent p-0"
                    />
                    <span className="font-mono text-[11px] uppercase text-ink-muted">
                      {isNone ? "None" : item.val}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Outline thickness */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-ink-subtle">Outline:</span>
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
                  onOutlineSizeChange?.(opt.value);
                  if (opt.value && opt.value > 0 && effectiveOutline.toLowerCase() === "none") {
                    onOutlineColorChange?.("#000000");
                  }
                }}
                className={cn(
                  "cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  outlineSize === opt.value
                    ? "border-brand bg-brand-wash text-brand"
                    : "border-line bg-surface-2 text-ink-subtle hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
