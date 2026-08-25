import { NextResponse } from "next/server";
import { getSearches, saveSearches, getFeed, appendFeedPosts } from "@/lib/store";
import { advancedSearch, buildBoundedQuery, buildStartTime } from "@/lib/xapi";

// Runs every active search against the official X API, dedupes against
// what's already in the feed, and stores any new matches. Called by the
// client's "check now" button / auto-poll timer, and optionally by the
// scheduled Netlify function in the background.
export async function POST() {
  const bearerToken = process.env.X_API_BEARER_TOKEN;
  if (!bearerToken) {
    return NextResponse.json(
      { error: "X_API_BEARER_TOKEN is not set in environment variables." },
      { status: 500 }
    );
  }

  const searches = await getSearches();
  const feed = await getFeed();
  const existingIds = new Set(feed.map((p) => p.id));

  let newMatches = [];

  for (const s of searches) {
    if (!s.active) continue;

    const sinceUnixSeconds = s.lastCheckedAt
      ? Math.floor(new Date(s.lastCheckedAt).getTime() / 1000)
      : null;
    const boundedQuery = buildBoundedQuery(s.query);
    const startTime = buildStartTime(sinceUnixSeconds);

    try {
      const { tweets } = await advancedSearch(boundedQuery, bearerToken, {
        startTime,
      });

      for (const t of tweets) {
        if (existingIds.has(t.id)) continue;
        existingIds.add(t.id);
        newMatches.push({ ...t, matchedSearch: s.label });
      }

      s.lastCheckedAt = new Date().toISOString();
    } catch (err) {
      console.error(`Poll failed for search "${s.label}":`, err.message);
    }
  }

  if (newMatches.length) {
    await appendFeedPosts(newMatches);
  }
  await saveSearches(searches);

  return NextResponse.json({ newMatches: newMatches.length });
}
