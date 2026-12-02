export async function GET() {
  return Response.json(
    {
      engine: "cda-1.0.0",
      model: "Transparent rule-based analysis",
      reputationConfigured: !!process.env.VIRUSTOTAL_API_KEY,
      cloudConfigured: !!(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
