import type {
  AutoEmojiOption,
  CaptionModeOption,
  CaptionStyle,
  FontStyleOption,
  FontWeightOption,
  TextCasingOption,
  WeightTransitionOption,
} from "~/types/caption";

export interface SavedPresetSettings {
  captionStyle: CaptionStyle;
  captionPosition: number;
  customFont: string | null;
  fontSize: number;
  captionMode: CaptionModeOption;
  autoEmojis: AutoEmojiOption;
  multiColor: boolean;
  fontWeight: FontWeightOption;
  weightTransition?: WeightTransitionOption;
  fontStyle: FontStyleOption;
  textCasing: TextCasingOption;
  primaryColor: string | null;
  highlightColor: string | null;
  outlineColor: string | null;
  outlineSize: number | null;
  backgroundColor: string | null;
}

export interface SavedCaptionPreset {
  id: string;
  name: string;
  createdAt: string;
  settings: SavedPresetSettings;
}

const STORAGE_KEY = "capite_saved_presets_v1";

export function loadSavedPresets(): SavedCaptionPreset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedCaptionPreset[]) : [];
  } catch {
    return [];
  }
}

export function addSavedPreset(
  name: string,
  settings: SavedPresetSettings
): SavedCaptionPreset[] {
  const trimmed = name.trim();
  if (!trimmed || typeof window === "undefined") return loadSavedPresets();
  const existing = loadSavedPresets();
  const preset: SavedCaptionPreset = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: trimmed,
    createdAt: new Date().toISOString(),
    settings,
  };
  const next = [preset, ...existing];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteSavedPreset(id: string): SavedCaptionPreset[] {
  if (typeof window === "undefined") return [];
  const next = loadSavedPresets().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
