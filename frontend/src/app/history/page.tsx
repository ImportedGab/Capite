import Link from "next/link";
import { Film, Plus } from "lucide-react";
import { getCaptionJobs } from "~/actions/captions";
import { CaptionJobCard } from "~/components/caption-job-card";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "History",
};

export default async function HistoryPage() {
  const jobs = await getCaptionJobs();

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-xl font-semibold text-ink">History</h1>
          <p className="mt-1 text-xs text-ink-subtle">
            {jobs.length === 0
              ? "Captioned videos appear here."
              : `${jobs.length} ${jobs.length === 1 ? "project" : "projects"} on this machine`}
          </p>
        </div>

        <Link
          href="/"
          className="btn-accent inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          New Video
        </Link>
      </div>

      {jobs.length === 0 ? (
        <div className="surface-well flex flex-col items-center justify-center gap-3 border-dashed py-20 text-center">
          <div className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-surface">
            <Film className="h-5 w-5 text-ink-faint" />
          </div>
          <div>
            <p className="text-sm font-medium text-ink">No projects yet</p>
            <p className="mt-1 text-xs text-ink-faint">
              Drop a video in the Studio to generate captions.
            </p>
          </div>
          <Link
            href="/"
            className="btn-accent mt-1 inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            Open Studio
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {jobs.map((job) => (
            <CaptionJobCard key={job.id} job={job} />
          ))}
        </div>
      )}
    </section>
  );
}
