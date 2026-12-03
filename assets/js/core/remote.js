/* 云端数据同步：登录鉴权 + SQLite 数据库读写 */
(function () {
  'use strict';
  const App = window.App;
  const TOKEN_KEY = 'ctwb_token_v1';

  const R = App.Remote = {
    enabled: false,
    production: false,
    allowRegister: false,
    passwordMinLength: 8,
    serverData: null,
    ready: false,
    timer: null,
    pendingJson: null,
    warned: false,

    token() {
      try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
    },
    setToken(token) {
      try { localStorage.setItem(TOKEN_KEY, token || ''); } catch (e) {}
    },
    clearToken() {
      try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    },

    async init() {
      try {
        const r = await fetch('/api/health', { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json();
        this.enabled = j.storage === 'sqlite';
        this.production = !!j.production;
        this.allowRegister = !!j.allowRegister;
        this.passwordMinLength = Number(j.passwordMinLength) || 8;
      } catch (e) {
        this.enabled = false;
      }
    },

    async login(name, pwd) {
      try {
        const r = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: name, password: pwd })
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return { ok: false, message: j.message || '登录失败，请稍后重试' };
        this.setToken(j.token);
        return { ok: true, user: j.user };
      } catch (e) {
        return { ok: false, message: '无法连接服务器，请检查网络或本机服务是否启动' };
      }
    },

    async changePassword(oldPassword, newPassword) {
      try {
        const r = await fetch('/api/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + this.token()
          },
          body: JSON.stringify({ oldPassword: oldPassword, newPassword: newPassword })
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return { ok: false, message: j.message || '密码修改失败，请稍后重试' };
        this.setToken(j.token);
        return { ok: true, message: j.message || '密码已更新', user: j.user };
      } catch (e) {
        return { ok: false, message: '无法连接服务器，请检查网络后重试' };
      }
    },

    async load() {
      try {
        const r = await fetch('/api/db', {
          headers: { Authorization: 'Bearer ' + this.token() },
          cache: 'no-store'
        });
        if (r.status === 401) return { unauthorized: true };
        if (!r.ok) return { error: true };
        const j = await r.json();
        return { data: j.data || null, version: j.version || 0 };
      } catch (e) {
        return { error: true };
      }
    },

    /* 登录后：服务端为空时用本机现有数据初始化数据库 */
    afterBoot() {
      if (!this.enabled) return;
      this.ready = true;
      const hasLocal = App.DB.data && App.DB.data.students && App.DB.data.students.length > 0;
      if (!this.serverData && hasLocal) this.queueSave(App.DB.snapshot());
      if (this.serverData) this.serverData = null;
    },

    queueSave(json) {
      if (!this.enabled || !this.ready) return;
      this.pendingJson = json;
      if (this.timer) return;
      this.timer = setTimeout(() => this.flush(), 700);
    },

    async flush() {
      this.timer = null;
      const json = this.pendingJson;
      this.pendingJson = null;
      if (!json || !this.enabled) return;
      try {
        const r = await fetch('/api/db', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + this.token()
          },
          body: JSON.stringify({ data: JSON.parse(json) })
        });
        if (r.ok) { this.warned = false; return; }
        if (r.status === 401) {
          this.clearToken();
          if (App.UI && App.UI.toast) App.UI.toast('登录已失效，请重新登录后继续保存', 'warn');
          return;
        }
        const j = await r.json().catch(() => ({}));
        if (App.UI && App.UI.toast) {
          this.warned = true;
          App.UI.toast(j.message || '云端保存失败，数据已保存在本机浏览器', 'warn');
        }
      } catch (e) {
        if (!this.warned && App.UI && App.UI.toast) {
          this.warned = true;
          App.UI.toast('云端保存失败，数据已保存在本机浏览器', 'warn');
        }
      }
    }
  };
})();
