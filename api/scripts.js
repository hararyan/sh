// GET    /api/scripts            -> list (public)
// POST   /api/scripts            -> create  (admin password)
// PUT    /api/scripts?name=x     -> update  (admin password)
// DELETE /api/scripts?name=x     -> delete  (admin password)
const { redis, slugify, normalize, ensureSeed, checkAuth, NAME_RE, RESERVED, MAX_CONTENT } = require("./_lib");

module.exports = async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");

    if (req.method === "GET") {
      await ensureSeed();
      const flat = (await redis("HGETALL", "ds:meta")) || [];
      const list = [];
      for (let i = 0; i < flat.length; i += 2) list.push({ name: flat[i], desc: flat[i + 1] });
      list.sort((a, b) => a.name.localeCompare(b.name));
      return res.status(200).json(list);
    }

    if (!["POST", "PUT", "DELETE"].includes(req.method)) return res.status(405).json({ error: "method not allowed" });

    const bad = await checkAuth(req);
    if (bad) return res.status(bad.code).json({ error: bad.error });
    await ensureSeed();

    let body = req.body || {};
    if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }

    if (req.method === "POST") {
      const name = slugify(body.title);
      if (!NAME_RE.test(name) || RESERVED.has(name)) return res.status(400).json({ error: "invalid or reserved title" });
      const content = String(body.content || "");
      if (!content.trim()) return res.status(400).json({ error: "script is empty" });
      if (content.length > MAX_CONTENT) return res.status(400).json({ error: "script too large (max 300KB)" });
      if ((await redis("HEXISTS", "ds:meta", name)) === 1) return res.status(409).json({ error: "a script with that name exists" });
      await redis("HSET", "ds:body", name, normalize(content));
      await redis("HSET", "ds:meta", name, String(body.desc || "").slice(0, 200));
      return res.status(201).json({ name });
    }

    const name = String((req.query && req.query.name) || "");
    if (!NAME_RE.test(name) || (await redis("HEXISTS", "ds:meta", name)) !== 1)
      return res.status(404).json({ error: "not found" });

    if (req.method === "PUT") {
      const content = String(body.content || "");
      if (!content.trim()) return res.status(400).json({ error: "script is empty" });
      if (content.length > MAX_CONTENT) return res.status(400).json({ error: "script too large (max 300KB)" });
      await redis("HSET", "ds:body", name, normalize(content));
      await redis("HSET", "ds:meta", name, String(body.desc || "").slice(0, 200));
      return res.status(200).json({ name });
    }

    await redis("HDEL", "ds:body", name);
    await redis("HDEL", "ds:meta", name);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
