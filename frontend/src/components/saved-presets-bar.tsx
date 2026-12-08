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
    <div className="surface-card flex flex-wrap items-center gap-2 px-3.5 py-2.5">
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink-subtle">
        <Bookmark className="h-3.5 w-3.5 text-brand" />
        Saved
      </span>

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
            className={`group flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              isSelected
                ? "border-brand bg-brand-wash text-brand"
                : "border-line bg-surface-2 text-ink-muted hover:border-line-strong hover:text-ink"
            }`}
          >
            <span className="max-w-[130px] truncate">{preset.name}</span>
            <button
              type="button"
              onClick={(e) => handleDelete(e, preset.id)}
              className="rounded p-0.5 text-ink-faint opacity-60 hover:text-ink hover:opacity-100"
              aria-label={`Delete ${preset.name}`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}

      {presets.length === 0 && !isSaving && (
        <span className="text-[11px] text-ink-faint">No saved presets yet</span>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        {!isSaving ? (
          <button
            type="button"
            onClick={() => setIsSaving(true)}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            <Plus className="h-3 w-3" />
            Save
          </button>
        ) : (
          <>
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
              placeholder="Preset name…"
              autoFocus
              maxLength={32}
              className="w-36 rounded-lg border border-line bg-surface-2 px-2 py-1 text-xs text-ink outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={handleSave}
              disabled={!nameInput.trim()}
              className="btn-brand flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px]"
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
              className="cursor-pointer rounded-lg p-1 text-ink-subtle hover:text-ink"
              aria-label="Cancel"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
