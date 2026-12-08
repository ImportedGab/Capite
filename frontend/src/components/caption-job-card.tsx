"use client";

import Link from "next/link";
import { Film } from "lucide-react";
import { CAPTION_STYLE_CONFIGS } from "~/lib/caption-styles";
import { formatDuration } from "~/lib/utils";
import type { CaptionJob } from "~/types/caption";

interface CaptionJobCardProps {
  job: CaptionJob;
}

function getStatusIndicator(status: CaptionJob["status"]) {
  switch (status) {
    case "completed":
      return { dot: "bg-moss-400", label: "Ready", pulse: false };
    case "processing":
    case "uploading":
      return { dot: "bg-lemon-400", label: "Processing", pulse: true };
    case "failed":
      return { dot: "bg-brick-400", label: "Failed", pulse: false };
    default:
      return { dot: "bg-ink-faint", label: "Pending", pulse: false };
  }
}

function formatRelativeDate(dateString: string): string {
  const diffSec = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(dateString).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function CaptionJobCard({ job }: CaptionJobCardProps) {
  const styleConfig = CAPTION_STYLE_CONFIGS[job.captionStyle] || CAPTION_STYLE_CONFIGS.hormozi;
  const status = getStatusIndicator(job.status);

  return (
    <Link
      href={`/captions/${job.id}`}
      className="surface-card-interactive group block overflow-hidden"
    >
      <div
        className="relative overflow-hidden border-b border-line bg-zinc-950"
        style={{ aspectRatio: "16 / 9" }}
      >
        <div
          aria-hidden
          className="absolute inset-0 opacity-60"
          style={{
            background: `radial-gradient(ellipse 70% 80% at 30% 10%, ${styleConfig.highlightColor}18, transparent 60%)`,
          }}
        />
        <div className="absolute inset-0 grid place-items-center">
          <Film className="h-7 w-7 text-white/15 transition-transform duration-300 group-hover:scale-110" />
        </div>

        {/* Miniature caption preview bar */}
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1 px-4">
          <span
            className="h-1.5 w-7 rounded-full"
            style={{ backgroundColor: styleConfig.primaryColor, opacity: 0.7 }}
          />
          <span
            className="h-1.5 w-11 rounded-full"
            style={{ backgroundColor: styleConfig.highlightColor }}
          />
          <span
            className="h-1.5 w-5 rounded-full"
            style={{ backgroundColor: styleConfig.primaryColor, opacity: 0.45 }}
          />
        </div>

        <span className="chip absolute top-2.5 left-2.5 border-white/10 bg-black/65 text-[10.5px] text-white/90 backdrop-blur-sm">
          <span className="relative flex h-1.5 w-1.5">
            {status.pulse && (
              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${status.dot}`} />
            )}
            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${status.dot}`} />
          </span>
          {status.label}
        </span>
      </div>

      <div className="p-3.5">
        <p className="truncate text-sm font-medium text-ink" title={job.originalFileName}>
          {job.originalFileName}
        </p>

        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-ink-subtle">
          <span className="flex items-center gap-1.5 truncate">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/15"
              style={{
                background: `linear-gradient(135deg, ${styleConfig.primaryColor} 50%, ${styleConfig.highlightColor} 50%)`,
              }}
            />
            {styleConfig.name}
          </span>

          <span className="shrink-0 text-ink-faint">
            {job.durationSeconds !== null && `${formatDuration(job.durationSeconds)} · `}
            {formatRelativeDate(job.createdAt)}
          </span>
        </div>
      </div>
    </Link>
  );
}
