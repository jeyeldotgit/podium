import { toolDefinitions, voiceInstructions } from "@/agent/tools";
import { guard } from "@/lib/guard";

export async function POST(req: Request) {
  const error = guard(req, "application/sdp", 64000);
  if (error) return error;
  const sdp = await req.text();
  if (!sdp.startsWith("v=0") || !sdp.includes("m=audio"))
    return Response.json({ error: "Invalid audio offer." }, { status: 400 });
  const session = {
    type: "realtime",
    model: process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2.1",
    instructions: voiceInstructions,
    tools: toolDefinitions(),
    parallel_tool_calls: false,
    audio: {
      input: {
        turn_detection: {
          type: "server_vad",
          create_response: false,
          interrupt_response: false,
          prefix_padding_ms: 300,
          silence_duration_ms: 400,
        },
      },
      output: { voice: "marin" },
    },
  };
  const form = new FormData();
  form.set("session", JSON.stringify(session));
  form.set("sdp", sdp);
  try {
    const response = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY },
      body: form,
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(15000)]),
    });
    if (!response.ok)
      return Response.json(
        {
          error:
            response.status === 429
              ? "Realtime limit reached. Check your quota or retry later."
              : "Voice connection failed. Check Realtime model access and API configuration.",
        },
        { status: 502 },
      );
    return new Response(await response.text(), {
      headers: {
        "Content-Type": "application/sdp",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json(
      { error: "Could not reach the voice service. Try again." },
      { status: 502 },
    );
  }
}
