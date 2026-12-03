/* 登录身份：教师姓名 + 密码；生产环境关闭账号公开目录与自助注册 */
(function () {
  'use strict';
  const App = window.App;
  const U = App.U;
  const KEY = 'ctwb_session_v1';
  const LAST = 'ctwb_last_user';

  const ROLE_LABEL = { homeroom: '班主任', subject: '学科教师', admin: '系统管理员' };

  const Auth = App.Auth = {
    roleLabel(role) { return ROLE_LABEL[role] || role; },
    accounts() { return []; },

    session() {
      try {
        const raw = localStorage.getItem(KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    current() {
      const s = this.session();
      if (!s || !s.name) return null;
      if (s.role) return {
        name: s.name,
        subject: s.subject || '',
        role: s.role,
        at: s.at,
        mustChangePassword: !!s.mustChangePassword
      };
      return null;
    },
    remember(user) {
      try {
        localStorage.setItem(KEY, JSON.stringify({
          name: user.name, subject: user.subject, role: user.role, at: U.now(),
          mustChangePassword: !!user.mustChangePassword
        }));
        localStorage.setItem(LAST, user.name);
      } catch (e) {}
    },

    /* 公网版本不再允许绕过服务器鉴权 */
    authenticate(name, pwd) {
      return { ok: false, message: '服务器暂不可用，无法离线登录，请稍后重试' };
    },

    logout() {
      try { localStorage.removeItem(KEY); } catch (e) {}
      if (App.Remote) App.Remote.clearToken();
      location.hash = '#/dashboard';
      location.reload();
    },

    /* 登录后把身份同步到当前班级设置（姓名 / 角色 / 任教学科） */
    apply() {
      const u = this.current();
      if (!u || !App.Store) return;
      const st = App.Store.settings;
      let changed = false;
      if (st.teacherName !== u.name) { st.teacherName = u.name; changed = true; }
      if (st.currentRole !== u.role) { st.currentRole = u.role; changed = true; }
      if (st.subject !== u.subject) { st.subject = u.subject; changed = true; }
      if (changed) App.Store.save();
    },

    /* 未登录先渲染登录页；登录成功后回调启动应用 */
    gate(onReady) {
      App.Remote.init().then(() => {
        const sess = this.current();
        if (!sess) return this.showLogin(onReady);
        if (!App.Remote.enabled) return this.showLogin(onReady);
        if (!App.Remote.token()) return this.showLogin(onReady);
        App.Remote.load().then(res => {
          if (res.unauthorized) {
            App.Remote.clearToken();
            return this.showLogin(onReady);
          }
          if (!res.error) App.Remote.serverData = res.data;
          onReady();
        });
      });
    },

    /* 所有教师均可修改本人密码；改密成功后服务端会作废旧令牌 */
    openPasswordModal(forced) {
      if (!App.Remote || !App.Remote.enabled) {
        App.UI.toast('服务器未连接，暂不能修改密码', 'warn');
        return;
      }
      const min = App.Remote.passwordMinLength || 8;
      const auth = this;
      const ctl = App.UI.open({
        title: '修改登录密码',
        subtitle: forced ? '当前仍在使用初始密码，请立即设置个人密码' : '修改后其他设备上的旧登录会立即失效',
        size: 'narrow',
        body:
          '<form id="pwdForm" autocomplete="off">' +
          '<div class="field"><label for="pwdOld">当前密码</label>' +
          '<input class="input" id="pwdOld" type="password" autocomplete="current-password" placeholder="请输入当前密码"></div>' +
          '<div class="field" style="margin-top:14px"><label for="pwdNew">新密码</label>' +
          '<input class="input" id="pwdNew" type="password" autocomplete="new-password" placeholder="至少 ' + min + ' 位"></div>' +
          '<div class="field" style="margin-top:14px"><label for="pwdNew2">确认新密码</label>' +
          '<input class="input" id="pwdNew2" type="password" autocomplete="new-password" placeholder="再次输入新密码"></div>' +
          '<div class="form-error" id="pwdErr"></div>' +
          '</form>',
        footer: '<button class="btn" data-close>稍后处理</button>' +
          '<button class="btn btn-primary" id="pwdSubmit">确认修改</button>',
        onMount(el, close) {
          const oldInput = el.querySelector('#pwdOld');
          const newInput = el.querySelector('#pwdNew');
          const newInput2 = el.querySelector('#pwdNew2');
          const errBox = el.querySelector('#pwdErr');
          const btn = el.querySelector('#pwdSubmit');
          const showErr = msg => { errBox.textContent = msg; errBox.classList.add('show'); };
          const submit = async () => {
            if (btn.disabled) return;
            errBox.classList.remove('show');
            if (!oldInput.value) return showErr('请输入当前密码');
            if (newInput.value.length < min) return showErr('新密码至少 ' + min + ' 位');
            if (newInput.value !== newInput2.value) return showErr('两次输入的新密码不一致');
            if (newInput.value === oldInput.value) return showErr('新密码不能与当前密码相同');
            btn.disabled = true;
            btn.textContent = '正在修改…';
            const res = await App.Remote.changePassword(oldInput.value, newInput.value);
            if (!res.ok) {
              btn.disabled = false;
              btn.textContent = '确认修改';
              showErr(res.message);
              oldInput.select();
              return;
            }
            try {
              const sess = auth.session();
              if (sess) {
                sess.mustChangePassword = false;
                localStorage.setItem(KEY, JSON.stringify(sess));
              }
            } catch (e) {}
            App.UI.toast(res.message || '密码已更新', 'success');
            close();
            App.render();
          };
          btn.onclick = submit;
          el.querySelector('#pwdForm').addEventListener('submit', e => { e.preventDefault(); submit(); });
          el.querySelector('#pwdForm').addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); submit(); }
          });
          setTimeout(() => oldInput.focus(), 60);
        }
      });
      return ctl;
    },

    showLogin(onReady) {
      document.body.classList.add('login-locked');
      if (!App.DB.data) App.DB.init();
      const st = App.DB.data.settings;
      const online = !!(App.Remote && App.Remote.enabled);
      const last = (() => { try { return localStorage.getItem(LAST); } catch (e) { return null; } })();

      const el = document.createElement('div');
      el.className = 'login-screen';
      el.id = 'loginScreen';
      el.innerHTML =
        '<div class="login-bg" aria-hidden="true"></div>' +
        '<div class="login-wrap">' +
        '<section class="login-intro">' +
        '<div class="login-brand"><div class="login-mark">班</div><div>' +
        '<div class="login-brand-title">班级管理系统</div>' +
        '<div class="login-brand-sub">' + U.esc(st.school) + '</div></div></div>' +
        '<h1>初2026级4班<br>教师工作台</h1>' +
        '<p class="login-lead">按教师岗位自动匹配权限，登录后进入对应工作视图。</p>' +
        '<ul class="login-points">' +
        '<li><b>班主任</b>学生档案、操行分、请假审批与班级总表</li>' +
        '<li><b>学科教师</b>作业、成绩与学习管理</li>' +
        '<li><b>系统管理员</b>基础设置、角色权限与数据管理</li>' +
        '</ul>' +
        '<div class="login-foot">' +
        (online ? '账号与数据统一保存在学校数据库 · 多设备共享' : '数据仅保存在本机浏览器 · 未连接服务器') +
        '</div>' +
        '</section>' +
        '<section class="login-card">' +
        '<div id="loginPane">' +
        '<h2>教师登录</h2>' +
        '<p class="login-sub">请输入本人姓名与登录密码</p>' +
        '<form id="loginForm" novalidate>' +
        '<div class="field">' +
        '<label for="loginUser">教师姓名</label>' +
        '<input class="input" id="loginUser" type="text" autocomplete="username" maxlength="20" placeholder="请输入本人教师姓名" value="' + U.esc(last || '') + '">' +
        '</div>' +
        '<div class="field">' +
        '<label for="loginPwd">密码</label>' +
        '<div class="pwd-wrap">' +
        '<input class="input" type="password" id="loginPwd" autocomplete="current-password" placeholder="请输入登录密码">' +
        '<button type="button" class="pwd-eye" id="pwdEye">显示</button>' +
        '</div>' +
        '</div>' +
        '<div class="form-error" id="loginErr"></div>' +
        '<button class="btn btn-primary login-submit" type="submit">登录系统</button>' +
        (!online
          ? '<div class="login-hint">服务器未连接，无法登录</div>'
          : (App.Remote.allowRegister
            ? '<div class="login-links"><span>还没有账号？</span><button type="button" class="link-btn" id="toRegister">注册教师账号</button></div>'
            : '<div class="login-hint">账号由系统管理员统一开通，不开放公开注册</div>')) +
        '</form>' +
        '</div>' +
        '<div id="regPane" hidden>' +
        '<h2>注册教师账号</h2>' +
        '<p class="login-sub">注册后默认为学科教师，可维护作业、成绩与学习管理</p>' +
        '<form id="regForm" novalidate>' +
        '<div class="field">' +
        '<label for="regName">教师姓名</label>' +
        '<input class="input" id="regName" type="text" maxlength="20" placeholder="请输入真实姓名（登录时使用）">' +
        '</div>' +
        '<div class="field">' +
        '<label for="regSubject">任教学科</label>' +
        '<input class="input" id="regSubject" type="text" maxlength="30" placeholder="如 语文 / 数学 / 英语">' +
        '</div>' +
        '<div class="field">' +
        '<label for="regPwd">设置密码</label>' +
        '<input class="input" id="regPwd" type="password" autocomplete="new-password" placeholder="至少 8 位">' +
        '</div>' +
        '<div class="field">' +
        '<label for="regPwd2">确认密码</label>' +
        '<input class="input" id="regPwd2" type="password" autocomplete="new-password" placeholder="再次输入密码">' +
        '</div>' +
        '<div class="form-error" id="regErr"></div>' +
        '<button class="btn btn-primary login-submit" type="submit">注册账号</button>' +
        '<div class="login-links"><span>已有账号？</span><button type="button" class="link-btn" id="toLogin">返回登录</button></div>' +
        '</form>' +
        '</div>' +
        '</section>' +
        '</div>';

      document.body.appendChild(el);

      const loginPane = el.querySelector('#loginPane');
      const regPane = el.querySelector('#regPane');
      const loginForm = el.querySelector('#loginForm');
      const regForm = el.querySelector('#regForm');
      const nameInput = el.querySelector('#loginUser');
      const pwd = el.querySelector('#loginPwd');
      const err = el.querySelector('#loginErr');
      const submit = el.querySelector('.login-submit');

      const showErr = (box, msg) => { box.textContent = msg; box.classList.add('show'); };
      const clearErr = box => box.classList.remove('show');

      el.querySelector('#pwdEye').addEventListener('click', e => {
        const show = pwd.type === 'password';
        pwd.type = show ? 'text' : 'password';
        e.target.textContent = show ? '隐藏' : '显示';
        pwd.focus();
      });
      nameInput.addEventListener('input', () => clearErr(err));
      pwd.addEventListener('input', () => clearErr(err));

      const toRegister = el.querySelector('#toRegister');
      if (toRegister) {
        toRegister.addEventListener('click', () => {
          loginPane.hidden = true;
          regPane.hidden = false;
          el.querySelector('#regName').value = nameInput.value.trim();
          el.querySelector('#regName').focus();
        });
      }
      el.querySelector('#toLogin').addEventListener('click', () => {
        regPane.hidden = true;
        loginPane.hidden = false;
        nameInput.focus();
      });

      loginForm.addEventListener('submit', async e => {
        e.preventDefault();
        if (submit.disabled) return;
        err.classList.remove('show');
        const name = nameInput.value.trim();
        if (!name) { showErr(err, '请输入教师姓名'); nameInput.focus(); return; }
        if (!pwd.value) { showErr(err, '请输入登录密码'); pwd.focus(); return; }

        if (!App.Remote.enabled) {
          const r = this.authenticate(name, pwd.value);
          if (!r.ok) { showErr(err, r.message); pwd.select(); return; }
          this.remember(r.user);
          document.body.classList.remove('login-locked');
          el.remove();
          onReady();
          return;
        }

        submit.disabled = true;
        submit.textContent = '正在登录…';
        const r = await App.Remote.login(name, pwd.value);
        if (!r.ok) {
          submit.disabled = false;
          submit.textContent = '登录系统';
          showErr(err, r.message);
          pwd.select();
          return;
        }
        const loaded = await App.Remote.load();
        if (loaded.unauthorized) {
          submit.disabled = false;
          submit.textContent = '登录系统';
          showErr(err, '服务器登录状态异常，请重试');
          return;
        }
        if (!loaded.error) App.Remote.serverData = loaded.data;
        this.remember(r.user);
        document.body.classList.remove('login-locked');
        el.remove();
        onReady();
      });

      const regErr = el.querySelector('#regErr');
      regForm.addEventListener('submit', async e => {
        e.preventDefault();
        clearErr(regErr);
        const rName = el.querySelector('#regName').value.trim();
        const rSubject = el.querySelector('#regSubject').value.trim();
        const rPwd = el.querySelector('#regPwd').value;
        const rPwd2 = el.querySelector('#regPwd2').value;
        if (rName.length < 2) return showErr(regErr, '请输入 2 个字以上的教师姓名');
        if (!rSubject) return showErr(regErr, '请填写任教学科');
        if (rPwd.length < (App.Remote.passwordMinLength || 8)) return showErr(regErr, '密码至少 8 位');
        if (rPwd !== rPwd2) return showErr(regErr, '两次输入的密码不一致');

        const regBtn = regForm.querySelector('.login-submit');
        regBtn.disabled = true;
        regBtn.textContent = '正在注册…';
        try {
          const res = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: rName, subject: rSubject, password: rPwd })
          });
          const j = await res.json().catch(() => ({}));
          if (!res.ok) {
            showErr(regErr, j.message || '注册失败，请稍后重试');
            return;
          }
          App.UI.toast('注册成功，请使用新密码登录', 'success');
          regPane.hidden = true;
          loginPane.hidden = false;
          nameInput.value = rName;
          pwd.value = '';
          pwd.focus();
        } catch (err2) {
          showErr(regErr, '无法连接服务器，请检查网络后重试');
        } finally {
          regBtn.disabled = false;
          regBtn.textContent = '注册账号';
        }
      });

      nameInput.focus();
    }
  };
})();
