async function api(path, data, timeout = 10000) {
  const r = await fetch("/api/" + path, {
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {}),
    priority: "low",
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok)
    throw Error(
      r.status === 429 ? "操作频繁，请稍后重试" : "暂时无法连接，请稍后重试"
    );
  return r.json();
}
let likes;
function textElement(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
const nearby =
  "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries, observer) => {
          for (const row of entries) {
            if (!row.isIntersecting) continue;
            observer.unobserve(row.target);
            row.target.mount();
          }
        },
        { rootMargin: "240px" }
      )
    : null;

class ResponseBox extends HTMLElement {
  connectedCallback() {
    if (nearby) nearby.observe(this);
    else this.mount();
  }
  disconnectedCallback() {
    nearby?.unobserve(this);
  }
  mount() {
    if (this.firstChild) return;
    const target = this.dataset.target;
    this.innerHTML = `<button type="button" aria-pressed="false" disabled><span aria-hidden="true">♡</span> 喜欢</button>
   <button type="button" aria-expanded="false">留言</button>
   <small role="status"></small>
   <div hidden><form>
   <input aria-label="昵称" placeholder="昵称（选填）" maxlength="24">
   <input aria-hidden="true" tabindex="-1" hidden name="website" autocomplete="off">
   <textarea placeholder="想说点什么？" aria-label="留言内容" required maxlength="300" rows="3"></textarea>
   <small>留言保存在本站，审核通过后公开。请勿填写联系方式等隐私信息。</small><br>
   <button>提交留言 →</button>
   </form><div class="thread"></div><button type="button" hidden>更多留言 →</button></div>`;
    const [like, note, submit, more] = this.querySelectorAll("button");
    const box = this.querySelector("div"),
      thread = this.querySelector(".thread"),
      status = this.querySelector("small"),
      form = this.querySelector("form");
    const render = on => {
      like.setAttribute("aria-pressed", String(on));
      like.firstChild.textContent = on ? "♥" : "♡";
      like.lastChild.textContent = on ? " 已喜欢" : " 喜欢";
    };
    const initialize = async () => {
      try {
        likes ??= api("likes", null, 4000).then(ids => new Set(ids));
        render((await likes).has(target));
        like.disabled = false;
      } catch {
        likes = null;
        like.disabled = false;
        like.textContent = "重试加载喜欢";
        like.onclick = () => {
          this.replaceChildren();
          this.mount();
        };
      }
    };
    initialize();
    like.onclick = async () => {
      like.disabled = true;
      status.textContent = "";
      try {
        const { liked } = await api("like", {
          target,
          liked: like.getAttribute("aria-pressed") !== "true",
        });
        const saved = await likes;
        if (liked) saved.add(target);
        else saved.delete(target);
        render(liked);
      } catch (e) {
        status.textContent = e.message;
      } finally {
        like.disabled = false;
      }
    };
    async function load() {
      more.disabled = true;
      try {
        const rows = await api(
          "comments?target=" +
            encodeURIComponent(target) +
            "&offset=" +
            thread.childElementCount
        );
        for (const row of rows) {
          const item = textElement("div", "");
          item.className = "message";
          item.append(
            textElement(
              "small",
              row.nickname +
                " · " +
                new Date(row.created_at).toLocaleDateString("zh-CN")
            ),
            textElement("p", row.body)
          );
          if (row.reply) {
            const reply = textElement("p", "Sterling 回复　" + row.reply);
            reply.className = "reply";
            item.append(reply);
          }
          thread.append(item);
        }
        more.hidden = rows.length < 30;
      } catch (e) {
        status.textContent = e.message;
        more.hidden = false;
      } finally {
        more.disabled = false;
      }
    }
    more.onclick = load;
    note.onclick = () => {
      box.hidden = !box.hidden;
      note.textContent = box.hidden ? "留言" : "收起留言";
      note.setAttribute("aria-expanded", String(!box.hidden));
      if (!box.hidden && !thread.childElementCount && !more.disabled) load();
    };
    form.onsubmit = async ev => {
      ev.preventDefault();
      const body = form.querySelector("textarea").value.trim();
      if (!body) return;
      submit.disabled = true;
      try {
        await api("comment", {
          target,
          nickname: form.querySelector("input").value,
          body,
          website: form.elements.website.value,
        });
        status.textContent = "已收到，等待审核。";
        form.reset();
      } catch (e) {
        status.textContent = e.message;
      } finally {
        submit.disabled = false;
      }
    };
  }
}
if (!customElements.get("mile-response"))
  customElements.define("mile-response", ResponseBox);
