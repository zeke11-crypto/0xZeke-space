import { NextResponse } from "next/server";
import { getSearches, saveSearches, appendFeedPosts } from "@/lib/store";
import { advancedSearch, buildBoundedQuery } from "@/lib/twitterapi";

// Triggered either by the "Check now" button or a scheduled function.
// Runs every active search against TwitterAPI.io, tags results with which
// saved search matched, dedupes against the seen-ID set, and stores fresh
// posts in the feed.
export async function POST() {
  const apiKey = process.env.TWITTERAPI_IO_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "TWITTERAPI_IO_KEY is not set in the environment." },
      { status: 500 }
    );
  }

  const searches = await getSearches();
  const active = searches.filter((s) => s.active);

  let totalAdded = 0;
  const results = [];

  for (const search of active) {
    try {
      const sinceUnix = search.lastCheckedAt
        ? Math.floor(new Date(search.lastCheckedAt).getTime() / 1000)
        : null;
      const boundedQuery = buildBoundedQuery(search.query, sinceUnix);

      const { tweets } = await advancedSearch(boundedQuery, apiKey, {
        queryType: "Latest",
      });

      const tagged = tweets.map((t) => ({ ...t, matchedSearch: search.label }));
      const { added } = await appendFeedPosts(tagged);

      totalAdded += added;
      results.push({ id: search.id, label: search.label, found: tweets.length, added });

      search.lastCheckedAt = new Date().toISOString();
    } catch (err) {
      results.push({ id: search.id, label: search.label, error: String(err.message || err) });
    }
  }

  await saveSearches(searches);

  return NextResponse.json({ totalAdded, results, checkedAt: new Date().toISOString() });
}
