// Optional background poller. Runs on Netlify's schedule (see the `config`
// export below) and just calls the app's own /api/poll route, so all the
// actual logic stays in one place (app/api/poll/route.js).
//
// This is what gets you "near-real-time" checking even when nobody has the
// dashboard open in a browser tab. Without this, polling only happens while
// someone's viewing the page (still fine for demo/review purposes).

export default async (req) => {
  const siteUrl = process.env.URL || process.env.DEPLOY_URL;
  if (!siteUrl) {
    console.error("No site URL available to call /api/poll");
    return new Response("Missing site URL", { status: 500 });
  }

  const res = await fetch(`${siteUrl}/api/poll`, { method: "POST" });
  const body = await res.text();
  console.log(`Scheduled poll: ${res.status} ${body}`);

  return new Response("ok");
};

// Every 10 minutes. Adjust to taste — Netlify's free tier scheduled
// functions are generous enough for this cadence.
export const config = {
  schedule: "*/10 * * * *",
};
