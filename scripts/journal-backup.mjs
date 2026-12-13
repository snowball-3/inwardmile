import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const [mode, path] = process.argv.slice(2);
assert(
  ["--local", "--remote", "--check"].includes(mode),
  "Choose --local, --remote or --check <directory>"
);
const verify = mode === "--check";
const dir = verify
  ? resolve(path)
  : resolve(
      "backups",
      mode.slice(2) + "-" + new Date().toISOString().replaceAll(":", "-")
    );
const sql = join(dir, "journal.sql");
const site = join(dir, "site.zip");
const manifest = join(dir, "manifest.json");
const sha = file =>
  createHash("sha256").update(readFileSync(file)).digest("hex");

if (!verify) {
  mkdirSync("backups", { recursive: true, mode: 0o700 });
  mkdirSync(dir, { mode: 0o700 });
  execFileSync(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "d1",
      "export",
      "DB",
      mode,
      "--output",
      sql,
    ],
    { stdio: "inherit" }
  );
  const commit = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  execFileSync("git", ["archive", "--format=zip", "--output=" + site, commit]);
  const snapshot = {
    commit,
    source: mode.slice(2),
    sql: sha(sql),
    site: sha(site),
    counts: restore(sql),
  };
  writeFileSync(manifest, JSON.stringify(snapshot, null, 2) + "\n", {
    flag: "wx",
  });
  console.log("Verified backup", dir, snapshot.counts);
} else {
  const saved = JSON.parse(readFileSync(manifest, "utf8"));
  assert.equal(sha(sql), saved.sql);
  assert.equal(sha(site), saved.site);
  assert.deepEqual(restore(sql), saved.counts);
  console.log("Verified restore", saved.commit, saved.counts);
}

// Only open trusted exports. The fresh database is discarded after verification.
function restore(file) {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(readFileSync(file, "utf8"));
    assert.equal(
      db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok"
    );
    assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
    const counts = {};
    for (const table of [
      "entries",
      "media",
      "likes",
      "comments",
      "d1_migrations",
    ]) {
      counts[table] = db.prepare("SELECT COUNT(*) AS n FROM " + table).get().n;
    }
    assert(counts.d1_migrations && counts.entries >= 4);
    const images = db
      .prepare(
        "SELECT id FROM entries WHERE status!='archive' AND image_alt!=''"
      )
      .all();
    const parts = db.prepare(
      "SELECT part,data FROM media WHERE entry_id=? ORDER BY part"
    );
    for (const { id } of images) {
      const rows = parts.all(id);
      assert(rows.length && rows.every((row, i) => row.part === i));
      const bytes = Buffer.from(rows.map(x => x.data).join(""), "base64");
      assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
      assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
    }
    return counts;
  } finally {
    db.close();
  }
}
