/* 应用外壳：固定一级导航、顶栏、哈希路由 */
(function () {
  'use strict';
  const App = window.App;
  const U = App.U;
  App.modules = App.modules || {};

  const ICONS = {
    home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c1.2-3.5 4-5.2 7.5-5.2s6.3 1.7 7.5 5.2"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2.2 5-5 2.2 2.2-5z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M8 7h8M8 11h6"/>',
    cap: '<path d="M2.5 8.5L12 4l9.5 4.5L12 13z"/><path d="M6 10.8V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.2"/>',
    send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-3.5-7L3 10z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.5L16.5 9"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
    folder: '<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V18a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    star: '<path d="M12 3.5l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.9l6.1-.8z"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    chat: '<path d="M20 12a7.5 7.5 0 01-7.5 7.5H8L4 22v-4.6A7.5 7.5 0 1120 12z"/>',
    alert: '<path d="M12 3.8L21 20H3z"/><path d="M12 9.5v4.2M12 16.6h.01"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.8h6V4"/><path d="M8.5 10h7M8.5 14h7M8.5 18h4"/>',
    chart: '<path d="M4 19V9M10 19V5M16 19v-6M22 19H2"/>',
    gear: '<circle cx="12" cy="12" r="3.4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>'
  };

  App.icon = function (name, size) {
    const s = size || 18;
    return '<svg class="nav-ico" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      (ICONS[name] || ICONS.list) + '</svg>';
  };

  const NAV = [
    { key: 'dashboard', label: '工作台首页', icon: 'home' },
    { key: 'students', label: '个人档案管理', icon: 'user' },
    { key: 'growth', label: '成长规划管理', icon: 'target' },
    { key: 'eduplan', label: '教育规划', icon: 'compass' },
    { key: 'learning', label: '学习管理', icon: 'book' },
    { key: 'training', label: '培训项目', icon: 'cap' },
    { key: 'apply', label: '教育审批', icon: 'send' },
    { key: 'myapproval', label: '我的审批', icon: 'check' },
    { key: 'approvals', label: '审批中心', icon: 'list' },
    { key: 'messages', label: '消息中心', icon: 'mail' },
    {
      key: 'docs', label: '文档中心', icon: 'folder',
      children: [
        { key: 'docs/mine', label: '我的文档库' },
        { key: 'docs/inbox', label: '收到的文档' },
        { key: 'docs/sent', label: '我的发送' },
        { key: 'docs/print', label: '打印中心' }
      ]
    },
    { key: 'conduct', label: '操行分管理', icon: 'star' },
    { key: 'leader', label: '工作台台长', icon: 'flag' },
    { key: 'talks', label: '学生谈话记录', icon: 'chat' },
    { key: 'rank', label: '违纪与危机预警排行榜', icon: 'alert' },
    { key: 'homework', label: '作业管理', icon: 'clipboard' },
    { key: 'scores', label: '成绩分析', icon: 'chart' },
    {
      key: 'settings', label: '系统设置', icon: 'gear',
      children: [
        { key: 'settings/basic', label: '基础设置' },
        { key: 'settings/roles', label: '角色管理' },
        { key: 'settings/data', label: '数据管理' },
        { key: 'settings/logs', label: '操作日志' }
      ]
    }
  ];

  App.NAV = NAV;

  function navBadge(key) {
    const Store = App.Store;
    if (key === 'messages') {
      const n = Store.unreadCount();
      return n ? '<span class="nav-badge">' + (n > 99 ? '99+' : n) + '</span>' : '';
    }
    if (key === 'myapproval' && Store.canApprove()) {
      const n = Store.pendingApprovals().length;
      return n ? '<span class="nav-badge">' + n + '</span>' : '';
    }
    if (key === 'rank') {
      const n = Store.riskList().filter(x => x.pending > 0 || x.level).length;
      return n ? '<span class="nav-badge amber">' + Math.min(n, 99) + '</span>' : '';
    }
    return '';
  }

  function renderSidebar() {
    const el = document.getElementById('sidebar');
    const Store = App.Store;
    const st = Store.settings;
    el.innerHTML = '<div class="brand"><div class="brand-mark">班</div>' +
      '<div class="brand-text"><div class="brand-title">班级管理系统</div>' +
      '<div class="brand-sub">' + U.esc(st.school) + '</div></div></div>' +
      '<nav class="nav">' + NAV.filter(item => Store.canView(item.key)).map(item => {
        if (item.children) {
          const active = App.route === item.key || App.route.indexOf(item.key + '/') === 0;
          return '<button class="nav-item' + (active ? ' active' : '') + '" data-nav="' + item.children[0].key + '">' +
            App.icon(item.icon) + '<span class="nav-label">' + U.esc(item.label) + '</span></button>' +
            '<div class="nav-children">' + item.children.map(c =>
              '<button class="nav-child' + (App.route === c.key ? ' active' : '') + '" data-nav="' + c.key + '">' + U.esc(c.label) + '</button>'
            ).join('') + '</div>';
        }
        const active = App.route === item.key || App.route.indexOf(item.key + '/') === 0;
        return '<button class="nav-item' + (active ? ' active' : '') + '" data-nav="' + item.key + '">' +
          App.icon(item.icon) + '<span class="nav-label">' + U.esc(item.label) + '</span>' + navBadge(item.key) + '</button>';
      }).join('') + '</nav>' +
      '<div class="sidebar-foot"><b>数据本地存储</b><br>学号唯一标识 · 未上传第三方<br>v1.0 · 单班级管理</div>';
    el.querySelectorAll('[data-nav]').forEach(btn => {
      btn.onclick = () => {
        App.go(btn.getAttribute('data-nav'));
        el.classList.remove('open');
      };
    });
  }

  function renderTopbar() {
    const el = document.getElementById('topbar');
    const Store = App.Store;
    const st = Store.settings;
    const auth = App.Auth && App.Auth.current();
    const person = auth ? auth.name : (st.teacherName && st.teacherName !== '待填写' ? st.teacherName : '');
    const todo = Store.todoCount();
    const unread = Store.unreadCount();
    el.innerHTML = '<div class="tb-left">' +
      '<button class="icon-btn mobile-nav-btn" id="navToggle" aria-label="展开导航">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>' +
      '<div class="tb-context"><div class="tb-school">' + U.esc(st.school) + ' · ' + U.esc(st.className) + '</div>' +
      '<div class="tb-term">' + U.esc(st.year) + '学年 ' + U.esc(st.term) + ' · ' + U.esc(st.week) + ' · ' + U.esc(Store.roleName()) +
      (person ? ' ' + U.esc(person) : '') + '</div></div>' +
      '</div><div class="tb-right">' +
      (Store.canView('myapproval') || Store.canView('rank')
        ? '<button class="tb-item" id="todoChip" title="待我审批 + 未处理预警">待办 <b>' + todo + '</b></button>' : '') +
      (Store.canView('messages')
        ? '<button class="icon-btn" id="msgBell" title="消息中心（未读 ' + unread + ' 条）">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M18 8a6 6 0 10-12 0c0 7-3 7-3 7h18s-3 0-3-7"/><path d="M10.3 21a2 2 0 003.4 0"/></svg>' +
          (unread ? '<span class="red-dot"></span>' : '') + '</button>' : '') +
      '<div class="tb-user" title="' + U.esc(person || '未登录') + ' · ' + U.esc(auth ? auth.subject : '') + '">' +
      '<div class="avatar">' + U.esc(U.initials(person || '师')) + '</div>' +
      '<div class="tb-user-info"><div class="tb-user-name">' + U.esc(person || '未登录') +
      '<span class="tb-user-role">' + U.esc(Store.roleName()) + '</span></div>' +
      '<div class="tb-user-sub">' + U.esc(auth ? auth.subject : '') + '</div></div></div>' +
      '<button class="btn btn-sm btn-ghost" id="pwdBtn" title="修改本人登录密码">修改密码</button>' +
      '<button class="btn btn-sm btn-ghost" id="logoutBtn" title="退出登录 / 切换账号">退出</button>' +
      '</div>';

    el.querySelector('#navToggle').onclick = () => document.getElementById('sidebar').classList.toggle('open');
    const msgBell = el.querySelector('#msgBell');
    if (msgBell) msgBell.onclick = () => App.go('messages');
    const todoChip = el.querySelector('#todoChip');
    if (todoChip) todoChip.onclick = () => {
      if (Store.approvalTodoCount()) App.go('myapproval');
      else if (Store.riskList().some(x => x.pending > 0)) App.go('rank');
      else App.go('myapproval');
    };
    el.querySelector('#pwdBtn').onclick = () => App.Auth.openPasswordModal(false);
    el.querySelector('#logoutBtn').onclick = async () => {
      const ok = await App.UI.confirm({
        title: '退出登录',
        message: '确定退出当前账号「' + (person || '未登录') + '」吗？',
        impact: '退出后需重新选择教师账号并输入密码，本地数据不会丢失。',
        confirmText: '退出登录'
      });
      if (ok) App.Auth.logout();
    };
  }

  App.go = function (route) {
    if (!route || route === App.route) {
      App.render();
      return;
    }
    location.hash = '#/' + route;
  };

  App.render = function () {
    const Store = App.Store;
    const hash = (location.hash || '').replace(/^#\/?/, '');
    const route = hash || 'dashboard';
    App.route = route;
    if (route !== 'dashboard' && !Store.canView(route.split('/')[0])) {
      location.replace('#/dashboard');
      return;
    }
    const parts = route.split('/');
    const key = parts[0];
    const sub = parts[1] || '';
    const mod = App.modules[key] || App.modules.dashboard;

    renderSidebar();
    renderTopbar();

    const view = document.getElementById('view');
    view.innerHTML = '';
    try {
      mod.render(view, sub);
    } catch (err) {
      console.error(err);
      view.innerHTML = '<div class="card"><h3>页面加载出错</h3><p class="muted">' + U.esc(err.message) + '</p>' +
        '<button class="btn btn-primary" id="reloadError">刷新重试</button></div>';
      const reloadError = view.querySelector('#reloadError');
      if (reloadError) reloadError.onclick = () => location.reload();
    }
    document.title = (mod.title || '班级管理系统') + ' · 初2026级4班管理系统';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  App.boot = function () {
    App.DB.init(App.Remote && App.Remote.serverData);
    if (App.Auth) App.Auth.apply();
    if (App.Remote) App.Remote.afterBoot();
    window.addEventListener('hashchange', App.render);
    if (!location.hash) location.replace('#/dashboard');
    App.render();
    const auth = App.Auth && App.Auth.current();
    if (auth && auth.mustChangePassword) setTimeout(() => App.Auth.openPasswordModal(true), 320);
  };
})();
