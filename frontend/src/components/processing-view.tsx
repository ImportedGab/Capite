"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle, Upload, Mic, Film, Download } from "lucide-react";
import { getCaptionJobStatus } from "~/actions/captions";
import type { CaptionJob, CaptionPhase } from "~/types/caption";

interface ProcessingViewProps {
  jobId: string;
  onComplete: (jobId: string) => void;
  onError: (error: string) => void;
}

const PHASES: { id: CaptionPhase; label: string; icon: React.ReactNode }[] = [
  { id: "uploading", label: "Upload", icon: <Upload className="h-3.5 w-3.5" /> },
  { id: "transcribing", label: "Transcribe", icon: <Mic className="h-3.5 w-3.5" /> },
  { id: "burning", label: "Burn", icon: <Film className="h-3.5 w-3.5" /> },
  { id: "finalizing", label: "Finish", icon: <Download className="h-3.5 w-3.5" /> },
];

const PHASE_ORDER: CaptionPhase[] = ["uploading", "transcribing", "burning", "finalizing"];

function getPhaseLabel(phase: CaptionPhase | null): string {
  switch (phase) {
    case "uploading":
      return "Uploading video…";
    case "transcribing":
      return "Transcribing speech…";
    case "burning":
      return "Burning captions…";
    case "finalizing":
      return "Finalizing MP4…";
    default:
      return "Starting…";
  }
}

export function ProcessingView({ jobId, onComplete, onError }: ProcessingViewProps) {
  const [job, setJob] = useState<CaptionJob | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    async function poll() {
      const result = await getCaptionJobStatus(jobId);
      if (!result) return;
      setJob(result);

      if (result.status === "completed") {
        if (intervalRef.current) clearInterval(intervalRef.current);
        onComplete(jobId);
      } else if (result.status === "failed") {
        if (intervalRef.current) clearInterval(intervalRef.current);
        onError(result.errorMessage ?? "Processing failed. Please try again.");
      }
    }

    poll();
    intervalRef.current = setInterval(poll, 2000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  const currentPhase = job?.currentPhase ?? null;
  const progress = job?.progress ?? 0;
  const currentPhaseIndex = currentPhase ? PHASE_ORDER.indexOf(currentPhase) : -1;

  if (job?.status === "failed") {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brick-500/15 text-sm font-bold text-brick-400">
          !
        </span>
        <div>
          <p className="text-sm font-semibold text-ink">Processing failed</p>
          <p className="mt-1 max-w-sm text-xs text-ink-subtle">
            {job.errorMessage ?? "Something went wrong. Please try again."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-quiet mt-1 cursor-pointer px-4 py-2 text-xs"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="relative flex flex-col items-center justify-center gap-5 overflow-hidden rounded-xl border border-line bg-canvas px-6 py-11">
        {/* Scaled watermelon loader preserving exact pixel mask ratios */}
        <div className="flex h-[56px] w-[112px] items-center justify-center">
          <div
            className="watermelon-loader origin-center scale-125"
            role="status"
            aria-label={getPhaseLabel(currentPhase)}
          />
        </div>

        <div className="flex flex-col items-center gap-1.5 text-center">
          <span className="numeric text-3xl font-semibold tracking-tight text-ink">
            {progress}
            <span className="ml-0.5 text-base font-normal text-ink-subtle">%</span>
          </span>
          <span className="text-xs font-medium text-ink-muted">
            {getPhaseLabel(currentPhase)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {PHASES.map((phase, index) => {
          const isCompleted = currentPhaseIndex > index;
          const isActive = currentPhaseIndex === index;
          return (
            <div
              key={phase.id}
              className={`flex flex-col items-center gap-1.5 rounded-lg border p-2.5 text-center transition-colors ${
                isActive
                  ? "border-brand bg-brand-wash text-brand"
                  : isCompleted
                    ? "border-line bg-surface-2 text-ink"
                    : "border-line bg-surface text-ink-faint"
              }`}
            >
              {isCompleted ? <CheckCircle className="h-3.5 w-3.5 text-moss-400" /> : phase.icon}
              <span className="text-[11px] font-medium">{phase.label}</span>
            </div>
          );
        })}
      </div>

      <div className="relative h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div
          className="h-full rounded-full bg-brand transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
        <div className="animate-shimmer absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
      </div>

      <p className="text-center text-xs text-ink-faint">
        Running locally on your machine — keep this tab open.
      </p>
    </div>
  );
}
