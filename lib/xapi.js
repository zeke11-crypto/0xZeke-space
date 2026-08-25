// Wrapper around the official X API v2 "recent search" endpoint — real
// posts from the last 7 days, authenticated with an App-only OAuth2 Bearer
// Token from the X Developer Portal (developer.x.com).
// Docs: https://developer.x.com/en/docs/x-api/tweets/search/api-reference/get-tweets-search-recent
//
// Recent search requires at least the Basic (paid) access tier — the free
// tier does not include search access at all.

const BASE_URL = "https://api.x.com/2/tweets/search/recent";

/**
 * Run a recent-search query against the official X API.
 * @param {string} query - advanced-search operator string (max 512 chars)
 * @param {string} bearerToken - App-only OAuth2 Bearer Token
 * @param {object} [opts]
 * @param {string} [opts.startTime] - ISO8601 lower bound, from buildStartTime()
 * @param {string} [opts.nextToken] - pagination token from a previous response
 * @param {number} [opts.maxResults=25] - 10-100
 * @returns {Promise<{tweets: Array, next_cursor: string|null, has_next_page: boolean}>}
 */
export async function advancedSearch(query, bearerToken, opts = {}) {
  if (!bearerToken) {
    throw new Error(
      "Missing X API bearer token. Set X_API_BEARER_TOKEN in your environment."
    );
  }

  const params = new URLSearchParams({
    query,
    max_results: String(opts.maxResults || 25),
    "tweet.fields": "created_at,public_metrics",
    expansions: "author_id",
    "user.fields": "username,name",
  });
  if (opts.startTime) params.set("start_time", opts.startTime);
  if (opts.nextToken) params.set("next_token", opts.nextToken);

  const res = await fetch(`${BASE_URL}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${bearerToken}` },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`X API request failed (${res.status}): ${body.slice(0, 300)}`);
  }

  const data = await res.json();
  const users = new Map((data.includes?.users || []).map((u) => [u.id, u]));

  // Normalize the shape the rest of the app relies on.
  const tweets = (data.data || []).map((t) => {
    const user = users.get(t.author_id);
    return {
      id: t.id,
      text: t.text,
      url: `https://x.com/${user?.username || "i"}/status/${t.id}`,
      author: user?.username || "unknown",
      authorName: user?.name || user?.username || "unknown",
      createdAt: t.created_at,
      likeCount: t.public_metrics?.like_count ?? 0,
      retweetCount: t.public_metrics?.retweet_count ?? 0,
      replyCount: t.public_metrics?.reply_count ?? 0,
    };
  });

  return {
    tweets,
    next_cursor: data.meta?.next_token || null,
    has_next_page: !!data.meta?.next_token,
  };
}

/**
 * Build a bounded advanced-search query: base query + a retweet exclusion.
 * The "since" bound is applied via the `start_time` request parameter (see
 * buildStartTime), not a query operator — the official API has no
 * since_time operator.
 * @param {string} baseQuery
 */
export function buildBoundedQuery(baseQuery) {
  let q = baseQuery.trim();
  if (!/-is:retweet/.test(q)) q += " -is:retweet";
  return q;
}

/**
 * Convert a "last checked" unix-seconds timestamp into a `start_time` the
 * API will accept: ISO8601, clamped inside the recent-search window (last 7
 * days) and at least 10 seconds in the past, since the API rejects times
 * too close to "now".
 * @param {number|null} sinceUnixSeconds
 * @returns {string|undefined}
 */
export function buildStartTime(sinceUnixSeconds) {
  if (!sinceUnixSeconds) return undefined;
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000 + 60_000;
  const tenSecondsAgoMs = Date.now() - 10_000;
  const clampedMs = Math.min(
    Math.max(sinceUnixSeconds * 1000, sevenDaysAgoMs),
    tenSecondsAgoMs
  );
  return new Date(clampedMs).toISOString();
}
