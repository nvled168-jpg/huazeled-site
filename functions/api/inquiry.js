// POST /api/inquiry —— 接收询盘，转发到企业微信/钉钉机器人或 Resend 邮箱
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  const s = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const name = s(body.name, 40);
  const phone = s(body.phone, 40);
  const email = s(body.email, 80);
  const scene = s(body.scene, 40);
  const size = s(body.size, 80);
  const message = s(body.message, 800);
  const honey = s(body.company, 40);

  if (honey) return json({ ok: true }); // 蜜罐字段被填，视为机器人
  if (!name || !(phone || email) || !message) {
    return json({ ok: false, error: "missing_fields" }, 400);
  }

  // 同 IP 每小时最多 3 条，防止刷爆每日推送额度（缓存不可用时自动放行）
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (ip) {
    try {
      const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
      if (cache) {
        const key = new Request("https://huazeled.com/__rl/inquiry/" + ip.replace(/[^a-fA-F0-9:.]/g, "_"), { method: "GET" });
        const hit = await cache.match(key);
        const n = hit ? parseInt(await hit.text(), 10) || 0 : 0;
        if (n >= 3) return json({ ok: false, error: "too_many_requests" }, 429);
        await cache.put(key, new Response(String(n + 1), { headers: { "Cache-Control": "max-age=3600", "content-type": "text/plain" } }));
      }
    } catch (e) { /* 计数失败不影响询盘送达 */ }
  }

  const text = [
    "**huazeled.com 新询盘**",
    "> 称呼：" + name,
    "> 手机/微信：" + (phone || "未填"),
    "> 邮箱：" + (email || "未填"),
    "> 场景：" + (scene || "未填"),
    "> 尺寸/视距：" + (size || "未填"),
    "> 需求：" + message,
  ].join("\n");

  const tasks = [];
  if (env.QYWX_WEBHOOK) {
    tasks.push(
      fetch(env.QYWX_WEBHOOK, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ msgtype: "markdown", markdown: { content: text } }),
      })
    );
  }
  if (env.DINGTALK_WEBHOOK) {
    tasks.push(
      fetch(env.DINGTALK_WEBHOOK, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ msgtype: "markdown", markdown: { title: "huazeled.com 新询盘", text } }),
      })
    );
  }
  if (env.WXPUSHER_SPT) {
    tasks.push(
      fetch("https://wxpusher.zjiecode.com/api/send/message/simple-push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          spt: env.WXPUSHER_SPT,
          summary: "huazeled.com 新询盘：" + name,
          content: text.replace(/\*\*/g, "").replace(/^> /gm, ""),
          contentType: 1,
        }),
      })
        .then((r) => (r.ok ? r.json() : { code: 0 }))
        .then((j) => ({ ok: !!(j && j.code === 1000) }))
    );
  }
  if (env.PUSHPLUS_TOKEN) {
    tasks.push(
      fetch("https://www.pushplus.plus/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token: env.PUSHPLUS_TOKEN,
          title: "huazeled.com 新询盘：" + name,
          content: text,
          template: "markdown",
        }),
      })
        .then((r) => (r.ok ? r.json() : { code: 0 }))
        .then((j) => ({ ok: !!(j && j.code === 200) }))
    );
  }
  if (env.RESEND_API_KEY && env.INQUIRY_TO) {
    tasks.push(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + env.RESEND_API_KEY },
        body: JSON.stringify({
          from: env.INQUIRY_FROM || "website@huazeled.com",
          to: [env.INQUIRY_TO],
          subject: "huazeled.com 新询盘：" + name,
          text: text.replace(/\*\*/g, "").replace(/^> /gm, ""),
          ...(email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? { reply_to: email } : {}),
        }),
      })
    );
  }

  if (!tasks.length) return json({ ok: false, error: "not_configured" }, 503);

  const results = await Promise.allSettled(tasks);
  const anyOk = results.some((r) => r.status === "fulfilled" && r.value && r.value.ok);
  if (!anyOk) return json({ ok: false, error: "delivery_failed" }, 502);
  return json({ ok: true });
}

export async function onRequestGet() {
  return json({ ok: false, error: "method_not_allowed" }, 405);
}
