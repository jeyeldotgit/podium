export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.LMNR_PROJECT_API_KEY
  ) {
    const { Laminar } = await import("@lmnr-ai/lmnr");
    Laminar.initialize({
      projectApiKey: process.env.LMNR_PROJECT_API_KEY,
      instrumentModules: {},
    });
  }
}
