import { requestSchema } from "@/agent/schemas";
import { runAgent } from "@/agent/run";
import { guard } from "@/lib/guard";
export async function POST(req: Request) {
  const error = guard(req, "application/json", 600000);
  if (error) return error;
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: "Check slide and message lengths." },
      { status: 400 },
    );
  try {
    const execute = () => runAgent(parsed.data, req.signal);
    if (!process.env.LMNR_PROJECT_API_KEY)
      return Response.json(await execute());
    const { observe } = await import("@lmnr-ai/lmnr");
    return Response.json(
      await observe(
        {
          name: "podium." + parsed.data.mode,
          ignoreInput: true,
          ignoreOutput: true,
        },
        execute,
      ),
    );
  } catch {
    return Response.json(
      {
        error:
          "Couldn’t generate a response. Check model access or try a shorter request.",
      },
      { status: 502 },
    );
  }
}
