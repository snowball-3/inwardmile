// Served only at /api/desk. No analytics or external code on the author page.
export const desk = `<!doctype html><html lang="zh-CN">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Inward Mile · 管理</title>
<style>
*{box-sizing:border-box}
body{max-width:720px;margin:32px auto 80px;padding:0 20px;background:#fffdf8;color:#171717;font:16px/1.75 system-ui,sans-serif}
header,nav,.actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
button,input,select,textarea{font:inherit;padding:8px 10px;max-width:100%;background:transparent;color:inherit;border:1px solid #bbb}
button{cursor:pointer;border:none;text-decoration:underline;text-underline-offset:5px}
button:hover,button[aria-selected=true]{color:#c41818}
input,textarea{width:100%;display:block;margin:6px 0 14px}
small,#status{color:#605b55}h1{font-size:22px}h2{font-size:18px}article,nav{border-bottom:1px solid #ddd;padding:15px 0}
p{white-space:pre-wrap;overflow-wrap:anywhere}nav{justify-content:start}button:disabled{opacity:.5}img{max-width:200px}
</style>
<header><h1>Inward Mile　管理</h1><button hidden id="exit">退出</button></header>
<div id="login"><label>管理密钥<input type="password" autocomplete="off" id="key"></label>
<button id="enter">进入</button></div>
<p id="status" role="status"></p>
<main hidden>
<nav><button data-tab="write">写记录</button><button data-tab="comments">留言</button><button data-tab="likes">喜欢</button><button data-tab="entries">往日记录</button></nav>
<section id="write">
<h2>写下今天</h2>
<form>
<div class="actions"><select name="kind" aria-label="栏目"><option value="now">NOW</option><option value="notes">随记</option></select>
<select name="status" aria-label="可见范围"><option value="private">仅自己可见</option><option value="published">公开到网站</option></select></div>
<label>记录日期<input name="day" type="date" required></label>
<label>地点（选填）<input name="place" maxlength="50"></label>
<label>正文<textarea name="body" rows="6" required maxlength="3000"></textarea></label>
<div id="upload" hidden>
<label>配图（选填）<input type="file" id="image" accept="image/jpeg,image/png,image/webp"></label><small>只保存压缩后的图片，原图请自行留存。</small>
<label>图片说明<input name="alt" maxlength="140"></label>
</div>
<button id="save">保存记录</button>
</form></section>
<section id="list" hidden></section>
<div class="actions"><button id="previous" hidden>← 上页</button><button id="next" hidden>下页 →</button></div>
</main>
<script src="/desk.js" defer></script></html>`;
