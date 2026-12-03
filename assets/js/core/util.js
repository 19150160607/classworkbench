/* 通用工具函数 */
(function () {
  'use strict';
  const App = window.App = window.App || {};
  const pad = n => String(n).padStart(2, '0');

  const U = App.U = {
    uid(prefix) {
      return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    },
    pad,
    today() {
      const d = new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    },
    now() {
      const d = new Date();
      return this.today() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    },
    fmtDate(v) {
      if (!v) return '';
      if (typeof v === 'string') return v.slice(0, 10);
      const d = new Date(v);
      if (isNaN(d)) return String(v);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    },
    cnDate(v) {
      const s = this.fmtDate(v);
      if (!s) return '';
      const p = s.split('-');
      return p[0] + '年' + Number(p[1]) + '月' + Number(p[2]) + '日';
    },
    addDays(dateStr, days) {
      const d = new Date(dateStr + 'T00:00:00');
      d.setDate(d.getDate() + days);
      return this.fmtDate(d);
    },
    weekOf(dateStr) {
      const list = ['日', '一', '二', '三', '四', '五', '六'];
      return '周' + list[new Date(dateStr + 'T00:00:00').getDay()];
    },
    daysBetween(a, b) {
      const d1 = new Date(a + 'T00:00:00'), d2 = new Date(b + 'T00:00:00');
      return Math.round((d2 - d1) / 86400000);
    },
    weekdayCn(dateStr) {
      return ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][new Date(dateStr + 'T00:00:00').getDay()];
    },
    esc(s) {
      return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    },
    num(n, d) {
      const v = Number(n);
      if (isNaN(v)) return '0';
      return d === undefined ? String(Math.round(v)) : v.toFixed(d);
    },
    clamp(n, a, b) { return Math.max(a, Math.min(b, n)); },
    pct(a, b) { return b ? Math.round(a / b * 100) : 0; },
    maskPhone(p) {
      const s = String(p || '');
      return s.length >= 11 ? s.slice(0, 3) + '****' + s.slice(-4) : s.replace(/\d(?=\d{4})/g, '*');
    },
    maskId(s) { return String(s || '').slice(0, 2) + '******'; },
    debounce(fn, wait) {
      let t;
      return function () {
        const args = arguments, ctx = this;
        clearTimeout(t);
        t = setTimeout(() => fn.apply(ctx, args), wait || 220);
      };
    },
    sortRows(rows, key, dir) {
      const cp = rows.slice();
      if (!key) return cp;
      cp.sort((a, b) => {
        const va = a[key], vb = b[key];
        if (va === undefined || va === null) return 1;
        if (vb === undefined || vb === null) return -1;
        if (typeof va === 'number' && typeof vb === 'number') return dir === 'asc' ? va - vb : vb - va;
        return dir === 'asc'
          ? String(va).localeCompare(String(vb), 'zh-CN')
          : String(vb).localeCompare(String(va), 'zh-CN');
      });
      return cp;
    },
    downloadBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(url);
        a.remove();
      }, 1200);
    },
    downloadText(text, filename, mime) {
      this.downloadBlob(new Blob([text], { type: mime || 'application/json;charset=utf-8' }), filename);
    },
    readFile(file) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsText(file, 'utf-8');
      });
    },
    fileSize(n) {
      const v = Number(n) || 0;
      if (v < 1024) return v + ' B';
      if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB';
      return (v / 1024 / 1024).toFixed(2) + ' MB';
    },
    initials(name) {
      const s = String(name || '');
      return s ? s.slice(0, 1) : '?';
    },
    badge(text, tone) {
      return '<span class="badge ' + (tone || '') + '">' + this.esc(text) + '</span>';
    },
    statusTone(text) {
      const map = {
        '待审批': 'amber', '审批中': 'amber', '进行中': 'blue', '未开始': 'gray',
        '已完成': 'teal', '已通过': 'teal', '已处理': 'teal', '有效': 'teal',
        '已驳回': 'rose', '已撤回': 'gray', '未处理': 'rose', '重点关注': 'rose',
        '一般关注': 'amber', '正常': 'teal', '在读': 'teal', '已归档': 'gray',
        '已读': 'gray', '未读': 'amber', '草稿': 'gray'
      };
      return map[text] || 'gray';
    },
    progress(p, tone) {
      const v = this.clamp(Number(p) || 0, 0, 100);
      return '<div class="progress"><i class="' + (tone || '') + '" style="width:' + v + '%"></i></div>';
    },
    sum(arr, fn) {
      return arr.reduce((a, b) => a + (fn ? Number(fn(b)) || 0 : Number(b) || 0), 0);
    },
    groupBy(arr, key) {
      const m = {};
      arr.forEach(x => {
        const k = typeof key === 'function' ? key(x) : x[key];
        (m[k] = m[k] || []).push(x);
      });
      return m;
    },
    unique(arr) { return Array.from(new Set(arr)); },
    range(a, b) {
      const out = [];
      for (let i = a; i <= b; i++) out.push(i);
      return out;
    },
    sameDay(a, b) { return this.fmtDate(a) === this.fmtDate(b); },
    parseMeta(str) {
      const out = [];
      String(str || '').split('\n').forEach(line => {
        const i = line.indexOf(':');
        if (i > 0) out.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
      });
      return out;
    }
  };
})();
