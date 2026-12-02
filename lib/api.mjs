import { analyze } from "./analyzer.mjs";
export const channels = ["SMS", "Email", "WhatsApp", "Social media", "Other"];
export function validateScan(body) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Provide a JSON object.");
  if (
    typeof body.text !== "string" ||
    !body.text.trim() ||
    body.text.length > 10000
  )
    throw new Error("Message must contain 1–10,000 characters.");
  if (body.channel !== undefined && !channels.includes(body.channel))
    throw new Error("Unsupported channel.");
  if (
    body.claimedBrand !== undefined &&
    (typeof body.claimedBrand !== "string" || body.claimedBrand.length > 60)
  )
    throw new Error("Invalid brand.");
  if (body.reputation !== undefined && typeof body.reputation !== "boolean")
    throw new Error("Invalid reputation option.");
  return {
    text: body.text,
    channel: body.channel || "Other",
    claimedBrand: body.claimedBrand || "",
    reputation: body.reputation === true,
  };
}
export function runBatch(body) {
  if (
    !body ||
    !Array.isArray(body.items) ||
    !body.items.length ||
    body.items.length > 25
  )
    throw new Error("Provide 1–25 messages.");
  return body.items.map((item, index) => {
    try {
      const x = validateScan(typeof item === "string" ? { text: item } : item);
      return { index, result: analyze(x.text, x) };
    } catch (e) {
      return { index, error: e.message };
    }
  });
}
export async function readJson(request, maxBytes = 300000) {
  if (!request.headers.get("content-type")?.includes("application/json"))
    throw new Error("Content-Type must be application/json.");
  if (Number(request.headers.get("content-length")) > maxBytes)
    throw new Error("Request is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Request body is required.");
  let size = 0;
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("Request is too large.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("Invalid JSON.");
  }
}
export function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}
