// Shapes shared by the AI Posts server code and the page. Safe to import from
// the browser — no keys or server modules here.

export const PLATFORMS = ["facebook", "instagram"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const POST_STATUSES = ["draft", "scheduled", "publishing", "posted", "failed"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

/** A post the assistant proposes in the chat, before it joins the queue. */
export type PostDraft = {
  caption: string;
  /** Relative path under /uploads, or null for a text-only post. */
  image_url: string | null;
  /** What the image was generated from, so it can be regenerated or tweaked. */
  image_prompt: string | null;
  /** Why no image came back, in words a customer can act on. */
  image_error: string | null;
  platforms: Platform[];
  /** ISO timestamp the assistant suggests; the user can change it. */
  scheduled_at: string | null;
};

export type PlatformResult = {
  ok: boolean;
  id?: string;
  url?: string;
  error?: string;
  /** The Page's name when it was published, for showing the result. */
  page_name?: string;
};

/** Results keyed "<page id>:<platform>", one per Page and platform. */
export type PostResults = Record<string, PlatformResult>;

export function resultKey(pageId: string, platform: Platform): string {
  return `${pageId}:${platform}`;
}

/** Where a post stands across all its Pages and platforms. */
export function summarizeResults(
  pageIds: string[],
  platforms: Platform[],
  results: PostResults,
): { allOk: boolean; anyOk: boolean; failures: string[] } {
  const failures: string[] = [];
  let okCount = 0;
  let total = 0;
  for (const pageId of pageIds) {
    for (const platform of platforms) {
      total++;
      const r = results[resultKey(pageId, platform)];
      if (r?.ok) okCount++;
      else {
        const where = r?.page_name
          ? `${r.page_name} · ${PLATFORM_LABELS[platform]}`
          : PLATFORM_LABELS[platform];
        failures.push(`${where}: ${r?.error ?? "failed"}`);
      }
    }
  }
  return { allOk: total > 0 && okCount === total, anyOk: okCount > 0, failures };
}

export type AiPost = {
  id: string;
  workspace_id: string;
  /** Empty means the workspace's first connected Page. */
  page_ids: string[];
  caption: string;
  image_url: string | null;
  image_prompt: string | null;
  platforms: Platform[];
  scheduled_at: string | null;
  status: PostStatus;
  results: PostResults;
  error: string | null;
  approved_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ChatMessage = {
  id: string;
  thread_id: string;
  role: "user" | "assistant";
  content: string;
  image_url: string | null;
  draft: PostDraft | null;
  post_id: string | null;
  created_at: string;
};

/** A Facebook Page connected in Settings → Integrations, and what AI Posts
 *  may do with it. No tokens — safe for the browser. */
export type PostTarget = {
  page_id: string;
  page_name: string | null;
  /** Connected as a Messenger channel, so there is a token for the Page. */
  facebook: boolean;
  /** Linked Instagram business account connected as an Instagram channel. */
  ig_username: string | null;
  instagram: boolean;
  /** Whether the connection allows posting. null when Meta couldn't be asked. */
  can_post_facebook: boolean | null;
  can_post_instagram: boolean | null;
};

export const PLATFORM_LABELS: Record<Platform, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
};

export const STATUS_LABELS: Record<PostStatus, string> = {
  draft: "Draft",
  scheduled: "Approved · Scheduled",
  publishing: "Publishing",
  posted: "Posted",
  failed: "Failed",
};

/** Instagram rejects a post without an image; Facebook takes either. */
export function platformProblem(platforms: Platform[], hasImage: boolean): string | null {
  if (platforms.length === 0) return "Pick at least one platform.";
  if (platforms.includes("instagram") && !hasImage) {
    return "Instagram needs an image. Add one, or post to Facebook only.";
  }
  return null;
}

// Facebook allows far more, but Instagram cuts captions at 2,200 characters and
// one post goes to both.
export const MAX_CAPTION_LENGTH = 2200;

/** What stops this Page posting, in words a customer can act on — or null. */
export function targetProblem(target: PostTarget | undefined): string | null {
  if (!target) return null;
  const fbBlocked = target.facebook && target.can_post_facebook === false;
  const igBlocked = target.instagram && target.can_post_instagram === false;
  if (fbBlocked && (igBlocked || !target.instagram)) {
    return "This Page isn't allowed to post yet. Reconnect it in Settings → Integrations and allow posting.";
  }
  if (igBlocked)
    return "Instagram posting isn't allowed yet. Reconnect Instagram in Settings → Integrations.";
  if (fbBlocked)
    return "Facebook posting isn't allowed yet. Reconnect Messenger in Settings → Integrations.";
  return null;
}

export function pageName(t: PostTarget): string {
  return t.page_name ?? t.ig_username ?? t.page_id;
}

/** A short name for a selection: the Page itself, "3 Pages" or "All 10 Pages". */
export function selectionLabel(targets: PostTarget[], value: string[]): string {
  if (value.length === 1) {
    const t = targets.find((x) => x.page_id === value[0]);
    return t ? pageName(t) : "1 Page";
  }
  if (value.length === targets.length && targets.length > 1) return `All ${targets.length} Pages`;
  return `${value.length} Pages`;
}
