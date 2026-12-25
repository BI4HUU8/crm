/*
 * POST /api/indexnow — адреси сайту для IndexNow (Bing та інші пошуковики).
 * Надсилає адмінка через CRM, бо відповіді api.indexnow.org браузеру не видно (там немає CORS).
 * Тіло: { site: "https://…", key, urls: [...] } → { sent, status } або { error }.
 */
import { json, bad } from "./shared.js";

const MAX = 10000; // межа IndexNow на один запит
const WHY = {
  400: "IndexNow не зрозумів запиту",
  403: "ключ не підійшов: файлу з ключем немає в корені сайту або в ньому інше. Опублікуйте сайт і спробуйте ще раз",
  422: "адреси не з цього сайту або ключ не відповідає файлу на сайті",
  429: "забагато запитів, спробуйте пізніше",
};
const parse = (u) => { try { return new URL(u); } catch { return null; } };

export async function sendIndexNow(request) {
  const body = await request.json().catch(() => null);
  const site = parse(body?.site), key = String(body?.key || "");
  if (!site || !/^https?:$/.test(site.protocol)) return bad("не вказано адреси сайту");
  if (!/^[a-f0-9]{16,64}$/i.test(key)) return bad("ключ IndexNow — від 16 до 64 знаків: цифри й літери a–f");
  const urlList = Array.isArray(body.urls) ? body.urls.map(String) : [];
  if (!urlList.length || urlList.length > MAX || urlList.some((u) => parse(u)?.origin !== site.origin)) return bad(`адрес має бути від 1 до ${MAX}, і всі — з цього сайту`);
  let res;
  try {
    res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: site.host, key, keyLocation: `${site.href.replace(/\/+$/, "")}/${key}.txt`, urlList }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    return bad("IndexNow не відповідає, спробуйте пізніше", 502);
  }
  await res.body?.cancel();
  if (res.status === 200 || res.status === 202) return json({ sent: urlList.length, status: res.status });
  return bad(`${WHY[res.status] || "IndexNow відповів помилкою"} (${res.status})`, 502);
}
