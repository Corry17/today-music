import { providerStatus } from "@/lib/music/status";

export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  const result = await providerStatus(provider);
  const headers = { "Cache-Control": "private, no-store, max-age=0" };
  if (!result)
    return Response.json(
      { code: "UNKNOWN_PROVIDER" },
      { status: 404, headers },
    );
  return Response.json(result, { headers });
}
