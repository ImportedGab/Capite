"use client";

import { useState, useSyncExternalStore } from "react";
import { Bookmark, Plus, X, Check } from "lucide-react";
import {
  addSavedPreset,
  deleteSavedPreset,
  loadSavedPresets,
  type SavedCaptionPreset,
  type SavedPresetSettings,
} from "~/lib/saved-presets";

const EMPTY_PRESETS: SavedCaptionPreset[] = [];
const presetListeners = new Set<() => void>();
let cachedRawPresets: string | null | undefined;
let cachedParsedPresets: SavedCaptionPreset[] = EMPTY_PRESETS;

function notifyPresetsChanged() {
  cachedRawPresets = undefined;
  presetListeners.forEach((listener) => listener());
}

function subscribePresets(listener: () => void) {
  presetListeners.add(listener);
  const onStorage = () => notifyPresetsChanged();
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    presetListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getPresetsSnapshot(): SavedCaptionPreset[] {
  if (typeof window === "undefined") return EMPTY_PRESETS;
  const raw = window.localStorage.getItem("capite_saved_presets_v1");
  if (raw !== cachedRawPresets) {
    cachedRawPresets = raw;
    cachedParsedPresets = loadSavedPresets();
  }
  return cachedParsedPresets;
}

function getServerPresetsSnapshot(): SavedCaptionPreset[] {
  return EMPTY_PRESETS;
}

interface SavedPresetsBarProps {
  currentSettings: SavedPresetSettings;
  onApplyPreset: (settings: SavedPresetSettings) => void;
}

export function SavedPresetsBar({
  currentSettings,
  onApplyPreset,
}: SavedPresetsBarProps) {
  const presets = useSyncExternalStore(
    subscribePresets,
    getPresetsSnapshot,
    getServerPresetsSnapshot,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);

  const handleSave = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    const next = addSavedPreset(trimmed, currentSettings);
    notifyPresetsChanged();
    setActiveId(next[0]?.id ?? null);
    setNameInput("");
    setIsSaving(false);
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    deleteSavedPreset(id);
    notifyPresetsChanged();
    if (activeId === id) setActiveId(null);
  };

  return (
    <div className="rounded-xl border border-line bg-surface-2/60 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
          <Bookmark className="h-3.5 w-3.5 text-brand" />
          My Saved Presets
        </span>

        {!isSaving ? (
          <button
            type="button"
            onClick={() => setIsSaving(true)}
            className="flex items-center gap-1 rounded-lg border border-brand/40 bg-brand/10 px-2 py-1 text-[11px] font-semibold text-brand transition-colors hover:bg-brand/20 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            Save current style
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSave();
                } else if (e.key === "Escape") {
                  setIsSaving(false);
                  setNameInput("");
                }
              }}
              placeholder="Preset name (e.g. Viral)"
              autoFocus
              maxLength={32}
              className="w-40 rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={handleSave}
              disabled={!nameInput.trim()}
              className="flex items-center gap-1 rounded-lg bg-brand px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
            >
              <Check className="h-3 w-3" />
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSaving(false);
                setNameInput("");
              }}
              className="rounded-lg p-1 text-ink-subtle hover:text-ink cursor-pointer"
              title="Cancel"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {presets.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const isSelected = activeId === preset.id;
            return (
              <div
                key={preset.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  onApplyPreset(preset.settings);
                  setActiveId(preset.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onApplyPreset(preset.settings);
                    setActiveId(preset.id);
                  }
                }}
                className={`group flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                  isSelected
                    ? "border-brand bg-brand/15 text-brand font-semibold"
                    : "border-line bg-surface text-ink-muted hover:border-brand/50 hover:text-ink"
                }`}
                title="Click to apply all saved settings"
              >
                <span className="max-w-[140px] truncate">{preset.name}</span>
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, preset.id)}
                  className="rounded p-0.5 text-ink-faint opacity-60 hover:bg-black/10 hover:text-ink hover:opacity-100 dark:hover:bg-white/10"
                  title={`Delete ${preset.name}`}
                  aria-label={`Delete ${preset.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-1.5 text-[11px] text-ink-faint">
          Configure your font, size, outline, emojis &amp; position once, then save it here for 1-click reuse.
        </p>
      )}
    </div>
  );
}
