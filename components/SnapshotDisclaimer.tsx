import {
  THREAD_SNAPSHOT_FETCHED_AT,
  THREAD_SNAPSHOT_PATH,
  formatThreadSnapshotTimestamp,
} from "@/lib/reddit";

export function SnapshotDisclaimer() {
  return (
    <>
      Data is from a{" "}
      <a
        href={THREAD_SNAPSHOT_PATH}
        className="underline hover:text-zinc-950 dark:hover:text-zinc-50"
      >
        snapshot
      </a>{" "}
      taken{" "}
      <time dateTime={THREAD_SNAPSHOT_FETCHED_AT} className="whitespace-nowrap">
        {formatThreadSnapshotTimestamp()}
      </time>
      . Reddit is blocking new fetches.
    </>
  );
}
