// GET    /api/scripts            -> list (public; private scripts are flagged, content stays locked)
// POST   /api/scripts            -> create  (admin password)  body: {title, desc, content, private?, scriptPassword?}
// PUT    /api/scripts?name=x     -> update  (admin password)
// DELETE /api/scripts?name=x     -> delete  (admin password)
const { redis, slugify, normalize, ensureSeed, checkAuth, hashPw, NAME_RE, RESERVED, MAX_CONTENT } = require("./_lib");

const MIN_PW = 6;

module.exports = async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");

    if (req.method === "GET") {
      await ensureSeed();
      const flat = (await redis("HGETALL", "ds:meta")) || [];
      const privNames = new Set((await redis("HKEYS", "ds:priv")) || []);
      const list = [];
      for (let i = 0; i < flat.length; i += 2) list.push({ name: flat[i], desc: flat[i + 1], private: privNames.has(flat[i]) });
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
      const wantPrivate = body.private === true;
      const spw = String(body.scriptPassword || "");
      if (wantPrivate && spw.length < MIN_PW) return res.status(400).json({ error: `script password must be at least ${MIN_PW} characters` });
      if ((await redis("HEXISTS", "ds:meta", name)) === 1) return res.status(409).json({ error: "a script with that name exists" });
      await redis("HSET", "ds:body", name, normalize(content));
      await redis("HSET", "ds:meta", name, String(body.desc || "").slice(0, 200));
      if (wantPrivate) await redis("HSET", "ds:priv", name, hashPw(spw));
      return res.status(201).json({ name, private: wantPrivate });
    }

    const name = String((req.query && req.query.name) || "");
    if (!NAME_RE.test(name) || (await redis("HEXISTS", "ds:meta", name)) !== 1)
      return res.status(404).json({ error: "not found" });

    if (req.method === "PUT") {
      const content = String(body.content || "");
      if (!content.trim()) return res.status(400).json({ error: "script is empty" });
      if (content.length > MAX_CONTENT) return res.status(400).json({ error: "script too large (max 300KB)" });
      const wasPrivate = (await redis("HEXISTS", "ds:priv", name)) === 1;
      const spw = String(body.scriptPassword || "");
      if (body.private === true) {
        if (spw && spw.length < MIN_PW) return res.status(400).json({ error: `script password must be at least ${MIN_PW} characters` });
        if (!wasPrivate && !spw) return res.status(400).json({ error: "set a script password to make this script private" });
      }
      await redis("HSET", "ds:body", name, normalize(content));
      await redis("HSET", "ds:meta", name, String(body.desc || "").slice(0, 200));
      if (body.private === true) { if (spw) await redis("HSET", "ds:priv", name, hashPw(spw)); }   // blank = keep current password
      else await redis("HDEL", "ds:priv", name);                                                    // made public again
      return res.status(200).json({ name, private: body.private === true });
    }

    await redis("HDEL", "ds:body", name);
    await redis("HDEL", "ds:meta", name);
    await redis("HDEL", "ds:priv", name);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
