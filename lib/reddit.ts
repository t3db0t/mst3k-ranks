/**
 * Reddit JSON API: flattens the comment tree.
 *
 * Live fetches from Reddit (and the Cloudflare Worker previously used as a
 * proxy) return HTTP 403 from datacenter IPs, including Vercel. Reddit's
 * block page is "blocked due to a network policy" / "blocked by network
 * security". The poll thread is archived, so production uses a snapshot of
 * the comment tree. Set REDDIT_THREAD_URL to try a live fetch first.
 */

import snapshot from "@/data/thread-snapshot.json";

export interface RedditComment {
  id: string;
  author: string;
  body: string;
  replies: RedditComment[];
}

interface RedditThing {
  kind: string;
  data: {
    id?: string;
    author?: string;
    body?: string;
    body_html?: string;
    replies?: "" | { data: { children: RedditThing[] } };
    children?: RedditThing[];
  };
}

export const THREAD_URL =
  process.env.REDDIT_THREAD_URL ?? "https://blue-tree-dd17.t3db0t.workers.dev";

export const THREAD_SNAPSHOT_FETCHED_AT = snapshot.fetchedAt;
export const THREAD_SNAPSHOT_PATH = "/thread-snapshot.json";

export function formatThreadSnapshotTimestamp(
  iso: string = THREAD_SNAPSHOT_FETCHED_AT,
): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

export interface FetchThreadResult {
  comments: RedditComment[];
  /** Total comment count including deleted/removed (matches Reddit’s UI count) */
  totalCommentCount: number;
}

const REDDIT_USER_AGENT =
  "Mozilla/5.0 (compatible; MST3KPollAnalyzer/1.0; +https://github.com/t3db0t/mst3k-ranks)";

function parseCommentListing(children: RedditThing[]): FetchThreadResult {
  const totalCommentCount = countAllComments(children);
  const comments = flattenComments(children);
  return { comments, totalCommentCount };
}

function snapshotResult(): FetchThreadResult {
  const children = snapshot.children as RedditThing[];
  const parsed = parseCommentListing(children);
  const reported = snapshot.reportedCommentCount;
  return {
    comments: parsed.comments,
    // Prefer Reddit's reported total (includes deleted/removed not in the dump)
    totalCommentCount:
      typeof reported === "number" && reported > parsed.totalCommentCount
        ? reported
        : parsed.totalCommentCount,
  };
}

async function fetchLiveThread(url: string): Promise<FetchThreadResult | null> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": REDDIT_USER_AGENT,
      Accept: "application/json",
    },
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(
      `Reddit fetch failed: ${res.status} from ${url}` +
        (body ? ` body=${body.slice(0, 200).replace(/\s+/g, " ")}` : ""),
    );
    return null;
  }

  const json = await res.json();
  const children = json[1]?.data?.children as RedditThing[] | undefined;
  if (!children) {
    console.error(`Reddit fetch from ${url} had no comment listing; using snapshot`);
    return null;
  }

  return parseCommentListing(children);
}

export async function fetchThread(): Promise<FetchThreadResult> {
  // Only hit the network when an override URL is set. The default Worker and
  // Reddit JSON endpoints 403 from Vercel, which would add latency on every SSR.
  if (process.env.REDDIT_THREAD_URL) {
    try {
      const live = await fetchLiveThread(THREAD_URL);
      if (live && live.comments.length > 0) return live;
    } catch (err) {
      console.error("Reddit live fetch error; using snapshot", err);
    }
  }

  return snapshotResult();
}

/** Count every t1 (comment) node in the tree, including deleted/removed */
function countAllComments(things: RedditThing[]): number {
  let n = 0;
  for (const thing of things) {
    if (thing.kind !== "t1") continue;
    n += 1;
    const data = thing.data;
    if (data?.replies && typeof data.replies === "object") {
      n += countAllComments(data.replies.data?.children ?? []);
    }
  }
  return n;
}

function flattenComments(things: RedditThing[]): RedditComment[] {
  const result: RedditComment[] = [];

  for (const thing of things) {
    const data = thing.data;
    if (thing.kind !== "t1" || !data) continue;
    if (data.author === "[deleted]" || data.author === "[removed]") continue;
    if (data.body === "[deleted]" || data.body === "[removed]") continue;

    const replies =
      data.replies && typeof data.replies === "object"
        ? flattenComments(data.replies.data?.children ?? [])
        : [];

    result.push({
      id: data.id ?? "",
      author: data.author ?? "[unknown]",
      body: data.body ?? "",
      replies,
    });
  }

  return result;
}

/** Recursively collect all comment bodies (including nested replies) */
export function getAllCommentBodies(comments: RedditComment[]): string[] {
  const bodies: string[] = [];
  function walk(cs: RedditComment[]) {
    for (const c of cs) {
      bodies.push(c.body);
      if (c.replies.length) walk(c.replies);
    }
  }
  walk(comments);
  return bodies;
}
