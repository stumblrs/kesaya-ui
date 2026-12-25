import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const API_URL = process.env.KESAYA_API_URL;
const API_KEY = process.env.KESAYA_API_KEY ?? "";

type Turn = { role: "user" | "assistant"; content: string };

export async function POST(req: Request) {
  if (!API_URL) {
    return NextResponse.json(
      { error: "Ndo, Kesaya adịghị n'ịntanetị ugbu a. Biko nwaa ọzọ n'oge na-adịghị anya." },
      { status: 503 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Ndo, ozi gị adịghị nke ọma. Biko dee ya ọzọ ma ziga." },
      { status: 400 },
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1000) {
    return NextResponse.json(
      { error: "Biko dee ozi nwere mkpụrụedemede 1 ruo 1000." },
      { status: 400 },
    );
  }

  const history = Array.isArray(body.history)
    ? (body.history as Turn[])
        .filter((t) => (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
        .slice(-20)
        .map((t) => ({ role: t.role, content: t.content.slice(0, 2000) }))
    : [];

  const clamp = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

  const payload: Record<string, unknown> = {
    message,
    history,
    thinking: body.thinking !== false,
    temperature: clamp(body.temperature, 0.05, 1.5, 0.45),
    top_k: Math.round(clamp(body.top_k, 1, 200, 20)),
    top_p: clamp(body.top_p, 0.01, 1, 0.85),
    max_new_tokens: Math.round(clamp(body.max_new_tokens, 1, 400, 160)),
  };
  if (typeof body.seed === "number" && Number.isInteger(body.seed) && body.seed >= 0 && body.seed <= 2147483647) {
    payload.seed = body.seed;
  }

  try {
    const upstream = await fetch(`${API_URL.replace(/\/$/, "")}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": API_KEY,
        "ngrok-skip-browser-warning": "true",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(55_000),
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Ndo, enwere obere nsogbu mgbe Kesaya na-aza. Biko nwaa ọzọ." },
        { status: 502 },
      );
    }
    return NextResponse.json(data);
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return NextResponse.json(
      {
        error: timedOut
          ? "Ndo, Kesaya weere ogologo oge karịa ka a tụrụ anya. Biko nwaa ọzọ."
          : "Ndo, enweghị ike ijikọ na Kesaya ugbu a. Biko nwaa ọzọ n'oge na-adịghị anya.",
      },
      { status: 504 },
    );
  }
}
