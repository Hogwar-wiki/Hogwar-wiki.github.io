(() => {
  const API = 'https://dashboard.hgwiki.dpdns.org/forum-api';
  const page = document.body.dataset.forumPage;
  let token = localStorage.getItem('hg_forum_token') || '';
  let user = null;
  try { user = JSON.parse(localStorage.getItem('hg_forum_user') || 'null'); } catch { user = null; }
  let deviceId = localStorage.getItem('hg_forum_device') || '';
  if (!deviceId) {
    deviceId = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
    localStorage.setItem('hg_forum_device', deviceId);
  }
  let categories = [];
  let currentCategory = new URLSearchParams(location.search).get('category') || '';
  let currentPage = 1;
  let currentPost = null;

  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = (ts) => new Date(ts).toLocaleString('zh-CN', { month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' });
  function ago(ts) {
    const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
    if (s < 60) return '刚刚';
    if (s < 3600) return Math.floor(s / 60) + ' 分钟前';
    if (s < 86400) return Math.floor(s / 3600) + ' 小时前';
    if (s < 86400 * 30) return Math.floor(s / 86400) + ' 天前';
    return fmt(ts);
  }
  function fmtBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return v + ' B';
    if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB';
    if (v < 1024 * 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + ' MB';
    return (v / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }
  function message(text, ok = false) {
    const el = $('#forum-message');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('ok', !!ok);
  }
  async function api(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = 'Bearer ' + token;
    headers['x-forum-device'] = deviceId;
    const res = await fetch(API + path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) throw new Error(data.error || '请求失败，请稍后再试');
    return data;
  }
  function saveAuth(data) {
    token = data.token || '';
    user = data.user || null;
    if (token) localStorage.setItem('hg_forum_token', token); else localStorage.removeItem('hg_forum_token');
    if (user) localStorage.setItem('hg_forum_user', JSON.stringify(user)); else localStorage.removeItem('hg_forum_user');
    renderAuth();
  }
  function renderAuth() {
    const bar = $('#forum-auth-bar');
    if (!bar) return;
    if (user) {
      bar.innerHTML = `<span class="forum-user">${esc(user.nickname)}${user.role === 'admin' ? ' <span class="forum-badge admin">管理员</span>' : ''}</span>
        <button class="forum-secondary" id="forum-logout" type="button">退出</button>`;
      $('#forum-logout').onclick = async () => {
        try { await api('/logout', { method:'POST', body:{} }); } catch {}
        saveAuth({});
        location.href = '/forum/';
      };
    } else {
      bar.innerHTML = `<button class="forum-secondary" id="forum-login-open" type="button">登录</button>
        <button class="forum-primary" id="forum-register-open" type="button">邀请码注册</button>`;
      $('#forum-login-open').onclick = () => openAuth('login');
      $('#forum-register-open').onclick = () => openAuth('register');
    }
  }
  function closeModal() { $('#forum-modal-root').innerHTML = ''; }
  function modal(html) {
    $('#forum-modal-root').innerHTML = `<div class="forum-modal-backdrop"><div class="forum-modal">${html}</div></div>`;
    $('.forum-modal-backdrop').addEventListener('click', (e) => { if (e.target.classList.contains('forum-modal-backdrop')) closeModal(); });
  }
  function openAuth(mode = 'login') {
    modal(`<h2>${mode === 'register' ? '注册洪高论坛' : '登录洪高论坛'}</h2>
      <div class="forum-tabs">
        <button type="button" data-mode="login" class="${mode === 'login' ? 'active' : ''}">登录</button>
        <button type="button" data-mode="register" class="${mode === 'register' ? 'active' : ''}">邀请码注册</button>
      </div>
      <form class="forum-form" id="forum-auth-form">
        <label>昵称<input name="nickname" maxlength="24" required autocomplete="username" placeholder="2–24 个字符"></label>
        <label>密码<input name="password" type="password" minlength="8" maxlength="128" required autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}" placeholder="至少 8 位"></label>
        ${mode === 'register' ? '<label>邀请码<input name="invite_code" required autocomplete="off" placeholder="例如 HG-ABCD-2345"></label>' : ''}
        <div class="forum-message" id="forum-auth-error"></div>
        <div class="forum-form-actions">
          <button class="forum-secondary" type="button" id="forum-auth-cancel">取消</button>
          <button class="forum-primary" type="submit">${mode === 'register' ? '注册并登录' : '登录'}</button>
        </div>
      </form>`);
    document.querySelectorAll('.forum-tabs button').forEach((b) => b.onclick = () => openAuth(b.dataset.mode));
    $('#forum-auth-cancel').onclick = closeModal;
    $('#forum-auth-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = { nickname: fd.get('nickname'), password: fd.get('password') };
      if (mode === 'register') payload.invite_code = fd.get('invite_code');
      try {
        const data = await api(mode === 'register' ? '/register' : '/login', { method:'POST', body:payload });
        saveAuth(data);
        closeModal();
        message(mode === 'register' ? '注册成功，欢迎来到洪高论坛。' : '登录成功。', true);
        if (page === 'index') { await loadPosts(true); renderAdmin(); }
        if (page === 'post') await loadPost();
      } catch (err) { $('#forum-auth-error').textContent = err.message; }
    };
  }
  function requireLogin() {
    if (user) return true;
    openAuth('login');
    return false;
  }
  async function loadCategories() {
    const data = await api('/categories');
    categories = data.categories || [];
    const box = $('#forum-categories');
    if (!box) return;
    box.innerHTML = `<button class="forum-chip ${!currentCategory ? 'active' : ''}" data-cat="" type="button">全部</button>` +
      categories.map((c) => `<button class="forum-chip ${currentCategory === c.id ? 'active' : ''}" data-cat="${esc(c.id)}" type="button">${esc(c.name)} · ${c.post_count}</button>`).join('');
    box.querySelectorAll('button').forEach((b) => b.onclick = () => {
      currentCategory = b.dataset.cat;
      loadCategories().then(() => loadPosts(true));
    });
  }
  function postCard(p) {
    return `<a class="forum-post-card" href="/forum/post/?id=${encodeURIComponent(p.id)}">
      <div class="forum-meta"><span class="forum-badge">${esc(p.category_name)}</span>${p.pinned ? '<span class="forum-badge pin">置顶</span>' : ''}${p.locked ? '<span class="forum-badge">已锁定</span>' : ''}<span>${esc(p.author_name)}</span><span>${ago(p.last_reply_at)}</span></div>
      <div class="forum-post-title">${esc(p.title)}</div>
      <p class="forum-excerpt">${esc(p.excerpt || '')}</p>
      <div class="forum-meta" style="margin-top:.7em"><span>回复 ${p.reply_count}</span><span>点赞 ${p.like_count}</span><span>浏览 ${p.view_count}</span></div>
    </a>`;
  }
  async function loadPosts(reset = false) {
    const box = $('#forum-posts');
    if (!box) return;
    if (!user) {
      box.innerHTML = '<div class="forum-empty">洪高论坛是邀请制社区。<br>登录后可以看帖、发帖和回复；没有账号请用邀请码注册。</div>';
      $('#forum-more').hidden = true;
      return;
    }
    if (reset) { currentPage = 1; box.innerHTML = '<div class="forum-empty">正在加载…</div>'; }
    const q = $('#forum-search')?.value.trim() || '';
    const sort = $('#forum-sort')?.value || 'latest';
    const params = new URLSearchParams({ page:String(currentPage), sort });
    if (currentCategory) params.set('category', currentCategory);
    if (q) params.set('q', q);
    try {
      const data = await api('/posts?' + params);
      const html = data.posts.map(postCard).join('');
      if (reset) box.innerHTML = html || '<div class="forum-empty">这里还没有帖子，来发第一帖吧。</div>';
      else box.insertAdjacentHTML('beforeend', html);
      $('#forum-more').hidden = !data.has_more;
      message('');
    } catch (err) {
      box.innerHTML = `<div class="forum-empty">${esc(err.message)}</div>`;
    }
  }
  function openPostForm(post = null) {
    if (!requireLogin()) return;
    modal(`<h2>${post ? '编辑帖子' : '发帖'}</h2>
      <form class="forum-form" id="forum-post-form">
        <label>板块<select name="category_id" required>${categories.map((c) => `<option value="${esc(c.id)}" ${post?.category_id === c.id || currentCategory === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label>标题<input name="title" maxlength="80" required value="${esc(post?.title || '')}" placeholder="标题"></label>
        <label>正文<textarea name="body" rows="9" maxlength="10000" required placeholder="写下正文">${esc(post?.body || '')}</textarea></label>
        <div class="forum-message" id="forum-post-error"></div>
        <div class="forum-form-actions">
          <button class="forum-secondary" type="button" id="forum-post-cancel">取消</button>
          <button class="forum-primary" type="submit">${post ? '保存' : '发表'}</button>
        </div>
      </form>`);
    $('#forum-post-cancel').onclick = closeModal;
    $('#forum-post-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = { category_id:fd.get('category_id'), title:fd.get('title'), body:fd.get('body') };
      try {
        if (post) {
          await api('/posts/' + encodeURIComponent(post.id), { method:'PATCH', body:payload });
          closeModal();
          await loadPost();
        } else {
          const data = await api('/posts', { method:'POST', body:payload });
          location.href = '/forum/post/?id=' + encodeURIComponent(data.id);
        }
      } catch (err) { $('#forum-post-error').textContent = err.message; }
    };
  }
  async function report(kind, id) {
    if (!requireLogin()) return;
    const reason = prompt('举报原因');
    if (!reason) return;
    try {
      await api('/reports', { method:'POST', body: kind === 'post' ? { post_id:id, reason } : { reply_id:id, reason } });
      message('举报已提交，管理员会处理。', true);
    } catch (err) { message(err.message); }
  }
  async function loadPost() {
    const id = new URLSearchParams(location.search).get('id');
    const box = $('#forum-post-detail');
    const repliesBox = $('#forum-replies');
    if (!id) { box.innerHTML = '<div class="forum-empty">缺少帖子编号。</div>'; return; }
    if (!user) {
      box.innerHTML = '<div class="forum-empty">登录后才能查看帖子。</div>';
      repliesBox.innerHTML = '';
      return;
    }
    try {
      const data = await api('/posts/' + encodeURIComponent(id));
      currentPost = data.post;
      const p = data.post;
      document.title = p.title + ' - 洪高论坛';
      const own = user.id === p.author_id;
      const admin = user.role === 'admin';
      box.innerHTML = `<div class="forum-meta"><span class="forum-badge">${esc(p.category_name)}</span>${p.pinned ? '<span class="forum-badge pin">置顶</span>' : ''}${p.locked ? '<span class="forum-badge">已锁定</span>' : ''}<span>${esc(p.author_name)}${p.author_role === 'admin' ? ' · 管理员' : ''}</span><span>${fmt(p.created_at)}</span><span>浏览 ${p.view_count}</span></div>
        <h1 class="forum-detail-title">${esc(p.title)}</h1>
        <div class="forum-body">${esc(p.body)}</div>
        <div class="forum-actions">
          <button class="forum-small ${p.liked ? 'active' : ''}" id="forum-like" type="button">点赞 ${p.like_count}</button>
          <button class="forum-small" id="forum-report-post" type="button">举报</button>
          ${(own || admin) ? '<button class="forum-small" id="forum-edit-post" type="button">编辑</button><button class="forum-danger" id="forum-delete-post" type="button">删除</button>' : ''}
          ${admin ? `<button class="forum-small" id="forum-pin" type="button">${p.pinned ? '取消置顶' : '置顶'}</button><button class="forum-small" id="forum-lock" type="button">${p.locked ? '解锁' : '锁帖'}</button>` : ''}
        </div>`;
      $('#forum-like').onclick = async () => {
        try { await api('/posts/' + encodeURIComponent(id) + '/like', { method:'POST', body:{} }); await loadPost(); }
        catch (err) { message(err.message); }
      };
      $('#forum-report-post').onclick = () => report('post', id);
      const edit = $('#forum-edit-post');
      if (edit) edit.onclick = async () => { if (!categories.length) await loadCategories(); openPostForm(p); };
      const del = $('#forum-delete-post');
      if (del) del.onclick = async () => {
        if (!confirm('确定删除这个帖子吗？')) return;
        try { await api('/posts/' + encodeURIComponent(id), { method:'DELETE', body:{} }); location.href = '/forum/'; }
        catch (err) { message(err.message); }
      };
      const pin = $('#forum-pin');
      if (pin) pin.onclick = async () => { await api('/posts/' + encodeURIComponent(id), { method:'PATCH', body:{ pinned:!p.pinned } }); await loadPost(); };
      const lock = $('#forum-lock');
      if (lock) lock.onclick = async () => { await api('/posts/' + encodeURIComponent(id), { method:'PATCH', body:{ locked:!p.locked } }); await loadPost(); };

      repliesBox.innerHTML = data.replies.length ? data.replies.map((r) => `
        <article class="forum-reply">
          <div class="forum-meta"><span>${esc(r.author_name)}${r.author_role === 'admin' ? ' · 管理员' : ''}</span><span>${fmt(r.created_at)}</span></div>
          <div class="forum-body">${esc(r.body)}</div>
          <div class="forum-actions">
            <button class="forum-small" data-report-reply="${esc(r.id)}" type="button">举报</button>
            ${(user.id === r.author_id || admin) ? `<button class="forum-small" data-edit-reply="${esc(r.id)}" type="button">编辑</button><button class="forum-danger" data-delete-reply="${esc(r.id)}" type="button">删除</button>` : ''}
          </div>
        </article>`).join('') : '<div class="forum-empty">还没有回复。</div>';
      repliesBox.querySelectorAll('[data-report-reply]').forEach((b) => b.onclick = () => report('reply', b.dataset.reportReply));
      repliesBox.querySelectorAll('[data-delete-reply]').forEach((b) => b.onclick = async () => {
        if (!confirm('确定删除这条回复吗？')) return;
        await api('/replies/' + encodeURIComponent(b.dataset.deleteReply), { method:'DELETE', body:{} });
        await loadPost();
      });
      repliesBox.querySelectorAll('[data-edit-reply]').forEach((b) => b.onclick = async () => {
        const reply = data.replies.find((r) => r.id === b.dataset.editReply);
        const text = prompt('编辑回复', reply?.body || '');
        if (text === null) return;
        await api('/replies/' + encodeURIComponent(b.dataset.editReply), { method:'PATCH', body:{ body:text } });
        await loadPost();
      });
      const form = $('#forum-reply-form');
      form.style.display = p.locked && !admin ? 'none' : '';
      message(p.locked && !admin ? '帖子已锁定，不能回复。' : '');
    } catch (err) {
      box.innerHTML = `<div class="forum-empty">${esc(err.message)}</div>`;
      repliesBox.innerHTML = '';
    }
  }
  async function renderAdmin() {
    const box = $('#forum-admin');
    if (!box) return;
    if (!user || user.role !== 'admin') { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = `<h2 class="forum-section-title">论坛管理</h2><div class="forum-admin-grid">
      <div class="forum-admin-box"><h3>生成邀请码</h3>
        <form class="forum-form" id="forum-invite-form">
          <label>数量<input name="count" type="number" min="1" max="20" value="5"></label>
          <label>身份<select name="role"><option value="member">普通成员</option><option value="admin">管理员</option></select></label>
          <label>有效天数<input name="days" type="number" min="1" max="365" value="30"></label>
          <button class="forum-primary" type="submit">生成</button>
        </form><div id="forum-new-codes" class="forum-code-list"></div>
      </div>
      <div class="forum-admin-box"><h3>邀请码记录</h3><div id="forum-invite-list">加载中…</div></div>
      <div class="forum-admin-box"><h3>举报</h3><div id="forum-report-list">加载中…</div></div>
      <div class="forum-admin-box"><h3>标记追踪（只追踪，不处理）</h3><div id="forum-flag-list">加载中…</div></div>
      <div class="forum-admin-box"><h3>用户</h3><div id="forum-user-list">加载中…</div></div>
      <div class="forum-admin-box"><h3>数据库容量（仅管理员可见）</h3><div id="forum-storage">加载中…</div></div>
      <div class="forum-admin-box"><h3>删除归档（仅管理员可见）</h3><p class="forum-meta">帖子或回复被删除时自动静默归档，不对外显示，保留 180 天后自动清理。</p><div id="forum-archive-list">加载中…</div></div>
    </div>`;
    $('#forum-invite-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const data = await api('/admin/invites', { method:'POST', body:{ count:Number(fd.get('count')), role:fd.get('role'), days:Number(fd.get('days')) } });
        $('#forum-new-codes').innerHTML = data.codes.map((c) => `<div class="forum-code">${esc(c)}</div>`).join('') +
          '<p class="forum-meta">邀请码只显示这一次，请复制保存。每个码只能用一次。</p>';
        await loadAdminLists();
      } catch (err) { message(err.message); }
    };
    await loadAdminLists();
    loadAdminExtras();
  }
  async function loadAdminExtras() {
    const storageBox = $('#forum-storage');
    const archiveBox = $('#forum-archive-list');
    try {
      const d = await api('/admin/storage');
      const pct = Math.min(100, Math.max(0, d.percent || 0));
      const levelText = d.level === 'critical' ? '容量告急，请尽快清理' : d.level === 'warning' ? '容量偏高，注意清理' : '容量正常';
      if (storageBox) storageBox.innerHTML = `
        <div class="forum-storage-head"><span>D1 已用${d.estimated ? '约' : ''} ${fmtBytes(d.used_bytes)} / ${fmtBytes(d.limit_bytes)}${d.estimated ? '（内容估算）' : ''}</span><strong>${pct.toFixed(2)}%</strong></div>
        <div class="forum-storage-bar"><span style="width:${Math.max(pct, 0.5)}%" class="${esc(d.level)}"></span></div>
        <p class="forum-meta">${levelText} · 帖子 ${d.counts.posts} · 回复 ${d.counts.replies} · 已删除帖子 ${d.counts.deleted_posts} · 删除归档 ${d.counts.archive} 条（约 ${fmtBytes(d.counts.archive_bytes)}）· 用户 ${d.counts.users}</p>
        <button class="forum-small" id="forum-storage-refresh" type="button">重新检测</button>`;
      const refresh = $('#forum-storage-refresh');
      if (refresh) refresh.onclick = () => loadAdminExtras();
    } catch (err) {
      if (storageBox) storageBox.innerHTML = `<p class="forum-meta">容量检测失败：${esc(err.message)}</p>`;
    }
    try {
      const d = await api('/admin/deleted-archive');
      if (archiveBox) archiveBox.innerHTML = d.archive.length ? d.archive.map((a) => `
        <div class="forum-list-row"><span>${a.kind === 'post' ? '帖子' : '回复'} · ${esc(a.title || a.excerpt || '')}<br>
        <span class="forum-meta">作者 ${esc(a.author_name || '未知')} · ${a.delete_source === 'admin' ? '管理员删除' : '作者删除'}${a.deleted_by_name ? '（' + esc(a.deleted_by_name) + '）' : ''} · ${fmt(a.deleted_at)} 删除 · ${fmt(a.expires_at)} 清理</span></span></div>`).join('')
        : '<p class="forum-meta">还没有删除归档。</p>';
    } catch (err) {
      if (archiveBox) archiveBox.innerHTML = `<p class="forum-meta">归档读取失败：${esc(err.message)}</p>`;
    }
  }
  async function loadAdminLists() {
    try {
      const [invites, reports, users, flags] = await Promise.all([
        api('/admin/invites'), api('/admin/reports'), api('/admin/users'), api('/admin/flags')
      ]);
      $('#forum-invite-list').innerHTML = invites.invites.length ? invites.invites.map((i) => `
        <div class="forum-list-row"><span>${i.role === 'admin' ? '管理员' : '成员'} · ${i.used_by_name ? '已被 ' + esc(i.used_by_name) + ' 使用' : i.revoked_at ? '已撤销' : '未使用'}<br><span class="forum-meta">${fmt(i.created_at)} 生成</span></span>
        ${!i.used_by_name && !i.revoked_at ? `<button class="forum-danger" data-revoke="${esc(i.id)}" type="button">撤销</button>` : ''}</div>`).join('') : '<p class="forum-meta">还没有邀请码。</p>';
      document.querySelectorAll('[data-revoke]').forEach((b) => b.onclick = async () => {
        await api('/admin/invites/' + encodeURIComponent(b.dataset.revoke), { method:'DELETE', body:{} });
        await loadAdminLists();
      });
      $('#forum-report-list').innerHTML = reports.reports.length ? reports.reports.map((r) => `
        <div class="forum-list-row"><span>${r.status === 'open' ? '待处理' : '已处理'} · ${esc(r.reporter_name)} 举报${r.post_title ? '《' + esc(r.post_title) + '》' : '回复'}<br>${esc(r.reason)}</span>
        ${r.status === 'open' ? `<button class="forum-small" data-close-report="${esc(r.id)}" type="button">标记已处理</button>` : ''}</div>`).join('') : '<p class="forum-meta">没有举报。</p>';
      document.querySelectorAll('[data-close-report]').forEach((b) => b.onclick = async () => {
        await api('/admin/reports/' + encodeURIComponent(b.dataset.closeReport), { method:'PATCH', body:{ status:'closed' } });
        await loadAdminLists();
      });
      $('#forum-flag-list').innerHTML = flags.flags.length ? flags.flags.map((f) => `
        <div class="forum-list-row"><span>${f.status === 'open' ? '追踪中' : '已关闭'} · ${esc(f.author_name)} · ${esc(f.reason)}<br><span class="forum-meta">${esc(f.excerpt)}</span></span>
        ${f.status === 'open' ? `<button class="forum-small" data-close-flag="${esc(f.id)}" type="button">关闭标记</button>` : ''}</div>`).join('') : '<p class="forum-meta">没有标记。</p>';
      document.querySelectorAll('[data-close-flag]').forEach((b) => b.onclick = async () => {
        await api('/admin/flags/' + encodeURIComponent(b.dataset.closeFlag), { method:'PATCH', body:{ status:'closed' } });
        await loadAdminLists();
      });
      $('#forum-user-list').innerHTML = users.users.map((u) => `
        <div class="forum-list-row"><span>${esc(u.nickname)} · ${u.role === 'admin' ? '管理员' : '成员'} · ${u.status === 'active' ? '正常' : '已停用'}${u.device_banned ? ' · 设备已封' : ''}${u.last_ip ? `<br><span class="forum-meta">IP ${esc(u.last_ip)}</span>` : ''}</span>
        ${u.id !== user.id ? `<span><button class="forum-small" data-user-role="${esc(u.id)}" data-role="${u.role === 'admin' ? 'member' : 'admin'}" type="button">${u.role === 'admin' ? '取消管理员' : '设为管理员'}</button>
        <button class="forum-danger" data-user-status="${esc(u.id)}" data-status="${u.status === 'active' ? 'banned' : 'active'}" type="button">${u.status === 'active' ? '停用' : '恢复'}</button>
        ${!u.device_banned ? `<button class="forum-danger" data-ban-device="${esc(u.id)}" type="button">封设备</button>` : ''}</span>` : ''}</div>`).join('');
      document.querySelectorAll('[data-user-role]').forEach((b) => b.onclick = async () => {
        await api('/admin/users/' + encodeURIComponent(b.dataset.userRole), { method:'PATCH', body:{ role:b.dataset.role } });
        await loadAdminLists();
      });
      document.querySelectorAll('[data-user-status]').forEach((b) => b.onclick = async () => {
        await api('/admin/users/' + encodeURIComponent(b.dataset.userStatus), { method:'PATCH', body:{ status:b.dataset.status } });
        await loadAdminLists();
      });
      document.querySelectorAll('[data-ban-device]').forEach((b) => b.onclick = async () => {
        if (!confirm('封禁该用户的设备并停用账号？')) return;
        try { await api('/admin/users/' + encodeURIComponent(b.dataset.banDevice) + '/ban-device', { method:'POST', body:{ reason:'论坛违规' } }); }
        catch (err) { message(err.message); }
        await loadAdminLists();
      });
    } catch (err) { message(err.message); }
  }
  async function init() {
    renderAuth();
    try {
      const me = await api('/me');
      if (me.user) { user = me.user; localStorage.setItem('hg_forum_user', JSON.stringify(user)); }
      else if (token) { token = ''; user = null; localStorage.removeItem('hg_forum_token'); localStorage.removeItem('hg_forum_user'); }
      renderAuth();
    } catch {}
    if (page === 'index') {
      await loadCategories();
      await loadPosts(true);
      renderAdmin();
      let timer;
      $('#forum-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => loadPosts(true), 300); });
      $('#forum-sort').addEventListener('change', () => loadPosts(true));
      $('#forum-new-post').onclick = () => openPostForm();
      $('#forum-more').onclick = async () => { currentPage++; await loadPosts(false); };
    }
    if (page === 'post') {
      await loadPost();
      $('#forum-reply-form').onsubmit = async (e) => {
        e.preventDefault();
        if (!requireLogin()) return;
        const id = new URLSearchParams(location.search).get('id');
        const text = $('#forum-reply-body').value.trim();
        if (!text) return;
        try {
          await api('/posts/' + encodeURIComponent(id) + '/replies', { method:'POST', body:{ body:text } });
          $('#forum-reply-body').value = '';
          await loadPost();
        } catch (err) { message(err.message); }
      };
    }
  }
  init();
})();
