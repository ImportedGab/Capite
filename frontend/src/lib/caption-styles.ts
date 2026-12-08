import configJson from "./caption-styles.config.json";
import type { CaptionStyle, CaptionStyleConfig } from "~/types/caption";

const PREVIEW_PHONE_WIDTH = 180;
const REFERENCE_VIDEO_WIDTH = 1080;
const PREVIEW_SCALE = PREVIEW_PHONE_WIDTH / REFERENCE_VIDEO_WIDTH;

function buildStyleConfigs(): Record<CaptionStyle, CaptionStyleConfig> {
  const styles = configJson.styles as Record<string, Record<string, unknown>>;
  const result: Record<string, CaptionStyleConfig> = {};

  for (const [id, raw] of Object.entries(styles)) {
    const fontSize = raw.fontSize as number;
    const outlineSize = raw.outlineSize as number;
    const shadowDepth = raw.shadowDepth as number;
    const shadowBlur = (raw.shadowBlur as number | undefined) ?? 0;
    const letterSpacing = raw.letterSpacing as number;

    result[id] = {
      ...(raw as unknown as CaptionStyleConfig),
      previewFontSize: Math.round(fontSize * PREVIEW_SCALE * 10) / 10,
      previewOutlineSize: Math.round(outlineSize * PREVIEW_SCALE * 10) / 10,
      previewShadowDepth: Math.round(shadowDepth * PREVIEW_SCALE * 10) / 10,
      previewShadowBlur: Math.round(shadowBlur * PREVIEW_SCALE * 10) / 10,
      previewLetterSpacing: Math.round(letterSpacing * PREVIEW_SCALE * 10) / 10,
    };
  }

  return result as Record<CaptionStyle, CaptionStyleConfig>;
}

export const CAPTION_STYLES: CaptionStyle[] = [
  "hormozi",
  "mrbeast",
  "crimson-pop",
  "fugaz-clean",
  "fugaz-gold",
  "podcast-hook",
  "wealth-hustle",
  "magnates-mystery",
  "typewriter-vibe",
  "dark-psychology",
  "classic",
  "ali-abdaal",
  "vox",
  "luxury",
  "cyberpunk",
  "cinema-noir",
  "terminal",
  "creator-pop",
  "warm-pastel",
  "urban-rebel",
  "nordic-clean",
  "kapwing-viral",
  "neon-cyber",
  "retro-glitch",
  "cinema-gold",
  "tiktok-hype",
  "karaoke",
  "minimal",
  "bounce",
];

export const CAPTION_STYLE_CONFIGS = buildStyleConfigs();

export const DEFAULT_CAPTION_STYLE: CaptionStyle = "hormozi";
export const DEFAULT_CAPTION_POSITION = 10;

export const CAPTION_POSITION_MIN = 5;
export const CAPTION_POSITION_MAX = 50;

/**
 * Calibrated libass-to-CSS font scale factor.
 * Empirically measured on 1080x1920 FFmpeg/libass renders: ASS Fontsize scales
 * total FreeType ascender+descender line height, which is ~0.75x of CSS em-size.
 */
export const LIBASS_TO_CSS_FONT_RATIO = 0.75;

export interface CalibratedPreviewMetrics {
  fontPx: number;
  outlinePx: number;
  shadowDepthPx: number;
  shadowBlurPx: number;
  letterSpacingPx: number;
  emojiPx: number;
}

/**
 * Compute pixel-accurate CSS caption metrics for a preview canvas of rendered
 * height `renderedHeightPx`, matching `backend/subtitles.py` (`PlayResY = 1920`
 * reference scaling).
 */
export function computeCalibratedPreviewMetrics(
  style: CaptionStyleConfig,
  renderedHeightPx: number,
  fontSizePercent = 100,
  customOutlineSize: number | null = null,
): CalibratedPreviewMetrics {
  const safeH = Math.max(120, renderedHeightPx);
  const scale = safeH / 1920;
  const sizeMult = Math.max(0.5, Math.min(2.0, fontSizePercent / 100));
  const rawOutline =
    customOutlineSize !== null && customOutlineSize !== undefined
      ? customOutlineSize
      : style.outlineSize;

  return {
    fontPx: +(style.fontSize * sizeMult * scale * LIBASS_TO_CSS_FONT_RATIO).toFixed(2),
    outlinePx: +(rawOutline * scale).toFixed(2),
    shadowDepthPx: +(style.shadowDepth * scale).toFixed(2),
    shadowBlurPx: +((style.shadowBlur ?? 0) * scale).toFixed(2),
    letterSpacingPx: +(style.letterSpacing * scale).toFixed(2),
    emojiPx: Math.max(14, Math.round(safeH * 0.062 * sizeMult)),
  };
}

