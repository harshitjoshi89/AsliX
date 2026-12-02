import { analyze } from "../../../lib/analyzer.mjs";
import { validateScan, readJson, json, sameOrigin } from "../../../lib/api.mjs";
import { lookupReputation } from "../../../lib/reputation.mjs";
export const runtime = "nodejs";
export const maxDuration = 30;
export async function POST(request) {
  if (!sameOrigin(request))
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  let input;
  try {
    input = validateScan(await readJson(request, 50000));
  } catch (e) {
    return json({ error: e.message }, 400);
  }
  let result;
  try {
    result = analyze(input.text, input);
  } catch (e) {
    return json({ error: e.message }, 400);
  }
  if (input.reputation) {
    if (!process.env.VIRUSTOTAL_API_KEY)
      result.reputation = { status: "not-configured", reports: [] };
    else {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
        key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      const token = request.headers
        .get("authorization")
        ?.replace(/^Bearer /, "");
      if (!url || !key || !token)
        return json(
          { error: "Sign in to use external reputation checks." },
          401,
        );
      const { createClient } = await import("@supabase/supabase-js");
      const db = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: "Bearer " + token } },
      });
      const { data, error } = await db.auth.getUser(token);
      if (error || !data.user)
        return json({ error: "Your session expired. Sign in again." }, 401);
      const quota = await db.rpc("consume_reputation_quota");
      if (quota.error || quota.data !== true)
        return json(
          {
            error:
              "External lookup allowance reached or database quota function is not configured. Try a standard scan.",
          },
          429,
        );
      result.reputation = await lookupReputation(
        result.domains,
        process.env.VIRUSTOTAL_API_KEY,
      );
    }
  }
  return json({ result });
}
