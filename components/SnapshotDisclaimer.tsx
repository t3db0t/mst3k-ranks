import {
  THREAD_SNAPSHOT_FETCHED_AT,
  formatThreadSnapshotTimestamp,
} from "@/lib/reddit";

export function SnapshotDisclaimer() {
  return (
    <>
      Data is from a snapshot taken{" "}
      <time dateTime={THREAD_SNAPSHOT_FETCHED_AT} className="whitespace-nowrap">
        {formatThreadSnapshotTimestamp()}
      </time>
      . Reddit is blocking new fetches.
    </>
  );
}
