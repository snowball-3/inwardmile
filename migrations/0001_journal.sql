-- Personal records use Shanghai dates. Do not invent a day for year-only archives.
CREATE TABLE entries (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('now','notes')),
 day TEXT NOT NULL, body TEXT NOT NULL, place TEXT NOT NULL DEFAULT '',
 image_alt TEXT NOT NULL DEFAULT '', source_path TEXT,
 status TEXT NOT NULL CHECK (status IN ('private','published','archive')),
 created_at INTEGER NOT NULL
);
CREATE INDEX entries_timeline ON entries(status,day DESC,created_at DESC,id DESC);

-- Keep individual statements small enough for a plain SQL restore.
CREATE TABLE media (
 entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
 part INTEGER NOT NULL, data TEXT NOT NULL CHECK(length(data)<=48000),
 PRIMARY KEY(entry_id,part)
);
CREATE TABLE likes (
 target TEXT NOT NULL, visitor TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(target, visitor)
);
CREATE INDEX visitor_likes ON likes(visitor,target);

CREATE TABLE comments (
 id TEXT PRIMARY KEY, target TEXT NOT NULL, nickname TEXT NOT NULL,
 body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','hidden')),
 reply TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
CREATE INDEX public_thread ON comments(target,status,created_at DESC,id DESC);
CREATE INDEX moderation_queue ON comments(status,created_at DESC);
CREATE TABLE limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX stale_limits ON limits(expires);

-- Zero means the original creation timestamp is unknown. Historical images live in Git.
INSERT INTO entries(id,kind,day,body,place,image_alt,source_path,status,created_at) VALUES
('now-2026-08-26','now','2026-08-26','正在以三天打鱼、两天晒网的节奏，翻译克努特·汉姆生的《回首幸福》（Look Back on Happiness）。','','',NULL,'archive',0),
('now-2026-08-20','now','2026-08-20','正在整理 2013 年桂林的照片与第一批文章。','','',NULL,'archive',0),
('guilin','notes','2013','树荫下，老人在画画。','桂林','桂林街边树荫下支起画板的老人','src/assets/photos/published/2013/painter.jpg','archive',0),
('clock','notes','2025','旅途中遇见的钟塔。','','蓝天下有两面钟盘的白色钟塔','src/assets/photos/published/2025/clock.jpg','archive',0);
