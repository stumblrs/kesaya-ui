import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.KESAYA_API_URL;
  if (!url) return NextResponse.json({ status: "unconfigured" }, { status: 503 });
  try {
    const r = await fetch(`${url.replace(/\/$/, "")}/health`, {
      headers: { "ngrok-skip-browser-warning": "true" },
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    const data = await r.json();
    return NextResponse.json(data, { status: r.ok ? 200 : 502 });
  } catch {
    return NextResponse.json({ status: "offline" }, { status: 502 });
  }
}
