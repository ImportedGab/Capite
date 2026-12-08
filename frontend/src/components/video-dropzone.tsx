"use client";

import { useCallback, useRef, useState } from "react";
import { Upload, X, FileVideo } from "lucide-react";
import { cn, formatBytes, formatDuration } from "~/lib/utils";

const MAX_FILE_SIZE = 500 * 1024 * 1024;
const ACCEPTED_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const ACCEPT_ATTR = ".mp4,.mov,.webm";

interface VideoDropzoneProps {
  file: File | null;
  onFileSelect: (file: File, duration: number) => void;
  onFileClear: () => void;
  uploadProgress: number | null;
  disabled?: boolean;
}

function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    const url = URL.createObjectURL(file);
    video.src = url;
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load video metadata"));
    };
  });
}

export function VideoDropzone({
  file,
  onFileSelect,
  onFileClear,
  uploadProgress,
  disabled,
}: VideoDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);

  const validateAndSelect = useCallback(
    async (selected: File) => {
      setError(null);
      if (!ACCEPTED_TYPES.includes(selected.type)) {
        setError("Unsupported format. Use MP4, MOV, or WebM.");
        return;
      }
      if (selected.size > MAX_FILE_SIZE) {
        setError("File too large. Maximum size is 500 MB.");
        return;
      }
      try {
        const dur = await getVideoDuration(selected);
        setDuration(dur);
        onFileSelect(selected, dur);
      } catch {
        setError("Could not read video duration. Try another file.");
      }
    },
    [onFileSelect],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragOver(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped) void validateAndSelect(dropped);
    },
    [validateAndSelect],
  );

  const handleClick = useCallback(() => inputRef.current?.click(), []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files?.[0];
      if (selected) void validateAndSelect(selected);
      e.target.value = "";
    },
    [validateAndSelect],
  );

  const isUploading = uploadProgress !== null;

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        onChange={handleInputChange}
        className="hidden"
        disabled={disabled}
      />

      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={!file && !disabled ? handleClick : undefined}
        onKeyDown={(e) => {
          if (!file && !disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            handleClick();
          }
        }}
        onDrop={!file && !disabled ? handleDrop : undefined}
        onDragOver={!file && !disabled ? (e) => { e.preventDefault(); setIsDragOver(true); } : undefined}
        onDragLeave={!file && !disabled ? (e) => { e.preventDefault(); setIsDragOver(false); } : undefined}
        className={cn(
          "relative overflow-hidden rounded-xl transition-colors",
          disabled && "pointer-events-none opacity-50",
          !file && !disabled && "cursor-pointer",
          !file &&
            "border border-dashed px-4 py-6 " +
              (isDragOver
                ? "border-brand bg-brand-wash"
                : "border-line-strong bg-surface-2/60 hover:border-ink-subtle hover:bg-surface-2"),
          file && "border border-line bg-surface-2 p-3",
        )}
      >
        {!file && (
          <div className="flex flex-col items-center gap-2 text-center">
            <div
              className={cn(
                "grid h-10 w-10 place-items-center rounded-xl border border-line transition-colors",
                isDragOver ? "bg-brand text-brand-ink border-brand" : "bg-surface text-ink-muted",
              )}
            >
              <Upload className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-ink">
                {isDragOver ? "Drop video here" : "Drop a video or click to browse"}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-faint">
                MP4, MOV, or WebM · up to 500 MB
              </p>
            </div>
          </div>
        )}

        {file && !isUploading && (
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-wash text-brand">
              <FileVideo className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink" title={file.name}>
                {file.name}
              </p>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-subtle">
                <span className="numeric">{formatBytes(file.size)}</span>
                {duration !== null && (
                  <>
                    <span>·</span>
                    <span className="numeric">{formatDuration(duration)}</span>
                  </>
                )}
                <span className="text-moss-400">Ready</span>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFileClear();
                setDuration(null);
                setError(null);
              }}
              className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-3 hover:text-ink"
              disabled={disabled}
              aria-label="Remove video"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {file && isUploading && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <p className="truncate text-xs font-medium text-ink">{file.name}</p>
              <span className="numeric text-xs font-semibold text-brand">
                {Math.round(uploadProgress)}%
              </span>
            </div>
            <div className="relative h-1.5 overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full bg-brand transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="mt-2 text-xs text-brick-400">{error}</p>
      )}
    </div>
  );
}
