import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  statSync,
  mkdirSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { unstable_dev } from "wrangler";

mkdirSync(".wrangler", { recursive: true });
const tmp = mkdtempSync(resolve(".wrangler/test-"));
const config = "wrangler.jsonc";
const cli = resolve("node_modules/wrangler/bin/wrangler.js");
const local = (...args) =>
  execFileSync(
    process.execPath,
    [cli, "d1", ...args, "--local", "-c", config],
    { cwd: tmp, stdio: "pipe" }
  );
const binding = {
  binding: "DB",
  database_name: "inward-mile-journal",
  database_id: readFileSync(config, "utf8").match(
    /"database_id"\s*:\s*"([0-9a-f-]+)"/i
  )[1],
  migrations_dir: resolve("migrations"),
};
writeFileSync(
  join(tmp, config),
  JSON.stringify({
    name: "inward-mile",
    compatibility_date: "2026-08-22",
    d1_databases: [binding],
  })
);
local("migrations", "apply", "DB");
const token = crypto.randomUUID();
const start = persistTo =>
  unstable_dev("worker/index.js", {
    config,
    ip: "127.0.0.1",
    port: 0,
    local: true,
    persistTo,
    vars: { ADMIN_TOKEN: token },
    logLevel: "error",
    experimental: { disableExperimentalWarning: true, watch: false },
  });
let server = await start(join(tmp, ".wrangler/state"));
const base = () => "http://127.0.0.1:" + server.port;
const admin = { Authorization: "Bearer " + token };
async function api(path, body = undefined, status = 200, headers = {}) {
  const r = await fetch(base() + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { Origin: base(), "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, status, path + " got " + r.status);
  return r;
}
const get = async (path, headers) =>
  (await api(path, undefined, 200, headers)).json();
const dashboard = () => get("admin/dashboard", admin);
const catalog = Object.keys(JSON.parse(readFileSync("dist/targets.json")));
const target = catalog.find(k => k.startsWith("photo:"));
const article = catalog.find(k => k.startsWith("post:"));
const thread = "comments?target=" + encodeURIComponent(target);
const photo = readFileSync(
  "dist/_astro/" +
    readdirSync("dist/_astro").find(
      f =>
        f.endsWith(".webp") &&
        statSync("dist/_astro/" + f).size > 36000 &&
        statSync("dist/_astro/" + f).size < 196608
    )
);
try {
  await api("admin/dashboard", undefined, 401);
  await api("admin/entry", {}, 401);
  await api("comment", { target, body: "x" }, 403, {
    Origin: "https://example.org",
  });
  await api("comment", { target, body: "x".repeat(5000) }, 413);
  await api("comment", { target, body: "", website: "trap" }, 400);
  await api("comments?target=photo:missing", undefined, 404);
  await get("comments?target=" + encodeURIComponent(article));
  await get("comments?target=note:clock");
  const like = { target, liked: true };
  const r = await api("like", like);
  const headers = { Cookie: r.headers.get("set-cookie").split(";")[0] };
  await api("like", like, 200, headers);
  assert.deepEqual(await get("likes", headers), [target]);
  assert.deepEqual(await get("likes"), []);
  assert.equal((await dashboard()).likes[0].total, 1);
  await api("like", like);
  assert.equal((await dashboard()).likes[0].total, 2);
  await api("like", { target, liked: false }, 200, headers);
  assert.deepEqual(await get("likes", headers), []);
  const body = "你好，<b>🌱</b>\n'文字'";
  await api("comment", { target, body }, 201);
  assert.deepEqual(await get(thread), []);
  const comment = (await dashboard()).comments[0];
  assert.equal(comment.status, "pending");
  const moderate = status =>
    api(
      "admin/moderate",
      { id: comment.id, status, reply: "收到" },
      200,
      admin
    );
  await moderate("approved");
  assert.equal((await get(thread))[0].reply, "收到");
  await moderate("hidden");
  assert.deepEqual(await get(thread), []);
  await moderate("approved");
  const entry = {
    day: "2026-12-13",
    kind: "notes",
    status: "private",
    body: "独立测试",
    alt: "图片",
    image: photo.toString("base64"),
  };
  await api("admin/entry", { ...entry, day: "2026-02-30" }, 400, admin);
  const { id } = await (await api("admin/entry", entry, 201, admin)).json();
  const media = "media/" + id;
  const journal = "journal?kind=daily";
  assert.deepEqual(await get(journal), []);
  assert.deepEqual(await get(journal + "&id=" + id), []);
  await api("admin/" + media, undefined, 401);
  assert.deepEqual(
    Buffer.from(
      await (await api("admin/" + media, undefined, 200, admin)).arrayBuffer()
    ),
    photo
  );
  await api(media, undefined, 404);
  await api("comments?target=note:" + id, undefined, 404);
  const visibility = status =>
    api("admin/visibility", { id, status }, 200, admin);
  await visibility("published");
  assert.equal((await get("journal?kind=home"))[0].id, id);
  assert.equal((await get(journal + "&id=" + id))[0].id, id);
  assert.deepEqual(Buffer.from(await (await api(media)).arrayBuffer()), photo);
  await visibility("private");
  await api(media, undefined, 404);
  await api(
    "admin/entry",
    { kind: "now", status: "published", day: "2026-12-13", body: "公开流水账" },
    201,
    admin
  );
  console.log("API, permissions, likes, moderation, journal and media passed");
  await server.stop();
  server = null;
  local("export", "DB", "--output", "snapshot.sql");
  const restored = join(tmp, "restored");
  local("execute", "DB", "--persist-to", restored, "--file", "snapshot.sql");
  server = await start(restored);
  assert.equal((await get(thread))[0].body, body);
  assert.equal((await get(thread))[0].reply, "收到");
  const saved = await dashboard();
  assert.equal(saved.likes[0].total, 1);
  assert(saved.entries.find(x => x.id === id && x.status === "private"));
  assert.equal((await get(journal)).length, 1);
  await api(media, undefined, 404);
  await visibility("published");
  assert.deepEqual(Buffer.from(await (await api(media)).arrayBuffer()), photo);
  await moderate("delete");
  assert.deepEqual(await get(thread), []);
  // Allow a minute boundary while verifying the per-minute throttle.
  for (let i = 0; i < 10; i++) {
    const res = await fetch(base() + "/api/comment", {
      method: "POST",
      headers: { Origin: base(), "Content-Type": "application/json" },
      body: JSON.stringify({ target, body: "测试" }),
    });
    if (res.status === 429) break;
    assert.equal(res.status, 201);
    assert(i < 9);
  }
  console.log(
    "Empty local D1 restore passed including exact image bytes, privacy and replies"
  );
} finally {
  await server?.stop();
}
