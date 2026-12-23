/* Ліміти запитів (bindings API_LIMIT, AUTH_FAIL_LIMIT, WEBHOOK_LIMIT у wrangler.jsonc), кожен рахується окремо.
   null — можна далі, інакше готова відповідь 429. Cloudflare рахує на своєму вузлі й приблизно: це захист від зливи, не точний лічильник. */
import { json } from "./shared.js";

const PERIOD = 60; // simple.period у wrangler.jsonc

export async function overLimit(binding, request, path) {
  if (!binding) return null;
  const { success } = await binding.limit({ key: (request.headers.get("cf-connecting-ip") || "unknown") + "|" + path });
  if (success) return null;
  const res = json({ error: "Забагато запитів, спробуйте за хвилину" }, 429);
  res.headers.set("retry-after", String(PERIOD));
  return res;
}
