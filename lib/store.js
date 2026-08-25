// Persistence layer built on Netlify Blobs — free, and unlike a plain
// serverless function's local disk, it actually survives between
// invocations. Two stores: "searches" (your saved queries) and "feed"
// (matched posts + a seen-ID set for dedup).
//
// Locally (outside Netlify) this falls back to a JSON file on disk so you
// can develop with `next dev` before ever deploying.

import { getStore } from "@netlify/blobs";
import { promises as fs } from "fs";
import path from "path";

const isNetlify = !!process.env.NETLIFY;
const LOCAL_DIR = path.join(process.cwd(), ".local-data");

async function readLocal(name, fallback) {
  try {
    const raw = await fs.readFile(path.join(LOCAL_DIR, `${name}.json`), "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function writeLocal(name, value) {
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(
    path.join(LOCAL_DIR, `${name}.json`),
    JSON.stringify(value, null, 2)
  );
}

async function getJSON(storeName, key, fallback) {
  if (isNetlify) {
    const store = getStore(storeName);
    const val = await store.get(key, { type: "json" });
    return val ?? fallback;
  }
  return readLocal(`${storeName}__${key}`, fallback);
}

async function setJSON(storeName, key, value) {
  if (isNetlify) {
    const store = getStore(storeName);
    await store.setJSON(key, value);
    return;
  }
  await writeLocal(`${storeName}__${key}`, value);
}

// ---- Searches ----

export async function getSearches() {
  return getJSON("zeke-searches", "all", []);
}

export async function saveSearches(searches) {
  await setJSON("zeke-searches", "all", searches);
}

// ---- Feed ----

export async function getFeed() {
  return getJSON("zeke-feed", "posts", []);
}

export async function saveFeed(feed) {
  await setJSON("zeke-feed", "posts", feed);
}

export async function getSeenIds() {
  return getJSON("zeke-feed", "seen-ids", []);
}

export async function appendFeedPosts(newPosts) {
  const [feed, seenIds] = await Promise.all([getFeed(), getSeenIds()]);
  const seenSet = new Set(seenIds);

  const fresh = newPosts.filter((p) => !seenSet.has(p.id));
  if (fresh.length === 0) return { added: 0 };

  fresh.forEach((p) => seenSet.add(p.id));
  const merged = [...fresh, ...feed].slice(0, 500); // cap stored feed size

  await Promise.all([
    setJSON("zeke-feed", "posts", merged),
    setJSON("zeke-feed", "seen-ids", [...seenSet].slice(-5000)),
  ]);

  return { added: fresh.length };
}
