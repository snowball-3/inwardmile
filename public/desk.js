(() => {
  const q = s => document.querySelector(s);
  let token = "",
    tab = "comments",
    offset = 0,
    state;
  const form = q("form");
  const status = msg => (q("#status").textContent = msg);
  function el(tag, text) {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  }
  async function api(path, body) {
    const res = await fetch("/api/admin/" + path, {
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok)
      throw Error(
        res.status === 401
          ? "密钥无效"
          : res.status === 503
            ? "管理服务尚未配置或暂时不可用"
            : "操作未成功，请检查内容后重试"
      );
    return res.json();
  }
  async function run(btn, fn) {
    btn.disabled = true;
    status("");
    try {
      await fn();
    } catch (e) {
      status(e.message);
    } finally {
      btn.disabled = false;
    }
  }
  async function refresh() {
    state = await api("dashboard?offset=" + offset);
    render();
  }
  const labels = {
    approved: "已公开",
    hidden: "已隐藏",
    pending: "待审核",
    archive: "静态存档",
    published: "已公开",
    private: "仅自己可见",
  };
  function render() {
    q("#write").hidden = tab !== "write";
    q("#list").hidden = tab === "write";
    q("#previous").hidden = !offset || !["comments", "entries"].includes(tab);
    q("#next").hidden = !state.more || !["comments", "entries"].includes(tab);
    for (const b of document.querySelectorAll("[data-tab]"))
      b.setAttribute("aria-selected", String(b.dataset.tab === tab));
    if (tab === "write") return;
    const list = q("#list");
    list.replaceChildren();
    if (!state[tab].length) list.append(el("p", "本页暂无记录。"));
    for (const row of state[tab]) {
      const item = el("article", "");
      list.append(item);
      if (tab === "likes") {
        item.append(
          el("p", (state.names[row.target] || row.target) + "　♡ " + row.total)
        );
        continue;
      }
      const comment = tab === "comments";
      item.append(
        el(
          "small",
          labels[row.status] +
            " · " +
            (comment
              ? new Date(row.created_at).toLocaleString("zh-CN")
              : row.day)
        )
      );
      item.append(
        el(
          "h2",
          comment
            ? (state.names[row.target] || row.target) + " · " + row.nickname
            : row.kind === "now"
              ? "NOW"
              : "随记"
        )
      );
      item.append(el("p", row.body));
      if (row.place) item.append(el("small", row.place));
      if (row.image_alt) item.append(el("p", "配图 · " + row.image_alt));
      if (row.status === "archive") continue;
      if (row.image_alt) {
        const show = el("button", "查看配图");
        item.append(show);
        show.onclick = () =>
          run(show, async () => {
            const r = await fetch("/api/admin/media/" + row.id, {
              headers: { Authorization: "Bearer " + token },
              signal: AbortSignal.timeout(15000),
            });
            if (!r.ok) throw Error("配图暂不可用");
            const img = new Image();
            img.alt = row.image_alt;
            img.src = URL.createObjectURL(await r.blob());
            img.onload = img.onerror = () => URL.revokeObjectURL(img.src);
            show.replaceWith(img);
          });
      }
      const reply = el("textarea", "");
      reply.placeholder = "作者回复（选填）";
      reply.maxLength = 600;
      reply.value = row.reply || "";
      if (comment) item.append(reply);
      for (const [action, label] of comment
        ? [
            ["approved", "通过并保存回复"],
            ["hidden", "隐藏"],
            ["delete", "永久删除"],
          ]
        : row.status === "private"
          ? [["published", "公开到网站"]]
          : [["private", "转为私密"]]) {
        const b = el("button", label);
        b.onclick = () =>
          run(b, async () => {
            if (
              ["delete", "published"].includes(action) &&
              !confirm("确认" + label + "？")
            )
              return;
            await api(comment ? "moderate" : "visibility", {
              id: row.id,
              status: action,
              reply: reply.value,
            });
            await refresh();
            status("已更新。");
          });
        item.append(b);
      }
    }
  }
  function reset() {
    form.reset();
    form.elements.day.value = new Date(Date.now() + 28800000)
      .toISOString()
      .slice(0, 10);
    q("#upload").hidden = true;
  }
  form.elements.kind.onchange = () => {
    q("#upload").hidden = form.elements.kind.value !== "notes";
  };
  async function compress(file) {
    const source = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    try {
      for (const width of [1440, 1080, 800, 600]) {
        const scale = Math.min(
          1,
          width / Math.max(source.width, source.height)
        );
        canvas.width = Math.max(1, Math.round(source.width * scale));
        canvas.height = Math.max(1, Math.round(source.height * scale));
        canvas
          .getContext("2d")
          .drawImage(source, 0, 0, canvas.width, canvas.height);
        const url = canvas.toDataURL("image/webp", 0.78);
        if (url.startsWith("data:image/webp;base64,") && url.length <= 262167)
          return url.split(",")[1];
      }
      throw Error("无法压缩到 192 KiB，请换用支持 WebP 的浏览器或较小图片。");
    } finally {
      source.close();
    }
  }
  form.onsubmit = e => {
    e.preventDefault();
    if (q("#save").disabled) return;
    run(q("#save"), async () => {
      const data = Object.fromEntries(new FormData(form));
      const file = q("#image").files[0];
      if (data.kind === "notes" && file) {
        if (!data.alt.trim()) throw Error("请填写图片说明。");
        data.image = await compress(file);
      }
      if (data.status === "published" && !confirm("确认公开到网站？")) return;
      await api("entry", data);
      reset();
      status(data.status === "published" ? "已发布。" : "已私密保存。");
    });
  };
  q("#enter").onclick = () =>
    run(q("#enter"), async () => {
      token = q("#key").value.trim();
      q("#key").value = "";
      try {
        await refresh();
      } catch (e) {
        token = "";
        throw e;
      }
      q("main").hidden = false;
      q("#login").hidden = true;
      q("#exit").hidden = false;
      reset();
    });
  q("#key").onkeydown = e => {
    if (e.key === "Enter") q("#enter").click();
  };
  q("#exit").onclick = () => location.reload();
  for (const b of document.querySelectorAll("[data-tab]"))
    b.onclick = () =>
      run(b, async () => {
        tab = b.dataset.tab;
        offset = 0;
        await refresh();
      });
  for (const [sel, n] of [
    ["#previous", -50],
    ["#next", 50],
  ])
    q(sel).onclick = () =>
      run(q(sel), async () => {
        offset = Math.max(0, offset + n);
        await refresh();
      });
})();
