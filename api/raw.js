// Serves /<name>.sh as plain text (rewritten here by vercel.json). Also serves /get.sh.
const fs = require("fs");
const path = require("path");
const { redis, ensureSeed, checkScriptAccess, NAME_RE } = require("./_lib");

module.exports = async (req, res) => {
  try {
    const name = String((req.query && req.query.name) || "");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (name === "get") {
      const host = req.headers["x-forwarded-host"] || req.headers.host;
      const t = fs.readFileSync(path.join(process.cwd(), "seed", "get.sh"), "utf8")
        .replace("https://YOUR-SITE.example", `https://${host}`);
      return res.status(200).send(t);
    }

    if (!NAME_RE.test(name)) return res.status(404).send("not found\n");
    await ensureSeed();
    const priv = await redis("HGET", "ds:priv", name);   // private script? password required
    if (priv) {
      const bad = await checkScriptAccess(req, name, priv);
      if (bad) return res.status(bad.code).send(bad.error + "\n");
    }
    const body = await redis("HGET", "ds:body", name);
    if (body === null || body === undefined) return res.status(404).send("not found\n");
    return res.status(200).send(body);
  } catch (e) {
    return res.status(500).send("error: " + e.message + "\n");
  }
};
