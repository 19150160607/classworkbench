/* 本地数据层：localStorage 单一数据源，主键学号贯穿全部模块 */
(function () {
  'use strict';
  const App = window.App;
  const U = App.U;
  const KEY = 'ctwb_db_v2';
  const LEGACY_KEYS = ['ctwb_db_v1'];

  const COLLECTIONS = ['students', 'growth', 'eduPlans', 'learning', 'trainings', 'approvals',
    'messages', 'documents', 'conduct', 'leaders', 'talks', 'violations', 'homework',
    'exams', 'scores', 'logs'];

  const DEFAULT_SETTINGS = {
    school: '成都教科院附中（成都高新中学）一街校区',
    className: '初2026级4班',
    classCode: '',
    grade: '初2026级',
    year: '2026-2027',
    term: '第一学期',
    week: '第1教学周',
    teacherName: '待填写',
    pageSize: 20,
    currentRole: 'homeroom',
    conductBase: 0,
    conductItems: [
      { kind: 'add', item: '课堂发言积极', score: 2 },
      { kind: 'add', item: '主动承担班级服务', score: 2 },
      { kind: 'add', item: '校级及以上竞赛获奖', score: 5 },
      { kind: 'add', item: '拾金不昧 / 好人好事', score: 3 },
      { kind: 'minus', item: '迟到', score: 1 },
      { kind: 'minus', item: '作业未按时提交', score: 2 },
      { kind: 'minus', item: '课堂违纪', score: 2 },
      { kind: 'minus', item: '仪容仪表不规范', score: 1 }
    ]
  };

  const DEFAULT_ROLES = [
    { key: 'homeroom', name: '班主任', owner: '班主任', desc: '班级第一责任人，拥有全部业务模块编辑权限，可编辑学生档案与操行分', edit: ['students', 'conduct', 'growth', 'eduplan', 'learning', 'training', 'apply', 'myapproval', 'messages', 'docs', 'leader', 'talks', 'rank', 'homework', 'scores', 'settings'], admin: false },
    { key: 'subject', name: '学科教师', owner: '学科教师', desc: '任课教师，维护学习管理、作业与成绩', edit: ['learning', 'homework', 'scores', 'training', 'messages', 'docs'], admin: false },
    { key: 'grade', name: '年级组长', owner: '年级组长', desc: '审批年级事项，统筹教育与培训计划', edit: ['eduplan', 'training', 'myapproval', 'messages', 'docs', 'rank'], admin: false },
    { key: 'moral', name: '德育处', owner: '德育处', desc: '德育检查、危机预警处理与审批终审', edit: ['eduplan', 'rank', 'myapproval', 'messages', 'docs'], admin: false },
    { key: 'family', name: '学生与家长', owner: '家长', desc: '仅查看，联系电话等敏感信息自动脱敏', edit: [], admin: false },
    { key: 'admin', name: '系统管理员', owner: '系统管理员', desc: '维护基础设置、角色权限、数据备份与日志', edit: ['students', 'conduct', 'growth', 'eduplan', 'learning', 'training', 'apply', 'myapproval', 'messages', 'docs', 'leader', 'talks', 'rank', 'homework', 'scores', 'settings'], admin: true }
  ];

  /* 各角色可见模块：学科教师仅开放作业、成绩、规划、审批与谈话相关模块；未列出的角色默认可见全部 */
  const ROLE_VIEW = {
    subject: ['dashboard', 'learning', 'growth', 'eduplan', 'apply', 'approvals', 'leader', 'talks', 'homework', 'scores']
  };

  const DB = App.DB = {
    data: null,
    KEY,
    COLLECTIONS,
    DEFAULT_SETTINGS,
    DEFAULT_ROLES,
    ROLE_VIEW,
    init(initial) {
      let loaded = null;
      LEGACY_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
      if (initial && typeof initial === 'object') {
        loaded = initial;
      } else {
        try {
          const raw = localStorage.getItem(KEY);
          if (raw) loaded = JSON.parse(raw);
        } catch (e) { loaded = null; }
      }
      if (!loaded || typeof loaded !== 'object') {
        loaded = App.Seed.build();
      }
      this.data = this.normalize(loaded);
      this.persist();
      return this.data;
    },
    normalize(d) {
      d.meta = Object.assign({ version: 1, createdAt: U.now(), updatedAt: U.now() }, d.meta || {});
      d.settings = Object.assign({}, DEFAULT_SETTINGS, d.settings || {});
      d.roles = Array.isArray(d.roles) && d.roles.length ? d.roles : JSON.parse(JSON.stringify(DEFAULT_ROLES));
      d.roles.forEach(r => {
        if (!Array.isArray(r.edit)) r.edit = [];
      });
      const hr = d.roles.find(r => r.key === 'homeroom');
      if (hr && !hr.edit.includes('settings')) hr.edit.push('settings');
      COLLECTIONS.forEach(c => {
        if (!Array.isArray(d[c])) d[c] = [];
      });
      if (!d.roles.some(r => r.key === d.settings.currentRole)) d.settings.currentRole = 'homeroom';
      if (!d.settings.pageSize) d.settings.pageSize = 20;
      const rawBase = Number(d.settings.conductBase);
      d.settings.conductBase = isNaN(rawBase) ? 0 : rawBase;
      if (!Array.isArray(d.settings.conductItems)) {
        d.settings.conductItems = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.conductItems));
      }
      return d;
    },
    persist() {
      try {
        if (this.data) this.data.meta.updatedAt = U.now();
        localStorage.setItem(KEY, JSON.stringify(this.data));
        if (App.Remote && App.Remote.enabled && App.Remote.ready) {
          App.Remote.queueSave(JSON.stringify(this.data));
        }
        return true;
      } catch (e) {
        if (App.UI && App.UI.toast) App.UI.toast('本地存储空间不足，请先在数据管理中备份并清理旧文档', 'error');
        return false;
      }
    },
    snapshot() {
      return JSON.stringify(this.data, null, 2);
    },
    replace(obj) {
      this.data = this.normalize(obj);
      this.persist();
      return this.data;
    }
  };

  const Store = App.Store = {
    get data() { return DB.data; },
    get settings() { return DB.data.settings; },
    get roles() { return DB.data.roles; },

    list(name) { return DB.data[name] || []; },
    find(name, pred) { return (DB.data[name] || []).find(pred); },
    filter(name, pred) { return (DB.data[name] || []).filter(pred); },
    get(name, id) { return (DB.data[name] || []).find(x => x.id === id); },

    insert(name, obj) {
      if (!obj.id) obj.id = U.uid(name);
      DB.data[name].unshift(obj);
      DB.persist();
      return obj;
    },
    update(name, id, patch) {
      const item = this.get(name, id);
      if (!item) return null;
      Object.assign(item, patch);
      DB.persist();
      return item;
    },
    remove(name, id) {
      const arr = DB.data[name];
      const i = arr.findIndex(x => x.id === id);
      if (i >= 0) arr.splice(i, 1);
      DB.persist();
    },
    removeMany(name, ids) {
      const set = new Set(ids);
      const before = DB.data[name].length;
      DB.data[name] = DB.data[name].filter(x => !set.has(x.id));
      DB.persist();
      return before - DB.data[name].length;
    },
    save() { DB.persist(); },

    /* ---------- 角色 / 权限 ---------- */
    roleKey() { return DB.data.settings.currentRole; },
    role() {
      const key = this.roleKey();
      return DB.data.roles.find(r => r.key === key) || DB.data.roles[0];
    },
    roleName(key) {
      const r = DB.data.roles.find(x => x.key === (key || this.roleKey()));
      return r ? r.name : '';
    },
    setRole(key) {
      if (!DB.data.roles.some(r => r.key === key)) return false;
      DB.data.settings.currentRole = key;
      DB.persist();
      return true;
    },
    actor() {
      const r = this.role();
      return r ? r.name + '·' + r.owner : '未知角色';
    },
    isFamily() { return this.roleKey() === 'family'; },
    isAdmin() { return this.roleKey() === 'admin'; },
    canView(moduleKey) {
      const key = this.roleKey();
      if (key === 'admin') return true;
      const list = DB.ROLE_VIEW[key];
      return !list || list.indexOf(moduleKey) >= 0;
    },
    canEdit(moduleKey) {
      const key = this.roleKey();
      if (moduleKey === 'students' || moduleKey === 'conduct') return key === 'homeroom';
      if (moduleKey === 'settings') return key === 'admin' || key === 'homeroom';
      if (key === 'admin') return true;
      const r = this.role();
      return !!(r && (r.edit || []).includes(moduleKey));
    },
    canApprove() {
      const key = this.roleKey();
      return key === 'homeroom' || key === 'grade' || key === 'moral' || key === 'admin';
    },

    /* ---------- 学生 / 统计 ---------- */
    student(no) {
      return (DB.data.students || []).find(s => s.no === no);
    },
    studentName(no) {
      const s = this.student(no);
      return s ? s.name : (no || '—');
    },
    students() {
      return (DB.data.students || []).slice().sort((a, b) => String(a.no).localeCompare(String(b.no)));
    },
    conductOf(no) {
      return (DB.data.conduct || []).filter(c => c.no === no);
    },
    conductBase() {
      const n = Number(this.settings.conductBase);
      return isNaN(n) ? 0 : n;
    },
    conductItems(kind) {
      const list = Array.isArray(this.settings.conductItems) ? this.settings.conductItems : [];
      return kind ? list.filter(i => i.kind === kind) : list;
    },
    conductSummary() {
      const base = this.conductBase();
      const map = {};
      this.students().forEach(s => {
        map[s.no] = { no: s.no, name: s.name, plus: 0, minus: 0, count: 0 };
      });
      (DB.data.conduct || []).forEach(c => {
        if (!map[c.no]) map[c.no] = { no: c.no, name: this.studentName(c.no), plus: 0, minus: 0, count: 0 };
        const m = map[c.no];
        m.count++;
        if (c.kind === 'add') m.plus += Number(c.score) || 0;
        else m.minus += Number(c.score) || 0;
      });
      return Object.values(map).map(m => {
        const total = base + m.plus - m.minus;
        let grade = '待改进';
        if (total >= 95) grade = '优秀';
        else if (total >= 85) grade = '良好';
        else if (total >= 70) grade = '合格';
        return Object.assign(m, { total, grade });
      }).sort((a, b) => b.total - a.total);
    },
    conductTotal(no) {
      const s = this.conductSummary().find(x => x.no === no);
      return s ? s.total : this.conductBase();
    },
    riskList() {
      const vmap = {};
      (DB.data.violations || []).forEach(v => {
        if (!vmap[v.no]) vmap[v.no] = { no: v.no, name: this.studentName(v.no), count: 0, pending: 0, severe: 0 };
        const m = vmap[v.no];
        m.count++;
        if (v.handle === '未处理') m.pending++;
        if (v.level === '严重') m.severe++;
      });
      const sum = this.conductSummary();
      return sum.map(s => {
        const v = vmap[s.no] || { count: 0, pending: 0, severe: 0 };
        const risk = Math.round(v.count * 3 + v.severe * 2 + s.minus * 0.6);
        let level = '', tone = '';
        if (risk >= 20) { level = '红色预警'; tone = 'rose'; }
        else if (risk >= 11) { level = '黄色预警'; tone = 'amber'; }
        else if (risk >= 4) { level = '蓝色提示'; tone = 'blue'; }
        return {
          no: s.no, name: s.name, violations: v.count, pending: v.pending,
          minus: s.minus, total: s.total, riskScore: risk, level, tone,
          status: v.count ? (v.pending ? '未处理' : '已处理') : '无需处理'
        };
      }).filter(x => x.riskScore > 0).sort((a, b) => b.riskScore - a.riskScore);
    },
    trends(days) {
      const n = days || 7;
      const out = [];
      for (let i = n - 1; i >= 0; i--) {
        const d = U.addDays(U.today(), -i);
        const recs = (DB.data.conduct || []).filter(c => c.date === d);
        out.push({
          date: d,
          plus: U.sum(recs.filter(r => r.kind === 'add'), r => r.score),
          minus: U.sum(recs.filter(r => r.kind === 'minus'), r => r.score),
          count: recs.length
        });
      }
      return out;
    },

    /* ---------- 审批 ---------- */
    pendingApprovals(roleKey) {
      const key = roleKey || this.roleKey();
      return (DB.data.approvals || []).filter(a => a.status === '待审批' && a.currentRole === key);
    },
    mySubmitted() {
      const key = this.roleKey();
      return (DB.data.approvals || []).filter(a => a.applicantRole === key);
    },
    approvalTodoCount() {
      if (!this.canApprove()) return 0;
      return this.pendingApprovals().length;
    },

    /* ---------- 消息 ---------- */
    unreadCount() {
      return (DB.data.messages || []).filter(m => !m.read).length;
    },
    todoCount() {
      const pending = this.approvalTodoCount();
      const risk = this.riskList().filter(x => x.pending > 0).length;
      return pending + risk;
    },
    markMessageRead(id) {
      const m = this.get('messages', id);
      if (m && !m.read) { m.read = true; DB.persist(); }
      return m;
    },
    markAllMessagesRead() {
      let n = 0;
      (DB.data.messages || []).forEach(m => { if (!m.read) { m.read = true; n++; } });
      if (n) DB.persist();
      return n;
    },
    pushMessage(msg) {
      const m = Object.assign({
        id: U.uid('msg'), time: U.now(), read: false, type: '系统', from: '系统'
      }, msg);
      DB.data.messages.unshift(m);
      DB.persist();
      return m;
    },

    /* ---------- 日志 ---------- */
    log(moduleName, action, target, detail) {
      const rec = {
        id: U.uid('log'),
        time: U.now(),
        role: this.roleName(),
        actor: this.actor(),
        module: moduleName,
        action,
        target: target || '—',
        detail: detail || ''
      };
      DB.data.logs.unshift(rec);
      if (DB.data.logs.length > 600) DB.data.logs.length = 600;
      DB.persist();
      return rec;
    },

    /* ---------- 文档 ---------- */
    docs() { return (DB.data.documents || []).slice(); },
    nextDocVersion(moduleName, objectName) {
      const same = (DB.data.documents || []).filter(d => d.module === moduleName && d.object === objectName);
      return 'v1.' + same.length;
    },

    /* ---------- 数据管理 ---------- */
    counts() {
      const out = { students: (DB.data.students || []).length };
      COLLECTIONS.forEach(c => { out[c] = (DB.data[c] || []).length; });
      return out;
    },
    clearBusiness() {
      let total = 0;
      ['growth', 'eduPlans', 'learning', 'trainings', 'approvals', 'messages', 'documents',
        'conduct', 'leaders', 'talks', 'violations', 'homework', 'exams', 'scores', 'logs'].forEach(c => {
        total += (DB.data[c] || []).length;
        DB.data[c] = [];
      });
      DB.persist();
      return total;
    },
    restore(obj) {
      if (!obj || typeof obj !== 'object' || !Array.isArray(obj.students)) {
        throw new Error('备份文件格式不正确：缺少 students 数据集');
      }
      const before = this.counts();
      DB.replace(obj);
      const after = this.counts();
      return { before, after };
    },
    resetAll() {
      localStorage.removeItem(KEY);
      DB.init();
      return this.counts();
    }
  };
})();
