import { NextResponse } from "next/server";
import { getFeed } from "@/lib/store";

export const dynamic = "force-dynamic";

// Returns all matched posts across every search, newest first.
export async function GET() {
  const feed = await getFeed();
  return NextResponse.json({ feed });
}
