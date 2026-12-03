/* 系统设置：基础设置 / 角色管理 / 数据管理 / 操作日志 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const SUBS = [
    { key: 'basic', label: '基础设置' },
    { key: 'roles', label: '角色管理' },
    { key: 'data', label: '数据管理' },
    { key: 'logs', label: '操作日志' }
  ];
  const MODULES = [
    ['students', '个人档案'], ['conduct', '操行分'], ['growth', '成长规划'], ['eduplan', '教育规划'],
    ['learning', '学习管理'], ['training', '培训项目'], ['apply', '教育审批'], ['myapproval', '我的审批'],
    ['messages', '消息中心'], ['docs', '文档中心'], ['leader', '工作台台长'], ['talks', '学生谈话'],
    ['rank', '违纪预警'], ['homework', '作业管理'], ['scores', '成绩分析'], ['settings', '系统设置']
  ];
  const COLLECTION_NAMES = {
    students: '学生档案', growth: '成长规划', eduPlans: '教育规划', learning: '学习管理', trainings: '培训项目',
    approvals: '审批记录', messages: '消息', documents: '归档文档', conduct: '操行分记录', leaders: '值周安排',
    talks: '谈话记录', violations: '违纪记录', homework: '作业', exams: '考试', scores: '成绩', logs: '操作日志'
  };

  /* ---------------- 基础设置 ---------------- */
  function renderBasic(view) {
    const can = Store.canEdit('settings');
    const st = Store.settings;
    const field = (label, key, type, extra) => '<div class="field"><label>' + label + '</label>' +
      '<input class="input" name="' + key + '" type="' + (type || 'text') + '" value="' + U.esc(st[key]) + '"' +
      (can ? '' : ' disabled') + (extra || '') + '></div>';

    view.innerHTML = UI.pageHead('基础设置',
      '维护学校、班级、学年学期等抬头信息，导出文档与顶栏展示会自动引用。',
      UI.exportWrap('basicExport')) +
      '<div class="grid g-2 mb-16" style="align-items:start">' +
      '<div class="card"><div class="card-head"><h3>学校与班级信息</h3><span class="sub">写操作将记录日志</span></div>' +
      '<form class="form-grid" id="basicForm">' +
      field('学校名称', 'school') +
      field('班级名称', 'className') +
      field('班级编码', 'classCode') +
      field('年级', 'grade') +
      field('学年', 'year') +
      field('学期', 'term') +
      field('当前教学周', 'week') +
      field('班主任', 'teacherName') +
      '<div class="field"><label>列表每页条数</label><select class="select" name="pageSize"' + (can ? '' : ' disabled') + '>' +
      [10, 20, 30, 50].map(n => '<option value="' + n + '"' + (Number(st.pageSize) === n ? ' selected' : '') + '>每页 ' + n + ' 条</option>').join('') +
      '</select><div class="hint">默认 20 条，对全部列表生效</div></div>' +
      '</form>' +
      (can
        ? '<div class="row" style="margin-top:18px"><button class="btn btn-primary" id="saveBasic">保存设置</button><button class="btn" id="resetBasic">恢复默认</button></div>'
        : '<div class="notice amber" style="margin-top:16px">' + App.icon('alert', 18) + '<div>当前角色不可修改基础设置，班主任与系统管理员可维护本班基础信息。</div></div>') +
      '</div>' +
      '<div class="card"><div class="card-head"><h3>权限与数据规则</h3><span class="sub">学校检查口径</span></div>' +
      '<div class="timeline">' +
      '<div class="tl-item"><div class="tl-time">角色权限</div><div class="tl-title">六个内置角色</div><div class="tl-desc">班主任拥有全部业务模块编辑权限，且是唯一可编辑学生档案与操行分的角色；可在角色管理中调整本班权限。</div></div>' +
      '<div class="tl-item teal"><div class="tl-time">数据主键</div><div class="tl-title">学号唯一</div><div class="tl-desc">学生以学号为唯一标识，操行分、谈话、违纪、作业、成绩等模块只引用学号，不重复录入姓名与班级。</div></div>' +
      '<div class="tl-item amber"><div class="tl-time">存储方式</div><div class="tl-title">' +
      ((App.Remote && App.Remote.enabled) ? 'SQLite 学校数据库' : '浏览器本地存储') + '</div><div class="tl-desc">' +
      ((App.Remote && App.Remote.enabled)
        ? '业务数据统一保存在服务器 SQLite 数据库，浏览器仅保留本地缓存；请由管理员定期下载数据库备份。'
        : '所有数据保存在本机 localStorage，不向第三方上传学生信息；建议每周导出 JSON 备份。') + '</div></div>' +
      '</div></div></div>' +
      '<div class="card"><div class="card-head"><h3>当前环境</h3></div>' +
      UI.kv([
        ['当前角色', Store.roleName() + '（' + Store.role().owner + '）'],
        ['学校 · 班级', st.school + ' · ' + st.className],
        ['学年学期', st.year + '学年 ' + st.term],
        ['教学周', st.week],
        ['数据版本', 'v' + (Store.data.meta.version || 1)],
        ['最近更新', Store.data.meta.updatedAt]
      ]) + '</div>';

    const save = view.querySelector('#saveBasic');
    if (save) {
      save.onclick = e => {
        e.preventDefault();
        const form = view.querySelector('#basicForm');
        const patch = {};
        ['school', 'className', 'classCode', 'grade', 'year', 'term', 'week', 'teacherName'].forEach(k => {
          patch[k] = String(form.elements[k].value || '').trim();
        });
        patch.pageSize = Number(form.elements.pageSize.value) || 20;
        for (const k of ['school', 'className', 'year', 'term', 'teacherName']) {
          if (!patch[k]) { UI.toast('「' + k + '」不能为空', 'warn'); return; }
        }
        Object.assign(Store.settings, patch);
        Store.save();
        Store.log('基础设置', '保存设置', patch.className, '学年 ' + patch.year + ' ' + patch.term + '，每页 ' + patch.pageSize + ' 条');
        UI.toast('基础设置已保存', 'success');
        App.render();
      };
    }
    const reset = view.querySelector('#resetBasic');
    if (reset) {
      reset.onclick = async () => {
        const ok = await UI.confirm({
          title: '恢复默认设置',
          message: '即将把学校、班级、学年学期等基础信息恢复为系统默认值。',
          impact: '影响条数：<b>9 项</b>基础设置字段，不影响学生与业务数据。',
          danger: true,
          confirmText: '恢复默认'
        });
        if (!ok) return;
        Object.assign(Store.settings, App.DB.DEFAULT_SETTINGS);
        Store.save();
        Store.log('基础设置', '恢复默认', '基础设置', '恢复 9 项默认字段');
        UI.toast('已恢复默认设置', 'success');
        App.render();
      };
    }

    UI.bindExport(view.querySelector('#basicExport'), {
      module: '系统设置',
      object: '基础信息',
      build() {
        return {
          title: '班级基础信息登记表',
          subtitle: st.school + ' · ' + st.year + '学年' + st.term,
          meta: [['导出时间', U.now()], ['导出人', Store.actor()], ['当前角色', Store.roleName()]],
          columns: [{ label: '项目', width: 24 }, { label: '内容', width: 56 }],
          rows: [
            ['学校名称', st.school], ['班级名称', st.className], ['班级编码', st.classCode], ['年级', st.grade],
            ['学年', st.year], ['学期', st.term], ['当前教学周', st.week], ['班主任', st.teacherName],
            ['列表每页条数', st.pageSize + ' 条'], ['数据存储方式', '浏览器本地存储（未上传第三方）']
          ],
          summary: ['本表用于学校教务处、德育处核对班级基础信息，信息变更后请重新导出留档。'],
          signature: ['班主任签字：________________', '年级组长签字：________________', '日期：' + U.today()]
        };
      }
    });
  }

  /* ---------------- 角色管理 ---------------- */
  function permissionForm(role) {
    const current = (role.edit || []).slice();
    const body = '<div class="notice">' + App.icon('alert', 18) + '<div>按学校权限规定：学生档案与操行分仅班主任可编辑，系统设置仅班主任与系统管理员可操作；其余模块可按角色勾选。' +
      (Store.roleKey() === 'homeroom' ? '<b>班主任调整仅在本班生效，且不能修改系统管理员角色。</b>' : '') + '</div></div>' +
      '<div class="form-grid" style="gap:10px">' + MODULES.map(m => {
        const isSettings = m[0] === 'settings';
        const settingsAllowed = role.key === 'admin' || role.key === 'homeroom';
        const locked = (m[0] === 'students' || m[0] === 'conduct') ? role.key !== 'homeroom' : (isSettings ? !settingsAllowed : false);
        const checked = m[0] === 'students' || m[0] === 'conduct' ? role.key === 'homeroom' : (isSettings ? settingsAllowed : current.includes(m[0]));
        return '<label class="check-item' + (locked ? ' locked' : '') + '"><input type="checkbox" class="checkbox" data-mod="' + m[0] + '"' +
          (checked ? ' checked' : '') + (locked ? ' disabled' : '') + '><span>' + m[1] + '</span>' +
          (locked ? '<em class="muted">' + (isSettings ? '班主任/管理员' : '仅班主任') + '</em>' : '') + '</label>';
      }).join('') + '</div>';

    UI.open({
      title: '编辑角色权限 · ' + role.name,
      subtitle: role.desc + (Store.roleKey() === 'homeroom' ? '（仅本班生效）' : ''),
      body,
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" data-save>保存权限</button>',
      onMount(el, close) {
        el.querySelector('[data-save]').onclick = () => {
          const list = Array.from(el.querySelectorAll('[data-mod]:checked')).map(cb => cb.getAttribute('data-mod'));
          if (role.key === 'homeroom') {
            if (!list.includes('students')) list.push('students');
            if (!list.includes('conduct')) list.push('conduct');
            if (!list.includes('settings')) list.push('settings');
          }
          if (role.key === 'admin' && !list.includes('settings')) list.push('settings');
          role.edit = list;
          Store.save();
          Store.log('角色管理', '编辑权限', role.name, '可编辑模块 ' + list.length + ' 个：' + list.map(k => (MODULES.find(m => m[0] === k) || [k])[1]).join('、') + (Store.roleKey() === 'homeroom' ? '（仅本班生效）' : ''));
          close();
          UI.toast('「' + role.name + '」权限已保存', 'success');
          App.render();
        };
      }
    });
  }

  function renderRoles(view) {
    const can = Store.isAdmin() || Store.roleKey() === 'homeroom';
    const roles = Store.roles;
    const current = Store.roleKey();
    const canEditRole = r => can && (Store.isAdmin() || r.key !== 'admin');

    view.innerHTML = UI.pageHead('角色管理',
      '内置六个角色，可调整各角色可编辑的业务模块；学生档案与操行分权限固定为班主任。',
      UI.exportWrap('roleExport')) +
      (can
        ? (Store.isAdmin() ? '' : '<div class="notice">' + App.icon('alert', 18) + '<div>当前为班主任视图：可调整本班各业务角色的模块权限，调整仅在本班生效；系统管理员角色与系统设置锁定项不可修改。</div></div>')
        : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，角色权限仅班主任与系统管理员可修改，以下为只读视图。</div></div>') +
      '<div class="grid g-3 mb-16">' +
      roles.map(r => {
        const editable = MODULES.filter(m => (r.edit || []).includes(m[0])).length;
        return '<div class="card' + (r.key === current ? ' current-role' : '') + '">' +
          '<div class="card-head"><h3>' + U.esc(r.name) + (r.key === current ? ' <span class="badge blue">当前角色</span>' : '') + '</h3>' +
          '<span class="badge ' + (r.admin ? 'rose' : 'gray') + '">' + (r.admin ? '管理角色' : '业务角色') + '</span></div>' +
          '<p class="muted" style="margin:0 0 10px">' + U.esc(r.desc) + '</p>' +
          UI.kv([['使用人', r.owner], ['可编辑模块', editable + ' 个'], ['学生档案', r.key === 'homeroom' ? '可编辑' : '只读'], ['操行分', r.key === 'homeroom' ? '可编辑' : '只读']]) +
          '<div class="row" style="margin-top:14px">' +
          (canEditRole(r) ? '<button class="btn btn-sm" data-perm="' + r.key + '">编辑权限</button>' : '') +
          (r.key !== current ? '<button class="btn btn-soft btn-sm" data-switch="' + r.key + '">切换到此角色</button>' : '') +
          '</div></div>';
      }).join('') + '</div>' +
      '<div class="card"><div class="card-head"><h3>角色权限矩阵</h3><span class="sub">✓ 可编辑 / — 只读</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>模块</th>' +
      roles.map(r => '<th style="text-align:center">' + U.esc(r.name) + '</th>').join('') + '</tr></thead><tbody>' +
      MODULES.map(m => '<tr><td>' + m[1] + '</td>' + roles.map(r => {
        const yes = (r.edit || []).includes(m[0]);
        return '<td style="text-align:center;color:' + (yes ? '#2C7A7B' : '#9AA8B6') + '">' + (yes ? '✓' : '—') + '</td>';
      }).join('') + '</tr>').join('') +
      '</tbody></table></div></div>';

    view.querySelectorAll('[data-perm]').forEach(btn => {
      btn.onclick = () => {
        const role = Store.roles.find(r => r.key === btn.getAttribute('data-perm'));
        if (role) permissionForm(role);
      };
    });
    view.querySelectorAll('[data-switch]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.getAttribute('data-switch');
        const before = Store.roleName();
        Store.setRole(key);
        Store.log('角色管理', '切换角色', Store.roleName(), '由「' + before + '」切换为「' + Store.roleName() + '」');
        UI.toast('已切换为「' + Store.roleName() + '」', 'success');
        App.render();
      };
    });

    UI.bindExport(view.querySelector('#roleExport'), {
      module: '系统设置',
      object: '角色权限矩阵',
      build() {
        return {
          title: '角色权限矩阵',
          subtitle: Store.settings.school + ' · ' + Store.settings.className,
          meta: [['导出时间', U.now()], ['角色数', roles.length + ' 个'], ['导出人', Store.actor()]],
          columns: [{ label: '模块', width: 22 }].concat(roles.map(r => ({ label: r.name, width: 11 }))),
          rows: MODULES.map(m => [m[1]].concat(roles.map(r => (r.edit || []).includes(m[0]) ? '✓' : '—'))),
          summary: ['学生档案与操行分仅班主任可编辑；系统设置仅系统管理员可操作；学生与家长角色默认为只读。'],
          signature: ['系统管理员签字：________________', '德育处审核：________________', '日期：' + U.today()]
        };
      }
    });
  }

  /* ---------------- 数据管理 ---------------- */
  function renderData(view) {
    const can = Store.isAdmin();
    const counts = Store.counts();
    const total = U.sum(Object.keys(COLLECTION_NAMES), k => counts[k] || 0);
    const raw = App.DB.snapshot();
    const size = new Blob([raw]).size;

    view.innerHTML = UI.pageHead('数据管理',
      ((App.Remote && App.Remote.enabled) ? '数据统一保存在服务器 SQLite 数据库，可导出 JSON、覆盖恢复或重置；' : '所有数据保存在本机浏览器，可一键备份为 JSON、覆盖恢复、清空业务数据或重置演示数据；') +
      '覆盖导入会二次确认并写明影响条数。',
      UI.exportWrap('dataExport')) +
      '<div class="grid g-4 mb-16">' +
      UI.stat({ label: '学生档案', value: counts.students || 0, unit: '人', foot: '学号唯一标识', icon: App.icon('user', 20) }) +
      UI.stat({ label: '业务记录', value: total, unit: '条', foot: '含操行、谈话、成绩等', icon: App.icon('clipboard', 20), tone: 'blue' }) +
      UI.stat({ label: '归档文档', value: counts.documents || 0, unit: '份', foot: '仅存数据快照', icon: App.icon('folder', 20), tone: 'teal' }) +
      UI.stat({ label: '存储占用', value: U.fileSize(size), unit: '', foot: ((App.Remote && App.Remote.enabled) ? 'SQLite + 浏览器缓存' : '浏览器 localStorage'), icon: App.icon('gear', 20), tone: 'slate' }) +
      '</div>' +
      (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，数据备份与恢复仅系统管理员可操作。</div></div>') +
      '<div class="grid g-2 mb-16" style="align-items:start">' +
      '<div class="card"><div class="card-head"><h3>备份与恢复</h3><span class="sub">JSON 文件保存在本机</span></div>' +
      '<p class="muted" style="margin-top:0">建议每周五导出一次备份，文件名为“学校_班级_数据备份_日期.json”。恢复时将以备份文件整体覆盖当前本地数据。</p>' +
      '<div class="row">' +
      '<button class="btn btn-primary" id="backupBtn"' + (can ? '' : ' disabled') + '>一键备份 JSON</button>' +
      '<button class="btn" id="restoreBtn"' + (can ? '' : ' disabled') + '>恢复导入</button>' +
      '<input type="file" id="importFile" accept=".json,application/json" hidden>' +
      '</div>' +
      '<div class="hint" style="margin-top:12px">当前数据快照：' + U.fileSize(size) + ' · ' + counts.students + ' 名学生 · ' + total + ' 条业务记录</div>' +
      '</div>' +
      '<div class="card"><div class="card-head"><h3>数据清理</h3><span class="sub">高风险操作，均需二次确认</span></div>' +
      '<p class="muted" style="margin-top:0">清空业务数据会删除除学生档案以外的全部业务记录；恢复演示数据会重置为 42 名学生的初始状态。</p>' +
      '<div class="row">' +
      '<button class="btn" id="clearBtn"' + (can ? '' : ' disabled') + '>清空业务数据</button>' +
      '<button class="btn btn-danger" id="resetBtn"' + (can ? '' : ' disabled') + '>恢复演示数据</button>' +
      '</div>' +
      '<div class="hint" style="margin-top:12px">清空后不可恢复，请先完成 JSON 备份。</div>' +
      '</div></div>' +
      '<div class="card"><div class="card-head"><h3>数据集明细</h3><span class="sub">共 ' + total + ' 条业务记录</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>数据集</th><th>记录数</th><th>说明</th></tr></thead><tbody>' +
      Object.keys(COLLECTION_NAMES).map(k => '<tr><td>' + COLLECTION_NAMES[k] + '</td><td><b>' + (counts[k] || 0) + '</b></td>' +
        '<td class="muted">' + (k === 'students' ? '以学号为主键，删除会级联清理关联记录' : (k === 'documents' ? '保存导出快照，可重新生成文件' : (k === 'logs' ? '自动保留最近 600 条' : '通过学号引用学生档案'))) + '</td></tr>').join('') +
      '</tbody></table></div></div>';

    const backup = view.querySelector('#backupBtn');
    if (backup) backup.onclick = () => {
      const name = App.Docs.safeName(Store.settings.school) + '_' + App.Docs.safeName(Store.settings.className) + '_数据备份_' + U.today() + '.json';
      U.downloadText(App.DB.snapshot(), name);
      Store.log('数据管理', '导出备份', name, '共 ' + counts.students + ' 名学生、' + total + ' 条业务记录，' + U.fileSize(size));
      UI.toast('备份文件已开始下载', 'success');
    };

    const restoreBtn = view.querySelector('#restoreBtn');
    const fileInput = view.querySelector('#importFile');
    if (restoreBtn) restoreBtn.onclick = () => fileInput.click();
    if (fileInput) fileInput.onchange = async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      let obj = null;
      try {
        obj = JSON.parse(await U.readFile(file));
      } catch (e) {
        UI.toast('文件解析失败，请选择本系统导出的 JSON 备份', 'error');
        fileInput.value = '';
        return;
      }
      const before = Store.counts();
      const beforeTotal = U.sum(Object.keys(COLLECTION_NAMES), k => before[k] || 0);
      const newTotal = U.sum(Object.keys(COLLECTION_NAMES), k => (Array.isArray(obj[k]) ? obj[k].length : 0));
      const ok = await UI.confirm({
        title: '覆盖导入确认',
        message: '即将使用「' + file.name + '」覆盖当前本地数据。',
        impact: '影响条数：当前 <b>' + before.students + '</b> 名学生、<b>' + beforeTotal + '</b> 条记录将被清空并替换为备份中的 <b>' +
          (Array.isArray(obj.students) ? obj.students.length : 0) + '</b> 名学生、<b>' + newTotal + '</b> 条记录。覆盖后不可撤销。',
        danger: true,
        confirmText: '确认覆盖导入'
      });
      if (!ok) { fileInput.value = ''; return; }
      try {
        const r = Store.restore(obj);
        Store.log('数据管理', '覆盖导入', file.name, '覆盖前 ' + beforeTotal + ' 条，导入后 ' + U.sum(Object.keys(COLLECTION_NAMES), k => r.after[k] || 0) + ' 条');
        UI.toast('数据已恢复，共导入 ' + r.after.students + ' 名学生', 'success');
        App.render();
      } catch (e) {
        UI.toast(e.message, 'error');
      }
      fileInput.value = '';
    };

    const clear = view.querySelector('#clearBtn');
    if (clear) clear.onclick = async () => {
      const n = total - (counts.students || 0);
      const ok = await UI.confirm({
        title: '清空业务数据',
        message: '即将清空除学生档案外的全部业务数据。',
        impact: '影响条数：<b>' + n + '</b> 条记录（含操行分、谈话、违纪、作业、成绩、审批、消息、文档与日志），学生档案 ' + counts.students + ' 人保留。',
        danger: true,
        confirmText: '确认清空'
      });
      if (!ok) return;
      const removed = Store.clearBusiness();
      Store.log('数据管理', '清空业务数据', '本地数据库', '共清空 ' + removed + ' 条记录，保留 ' + counts.students + ' 名学生');
      UI.toast('已清空 ' + removed + ' 条业务记录', 'success');
      App.render();
    };

    const reset = view.querySelector('#resetBtn');
    if (reset) reset.onclick = async () => {
      const ok = await UI.confirm({
        title: '恢复演示数据',
        message: '即将重置全部数据，恢复为系统内置的 42 名学生演示数据。',
        impact: '影响条数：当前 <b>' + counts.students + '</b> 名学生、<b>' + total + '</b> 条记录将被全部替换，自行录入的数据不可恢复。',
        danger: true,
        confirmText: '确认重置'
      });
      if (!ok) return;
      Store.resetAll();
      Store.log('数据管理', '恢复演示数据', '本地数据库', '重置为 42 名学生演示数据');
      UI.toast('已恢复演示数据', 'success');
      App.render();
    };

    UI.bindExport(view.querySelector('#dataExport'), {
      module: '系统设置',
      object: '数据资产清单',
      build() {
        return {
          title: '班级管理系统数据资产清单',
          subtitle: Store.settings.school + ' · ' + Store.settings.className,
          meta: [['导出时间', U.now()], ['学生数', counts.students + ' 人'], ['业务记录', total + ' 条'], ['存储占用', U.fileSize(size)]],
          columns: [{ label: '数据集', width: 24 }, { label: '记录数', width: 12 }, { label: '引用关系', width: 30 }],
          rows: Object.keys(COLLECTION_NAMES).map(k => [COLLECTION_NAMES[k], counts[k] || 0, k === 'students' ? '学号主键' : (k === 'logs' ? '独立存储' : '通过学号引用')]),
          summary: ['本清单用于数据交接与安全检查，确认备份文件已生成后再执行清理操作。'],
          signature: ['系统管理员签字：________________', '班主任签字：________________', '日期：' + U.today()]
        };
      }
    });
  }

  /* ---------------- 操作日志 ---------------- */
  function renderLogs(view) {
    const logs = Store.list('logs');
    const modules = U.unique(logs.map(l => l.module));
    const actions = U.unique(logs.map(l => l.action));

    view.innerHTML = UI.pageHead('操作日志',
      '记录所有写操作的角色、模块、动作、对象与详情，便于学校检查追溯；日志最多保留最近 600 条。',
      UI.exportWrap('logExport') +
      (Store.isAdmin() ? '<button class="btn btn-danger" id="clearLogs">清空日志</button>' : '')) +
      '<div class="grid g-4 mb-16">' +
      UI.stat({ label: '日志条数', value: logs.length, unit: '条', foot: '最多保留 600 条', icon: App.icon('list', 20) }) +
      UI.stat({ label: '涉及模块', value: modules.length, unit: '个', foot: '覆盖全部业务模块', icon: App.icon('folder', 20), tone: 'blue' }) +
      UI.stat({ label: '今日操作', value: logs.filter(l => String(l.time).slice(0, 10) === U.today()).length, unit: '次', foot: U.today(), icon: App.icon('clipboard', 20), tone: 'teal' }) +
      UI.stat({ label: '当前角色', value: Store.roleName(), unit: '', foot: Store.role().owner, icon: App.icon('user', 20), tone: 'slate' }) +
      '</div>' +
      '<div id="logTable"></div>';

    const dt = UI.dataTable(view.querySelector('#logTable'), {
      collection: 'logs',
      logModule: '操作日志',
      rows: () => Store.list('logs'),
      search: { keys: ['actor', 'module', 'action', 'target', 'detail'], placeholder: '搜索操作人 / 模块 / 对象' },
      filters: [
        { key: 'module', label: '模块', options: modules },
        { key: 'action', label: '动作', options: actions }
      ],
      sort: { default: { key: 'time', dir: 'desc' } },
      columns: [
        { key: 'time', label: '时间', sort: true, width: '170px' },
        { key: 'actor', label: '操作人', width: '160px' },
        { key: 'module', label: '模块', width: '140px', render: r => '<span class="tag">' + U.esc(r.module) + '</span>' },
        { key: 'action', label: '动作', width: '110px' },
        { key: 'target', label: '对象', width: '200px' },
        { key: 'detail', label: '详情' }
      ],
      empty: {
        title: '还没有操作日志',
        desc: '新增、编辑、删除、导出、备份等写操作都会自动记录在这里。',
        actionLabel: '',
        action: null
      }
    });

    const clear = view.querySelector('#clearLogs');
    if (clear) clear.onclick = async () => {
      const n = Store.list('logs').length;
      if (!n) { UI.toast('当前没有日志', 'warn'); return; }
      const ok = await UI.confirm({
        title: '清空操作日志',
        message: '即将清空全部操作日志。',
        impact: '影响条数：<b>' + n + '</b> 条日志记录，清空后本次清空动作仍会保留 1 条记录。',
        danger: true,
        confirmText: '确认清空'
      });
      if (!ok) return;
      Store.data.logs = [];
      Store.save();
      Store.log('操作日志', '清空日志', '本地数据库', '共清空 ' + n + ' 条操作日志');
      UI.toast('已清空 ' + n + ' 条日志', 'success');
      App.render();
    };

    UI.bindExport(view.querySelector('#logExport'), {
      module: '系统设置',
      object: '操作日志',
      build() {
        const rows = dt ? dt.getRows() : logs;
        if (!rows.length) return null;
        return {
          title: '操作日志导出',
          subtitle: Store.settings.school + ' · ' + Store.settings.className,
          meta: [['统计周期', '截至 ' + U.today()], ['日志条数', rows.length + ' 条'], ['导出人', Store.actor()]],
          columns: [
            { label: '时间', width: 19 }, { label: '操作人', width: 17 }, { label: '模块', width: 15 },
            { label: '动作', width: 12 }, { label: '对象', width: 22 }, { label: '详情', width: 35 }
          ],
          rows: rows.map(l => [l.time, l.actor, l.module, l.action, l.target, l.detail]),
          summary: ['共导出 ' + rows.length + ' 条操作日志，其中今日 ' + rows.filter(l => String(l.time).slice(0, 10) === U.today()).length + ' 条。'],
          signature: ['系统管理员签字：________________', '检查人签字：________________', '日期：' + U.today()]
        };
      }
    });
  }

  App.modules.settings = {
    title: '系统设置',
    render(view, sub) {
      const tab = SUBS.some(s => s.key === sub) ? sub : 'basic';
      const head = '<div class="settings-head">' + UI.tabs(SUBS.map(s => ({ key: s.key, label: s.label })), tab) + '</div>';
      if (tab === 'basic') renderBasic(view);
      else if (tab === 'roles') renderRoles(view);
      else if (tab === 'data') renderData(view);
      else renderLogs(view);
      // 在页头之后插入子导航
      const pageHead = view.querySelector('.page-head');
      if (pageHead) pageHead.insertAdjacentHTML('afterend', head);
      UI.bindTabs(view.querySelector('.settings-head'), key => App.go('settings/' + key));
      App.bindGo(view);
    }
  };
})();
