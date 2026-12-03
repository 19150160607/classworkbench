/* 个人档案管理：学号唯一主键，班主任专属编辑权限 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;

  const STATUS = ['在读', '休学', '转学', '毕业'];
  const NATIONS = ['汉族', '回族', '满族', '壮族', '蒙古族', '藏族'];
  const POLITICAL = ['群众', '共青团员', '少先队员'];

  function studentForm(row) {
    const isNew = !row;
    return UI.form({
      title: isNew ? '新增学生档案' : '编辑学生档案',
      subtitle: '学号为唯一标识，其余模块仅引用不重复录入',
      size: 'wide',
      values: row || { gender: '男', status: '在读', nation: '汉族', political: '群众', boarding: false, relation: '父亲', enroll: '2026-09-01' },
      fields: [
        { key: 'no', label: '学号', required: true, placeholder: '如 20260343', readonly: !isNew, hint: isNew ? '保存后不可修改，全系统以此关联' : '学号为主键，不可修改' },
        { key: 'name', label: '姓名', required: true, placeholder: '学生姓名' },
        { key: 'gender', label: '性别', type: 'select', options: ['男', '女'], required: true },
        { key: 'birth', label: '出生日期', type: 'date' },
        { key: 'nation', label: '民族', type: 'select', options: NATIONS },
        { key: 'political', label: '政治面貌', type: 'select', options: POLITICAL },
        { key: 'status', label: '学籍状态', type: 'select', options: STATUS },
        { key: 'enroll', label: '入学日期', type: 'date' },
        { key: 'boarding', label: '是否住宿', type: 'select', options: [['true', '住宿'], ['false', '走读']], hint: '选择住宿后请填写宿舍与床位' },
        { key: 'dorm', label: '宿舍', placeholder: '如 6号楼301 / 走读' },
        { key: 'bed', label: '床位', placeholder: '如 3号床' },
        { key: 'guardian', label: '监护人姓名', placeholder: '选填' },
        { key: 'relation', label: '与学生关系', type: 'select', options: ['父亲', '母亲', '祖父母', '其他'] },
        { key: 'guardianPhone', label: '监护人电话', placeholder: '选填，11 位手机号' },
        { key: 'phone', label: '学生联系电话', placeholder: '选填' },
        { key: 'address', label: '家庭住址', span: 2, placeholder: '区县 / 街道 / 门牌' },
        { key: 'note', label: '备注', type: 'textarea', span: 2, placeholder: '如班干部职务、社团、特殊关注事项' }
      ],
      validate(v) {
        if (isNew && Store.student(v.no)) return '学号「' + v.no + '」已存在，请核对后重新录入';
        if (!/^[0-9A-Za-z]{4,20}$/.test(v.no)) return '学号需为 4-20 位数字或字母';
        if (v.guardianPhone && !/^1[3-9]\d{9}$/.test(v.guardianPhone)) return '监护人电话需为 11 位有效手机号，留空则不校验';
        return '';
      }
    }).then(v => {
      if (!v) return;
      const obj = Object.assign({}, v, { boarding: String(v.boarding) === 'true' });
      if (obj.boarding && (!obj.dorm || obj.dorm === '走读')) obj.dorm = '待分配';
      if (!obj.boarding) { obj.dorm = '走读'; obj.bed = '—'; }
      if (isNew) {
        obj.id = 'stu_' + obj.no;
        Store.insert('students', obj);
        Store.log('个人档案管理', '新增学生档案', obj.name + '（' + obj.no + '）', '录入基础信息与监护人联系方式');
        UI.toast('已新增学生档案：' + obj.name, 'success');
      } else {
        Store.update('students', row.id, obj);
        Store.log('个人档案管理', '编辑学生档案', obj.name + '（' + obj.no + '）', '更新学生基础信息');
        UI.toast('已保存修改', 'success');
      }
      App.render();
    });
  }

  App.StudentForm = studentForm;

  function relatedCounts(no) {
    const map = { '操行分': 'conduct', '谈话记录': 'talks', '违纪记录': 'violations', '成绩': 'scores', '成长规划': 'growth', '学习管理': 'learning' };
    const out = {};
    Object.keys(map).forEach(k => { out[k] = Store.list(map[k]).filter(x => x.no === no).length; });
    return out;
  }

  async function removeStudent(row) {
    if (!Store.canEdit('students')) {
      UI.toast('仅班主任可删除学生档案', 'warn');
      return;
    }
    const rel = relatedCounts(row.no);
    const relText = Object.keys(rel).filter(k => rel[k]).map(k => k + ' ' + rel[k] + ' 条').join('、') || '无';
    const ok = await UI.confirm({
      title: '删除学生档案确认',
      message: '即将删除「' + row.name + '（' + row.no + '）」的档案。',
      impact: '影响条数：<b>1 条档案</b>；关联数据：' + U.esc(relText) + '。确认后将级联删除该学号的全部关联记录，且不可恢复。',
      danger: true,
      confirmText: '删除并清理关联数据'
    });
    if (!ok) return;
    ['conduct', 'talks', 'violations', 'scores', 'growth', 'learning'].forEach(c => {
      Store.removeMany(c, Store.list(c).filter(x => x.no === row.no).map(x => x.id));
    });
    Store.remove('students', row.id);
    Store.log('个人档案管理', '删除学生档案', row.name + '（' + row.no + '）', '级联删除关联记录：' + relText);
    UI.toast('已删除学生档案并清理关联记录', 'success');
    App.render();
  }

  async function batchRemove(ids) {
    const rows = ids.map(id => Store.get('students', id)).filter(Boolean);
    const relTotal = rows.reduce((a, r) => a + Object.values(relatedCounts(r.no)).reduce((x, y) => x + y, 0), 0);
    const ok = await UI.confirm({
      title: '批量删除学生档案',
      message: '即将删除选中的 ' + rows.length + ' 名学生档案。',
      impact: '影响条数：<b>' + rows.length + ' 条档案</b>，关联记录 <b>' + relTotal + ' 条</b>。删除后不可恢复。',
      danger: true,
      confirmText: '确认批量删除'
    });
    if (!ok) return;
    rows.forEach(r => {
      ['conduct', 'talks', 'violations', 'scores', 'growth', 'learning'].forEach(c => {
        Store.removeMany(c, Store.list(c).filter(x => x.no === r.no).map(x => x.id));
      });
      Store.remove('students', r.id);
    });
    Store.log('个人档案管理', '批量删除学生档案', rows.length + ' 名学生', '级联删除关联记录 ' + relTotal + ' 条');
    UI.toast('已删除 ' + rows.length + ' 条档案，操作已写入日志', 'success');
    App.render();
  }

  function openDetail(row) {
    const mask = Store.isFamily();
    const sum = Store.conductSummary().find(x => x.no === row.no);
    const conduct = Store.conductOf(row.no).slice(0, 5);
    const exams = Store.list('exams').slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const lastExam = exams[0];
    const score = lastExam ? Store.list('scores').find(s => s.examId === lastExam.id && s.no === row.no) : null;
    const coreScore = score ? ['chinese', 'math', 'english'].reduce((n, k) => n + (Number(score[k]) || 0), 0) : 0;
    const talks = Store.list('talks').filter(t => t.no === row.no).slice(0, 3);
    const violations = Store.list('violations').filter(v => v.no === row.no).slice(0, 3);
    const growth = Store.list('growth').filter(g => g.no === row.no);
    const subjects = lastExam ? ['语文', '数学', '英语', '物理', '化学', '生物'] : [];
    const keys = ['chinese', 'math', 'english', 'physics', 'chemistry', 'biology'];

    const body = '<div class="detail-head"><div class="detail-avatar">' + U.esc(U.initials(row.name)) + '</div>' +
      '<div><div class="detail-name">' + U.esc(row.name) + '</div>' +
      '<div class="detail-sub">' + U.esc(row.no) + ' · ' + U.esc(row.gender) + ' · ' + U.esc(row.status) + ' · ' + (row.boarding ? '住宿' : '走读') + '</div></div>' +
      '<div style="margin-left:auto">' + (sum ? '<span class="badge ' + (sum.grade === '待改进' ? 'rose' : (sum.grade === '优秀' ? 'teal' : 'blue')) + '">操行 ' + sum.total + ' 分 · ' + sum.grade + '</span>' : '') + '</div></div>' +
      '<div class="section-title">基础信息</div>' +
      UI.kv([
        ['学号', row.no], ['姓名', row.name], ['性别', row.gender], ['出生日期', row.birth],
        ['民族', row.nation], ['政治面貌', row.political], ['学籍状态', row.status], ['入学日期', row.enroll],
        ['住宿情况', row.boarding ? '住宿' : '走读'], ['宿舍 / 床位', row.dorm + ' / ' + row.bed],
        ['监护人', row.guardian ? row.guardian + '（' + row.relation + '）' : '—'],
        ['监护人电话', row.guardianPhone ? (mask ? U.maskPhone(row.guardianPhone) : row.guardianPhone) : '—'],
        ['学生电话', mask ? U.maskPhone(row.phone) : row.phone],
        ['家庭住址', mask ? '已脱敏（家长视图）' : row.address],
        ['备注', row.note || '—']
      ]) +
      '<div class="section-title">操行分概览</div>' +
      (sum ? '<div class="grid g-3" style="margin-bottom:10px">' +
        UI.stat({ label: '当前操行分', value: sum.total, unit: '分', foot: sum.grade, icon: App.icon('star', 18) }) +
        UI.stat({ label: '累计加分', value: '+' + sum.plus, unit: '分', foot: '共 ' + sum.count + ' 条记录', icon: App.icon('check', 18), tone: 'teal' }) +
        UI.stat({ label: '累计扣分', value: '-' + sum.minus, unit: '分', foot: '需重点关注', icon: App.icon('alert', 18), tone: 'amber' }) +
        '</div>' : '') +
      (conduct.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>日期</th><th>项目</th><th>类别</th><th>分值</th><th>记录人</th></tr></thead><tbody>' +
        conduct.map(c => '<tr><td>' + U.esc(c.date) + '</td><td>' + U.esc(c.item) + '</td><td>' + (c.kind === 'add' ? '<span class="badge teal">加分</span>' : '<span class="badge amber">扣分</span>') + '</td><td>' + (c.kind === 'add' ? '+' : '-') + c.score + '</td><td>' + U.esc(c.recorder) + '</td></tr>').join('') +
        '</tbody></table></div>' : '<div class="muted">暂无操行分记录</div>') +
      '<div class="section-title">最近成绩' + (lastExam ? '（' + U.esc(lastExam.name) + '）' : '') + '</div>' +
      (score ? '<div class="grid g-3">' + subjects.map((n, i) =>
        '<div class="stat" style="padding:10px 12px"><div><div class="stat-label">' + n + '</div><div class="stat-value" style="font-size:19px">' + (score[keys[i]] === undefined || score[keys[i]] === '' ? '—' : score[keys[i]]) + '<small>分</small></div></div></div>'
      ).join('') + '</div><div class="row mt-16"><span class="badge blue">综合分（语数英） ' + coreScore + '</span><span class="badge">班级排名 ' + score.classRank + '</span><span class="badge">年级排名 ' + (score.gradeRank || '—') + '</span></div>'
        : '<div class="muted">暂无成绩记录</div>') +
      '<div class="section-title">成长规划</div>' +
      (growth.length ? growth.map(g => '<div class="week-row" style="margin-bottom:6px"><div class="w-main"><div style="font-weight:600">' + U.esc(g.goalType) + ' · ' + U.esc(g.status) + '</div><div class="muted">' + U.esc(g.goal) + '</div></div><div style="width:110px">' + U.progress(g.progress) + '</div><div class="muted">' + g.progress + '%</div></div>').join('')
        : '<div class="muted">暂未建立成长规划</div>') +
      '<div class="section-title">谈话记录（最近 3 次）</div>' +
      (talks.length ? talks.map(t => '<div class="week-row" style="margin-bottom:6px"><div class="w-main"><div style="font-weight:600">' + U.esc(t.date) + ' · ' + U.esc(t.type) + '</div><div class="muted">' + U.esc(t.theme) + '</div></div><span class="badge">' + U.esc(t.level) + '</span></div>').join('')
        : '<div class="muted">暂无谈话记录</div>') +
      '<div class="section-title">违纪记录</div>' +
      (violations.length ? violations.map(v => '<div class="week-row" style="margin-bottom:6px"><div class="w-main"><div style="font-weight:600">' + U.esc(v.date) + ' · ' + U.esc(v.type) + '</div><div class="muted">' + U.esc(v.detail) + '</div></div><span class="badge ' + (v.handle === '未处理' ? 'amber' : 'teal') + '">' + U.esc(v.handle) + '</span></div>').join('')
        : '<div class="muted">暂无违纪记录</div>');

    UI.drawer({
      title: '学生 360° 档案',
      subtitle: row.no + ' · 数据一次录入，全模块复用',
      body,
      footer: '<button class="btn" data-close>关闭</button><button class="btn btn-primary" data-doc>导出该生档案（Word）</button>',
      onMount(el, close) {
        const btn = el.querySelector('[data-doc]');
        btn.onclick = () => {
          const payload = {
            title: '学生个人档案',
            subtitle: Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['学号', row.no], ['姓名', row.name], ['导出时间', U.now()], ['当前角色', Store.roleName()]],
            columns: [{ label: '项目', width: 20 }, { label: '内容', width: 50 }],
            rows: [
              ['性别 / 出生日期', row.gender + ' / ' + row.birth],
              ['民族 / 政治面貌', row.nation + ' / ' + row.political],
              ['学籍状态', row.status],
              ['住宿情况', row.boarding ? '住宿（' + row.dorm + ' ' + row.bed + '）' : '走读'],
              ['监护人', row.guardian ? row.guardian + '（' + row.relation + '）' : '—'],
              ['监护人电话', row.guardianPhone ? (mask ? U.maskPhone(row.guardianPhone) : row.guardianPhone) : '—'],
              ['家庭住址', mask ? '已脱敏' : row.address],
              ['操行分', sum ? sum.total + ' 分（' + sum.grade + '）' : '暂无记录'],
              ['最近考试综合分（语数英）', score ? coreScore + ' 分，班级第 ' + score.classRank + ' 名' : '暂无成绩'],
              ['成长规划', growth.length ? growth[0].goalType + ' · ' + growth[0].goal : '暂无'],
              ['备注', row.note || '—']
            ],
            summary: ['本档案由班级管理系统生成，数据存储于本机浏览器。'],
            signature: ['班主任签字：________________', '家长签字：________________', '日期：' + U.today()]
          };
          App.Docs.exportAndSave({ module: '个人档案管理', object: row.name + '个人档案', kind: 'docx', payload });
        };
      }
    });
  }

  /* ---------- 批量导入 ---------- */
  const IMPORT_FIELDS = [
    { key: 'no', label: '学号*', width: 14, aliases: ['学号', '学生学号', '学籍号'] },
    { key: 'name', label: '姓名*', width: 10, aliases: ['姓名', '学生姓名'] },
    { key: 'gender', label: '性别*', width: 7, aliases: ['性别'] },
    { key: 'birth', label: '出生日期', width: 12, aliases: ['出生日期', '出生年月', '生日'] },
    { key: 'nation', label: '民族', width: 8, aliases: ['民族'] },
    { key: 'political', label: '政治面貌', width: 11, aliases: ['政治面貌'] },
    { key: 'status', label: '学籍状态', width: 10, aliases: ['学籍状态', '状态'] },
    { key: 'enroll', label: '入学日期', width: 12, aliases: ['入学日期', '入学时间'] },
    { key: 'boarding', label: '是否住宿', width: 9, aliases: ['是否住宿', '住宿', '住宿情况'] },
    { key: 'dorm', label: '宿舍', width: 12, aliases: ['宿舍', '宿舍号'] },
    { key: 'bed', label: '床位', width: 9, aliases: ['床位'] },
    { key: 'guardian', label: '监护人', width: 11, aliases: ['监护人', '监护人姓名', '家长姓名', '家长'] },
    { key: 'relation', label: '关系', width: 8, aliases: ['关系', '与学生关系'] },
    { key: 'guardianPhone', label: '监护人电话', width: 15, aliases: ['监护人电话', '联系电话', '家长电话', '手机号'] },
    { key: 'phone', label: '学生电话', width: 14, aliases: ['学生电话', '学生手机'] },
    { key: 'address', label: '家庭住址', width: 26, aliases: ['家庭住址', '住址', '家庭地址'] },
    { key: 'note', label: '备注', width: 20, aliases: ['备注'] }
  ];

  function cleanHeader(s) {
    return String(s || '').replace(/[*＊]/g, '').replace(/[（(].*?[）)]/g, '').replace(/\s/g, '').trim();
  }

  function defaultEnroll() {
    const m = String(Store.settings.grade || '').match(/(\d{4})/);
    return m ? m[1] + '-09-01' : '';
  }

  function toDate(v) {
    const s = String(v || '').trim();
    if (!s) return '';
    if (/^\d{5}(\.\d+)?$/.test(s)) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000);
      const p = n => String(n).padStart(2, '0');
      return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
    }
    const m = s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
    return s;
  }

  function templatePayload() {
    const st = Store.settings;
    return {
      title: '学生档案批量导入模板',
      meta: [['学校', st.school], ['班级', st.className], ['导入方式', '填好后回到系统「批量导入」上传，自动识别']],
      columns: IMPORT_FIELDS.map(f => ({ label: f.label, width: f.width })),
      rows: [[
        '示例学号', '示例学生', '男', '2013-05-01', '汉族', '群众', '在读', defaultEnroll(),
        '走读', '走读', '—', '示例家长', '父亲', '13800000000', '', '示例地址', '示例行，导入时自动跳过'
      ]],
      summary: [
        '必填列：学号、姓名；学号 4-20 位数字或字母，保存后不可修改。',
        '学号如含前导 0，请先把该列设置为「文本」格式再填写，避免 Excel 自动去掉前导 0。',
        '性别填 男/女；学籍状态填 在读/休学/转学/毕业；是否住宿填 住宿/走读。',
        '日期格式 2026-09-01；监护人电话为选填，填写时需为 11 位手机号。',
        '示例行仅用于演示，导入时自动跳过，可直接删除；请勿修改表头名称。'
      ],
      sheetName: '学生信息'
    };
  }

  function downloadTemplate() {
    const payload = templatePayload();
    const blob = App.Docs.buildBlob('xlsx', payload);
    const name = App.Docs.safeName(Store.settings.className) + '_学生批量导入模板_' + U.today() + '.xlsx';
    U.downloadBlob(blob, name);
    Store.log('个人档案管理', '下载导入模板', name, '含 17 个字段与示例行');
    UI.toast('模板已下载：' + name, 'success');
  }

  function normalizeImportRows(rawRows) {
    if (!rawRows || !rawRows.length) return { map: null, rows: [], headerFound: false };
    let headerIdx = -1, map = {};
    for (let i = 0; i < Math.min(rawRows.length, 15); i++) {
      const m = {};
      rawRows[i].forEach((cell, idx) => {
        const h = cleanHeader(cell);
        if (!h) return;
        const f = IMPORT_FIELDS.find(x => x.aliases.includes(h) || cleanHeader(x.label) === h);
        if (f && m[f.key] === undefined) m[f.key] = idx;
      });
      if (m.no !== undefined && m.name !== undefined) { headerIdx = i; map = m; break; }
    }
    if (headerIdx < 0) return { map: null, rows: [], headerFound: false };
    const rows = [];
    const seen = {};
    for (let i = headerIdx + 1; i < rawRows.length; i++) {
      const cells = rawRows[i];
      const get = key => {
        const idx = map[key];
        return idx === undefined ? '' : String(cells[idx] === undefined ? '' : cells[idx]).trim();
      };
      let data = {
        no: get('no'), name: get('name'), gender: get('gender'), birth: get('birth'),
        nation: get('nation'), political: get('political'), status: get('status'),
        enroll: get('enroll'), boarding: get('boarding'), dorm: get('dorm'), bed: get('bed'),
        guardian: get('guardian'), relation: get('relation'), guardianPhone: get('guardianPhone'),
        phone: get('phone'), address: get('address'), note: get('note')
      };
      if (!data.no && !data.name) continue;
      if (/^[·\-—]/.test(data.no)) continue;
      if (/示例/.test(data.no) || /示例/.test(data.note)) continue;
      data.gender = data.gender === '女' ? '女' : '男';
      data.nation = data.nation || '汉族';
      data.political = POLITICAL.includes(data.political) ? data.political : '群众';
      data.status = STATUS.includes(data.status) ? data.status : '在读';
      data.relation = ['父亲', '母亲', '祖父母', '其他'].includes(data.relation) ? data.relation : '父亲';
      data.birth = toDate(data.birth);
      data.enroll = toDate(data.enroll) || defaultEnroll();
      data.boarding = ['住宿', '住', '是', 'true', '1', '住宿生'].includes(data.boarding);
      data.dorm = data.dorm || (data.boarding ? '待分配' : '走读');
      data.bed = data.bed || (data.boarding ? '待分配' : '—');
      const errors = [];
      if (!data.no) errors.push('学号为空');
      else if (!/^[0-9A-Za-z]{4,20}$/.test(data.no)) errors.push('学号需为 4-20 位数字或字母');
      if (!data.name) errors.push('姓名为空');
      if (data.guardianPhone && !/^1[3-9]\d{9}$/.test(data.guardianPhone)) errors.push('监护人电话格式不正确');
      if (data.no && seen[data.no]) errors.push('文件内学号重复');
      if (data.no) seen[data.no] = true;
      const existing = data.no ? Store.student(data.no) : null;
      rows.push({ data, existing: !!existing, errors, state: errors.length ? 'error' : (existing ? 'update' : 'new'), checked: !errors.length });
    }
    return { map, rows, headerFound: true };
  }

  function batchImportForm() {
    if (!Store.canEdit('students')) {
      UI.toast('仅班主任可批量导入学生档案', 'warn');
      return;
    }
    let parsed = null;
    let fileName = '';
    let strategy = 'skip';

    UI.open({
      title: '批量导入学生 · 导入工作台',
      subtitle: '下载模板 → 按模板填写 → 一键上传 → 核对后批量录入',
      size: 'wide',
      body: '<div class="notice">' + App.icon('list', 18) +
        '<div>学号为唯一标识：已存在的学号可按策略跳过或覆盖更新；模板中的示例行会自动跳过，所有导入写入操作日志。</div></div>' +
        '<div class="grid g-2 mb-16" style="gap:12px">' +
        '<div class="card" style="margin:0"><div class="card-head"><h3>第一步 · 下载模板</h3></div>' +
        '<p class="muted" style="margin-top:0">模板含 17 个字段、表头说明与一行示例，可直接用 Excel / WPS 填写。</p>' +
        '<div class="row"><button class="btn btn-primary" id="biTpl">下载 Excel 模板</button>' +
        '<button class="btn btn-soft" id="biOne">改为单个添加</button></div></div>' +
        '<div class="card" style="margin:0"><div class="card-head"><h3>第二步 · 上传填写好的表格</h3></div>' +
        '<div id="biDrop" style="border:1.5px dashed #B9CBDD;border-radius:10px;padding:18px 14px;text-align:center;cursor:pointer;background:#F7FAFD">' +
        '<div style="font-size:14px;color:#3D4F60">点击选择文件，或把表格拖到这里</div>' +
        '<div class="muted" style="font-size:13px;margin-top:4px">支持 .xlsx / .csv，5MB 以内</div>' +
        '<div id="biFileTip" class="muted" style="font-size:13px;margin-top:6px"></div></div>' +
        '<input type="file" id="biFile" accept=".xlsx,.csv" style="display:none"></div>' +
        '</div>' +
        '<div id="biResult"></div>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" data-import disabled>一键导入</button>',
      onMount(el, close) {
        const resultEl = el.querySelector('#biResult');
        const drop = el.querySelector('#biDrop');
        const input = el.querySelector('#biFile');
        const tip = el.querySelector('#biFileTip');
        const importBtn = el.querySelector('[data-import]');

        el.querySelector('#biTpl').onclick = downloadTemplate;
        el.querySelector('#biOne').onclick = () => { close(); studentForm(null); };
        drop.onclick = () => input.click();
        drop.ondragover = e => { e.preventDefault(); drop.style.borderColor = '#2B6CB0'; };
        drop.ondragleave = () => { drop.style.borderColor = '#B9CBDD'; };
        drop.ondrop = e => {
          e.preventDefault();
          drop.style.borderColor = '#B9CBDD';
          const f = e.dataTransfer.files && e.dataTransfer.files[0];
          if (f) handleFile(f);
        };
        input.onchange = () => {
          const f = input.files && input.files[0];
          if (f) handleFile(f);
          input.value = '';
        };

        async function handleFile(file) {
          fileName = file.name;
          tip.innerHTML = '正在识别「' + U.esc(file.name) + '」…';
          resultEl.innerHTML = '';
          importBtn.disabled = true;
          try {
            const raw = await App.Importer.readFile(file);
            const res = normalizeImportRows(raw);
            if (!res.headerFound) {
              tip.innerHTML = '<span style="color:#B54708">未找到表头，请确认第一行包含「学号」「姓名」，或重新下载模板</span>';
              return;
            }
            parsed = res;
            tip.innerHTML = '已识别：<b>' + U.esc(file.name) + '</b>（' + res.rows.length + ' 行）· <button class="link-btn" id="biAgain">重新选择</button>';
            const again = tip.querySelector('#biAgain');
            if (again) again.onclick = e => { e.stopPropagation(); input.click(); };
            res.rows.forEach(r => { r.checked = r.state !== 'error'; });
            paint();
          } catch (err) {
            parsed = null;
            tip.innerHTML = '<span style="color:#B54708">' + U.esc(err.message || '文件解析失败') + '</span>';
          }
        }

        function counts() {
          const c = { new: 0, update: 0, skip: 0, error: 0 };
          (parsed ? parsed.rows : []).forEach(r => {
            const st = r.errors.length ? 'error' : (r.existing ? (strategy === 'update' ? 'update' : 'skip') : 'new');
            c[st]++;
          });
          return c;
        }

        function paint() {
          if (!parsed) { resultEl.innerHTML = ''; importBtn.disabled = true; return; }
          const c = counts();
          const view = parsed.rows.slice(0, 100);
          resultEl.innerHTML =
            '<div class="card" style="margin-bottom:0"><div class="card-head"><h3>第三步 · 核对并导入</h3>' +
            '<span class="sub">识别 ' + parsed.rows.length + ' 行 · 新增 ' + c.new + ' · 覆盖 ' + c.update + ' · 已存在跳过 ' + c.skip + ' · 错误 ' + c.error + '</span></div>' +
            (c.update + c.skip > 0
              ? '<div class="field" style="max-width:360px;margin-bottom:10px"><label>学号已存在时</label>' +
              '<select class="select" id="biStrategy">' +
              '<option value="skip"' + (strategy === 'skip' ? ' selected' : '') + '>跳过，不修改已有档案</option>' +
              '<option value="update"' + (strategy === 'update' ? ' selected' : '') + '>覆盖更新已有档案</option></select></div>'
              : '') +
            '<div class="table-wrap"><table class="table"><thead><tr>' +
            '<th style="width:44px"><input type="checkbox" id="biAll" class="checkbox"></th>' +
            '<th style="width:90px">状态</th><th>学号</th><th>姓名</th><th style="width:60px">性别</th>' +
            '<th style="width:80px">学籍</th><th>监护人</th><th style="width:130px">联系电话</th><th>说明</th>' +
            '</tr></thead><tbody>' +
            (view.length ? view.map(r => {
              const st = r.errors.length ? 'error' : (r.existing ? (strategy === 'update' ? 'update' : 'skip') : 'new');
              const badge = { new: ['新增', 'teal'], update: ['覆盖', 'amber'], skip: ['已存在', 'gray'], error: ['错误', 'rose'] }[st];
              const canPick = st === 'new' || st === 'update';
              const desc = r.errors.length ? r.errors.join('；') : (st === 'update' ? '将覆盖该学号现有档案' : (st === 'skip' ? '系统中已有该学号，本次不改动' : '可导入'));
              return '<tr>' +
                '<td><input type="checkbox" class="checkbox" data-bi-check="' + U.esc(r.data.no) + '"' + (r.checked && canPick ? ' checked' : '') + (canPick ? '' : ' disabled') + '></td>' +
                '<td><span class="badge ' + badge[1] + '">' + badge[0] + '</span></td>' +
                '<td>' + U.esc(r.data.no || '—') + '</td><td>' + U.esc(r.data.name || '—') + '</td>' +
                '<td>' + U.esc(r.data.gender) + '</td><td>' + U.esc(r.data.status) + '</td>' +
                '<td>' + U.esc(r.data.guardian || '—') + '<div class="cell-sub">' + U.esc(r.data.relation) + '</div></td>' +
                '<td>' + U.esc(r.data.guardianPhone || '—') + '</td>' +
                '<td><span style="color:' + (r.errors.length ? '#B54708' : '#5B6C7E') + '">' + U.esc(desc) + '</span></td>' +
                '</tr>';
            }).join('') : '<tr><td colspan="9" class="muted" style="text-align:center">表格中没有可识别的数据行</td></tr>') +
            '</tbody></table></div>' +
            (parsed.rows.length > view.length ? '<p class="muted" style="margin:8px 0 0">仅预览前 100 行，其余 ' + (parsed.rows.length - view.length) + ' 行将按当前策略一并处理。</p>' : '') +
            '</div>';

          const stSel = resultEl.querySelector('#biStrategy');
          if (stSel) {
            stSel.onchange = () => {
              strategy = stSel.value;
              parsed.rows.forEach(r => { r.checked = !r.errors.length && (r.existing ? strategy === 'update' : true); });
              paint();
            };
          }
          const all = resultEl.querySelector('#biAll');
          const boxes = Array.from(resultEl.querySelectorAll('[data-bi-check]'));
          function sync() {
            const usable = boxes.filter(b => !b.disabled);
            if (all) {
              all.checked = usable.length > 0 && usable.every(b => b.checked);
              all.indeterminate = usable.some(b => b.checked) && !all.checked;
            }
            boxes.forEach(b => {
              const row = parsed.rows.find(x => x.data.no === b.getAttribute('data-bi-check'));
              if (row) row.checked = b.checked;
            });
            const n = boxes.filter(b => b.checked && !b.disabled).length;
            importBtn.disabled = n === 0;
            importBtn.textContent = n ? '一键导入（' + n + ' 名）' : '一键导入';
          }
          if (all) {
            all.onchange = () => {
              boxes.forEach(b => { if (!b.disabled) b.checked = all.checked; });
              sync();
            };
          }
          boxes.forEach(b => { b.onchange = sync; });
          sync();
        }

        importBtn.onclick = () => {
          if (!parsed) return;
          const chosen = parsed.rows.filter(r => {
            const st = r.errors.length ? 'error' : (r.existing ? (strategy === 'update' ? 'update' : 'skip') : 'new');
            return st !== 'error' && st !== 'skip' && r.checked;
          });
          if (!chosen.length) { UI.toast('请至少勾选一名可导入的学生', 'warn'); return; }
          let added = 0, updated = 0;
          chosen.forEach(r => {
            const obj = Object.assign({}, r.data);
            if (r.existing && strategy === 'update') {
              const cur = Store.student(obj.no);
              Store.update('students', cur.id, obj);
              updated++;
            } else {
              obj.id = 'stu_' + obj.no;
              Store.insert('students', obj);
              added++;
            }
          });
          const c = counts();
          Store.log('个人档案管理', '批量导入学生', (added + updated) + ' 名学生',
            '文件：' + fileName + '；新增 ' + added + '，覆盖 ' + updated + '，跳过 ' + c.skip + '，错误 ' + c.error);
          UI.toast(added
            ? '已导入 ' + added + ' 名学生' + (updated ? '，覆盖更新 ' + updated + ' 名' : '')
            : '已覆盖更新 ' + updated + ' 名学生档案', 'success');
          close();
          App.render();
        };
      }
    });
  }

  App.StudentImport = batchImportForm;

  App.modules.students = {
    title: '个人档案管理',
    render(view) {
      const can = Store.canEdit('students');
      const students = Store.students();
      const body = '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '学生总数', value: students.length, unit: '人', foot: '以学号为唯一标识', icon: App.icon('user', 20) }) +
        UI.stat({ label: '在读学生', value: students.filter(s => s.status === '在读').length, unit: '人', foot: '含住宿 ' + students.filter(s => s.boarding).length + ' 人', icon: App.icon('check', 20), tone: 'teal' }) +
        UI.stat({ label: '团员人数', value: students.filter(s => s.political === '共青团员').length, unit: '人', foot: '占比 ' + U.pct(students.filter(s => s.political === '共青团员').length, students.length) + '%', icon: App.icon('flag', 20), tone: 'amber' }) +
        UI.stat({ label: '档案完整率', value: U.pct(students.filter(s => s.guardian && s.guardianPhone && s.address).length, students.length), unit: '%', foot: '监护人信息齐全', icon: App.icon('list', 20), tone: 'slate' }) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，学生档案仅可查看。按学校口径，<b>仅班主任可编辑学生档案与操行分</b>。</div></div>') +
        '<div id="studentsTable"></div>';

      view.innerHTML = UI.pageHead('个人档案管理',
        '学号唯一标识 · 一次录入多处复用 · 支持模板批量导入与存档导出',
        UI.exportWrap('stuExport') + (can ? '<button class="btn" id="importStudents">批量导入</button><button class="btn btn-primary" id="addStudent">新增学生</button>' : '')) + body;

      const tableHost = view.querySelector('#studentsTable');
      const dt = UI.dataTable(tableHost, {
        collection: 'students',
        logModule: '个人档案管理',
        rows: () => Store.students(),
        search: { keys: ['no', 'name', 'guardian', 'guardianPhone'], placeholder: '搜索学号 / 姓名 / 监护人' },
        filters: [
          { key: 'gender', label: '性别', options: ['男', '女'] },
          { key: 'status', label: '学籍状态', options: STATUS },
          { key: 'boardingText', label: '住宿', options: ['住宿', '走读'], match: (r, v) => (r.boarding ? '住宿' : '走读') === v }
        ],
        sort: { default: { key: 'no', dir: 'asc' } },
        columns: [
          { key: 'no', label: '学号', sort: true, width: '110px' },
          {
            key: 'name', label: '姓名', sort: true, width: '110px', render: r =>
              '<div class="cell-title">' + U.esc(r.name) + '</div><div class="cell-sub">' + U.esc(r.gender) + ' · ' + U.esc(r.nation) + '</div>'
          },
          { key: 'status', label: '学籍状态', width: '90px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' },
          { key: 'boarding', label: '住宿', width: '120px', render: r => r.boarding ? U.esc(r.dorm) + '<div class="cell-sub">' + U.esc(r.bed) + '</div>' : '<span class="muted">走读</span>' },
          { key: 'political', label: '政治面貌', width: '100px' },
          {
            key: 'guardian', label: '监护人', width: '160px', render: r =>
              U.esc(r.guardian || '—') + '<div class="cell-sub">' + U.esc(r.relation) + ' · ' + (r.guardianPhone ? (Store.isFamily() ? U.maskPhone(r.guardianPhone) : U.esc(r.guardianPhone)) : '—') + '</div>'
          },
          {
            key: 'conduct', label: '操行分', width: '90px', render: r => {
              const s = Store.conductSummary().find(x => x.no === r.no);
              return s ? '<b>' + s.total + '</b> <span class="badge ' + (s.grade === '待改进' ? 'rose' : (s.grade === '优秀' ? 'teal' : 'blue')) + '">' + s.grade + '</span>' : '—';
            }
          }
        ],
        selectable: can,
        actions: can ? [{ label: '新增学生', primary: true, onClick: () => studentForm(null) }] : [],
        rowActions: r => {
          const acts = [{ label: '详情', onClick: () => openDetail(r) }];
          if (can) {
            acts.push({ label: '编辑', onClick: () => studentForm(r) });
            acts.push({ label: '删除', danger: true, onClick: () => removeStudent(r) });
          }
          return acts;
        },
        onRowClick: r => openDetail(r),
        onBatchDelete: ids => batchRemove(ids),
        empty: {
          title: '还没有学生档案',
          desc: '学生档案是全系统的数据源：操行分、谈话、作业、成绩都通过学号关联。可下载模板批量导入，也可以手动录入第一名学生。',
          actionLabel: can ? '新增学生档案' : '',
          action: can ? () => studentForm(null) : null
        }
      });

      const addBtn = view.querySelector('#addStudent');
      if (addBtn) addBtn.onclick = () => studentForm(null);
      const importBtn = view.querySelector('#importStudents');
      if (importBtn) importBtn.onclick = batchImportForm;

      UI.bindExport(view.querySelector('#stuExport'), {
        module: '个人档案管理',
        object: '全班学生档案',
        build(kind) {
          const rows = dt ? dt.getRows() : Store.students();
          if (!rows.length) return null;
          const payload = {
            title: '学生个人档案汇总表',
            subtitle: Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['记录人', Store.role().owner], ['学生数', rows.length + ' 人'], ['生成时间', U.now()]],
            columns: kind === 'xlsx'
              ? [{ label: '学号', width: 12 }, { label: '姓名', width: 10 }, { label: '性别', width: 8 }, { label: '学籍状态', width: 10 }, { label: '住宿', width: 14 }, { label: '监护人', width: 12 }, { label: '关系', width: 8 }, { label: '联系电话', width: 14 }, { label: '操行分', width: 10 }]
              : [{ label: '学号', width: 10 }, { label: '姓名', width: 8 }, { label: '性别', width: 6 }, { label: '学籍状态', width: 8 }, { label: '住宿', width: 12 }, { label: '监护人', width: 10 }, { label: '联系电话', width: 12 }, { label: '操行分', width: 8 }],
            rows: rows.map(r => {
              const s = Store.conductSummary().find(x => x.no === r.no);
              const masked = Store.isFamily();
              return kind === 'xlsx'
                ? [r.no, r.name, r.gender, r.status, r.boarding ? r.dorm : '走读', r.guardian, r.relation, masked ? U.maskPhone(r.guardianPhone) : r.guardianPhone, s ? s.total : 80]
                : [r.no, r.name, r.gender, r.status, r.boarding ? r.dorm : '走读', r.guardian, masked ? U.maskPhone(r.guardianPhone) : r.guardianPhone, (s ? s.total : 80) + ' 分'];
            }),
            summary: ['共 ' + rows.length + ' 名学生，其中在读 ' + rows.filter(r => r.status === '在读').length + ' 人，住宿 ' + rows.filter(r => r.boarding).length + ' 人。'],
            signature: ['班主任签字：________________', '年级组长签字：________________', '日期：' + U.today()]
          };
          if (kind === 'xlsx') payload.sheetName = '学生档案';
          return payload;
        }
      });

      App.bindGo(view);
    }
  };
})();
