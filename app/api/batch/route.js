import { runBatch, readJson, json, sameOrigin } from "../../../lib/api.mjs";
export async function POST(request) {
  if (!sameOrigin(request))
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  try {
    return json({ results: runBatch(await readJson(request)) });
  } catch (e) {
    return json({ error: e.message }, 400);
  }
}
