import { experimental_transcribe as transcribe } from "ai";
import { openai } from "@ai-sdk/openai";
import { guard } from "@/lib/guard";
export async function POST(req: Request) {
  const error = guard(req, "audio/", 20000000);
  if (error) return error;
  try {
    const result = await transcribe({
      model: openai.transcription("whisper-1"),
      audio: new Uint8Array(await req.arrayBuffer()),
      abortSignal: req.signal,
      maxRetries: 0,
    });
    if (!result.text.trim()) throw Error();
    return Response.json({ text: result.text });
  } catch {
    return new Response(null, { status: 502 });
  }
}
