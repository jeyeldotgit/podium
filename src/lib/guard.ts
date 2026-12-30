export function guard(req: Request, type: string, max: number) {
  if (
    !req.headers.get("content-type")?.startsWith(type) ||
    Number(req.headers.get("content-length") ?? Infinity) > max
  )
    return Response.json(
      { error: "Invalid format or request too large." },
      { status: 413 },
    );
  if (req.headers.get("sec-fetch-site") === "cross-site")
    return new Response(null, { status: 403 });
  if (!process.env.OPENAI_API_KEY)
    return Response.json(
      {
        error:
          "AI is offline. Set OPENAI_API_KEY in .env.local and restart Podium.",
      },
      { status: 503 },
    );
  if (overBudget())
    return Response.json(
      { error: "Too many requests. Try again in one minute." },
      { status: 429 },
    );
}

// A single-user workspace budget per server process. Shared deployments need per-user limits.
let windowStart = 0;
let count = 0;
export function overBudget() {
  const now = Date.now();
  if (now - windowStart >= 60000) {
    windowStart = now;
    count = 0;
  }
  return ++count > 15;
}
