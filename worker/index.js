import { desk } from "./desk.js";

const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};
const json = (body, status = 200, extra = {}) =>
  Response.json(body, { status, headers: { ...headers, ...extra } });
function check(ok, status = 400) {
  if (!ok) throw new Response(null, { status, headers });
}
function field(value, max, required = false) {
  check(
    typeof value === "string" && value.length <= max && !value.includes("\0")
  );
  const text = value.trim();
  check(!required || text.length > 0);
  return text;
}
async function digest(value) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
    ),
    x => x.toString(16).padStart(2, "0")
  ).join("");
}
async function authorize(req, env) {
  check(env.ADMIN_TOKEN && env.ADMIN_TOKEN.length >= 32, 503);
  const auth = req.headers.get("Authorization") || "";
  check(
    (await digest(auth)) === (await digest("Bearer " + env.ADMIN_TOKEN)),
    401
  );
}
async function parse(req, max) {
  check(req.headers.get("Origin") === new URL(req.url).origin, 403);
  check(
    req.headers.get("content-type")?.split(";")[0] === "application/json",
    415
  );
  check(req.body && Number(req.headers.get("content-length") || 0) <= max, 413);
  let raw = "";
  const decoder = new TextDecoder();
  let length = 0;
  for await (const chunk of req.body) {
    length += chunk.byteLength;
    check(length <= max, 413);
    raw += decoder.decode(chunk, { stream: true });
  }
  let body;
  try {
    body = JSON.parse(raw + decoder.decode());
  } catch {
    check(false);
  }
  check(body && typeof body === "object" && !Array.isArray(body));
  return body;
}

async function limit(req, env, action, max) {
  const minute = Math.floor(Date.now() / 60000);
  const address = req.headers.get("CF-Connecting-IP") || "local";
  // Short-lived buckets; no address stored in likes or comments.
  const id = await digest(
    [env.ADMIN_TOKEN || "", action, address, minute].join("|")
  );
  const row = await env.DB.prepare(
    "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts"
  )
    .bind(id, minute + 2)
    .first();
  if (row.attempts === 1)
    await env.DB.prepare("DELETE FROM limits WHERE expires<?")
      .bind(minute)
      .run();
  check(row.attempts <= max, 429);
}

let catalog;
async function targets(req, env) {
  if (!catalog) {
    const res = await env.ASSETS.fetch(new URL("/targets.json", req.url));
    check(res.ok, 503);
    catalog = await res.json();
  }
  return catalog;
}
async function validate(target, req, env) {
  field(target, 180, true);
  if (target.startsWith("note:")) {
    check(
      await env.DB.prepare(
        "SELECT 1 FROM entries WHERE id=? AND kind='notes' AND status!='private'"
      )
        .bind(target.slice(5))
        .first(),
      404
    );
  } else check(Object.hasOwn(await targets(req, env), target), 404);
}

const projection = "id,kind,day,body,place,image_alt,status,created_at";
const order = " ORDER BY day DESC,created_at DESC,id DESC";
async function manage(req, env, path, url) {
  await authorize(req, env);
  const db = env.DB;
  if (path === "dashboard" && req.method === "GET") {
    const offset = Number(url.searchParams.get("offset") || 0);
    check(Number.isSafeInteger(offset) && offset >= 0);
    const [comments, likes, entries] = await db.batch([
      db
        .prepare(
          "SELECT * FROM comments ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?"
        )
        .bind(offset),
      db.prepare("SELECT target,COUNT(*) AS total FROM likes GROUP BY target"),
      db
        .prepare(
          "SELECT " +
            projection +
            " FROM entries" +
            order +
            " LIMIT 51 OFFSET ?"
        )
        .bind(offset),
    ]);
    const names = { ...(await targets(req, env)) };
    const ids = new Set(
      [...likes.results, ...comments.results]
        .filter(x => x.target.startsWith("note:"))
        .map(x => x.target.slice(5))
    );
    const keys = [...ids];
    for (let i = 0; i < keys.length; i += 80) {
      const group = keys.slice(i, i + 80);
      const notes = await db
        .prepare(
          "SELECT id,body FROM entries WHERE id IN (" +
            group.map(() => "?").join(",") +
            ")"
        )
        .bind(...group)
        .all();
      for (const row of notes.results)
        names["note:" + row.id] = "随记 · " + row.body.slice(0, 28);
    }
    return json({
      names,
      comments: comments.results.slice(0, 50),
      likes: likes.results,
      entries: entries.results.slice(0, 50),
      more: entries.results.length > 50 || comments.results.length > 50,
    });
  }
  check(req.method === "POST", 405);
  const data = await parse(req, path === "entry" ? 300000 : 8192);
  if (path === "moderate") {
    const id = field(data.id, 48, true);
    check(["approved", "hidden", "delete"].includes(data.status));
    const stmt =
      data.status === "delete"
        ? db.prepare("DELETE FROM comments WHERE id=?").bind(id)
        : db
            .prepare("UPDATE comments SET status=?,reply=? WHERE id=?")
            .bind(data.status, field(data.reply ?? "", 600), id);
    check((await stmt.run()).meta.changes, 404);
    return json({ ok: true });
  }
  if (path === "visibility") {
    check(["published", "private"].includes(data.status));
    const result = await db
      .prepare("UPDATE entries SET status=? WHERE id=? AND status!='archive'")
      .bind(data.status, field(data.id, 48, true))
      .run();
    check(result.meta.changes, 404);
    return json({ ok: true });
  }
  check(path === "entry", 404);
  const { kind, day, status, image } = data;
  check(
    ["now", "notes"].includes(kind) && ["private", "published"].includes(status)
  );
  check(
    typeof day === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      Number.isFinite(Date.parse(day)) &&
      new Date(day).toISOString().slice(0, 10) === day
  );
  const id = crypto.randomUUID();
  const statements = [
    db
      .prepare(
        "INSERT INTO entries(id,kind,day,body,place,image_alt,status,created_at) VALUES(?,?,?,?,?,?,?,?)"
      )
      .bind(
        id,
        kind,
        day,
        field(data.body, 3000, true),
        field(data.place || "", 50),
        image ? field(data.alt, 140, true) : "",
        status,
        Date.now()
      ),
  ];
  if (image) {
    check(
      kind === "notes" &&
        typeof image === "string" &&
        image.length <= 262144 &&
        /^[a-zA-Z0-9+/]+={0,2}$/.test(image) &&
        image.length % 4 === 0
    );
    const prefix = atob(image.slice(0, 16));
    check(prefix.startsWith("RIFF") && prefix.slice(8) === "WEBP");
    const size = new DataView(
      Uint8Array.from(prefix, c => c.charCodeAt(0)).buffer
    ).getUint32(4, true);
    check(size + 8 === atob(image).length);
    for (let i = 0; i < image.length; i += 48000) {
      statements.push(
        db
          .prepare("INSERT INTO media VALUES(?,?,?)")
          .bind(id, i / 48000, image.slice(i, i + 48000))
      );
    }
  }
  await db.batch(statements);
  return json({ id }, 201);
}

async function handle(req, env) {
  const url = new URL(req.url);
  if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
  const path = url.pathname.slice(5);
  if (path === "desk" && req.method === "GET")
    return new Response(desk, {
      headers: {
        ...headers,
        "content-type": "text/html;charset=UTF-8",
        "x-robots-tag": "noindex",
        "content-security-policy":
          "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      },
    });
  const adminMedia = path.startsWith("admin/media/");
  if (adminMedia) await authorize(req, env);
  else if (path.startsWith("admin/"))
    return manage(req, env, path.slice(6), url);
  const db = env.DB;
  const get = req.method === "GET";
  if (get && path === "journal") {
    const kind = url.searchParams.get("kind");
    check(["now", "notes", "daily", "home"].includes(kind));
    if (url.searchParams.has("id")) {
      const row = await db
        .prepare(
          "SELECT " +
            projection +
            " FROM entries WHERE id=? AND status='published' AND (?='daily' OR kind=?)"
        )
        .bind(field(url.searchParams.get("id"), 48, true), kind, kind)
        .first();
      return json(row ? [row] : []);
    }
    if (kind === "home") {
      const results = await db.batch(
        ["now", "notes"].map(k =>
          db
            .prepare(
              "SELECT " +
                projection +
                " FROM entries WHERE status='published' AND kind=?" +
                order +
                " LIMIT 1"
            )
            .bind(k)
        )
      );
      return json(results.flatMap(x => x.results));
    }
    const offset = Number(url.searchParams.get("offset") || 0);
    check(Number.isSafeInteger(offset) && offset >= 0);
    const result = await db
      .prepare(
        "SELECT " +
          projection +
          " FROM entries WHERE status='published' AND (?='daily' OR kind=?)" +
          order +
          " LIMIT 40 OFFSET ?"
      )
      .bind(kind, kind, offset)
      .all();
    return json(result.results);
  }
  if (get && (adminMedia || path.startsWith("media/"))) {
    const rows = await db
      .prepare(
        "SELECT data FROM media JOIN entries ON entries.id=media.entry_id WHERE entry_id=? AND (status='published' OR ?=1) ORDER BY part"
      )
      .bind(path.slice(adminMedia ? 12 : 6), adminMedia ? 1 : 0)
      .all();
    check(rows.results.length, 404);
    const bytes = Uint8Array.from(
      atob(rows.results.map(x => x.data).join("")),
      c => c.charCodeAt(0)
    );
    return new Response(bytes, {
      headers: { ...headers, "content-type": "image/webp" },
    });
  }
  const visitor = req.headers
    .get("Cookie")
    ?.match(/(?:^|;\s*)im_visitor=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if (get && path === "likes") {
    if (!visitor) return json([]);
    const rows = await db
      .prepare("SELECT target FROM likes WHERE visitor=?")
      .bind(await digest(visitor))
      .all();
    return json(rows.results.map(row => row.target));
  }
  if (get && path === "comments") {
    const target = url.searchParams.get("target");
    await validate(target, req, env);
    const offset = Number(url.searchParams.get("offset") || 0);
    check(Number.isSafeInteger(offset) && offset >= 0);
    const rows = await db
      .prepare(
        "SELECT nickname,body,reply,created_at FROM comments WHERE target=? AND status='approved' ORDER BY created_at DESC,id DESC LIMIT 30 OFFSET ?"
      )
      .bind(target, offset)
      .all();
    return json(rows.results);
  }
  check(req.method === "POST" && ["like", "comment"].includes(path), 404);
  const data = await parse(req, 4096);
  const { target } = data;
  await validate(target, req, env);
  if (path === "like") {
    check(typeof data.liked === "boolean");
    await limit(req, env, path, 40);
    const key = visitor || crypto.randomUUID();
    const hash = await digest(key);
    if (data.liked)
      await db
        .prepare("INSERT OR IGNORE INTO likes VALUES(?,?,?)")
        .bind(target, hash, Date.now())
        .run();
    else
      await db
        .prepare("DELETE FROM likes WHERE target=? AND visitor=?")
        .bind(target, hash)
        .run();
    const secure = url.protocol === "https:" ? "; Secure" : "";
    return json({ liked: data.liked }, 200, {
      "Set-Cookie":
        "im_visitor=" +
        key +
        "; HttpOnly; SameSite=Lax; Path=/api/; Max-Age=31536000" +
        secure,
    });
  }
  check(!data.website);
  const nickname = field(data.nickname || "", 24) || "匿名";
  const message = field(data.body, 300, true);
  await limit(req, env, path, 4);
  await db
    .prepare(
      "INSERT INTO comments(id,target,nickname,body,created_at) VALUES (?,?,?,?,?)"
    )
    .bind(crypto.randomUUID(), target, nickname, message, Date.now())
    .run();
  return json({ pending: true }, 201);
}
export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("Inward Mile request failed", err?.name);
      return json({ error: "暂时无法访问，请稍后重试" }, 503);
    }
  },
};
