// Shared helpers. Files starting with "_" are not exposed as routes by Vercel.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const NAME_RE = /^[a-z0-9][a-z0-9_-]{0,48}$/;
const RESERVED = new Set(["get", "api", "index"]);
const MAX_CONTENT = 300 * 1024;

const SEEDS = [
  { name: "jenkins", desc: "Jenkins LTS + Java 21, service enabled, prints admin password. Port 8080." },
  { name: "docker", desc: "Docker Engine + Compose plugin, enabled on boot, user added to docker group." },
  { name: "nginx", desc: "Nginx web server installed and running on port 80." },
];

async function redis(...cmd) {
  if (!URL_ || !TOKEN) throw new Error("Storage not configured: connect an Upstash Redis database to this Vercel project");
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || "storage error");
  return j.result;
}

const slugify = (t) =>
  String(t || "").toLowerCase().replace(/\.sh$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

function normalize(content) {
  let c = String(content).replace(/\r\n?/g, "\n");
  if (!c.endsWith("\n")) c += "\n";
  if (!c.startsWith("#!")) c = "#!/usr/bin/env bash\nset -euo pipefail\n\n" + c;
  return c;
}

let seeded = false;
async function ensureSeed() {
  if (seeded) return;
  const first = await redis("SET", "ds:seeded", "1", "NX");
  if (first === "OK") {
    try {
      for (const s of SEEDS) {
        const f = path.join(process.cwd(), "seed", s.name + ".sh");
        if (!fs.existsSync(f)) continue;
        await redis("HSET", "ds:meta", s.name, s.desc);
        await redis("HSET", "ds:body", s.name, fs.readFileSync(f, "utf8"));
      }
    } catch (e) {
      await redis("DEL", "ds:seeded").catch(() => {});
      throw e;
    }
  }
  seeded = true;
}

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

// returns null when OK, or {code, error}
async function checkAuth(req) {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return { code: 500, error: "ADMIN_PASSWORD is not set in Vercel environment variables" };
  const ip = String(req.headers["x-forwarded-for"] || "x").split(",")[0].trim();
  const key = "ds:fail:" + ip;
  const n = parseInt((await redis("GET", key)) || "0", 10);
  if (n >= 10) return { code: 429, error: "too many attempts, try again in 10 minutes" };
  if (crypto.timingSafeEqual(sha(req.headers["x-admin-password"] || ""), sha(pw))) return null;
  await redis("INCR", key);
  await redis("EXPIRE", key, 600);
  return { code: 401, error: "wrong password" };
}

/* ---------- private (password-protected) scripts ---------- */
// ds:priv holds name -> JSON {s: salt, h: scrypt hash}. Plain passwords are never stored.
function hashPw(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 32);
  return JSON.stringify({ s: salt.toString("hex"), h: hash.toString("hex") });
}
function verifyPw(pw, rec) {
  try {
    const { s, h } = JSON.parse(rec);
    const x = crypto.scryptSync(String(pw), Buffer.from(s, "hex"), 32);
    return crypto.timingSafeEqual(x, Buffer.from(h, "hex"));
  } catch { return false; }
}

// Password comes in the x-script-password header. The script's own password OR the
// admin password (owner) both work. Returns null when OK, or {code, error}.
async function checkScriptAccess(req, name, rec) {
  const supplied = String(req.headers["x-script-password"] || "");
  if (!supplied) return { code: 401, error: "this script is private: password required" };
  const ip = String(req.headers["x-forwarded-for"] || "x").split(",")[0].trim();
  const key = `ds:pfail:${ip}:${name}`;
  const n = parseInt((await redis("GET", key)) || "0", 10);
  if (n >= 10) return { code: 429, error: "too many attempts, try again in 10 minutes" };
  const admin = process.env.ADMIN_PASSWORD;
  const ok = verifyPw(supplied, rec) || (admin && crypto.timingSafeEqual(sha(supplied), sha(admin)));
  if (ok) return null;
  await redis("INCR", key);
  await redis("EXPIRE", key, 600);
  return { code: 401, error: "wrong password" };
}

module.exports = { redis, slugify, normalize, ensureSeed, checkAuth, hashPw, checkScriptAccess, NAME_RE, RESERVED, MAX_CONTENT };
