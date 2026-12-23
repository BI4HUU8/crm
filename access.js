/* Хто звертається до CRM.
   Cloudflare Access перевіряє вхід ще до воркера й додає до запиту підписаний токен (Cf-Access-Jwt-Assertion).
   Токен перевіряємо й тут: якщо Access вимкнуть, зроблять для CRM виняток або зʼявиться адреса повз нього,
   CRM усе одно нікого не впустить. Імʼя з токена йде в журнал дій (audit.js).
   Це єдина перевірка входу: worker.js викликає guard один раз, до маршрутів.
   Налаштування — ACCESS_TEAM_DOMAIN (https://<team>.cloudflareaccess.com) і ACCESS_AUD у wrangler.jsonc; без них CRM закрита. */
import { createRemoteJWKSet, jwtVerify } from "jose";
import { json } from "./shared.js";

const KEYS_TTL = 60 * 60e3;
// Токен поганий. Решта помилок jose — не дістали ключі Access: чи справжній токен, невідомо
const BAD_TOKEN = /^ERR_(JWT|JWS|JOSE_ALG|JOSE_NOT_SUPPORTED|JWKS_NO_MATCHING)/;

let keys = null;
const known = new Map(); // перевірений токен → хто це: на Free 10 мс процесора, тож підпис рахуємо раз

const refuse = (error, status, why) => {
  console.warn("access:", error, why);
  return { denied: json({ error }, status) };
};

/* { name, since } — вхід підтверджено (since — час входу); { denied } — готова відмова */
export async function guard(request, env) {
  const issuer = String(env.ACCESS_TEAM_DOMAIN || "").trim();
  const audience = String(env.ACCESS_AUD || "").trim();
  if (!audience || !URL.canParse(issuer)) return refuse("auth_misconfigured", 503, "немає ACCESS_TEAM_DOMAIN або ACCESS_AUD");

  const token = request.headers.get("cf-access-jwt-assertion") || "";
  if (!token) return refuse("unauthorized", 403, "немає токена");
  const hit = known.get(token);
  if (hit && hit.exp > Date.now() / 1000) return hit;

  let claims;
  try {
    // Access час від часу міняє ключі: невідомий jose шукає одразу, але не частіше ніж раз на хвилину
    keys ||= createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs"), { cacheMaxAge: KEYS_TTL, cooldownDuration: 60e3 });
    ({ payload: claims } = await jwtVerify(token, keys, { issuer, audience, algorithms: ["RS256"], requiredClaims: ["exp"], clockTolerance: 5 }));
  } catch (e) {
    if (BAD_TOKEN.test(e && e.code)) return refuse("unauthorized", 403, e.code);
    return refuse("auth_unavailable", 503, e && e.message);
  }
  const name = claims.email || claims.common_name || claims.sub; // common_name — сервісний токен Access
  if (!name) return refuse("unauthorized", 403, "у токені немає імені");

  const who = { name, since: claims.iat || 0, exp: claims.exp };
  if (known.size > 200) known.clear();
  known.set(token, who);
  return who;
}
