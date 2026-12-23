/* Хто звертається до CRM.
   Cloudflare Access перевіряє вхід ще до воркера й додає до запиту підписаний токен (Cf-Access-Jwt-Assertion).
   Підпис перевіряємо й тут: якщо Access вимкнуть, зроблять для CRM виняток або зʼявиться адреса повз нього,
   CRM усе одно нікого не впустить. Імʼя з токена йде в журнал дій (audit.js).
   Налаштування — ACCESS_TEAM_DOMAIN і ACCESS_AUD у wrangler.jsonc; без них перевірка вимкнена. */
const ALG = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
const KEYS_TTL = 60 * 60e3;

let keys = new Map();
let keysAt = 0;
const known = new Map(); // перевірений токен → хто це: на Free 10 мс процесора, тож підпис рахуємо раз

const bytes = (part) => Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const parse = (part) => JSON.parse(new TextDecoder().decode(bytes(part)));

async function accessKey(env, kid) {
  const age = Date.now() - keysAt;
  // Access час від часу міняє ключі: невідомий шукаємо одразу, але не частіше ніж раз на хвилину
  if (age > KEYS_TTL || (!keys.has(kid) && age > 60e3)) {
    try {
      const res = await fetch(env.ACCESS_TEAM_DOMAIN + "/cdn-cgi/access/certs", { signal: AbortSignal.timeout(5000) });
      const list = (await res.json()).keys;
      keys = new Map(await Promise.all(list.map(async (k) => [k.kid, await crypto.subtle.importKey("jwk", k, ALG, false, ["verify"])])));
      keysAt = Date.now();
    } catch (e) {
      if (!keys.size) throw e; // старі ключі ще діють — працюємо з ними
      console.error("access keys:", e && e.message);
    }
  }
  return keys.get(kid);
}

const DENIED = "Вхід через Cloudflare Access не підтверджено. Оновіть сторінку й увійдіть знову. " +
  "Якщо застосунок Access створено заново, впишіть його Application Audience (AUD) в ACCESS_AUD у wrangler.jsonc.";

/* { name, since } — вхід підтверджено (since — час входу); { error, status } — ні; null — перевірку не налаштовано */
export async function whoIs(request, env) {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  const token = request.headers.get("cf-access-jwt-assertion") || "";
  const now = Date.now() / 1000;
  const hit = known.get(token);
  if (hit && hit.exp > now) return hit;

  const deny = (why) => { console.warn("access denied:", why); return { error: DENIED, status: 403 }; };
  if (!token) return deny("немає токена");
  let head, claims, signed, sig;
  try {
    const [h, p, s] = token.split(".");
    head = parse(h); claims = parse(p); sig = bytes(s);
    signed = new TextEncoder().encode(h + "." + p);
  } catch (e) { return deny("не JWT"); }

  let key;
  try { key = await accessKey(env, head.kid); }
  catch (e) {
    console.error("access keys:", e && e.message);
    return { error: "Не вдалося перевірити вхід: Cloudflare Access не відповідає. Спробуйте за хвилину.", status: 503 };
  }
  if (head.alg !== "RS256" || !key || !(await crypto.subtle.verify(ALG, key, sig, signed))) return deny("підпис");
  if (claims.iss !== env.ACCESS_TEAM_DOMAIN) return deny("iss");
  if (![].concat(claims.aud).includes(env.ACCESS_AUD)) return deny("aud");
  if (!(claims.exp > now) || claims.nbf > now + 60) return deny("строк дії");

  const who = { name: claims.email || claims.common_name || claims.sub || "невідомо", since: claims.iat || 0, exp: claims.exp };
  if (known.size > 200) known.clear();
  known.set(token, who);
  return who;
}
