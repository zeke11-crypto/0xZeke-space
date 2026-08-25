import { NextResponse } from "next/server";
import { getSearches, saveSearches } from "@/lib/store";
import { naturalLanguageToQuery } from "@/lib/nlparse";

export const dynamic = "force-dynamic";

export async function GET() {
  const searches = await getSearches();
  return NextResponse.json({ searches });
}

// Create a new saved search. Body: { label, mode: "nl"|"keyword", input }
// Note: the stored `query` is the base operator string only. The
// -is:retweet exclusion is applied at poll time (see lib/xapi.js
// buildBoundedQuery), and the since-bound is applied via the API's
// start_time parameter (see buildStartTime), not embedded in the query —
// so they always reflect the most recent check regardless of when the
// search was created.
export async function POST(req) {
  const body = await req.json();
  const { label, mode, input } = body;

  if (!input || !input.trim()) {
    return NextResponse.json({ error: "Search text is required" }, { status: 400 });
  }

  const query =
    mode === "nl"
      ? await naturalLanguageToQuery(input, process.env.ANTHROPIC_API_KEY)
      : input.trim();

  const searches = await getSearches();
  const newSearch = {
    id: crypto.randomUUID(),
    label: label?.trim() || input.trim().slice(0, 60),
    mode: mode === "nl" ? "nl" : "keyword",
    input: input.trim(),
    query,
    active: true,
    createdAt: new Date().toISOString(),
    lastCheckedAt: null,
  };

  searches.unshift(newSearch);
  await saveSearches(searches);

  return NextResponse.json({ search: newSearch });
}

// Update a search (toggle active, edit label/input). Body: { id, ...patch }
export async function PATCH(req) {
  const body = await req.json();
  const { id, ...patch } = body;

  const searches = await getSearches();
  const idx = searches.findIndex((s) => s.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Search not found" }, { status: 404 });
  }

  // If the input text changed, re-derive the query.
  if (patch.input && patch.input !== searches[idx].input) {
    patch.query =
      searches[idx].mode === "nl"
        ? await naturalLanguageToQuery(patch.input, process.env.ANTHROPIC_API_KEY)
        : patch.input;
  }

  searches[idx] = { ...searches[idx], ...patch };
  await saveSearches(searches);

  return NextResponse.json({ search: searches[idx] });
}

// Delete a search. Body: { id }
export async function DELETE(req) {
  const { id } = await req.json();
  const searches = await getSearches();
  const filtered = searches.filter((s) => s.id !== id);
  await saveSearches(filtered);
  return NextResponse.json({ ok: true });
}
