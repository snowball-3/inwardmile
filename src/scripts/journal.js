function photo(item) {
  const image = new Image();
  image.alt = item.image_alt;
  image.loading = "lazy";
  image.fetchPriority = "low";
  image.src = "/api/media/" + item.id;
  return image;
}
const href = item => "/" + item.kind + "/#" + item.id;
function home(main, items) {
  for (const item of items) {
    const now = item.kind === "now";
    const card = main.querySelector(now ? ".entry" : ".mini");
    if (!card || card.querySelector("time").dateTime > item.day) continue;
    const link = now ? card.querySelector("a") : card;
    link.href = href(item);
    const time = card.querySelector("time");
    time.dateTime = item.day;
    time.textContent =
      item.day.replaceAll("-", ".") + (item.place ? "　" + item.place : "");
    card.querySelector("p").textContent =
      item.body.length > 110 ? item.body.slice(0, 110) + "…" : item.body;
    if (!now) {
      card.querySelector("img")?.remove();
      if (item.image_alt) card.append(photo(item));
    }
  }
}
function insert(main, item) {
  if (main.querySelector("#" + CSS.escape(item.id))) return;
  const year = item.day.slice(0, 4);
  let heading = Array.from(main.querySelectorAll("h2")).find(
    h => h.textContent === year
  );
  if (!heading) {
    heading = document.createElement("h2");
    heading.textContent = year;
    const next = Array.from(main.querySelectorAll("h2")).find(
      h => h.textContent < year
    );
    main.insertBefore(heading, next || main.querySelector("[data-more]"));
  }
  const node = document.createElement("section");
  node.id = item.id;
  node.dataset.day = item.day;
  const a = document.createElement("a");
  a.href = href(item);
  a.textContent =
    (item.kind === "now" ? "NOW" : "随记") +
    "　" +
    item.day.slice(5).replace("-", ".") +
    "　" +
    item.place;
  const p = document.createElement("p");
  p.textContent = item.body;
  node.append(a, p);
  if (item.image_alt) node.append(photo(item));
  if (item.kind === "notes") {
    const response = document.createElement("mile-response");
    response.dataset.target = "note:" + item.id;
    node.append(response);
  }
  let prev = heading;
  while (prev.nextElementSibling?.dataset.day >= item.day)
    prev = prev.nextElementSibling;
  prev.after(node);
}
function startJournal() {
  const main = document.querySelector("[data-journal]");
  if (!main) return;
  const kind = main.dataset.journal;
  const more = main.querySelector("[data-more]");
  let offset = 0;
  const load = async () => {
    if (more) more.disabled = true;
    try {
      const r = await fetch("/api/journal?kind=" + kind + "&offset=" + offset, {
        priority: "low",
        signal: AbortSignal.timeout(6000),
      });
      if (!r.ok) throw Error();
      const items = await r.json();
      if (!main.isConnected) return;
      if (kind === "home") {
        home(main, items);
        return;
      }
      for (const item of items) insert(main, item);
      offset += items.length;
      more.hidden = items.length < 40;
      more.textContent = "更早的记录 →";
      const hash = location.hash.slice(1);
      if (hash && offset === items.length && /^[0-9a-f-]{36}$/.test(hash)) {
        if (!document.getElementById(hash) && !more.hidden) {
          const response = await fetch(
            "/api/journal?kind=" + kind + "&id=" + hash,
            { priority: "low", signal: AbortSignal.timeout(6000) }
          );
          if (response.ok && main.isConnected)
            for (const item of await response.json()) insert(main, item);
        }
        document.getElementById(hash)?.scrollIntoView();
      }
    } catch {
      if (more) {
        more.hidden = false;
        more.textContent = "暂时只显示静态存档，点击重试";
      }
    } finally {
      if (more) more.disabled = false;
    }
  };
  if (more) more.onclick = load;
  load();
}

function bootJournal() {
  const schedule = () => {
    if ("requestIdleCallback" in window)
      requestIdleCallback(() => startJournal(), { timeout: 1500 });
    else setTimeout(startJournal, 300);
  };
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
}

// Inline module runs after parsing. Swap thumbnails right away, but wait for
// `load` + idle before the secondary /api/journal request so it never competes
// with first paint, images or the font.
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    for (const image of document.querySelectorAll("img[data-thumbnail]")) {
      image.src = image.dataset.thumbnail;
      delete image.dataset.thumbnail;
    }
    bootJournal();
  })
);
