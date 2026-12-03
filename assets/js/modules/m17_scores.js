/* 成绩分析 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const SUBJECTS = [
    { key: 'chinese', name: '语文', full: 150 },
    { key: 'math', name: '数学', full: 150 },
    { key: 'english', name: '英语', full: 150 },
    { key: 'physics', name: '物理', full: 150 },
    { key: 'chemistry', name: '化学', full: 150 },
    { key: 'biology', name: '生物', full: 150 }
  ];
  const PAPER_A = 100;          /* A 卷满分 */
  const PAPER_B = 50;           /* B 卷满分 */
  const PASS_A = PAPER_A * 0.6; /* A 卷及格线 60 */
  const PASS_SUB = 150 * 0.6;   /* 单科总分及格线 90 */
  const FULL_TOTAL = U.sum(SUBJECTS, s => s.full);
  const CORE_KEYS = ['chinese', 'math', 'english'];
  const CORE_SUBJECTS = SUBJECTS.filter(s => CORE_KEYS.indexOf(s.key) >= 0);
  const CORE_FULL = U.sum(CORE_SUBJECTS, s => s.full);
  const RED = 'color:#B42318;font-weight:700';
  let activeExamId = '';

  function examRows(examId) {
    return Store.list('scores').filter(s => s.examId === examId);
  }
  function currentExam() {
    const exams = Store.list('exams');
    if (!exams.length) return null;
    return exams.find(e => e.id === activeExamId) || exams[0];
  }
  function rateOf(n, full) {
    const v = Number(n);
    if (!full || isNaN(v)) return 0;
    return Math.round(v / full * 1000) / 10;
  }
  function num(v) { const n = Number(v); return isNaN(n) ? 0 : n; }
  function disp(v) { return v === undefined || v === '' ? '—' : v; }
  function hasAB(r, s) { return r[s.key + 'A'] !== undefined || r[s.key + 'B'] !== undefined; }
  function aOf(r, s) { return r[s.key + 'A']; }
  function bOf(r, s) { return r[s.key + 'B']; }
  function subTotalOf(r, s) {
    if (!hasAB(r, s)) return r[s.key] === undefined ? undefined : num(r[s.key]);
    return num(r[s.key + 'A']) + num(r[s.key + 'B']);
  }
  function failA(r, s) { return hasAB(r, s) && num(r[s.key + 'A']) < PASS_A; }
  function failSub(r, s) { return hasAB(r, s) && num(subTotalOf(r, s)) < PASS_SUB; }
  function anyFail(r) { return SUBJECTS.some(s => failSub(r, s) || failA(r, s)); }
  /* 综合分：只计入语文、数学、英语三科 */
  function coreTotalOf(r) {
    let total = 0, hit = 0;
    CORE_SUBJECTS.forEach(s => {
      const v = subTotalOf(r, s);
      if (v !== undefined) { total += num(v); hit++; }
    });
    return hit ? total : undefined;
  }
  function coreVal(r) { const v = coreTotalOf(r); return v === undefined ? 0 : v; }
  function coreFail(r) { return CORE_SUBJECTS.some(s => failA(r, s) || failSub(r, s)); }

  /* 按 A 卷 + B 卷重算每科总分与六科总分 */
  function recalcRow(r) {
    let total = 0;
    SUBJECTS.forEach(s => {
      const t = subTotalOf(r, s);
      if (t === undefined) { delete r[s.key]; }
      else { r[s.key] = t; total += t; }
    });
    r.total = total;
    return r;
  }

  function weakSubject(row) {
    return SUBJECTS.map(s => ({ name: s.name, rate: rateOf(subTotalOf(row, s), s.full) })).sort((a, b) => a.rate - b.rate)[0];
  }

  function subjCell(r, s) {
    const a = aOf(r, s), b = bOf(r, s), t = subTotalOf(r, s);
    if (a === undefined && b === undefined && t === undefined) return '<span class="muted">—</span>';
    const aHtml = '<span style="' + (failA(r, s) ? RED : '') + '">A ' + disp(a) + '</span>';
    const bHtml = '<span>B ' + disp(b) + '</span>';
    return '<b style="' + (failSub(r, s) ? RED : '') + '">' + disp(t) + '</b>' +
      '<div class="cell-sub" style="font-size:12px">' + aHtml + ' · ' + bHtml + '</div>';
  }

  function criticalCard(title, list, tone, desc, own) {
    const head = own
      ? '<th>学生</th><th>' + own.name + '总分</th><th>A卷</th><th>得分率</th>'
      : '<th>学生</th><th>总分</th><th>班级排名</th><th>薄弱学科</th>';
    return '<div class="card"><div class="card-head"><h3>' + title + '（' + list.length + ' 人）</h3><span class="badge ' + tone + '">临界生</span></div>' +
      '<p class="muted" style="margin-top:0">' + desc + '</p>' +
      (list.length
        ? '<div class="table-wrap"><table class="table"><thead><tr>' + head + '</tr></thead><tbody>' +
        list.map(r => {
          const failed = own ? (failA(r, own) || failSub(r, own)) : anyFail(r);
          const cell = '<td style="' + (failed ? RED : '') + '">' + U.esc(r.name) + '<div class="cell-sub">' + U.esc(r.no) + '</div></td>';
          if (own) {
            const val = subTotalOf(r, own);
            return '<tr>' + cell + '<td><b style="' + (failSub(r, own) ? RED : '') + '">' + disp(val) + '</b> / ' + own.full + '</td>' +
              '<td style="' + (failA(r, own) ? RED : '') + '">' + disp(aOf(r, own)) + '</td>' +
              '<td>' + rateOf(val, own.full) + '%</td></tr>';
          }
          const w = weakSubject(r);
          return '<tr>' + cell + '<td><b style="' + (coreFail(r) ? RED : '') + '">' + coreVal(r) + '</b></td>' +
            '<td>第 ' + r.classRank + ' 名</td><td>' + U.esc(w.name) + ' <span class="muted">' + w.rate + '%</span></td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<p class="muted">本次考试暂无临界生。</p>') + '</div>';
  }

  /* 前 10 名 / 倒数 10 名，不及格（A卷<60 或 单科总分<90）用红色标注 */
  function rankCard(title, entries, own, tone) {
    const desc = own
      ? '按「' + own.name + '」总分从高到低排列；A卷低于 60 分或学科总分低于 90 分以红色标注。'
      : '按「语文 + 数学 + 英语」综合分排列；存在 A卷低于 60 分或单科总分低于 90 分的学生以红色标注。';
    const head = own
      ? '<th>名次</th><th>姓名</th><th>A卷</th><th>B卷</th><th>总分</th><th>状态</th>'
      : '<th>名次</th><th>姓名</th><th>总分</th><th>不及格科目</th>';
    return '<div class="card"><div class="card-head"><h3>' + title + '（' + entries.length + ' 人）</h3><span class="badge ' + tone + '">' + (tone === 'teal' ? '前 10' : '倒数 10') + '</span></div>' +
      '<p class="muted" style="margin-top:0">' + desc + '</p>' +
      (entries.length
        ? '<div class="table-wrap"><table class="table"><thead><tr>' + head + '</tr></thead><tbody>' +
        entries.map(e => {
          const r = e.r;
          const failed = own ? (failA(r, own) || failSub(r, own)) : anyFail(r);
          const nameCell = '<td style="' + (failed ? RED : '') + '">' + U.esc(r.name) + '<div class="cell-sub">' + U.esc(r.no) + '</div></td>';
          if (own) {
            const val = subTotalOf(r, own);
            return '<tr><td>' + e.rank + '</td>' + nameCell +
              '<td style="' + (failA(r, own) ? RED : '') + '">' + disp(aOf(r, own)) + '</td>' +
              '<td>' + disp(bOf(r, own)) + '</td>' +
              '<td><b style="' + (failSub(r, own) ? RED : '') + '">' + disp(val) + '</b></td>' +
              '<td>' + (failed ? '<span class="badge rose">不及格</span>' : '<span class="badge teal">及格</span>') + '</td></tr>';
          }
          const badNames = SUBJECTS.filter(s => failA(r, s) || failSub(r, s)).map(s => s.name);
          return '<tr><td>' + e.rank + '</td>' + nameCell +
            '<td><b style="' + (failed ? RED : '') + '">' + coreVal(r) + '</b></td>' +
            '<td>' + (badNames.length ? '<span style="' + RED + '">' + badNames.join('、') + '</span>' : '<span class="muted">无</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<p class="muted">本次考试暂无成绩记录。</p>') + '</div>';
  }

  function recomputeRanks(examId) {
    const rows = examRows(examId);
    rows.forEach(recalcRow);
    rows.slice().sort((a, b) => coreVal(b) - coreVal(a)).forEach((r, i) => { r.classRank = i + 1; });
    Store.save();
  }

  /* ---------- 批量导入成绩（按姓名匹配学号，A卷 + B卷 + 总分） ---------- */
  function teacherSubject() {
    if (Store.roleKey() !== 'subject') return null;
    const sub = String(Store.settings.subject || '').trim();
    return CORE_SUBJECTS.find(x => sub && sub.indexOf(x.name) >= 0) || null;
  }

  /* ---------- 试卷小题结构（逐题得分） ---------- */
  /* 语文按试卷大题 / 小题命名：A卷 7 小题合计 100 分，B卷 14 小题合计 50 分 */
  const CHINESE_QUESTIONS = [
    ['A', 'A卷第一二题', 20, '积累与运用'],
    ['A', 'A卷第三题（1）', 8, '文言文阅读'],
    ['A', 'A卷第三题（2）', 8, '文言文阅读'],
    ['A', 'A卷第四（1）题', 8, '现代文阅读'],
    ['A', 'A卷第四（2）题', 8, '现代文阅读'],
    ['A', 'A卷第四（3）题', 8, '现代文阅读'],
    ['A', 'A卷第五题', 40, '作文'],
    ['B', 'B卷第一题（1）', 4, '诗歌鉴赏'],
    ['B', 'B卷第一题（2）', 4, '诗歌鉴赏'],
    ['B', 'B卷第二题B3', 4, '课外文言文'],
    ['B', 'B卷第二题（1）', 4, '课外文言文'],
    ['B', 'B卷第二题（2）', 4, '课外文言文'],
    ['B', 'B卷第三题（一）B6', 4, '现代文阅读'],
    ['B', 'B卷第三题（一）（1）', 4, '现代文阅读'],
    ['B', 'B卷第三题（二）（1）', 3, '现代文阅读'],
    ['B', 'B卷第三题（二）（2）', 3, '现代文阅读'],
    ['B', 'B卷第三题（二）（3）', 3, '现代文阅读'],
    ['B', 'B卷第三题（二）（4）', 3, '现代文阅读'],
    ['B', 'B卷第四题（1）', 3, '名著阅读'],
    ['B', 'B卷第四题（2）', 3, '名著阅读'],
    ['B', 'B卷第四题（3）', 4, '名著阅读']
  ];
  function defaultQuestions(subjectKey) {
    if (subjectKey === 'chinese') {
      const counters = { A: 0, B: 0 };
      return CHINESE_QUESTIONS.map(d => {
        counters[d[0]] += 1;
        return { id: d[0] + counters[d[0]], no: counters[d[0]], label: d[1], section: d[0], full: d[2], kp: d[3] };
      });
    }
    const list = [];
    for (let i = 1; i <= 10; i++) list.push({ id: 'A' + i, no: i, label: 'A卷第' + i + '题', section: 'A', full: 10, kp: 'A卷' });
    for (let i = 1; i <= 5; i++) list.push({ id: 'B' + i, no: i, label: 'B卷第' + i + '题', section: 'B', full: 10, kp: 'B卷' });
    return list;
  }
  /* 旧的默认 15 题结构（每题 10 分），语文自动升级为新的大题小题结构 */
  function isLegacyQuestions(list) {
    if (!Array.isArray(list) || list.length !== 15) return false;
    return list.filter(q => q.section === 'A').length === 10 &&
      list.filter(q => q.section === 'B').length === 5 &&
      list.every(q => num(q.full) === 10 && /^[AB]卷第\d+题$/.test(q.label));
  }
  function qsetOf(exam, key) {
    if (!exam || !exam.questionSets) return null;
    const list = exam.questionSets[key];
    return Array.isArray(list) && list.length ? list : null;
  }
  function ensureQset(exam, key) {
    if (!exam.questionSets) exam.questionSets = {};
    const cur = exam.questionSets[key];
    if (!Array.isArray(cur) || !cur.length) {
      exam.questionSets[key] = defaultQuestions(key);
      Store.save();
    } else if (key === 'chinese' && isLegacyQuestions(cur) &&
      !examRows(exam.id).some(r => r.items && Object.keys(r.items).length)) {
      exam.questionSets[key] = defaultQuestions(key);
      Store.save();
    }
    return exam.questionSets[key];
  }
  function qAliases(q, own) {
    const n = q.no, s = q.section;
    const base = [q.label, s + n, s + '卷' + n, s + '卷' + n + '题', s + '卷第' + n + '题', s + '-' + n];
    return base.concat(base.map(x => (own ? own.name : '') + x));
  }
  function qShort(q) { return q.section + (q.no || ''); }

  /* 「试卷小题」设置面板 */
  function questionSetupForm(subject) {
    if (!Store.canEdit('scores')) { UI.toast('当前角色不可设置试卷小题', 'warn'); return; }
    const exam = currentExam();
    if (!exam) { UI.toast('请先创建考试', 'warn'); return; }
    const own = teacherSubject();
    const subs = own ? [own] : SUBJECTS;
    let curSub = subject || own || subs[0];
    let list = (qsetOf(exam, curSub.key) || defaultQuestions(curSub.key)).map(q => Object.assign({}, q));

    UI.open({
      title: '试卷小题设置',
      subtitle: exam.name + ' · 逐题得分结构（A卷 ' + PAPER_A + ' 分 + B卷 ' + PAPER_B + ' 分）',
      size: 'wide',
      body: '<div class="notice">' + App.icon('clipboard', 18) +
        '<div>按试卷实际结构设置每道小题的满分与知识点，成绩导入模板和学情分析都按此生成。A卷小题满分合计需为 ' + PAPER_A + ' 分，B卷合计需为 ' + PAPER_B + ' 分。</div></div>' +
        (own ? '' : '<div class="field" style="margin-bottom:12px"><label>学科</label><select class="select" id="qsSubject">' +
          subs.map(x => '<option value="' + x.key + '"' + (x.key === curSub.key ? ' selected' : '') + '>' + x.name + '</option>').join('') + '</select></div>') +
        '<div id="qsTable"></div><div class="form-error" id="qsErr" style="margin-top:10px"></div>',
      footer: '<button class="btn" data-close>取消</button>' +
        '<button class="btn" id="qsReset">恢复默认</button>' +
        '<button class="btn btn-primary" id="qsSave">保存设置</button>',
      onMount(el, close) {
        const errEl = el.querySelector('#qsErr');
        function sumOf(section) { return U.sum(list.filter(q => q.section === section), q => num(q.full)); }
        function updateSums() {
          const a = el.querySelector('#qsSumA'), b = el.querySelector('#qsSumB');
          if (a) a.textContent = Math.round(sumOf('A') * 10) / 10;
          if (b) b.textContent = Math.round(sumOf('B') * 10) / 10;
        }
        function renderTable() {
          el.querySelector('#qsTable').innerHTML =
            '<div class="table-wrap"><table class="table"><thead><tr><th style="width:96px">板块</th><th>题号显示</th><th style="width:96px">满分</th><th>知识点</th><th style="width:56px">操作</th></tr></thead><tbody>' +
            list.map((q, i) => '<tr data-row="' + i + '">' +
              '<td><select class="select" data-f="section"><option value="A"' + (q.section === 'A' ? ' selected' : '') + '>A卷</option><option value="B"' + (q.section === 'B' ? ' selected' : '') + '>B卷</option></select></td>' +
              '<td><input class="input" data-f="label" value="' + U.esc(q.label) + '"></td>' +
              '<td><input class="input" type="number" min="0" step="1" data-f="full" value="' + num(q.full) + '"></td>' +
              '<td><input class="input" data-f="kp" value="' + U.esc(q.kp || '') + '" placeholder="如 现代文阅读"></td>' +
              '<td><button class="link-btn" data-del="' + i + '">删除</button></td></tr>').join('') +
            '</tbody></table></div>' +
            '<div style="display:flex;gap:10px;align-items:center;margin-top:10px">' +
            '<button class="btn" id="qsAddA">添加A卷小题</button><button class="btn" id="qsAddB">添加B卷小题</button>' +
            '<span class="muted" style="margin-left:auto">A卷合计 <b id="qsSumA">0</b>/' + PAPER_A + '　B卷合计 <b id="qsSumB">0</b>/' + PAPER_B + '</span></div>';
          el.querySelectorAll('[data-row]').forEach(tr => {
            const i = Number(tr.getAttribute('data-row'));
            const f = tr.querySelector('[data-f="full"]');
            tr.querySelector('[data-f="section"]').onchange = e => { list[i].section = e.target.value; updateSums(); };
            tr.querySelector('[data-f="label"]').oninput = e => { list[i].label = e.target.value; };
            tr.querySelector('[data-f="kp"]').oninput = e => { list[i].kp = e.target.value; };
            f.oninput = () => { list[i].full = Number(f.value) || 0; updateSums(); };
            tr.querySelector('[data-del]').onclick = () => { list.splice(i, 1); renderTable(); };
          });
          el.querySelector('#qsAddA').onclick = () => {
            list.push({ id: '', no: 0, label: 'A卷第' + (list.filter(q => q.section === 'A').length + 1) + '题', section: 'A', full: 10, kp: '' });
            renderTable();
          };
          el.querySelector('#qsAddB').onclick = () => {
            list.push({ id: '', no: 0, label: 'B卷第' + (list.filter(q => q.section === 'B').length + 1) + '题', section: 'B', full: 10, kp: '' });
            renderTable();
          };
          updateSums();
        }
        function collect() {
          el.querySelectorAll('[data-row]').forEach(tr => {
            const i = Number(tr.getAttribute('data-row'));
            list[i].section = tr.querySelector('[data-f="section"]').value === 'B' ? 'B' : 'A';
            list[i].label = String(tr.querySelector('[data-f="label"]').value || '').trim();
            list[i].full = Number(tr.querySelector('[data-f="full"]').value) || 0;
            list[i].kp = String(tr.querySelector('[data-f="kp"]').value || '').trim();
          });
        }
        function tidy() {
          const out = [];
          ['A', 'B'].forEach(sec => {
            list.filter(q => q.section === sec).forEach((q, i) => {
              q.no = i + 1;
              q.id = sec + (i + 1);
              if (!q.label) q.label = sec + '卷第' + (i + 1) + '题';
              out.push(q);
            });
          });
          return out;
        }
        const sel = el.querySelector('#qsSubject');
        if (sel) sel.onchange = () => {
          curSub = subs.find(x => x.key === sel.value) || subs[0];
          list = (qsetOf(exam, curSub.key) || defaultQuestions(curSub.key)).map(q => Object.assign({}, q));
          renderTable();
        };
        el.querySelector('#qsReset').onclick = () => { list = defaultQuestions(curSub.key); renderTable(); };
        el.querySelector('#qsSave').onclick = () => {
          collect();
          const next = tidy();
          const sumA = U.sum(next.filter(q => q.section === 'A'), q => num(q.full));
          const sumB = U.sum(next.filter(q => q.section === 'B'), q => num(q.full));
          let err = '';
          if (!next.length) err = '请至少保留一道小题';
          else if (next.some(q => num(q.full) <= 0)) err = '每题满分需大于 0';
          else if (Math.round(sumA * 100) / 100 !== PAPER_A) err = 'A卷小题满分合计需为 ' + PAPER_A + ' 分，当前 ' + (Math.round(sumA * 10) / 10) + ' 分';
          else if (Math.round(sumB * 100) / 100 !== PAPER_B) err = 'B卷小题满分合计需为 ' + PAPER_B + ' 分，当前 ' + (Math.round(sumB * 10) / 10) + ' 分';
          if (err) {
            errEl.textContent = err;
            errEl.classList.add('show');
            return;
          }
          const changed = JSON.stringify(qsetOf(exam, curSub.key) || []) !== JSON.stringify(next);
          exam.questionSets = exam.questionSets || {};
          exam.questionSets[curSub.key] = next;
          if (changed) examRows(exam.id).forEach(r => { if (r.items) delete r.items; });
          Store.save();
          Store.log('成绩分析', '设置试卷小题', curSub.name + ' · ' + exam.name,
            next.length + ' 道小题（A卷 ' + PAPER_A + ' 分 / B卷 ' + PAPER_B + ' 分）' + (changed ? '，已重置旧逐题明细' : ''));
          UI.toast('小题结构已保存，请重新下载逐题模板导入得分', 'success');
          close();
          App.render();
        };
        renderTable();
      }
    });
  }

  const SC_RANK_FIELD = { key: 'gradeRank', label: '年级排名', width: 10, aliases: ['年级排名', '年级名次', '校排名'] };

  function scTemplateFields() {
    const list = [{ key: 'name', label: '姓名*', width: 12, aliases: ['姓名', '学生姓名', '学生', '名字'] }];
    SUBJECTS.forEach(x => {
      list.push({ key: x.key + 'A', label: x.name + 'A卷', width: 9, aliases: [x.name + 'A卷', x.name + 'A', x.name + '-A卷'] });
      list.push({ key: x.key + 'B', label: x.name + 'B卷', width: 9, aliases: [x.name + 'B卷', x.name + 'B', x.name + '-B卷'] });
      list.push({ key: x.key, label: x.name + '总分', width: 9, aliases: [x.name + '总分', x.name + '合计', x.name] });
    });
    return list;
  }
  function scQTemplateFields(qs) {
    return [{ key: 'name', label: '姓名*', width: 12, aliases: ['姓名', '学生姓名', '学生', '名字'] }]
      .concat(qs.map(q => ({ key: 'q_' + q.id, label: q.label, width: 13 })))
      .concat([
        { key: 'qA', label: 'A卷小计', width: 10, aliases: ['A卷小计', 'A小计', 'A卷得分', 'A卷'] },
        { key: 'qB', label: 'B卷小计', width: 10, aliases: ['B卷小计', 'B小计', 'B卷得分', 'B卷'] }
      ])
      .concat([SC_RANK_FIELD]);
  }
  function scParseFields() { return scTemplateFields().concat([SC_RANK_FIELD]); }

  function scHeaderKey(s) {
    return String(s || '').replace(/[*＊]/g, '').replace(/[\s\u3000]/g, '')
      .replace(/（/g, '(').replace(/）/g, ')').replace(/[：:]/g, '');
  }
  function scCleanHeader(s) {
    return String(s || '').replace(/[*＊]/g, '').replace(/[（(].*?[）)]/g, '').replace(/\s/g, '').trim();
  }

  function scScoreValue(v) {
    const s = String(v === undefined || v === null ? '' : v).trim();
    if (!s) return NaN;
    if (/^(缺考|免考|无|—|-{1,2}|\/)$/.test(s)) return 0;
    const n = Number(s.replace(/[^\d.]/g, ''));
    return isNaN(n) ? NaN : n;
  }

  function scTemplateRows(subs) {
    const students = Store.students();
    const blanks = [];
    subs.forEach(() => { blanks.push('', '', ''); });
    const rows = students.map(st => [st.name].concat(blanks));
    if (!rows.length) rows.push(['示例学生'].concat(blanks));
    return rows;
  }

  function downloadScoreTemplate() {
    const st = Store.settings;
    const own = teacherSubject();
    const exam = currentExam();
    if (own) {
      const qs = exam ? ensureQset(exam, own.key) : defaultQuestions(own.key);
      const blanks = qs.map(() => '').concat(['', '']);
      let rows = Store.students().map(s => [s.name].concat(blanks));
      if (!rows.length) rows.push(['示例学生'].concat(blanks));
      const payload = {
        title: own.name + '成绩批量导入模板（逐题得分）',
        meta: [['学校', st.school], ['班级', st.className], ['学年学期', st.year + '学年 ' + st.term], ['导入科目', own.name + '（逐题）']],
        columns: scQTemplateFields(qs).map(f => ({ label: f.label, width: f.width })),
        rows: rows,
        summary: [
          '模板按本班花名册生成姓名，只需填写每道小题得分，A卷小计与B卷小计由系统自动汇总。',
          'A卷小题满分合计 ' + PAPER_A + ' 分，B卷合计 ' + PAPER_B + ' 分；学科总分 = A卷小计 + B卷小计 = 150 分。',
          '表头题号（如「A卷第三题（1）」）由系统识别，请勿修改题号列，否则该题得分无法导入。',
          '题号与满分可在成绩分析页「试卷小题」中调整；调整后请重新下载本模板。',
          '导入后系统按逐题得分自动生成学情分析，并支持导出 Excel / Word 与在线打印。',
          'A卷低于 60 分或学科总分低于 90 分将以红色标注；缺考可填「缺考」（按 0 分计算）。'
        ],
        sheetName: own.name + '成绩'
      };
      const blob = App.Docs.buildBlob('xlsx', payload);
      const name = App.Docs.safeName(st.className) + '_' + own.name + '单科逐题导入模板_' + U.today() + '.xlsx';
      U.downloadBlob(blob, name);
      Store.log('成绩分析', '下载成绩导入模板', name, own.name + '单科逐题模板（姓名+每道小题得分）');
      UI.toast('模板已下载：' + name, 'success');
      return;
    }
    const payload = {
      title: '考试成绩批量导入模板',
      meta: [['学校', st.school], ['班级', st.className], ['学年学期', st.year + '学年 ' + st.term], ['导入科目', '全部六科']],
      columns: scTemplateFields().map(f => ({ label: f.label, width: f.width })),
      rows: scTemplateRows(SUBJECTS),
      summary: [
        '模板只填「姓名 + 成绩」，不含学号；导入时系统按姓名自动匹配学生学号。',
        '每科 A 卷满分 100，B 卷满分 50，学科总分 = A + B = 150；六科合计满分 ' + FULL_TOTAL + ' 分。',
        '班级综合排名只计入语文、数学、英语三科（综合满分 ' + CORE_FULL + ' 分）。',
        '总分列由系统按 A + B 自动计算，可留空；A 卷低于 60 分或学科总分低于 90 分将以红色标注。',
        '缺考可填「缺考」（按 0 分计算）；整行不填的学生自动跳过。',
        '物理、化学、生物可留空，之后由学科教师补录。',
        '班级内如存在重名学生，请先手动录入成绩，避免姓名匹配错误。'
      ],
      sheetName: '成绩'
    };
    const blob = App.Docs.buildBlob('xlsx', payload);
    const name = App.Docs.safeName(st.className) + '_成绩批量导入模板_' + U.today() + '.xlsx';
    U.downloadBlob(blob, name);
    Store.log('成绩分析', '下载成绩导入模板', name, '六科模板（姓名+A/B卷）');
    UI.toast('模板已下载：' + name, 'success');
  }

  function scoreImportForm() {
    if (!Store.canEdit('scores')) { UI.toast('当前角色不可导入成绩', 'warn'); return; }
    const exam = currentExam();
    if (!exam) { UI.toast('请先创建考试，再导入成绩', 'warn'); examForm(); return; }
    const own = teacherSubject();
    let parsed = null;
    let fileName = '';
    let mode = 'overwrite';

    UI.open({
      title: (own ? own.name + '单科成绩导入' : '批量导入成绩') + ' · 导入工作台',
      subtitle: own
        ? '下载逐题模板 → 按姓名填写每道小题得分 → 上传核对 → 自动汇总 A卷/B卷小计'
        : '下载模板 → 按姓名填写 A/B 卷成绩 → 一键上传 → 核对后批量录入',
      size: 'wide',
      body: '<div class="notice">' + App.icon('chart', 18) +
        '<div>导入目标：<b>' + U.esc(exam.name) + '</b>（' + U.esc(exam.date) + '）。系统按姓名自动匹配学号，无需填写学号。' +
        (own
          ? '本次只更新「' + own.name + '」成绩，其他科目保持原值；总分与班级排名自动重算。'
          : '未填写的科目会保留原值，总分与班级排名自动重算。') + '</div></div>' +
        '<div class="grid g-2 mb-16" style="gap:12px">' +
        '<div class="card" style="margin:0"><div class="card-head"><h3>第一步 · 下载模板</h3></div>' +
        '<p class="muted" style="margin-top:0">' + (own
          ? '模板仅含「' + own.name + '」一科，已按本班花名册生成姓名；按小题填写每题得分，A卷（100）/B卷（50）小计由系统自动汇总，导入后可生成学情分析。'
          : '模板含六科 A/B 卷，已按本班花名册生成姓名；物理、化学、生物可后续单独补录。') + '</p>' +
        '<button class="btn btn-primary" id="scTpl">下载 Excel 模板</button></div>' +
        '<div class="card" style="margin:0"><div class="card-head"><h3>第二步 · 上传填写好的表格</h3></div>' +
        '<div class="field" style="margin-bottom:10px"><label>已有成绩处理方式</label>' +
        '<select class="select" id="scMode"><option value="overwrite">覆盖已有成绩</option><option value="skip">跳过已有成绩</option></select></div>' +
        '<div id="scDrop" style="border:1.5px dashed #B9CBDD;border-radius:10px;padding:18px 14px;text-align:center;cursor:pointer;background:#F7FAFD">' +
        '<div style="font-size:14px;color:#3D4F60">点击选择文件，或把表格拖到这里</div>' +
        '<div class="muted" style="font-size:13px;margin-top:4px">支持 .xlsx / .csv，5MB 以内；' + (own ? '姓名 + 每道小题得分' : '姓名 + 成绩') + '列</div>' +
        '<div id="scFileTip" class="muted" style="font-size:13px;margin-top:6px"></div></div>' +
        '<input type="file" id="scFile" accept=".xlsx,.csv" style="display:none"></div>' +
        '</div><div id="scResult"></div>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" data-import disabled>一键导入</button>',
      onMount(el, close) {
        const resultEl = el.querySelector('#scResult');
        const drop = el.querySelector('#scDrop');
        const input = el.querySelector('#scFile');
        const tip = el.querySelector('#scFileTip');
        const importBtn = el.querySelector('[data-import]');
        const modeSel = el.querySelector('#scMode');

        el.querySelector('#scTpl').onclick = downloadScoreTemplate;
        modeSel.onchange = () => { mode = modeSel.value; if (parsed) paint(); };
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

        function nameIndex() {
          const byName = {}, dup = {};
          Store.students().forEach(st => {
            const nm = String(st.name || '').trim();
            if (!nm) return;
            if (byName[nm]) dup[nm] = true; else byName[nm] = st;
          });
          return { byName: byName, dup: dup };
        }

        function normalizeQuestions(rawRows, ownSub, qs) {
          const nameAliases = ['姓名', '学生姓名', '学生', '名字'];
          let headerIdx = -1, map = {};
          for (let i = 0; i < Math.min(rawRows.length, 15); i++) {
            const m = {};
            (rawRows[i] || []).forEach((cell, idx) => {
              const h = scHeaderKey(cell);
              if (!h) return;
              if (m.name === undefined && nameAliases.indexOf(h) >= 0) { m.name = idx; return; }
              const q = qs.find(x => qAliases(x, ownSub).some(a => scHeaderKey(a) === h));
              if (q && m['q_' + q.id] === undefined) m['q_' + q.id] = idx;
            });
            const qCount = Object.keys(m).filter(k => k.indexOf('q_') === 0).length;
            if (m.name !== undefined && qCount >= 2) { headerIdx = i; map = m; break; }
          }
          if (headerIdx < 0) return null;
          const idx = nameIndex();
          const rows = [];
          for (let i = headerIdx + 1; i < rawRows.length; i++) {
            const cells = rawRows[i] || [];
            const get = key => {
              const c = map[key];
              return c === undefined ? '' : String(cells[c] === undefined ? '' : cells[c]).trim();
            };
            const name = get('name');
            if (!name) continue;
            if (/示例/.test(name)) continue;
            const stu = idx.byName[name];
            const data = { name: name };
            const errors = [];
            if (idx.dup[name]) errors.push('班级内存在重名学生，无法按姓名自动匹配学号');
            else if (!stu) errors.push('花名册中未找到该姓名');
            else data.no = stu.no;
            const items = {};
            let sumA = 0, sumB = 0, filled = 0;
            qs.forEach(q => {
              const raw = get('q_' + q.id);
              if (raw === '') return;
              const v = scScoreValue(raw);
              if (isNaN(v)) { errors.push(q.label + '不是有效数字'); return; }
              if (v < 0 || v > num(q.full)) { errors.push(q.label + '超出 0-' + num(q.full) + ' 分'); return; }
              items[q.id] = v;
              if (q.section === 'A') sumA += v; else sumB += v;
              filled++;
            });
            if (!filled && !errors.length) continue;
            data.items = items;
            data[ownSub.key + 'A'] = Math.round(sumA * 100) / 100;
            data[ownSub.key + 'B'] = Math.round(sumB * 100) / 100;
            data.qFilled = filled;
            data.qCount = qs.length;
            const gr = String(get('gradeRank')).replace(/[^\d]/g, '');
            if (gr) data.gradeRank = Number(gr);
            rows.push({ data: data, errors: errors, checked: true, touched: filled });
          }
          return { mode: 'q', headerFound: true, rows: rows, present: [ownSub], qs: qs };
        }

        function normalize(rawRows) {
          if (own) {
            const qres = normalizeQuestions(rawRows, own, ensureQset(exam, own.key));
            if (qres) return qres;
          }
          const fields = scParseFields();
          let headerIdx = -1, map = {};
          for (let i = 0; i < Math.min(rawRows.length, 15); i++) {
            const m = {};
            (rawRows[i] || []).forEach((cell, idx) => {
              const h = scCleanHeader(cell);
              if (!h) return;
              const f = fields.find(x => x.aliases.includes(h) || scCleanHeader(x.label) === h);
              if (f && m[f.key] === undefined) m[f.key] = idx;
            });
            const hasSubject = SUBJECTS.some(x => m[x.key + 'A'] !== undefined || m[x.key + 'B'] !== undefined || m[x.key] !== undefined);
            if (m.name !== undefined && hasSubject) { headerIdx = i; map = m; break; }
          }
          if (headerIdx < 0) return { mode: 'ab', headerFound: false, rows: [], present: [] };
          const present = SUBJECTS.filter(x => map[x.key + 'A'] !== undefined || map[x.key + 'B'] !== undefined || map[x.key] !== undefined);
          const idx = nameIndex();
          const rows = [];
          for (let i = headerIdx + 1; i < rawRows.length; i++) {
            const cells = rawRows[i] || [];
            const get = key => {
              const c = map[key];
              return c === undefined ? '' : String(cells[c] === undefined ? '' : cells[c]).trim();
            };
            const name = get('name');
            if (!name) continue;
            if (/示例/.test(name)) continue;
            const stu = idx.byName[name];
            const data = { name: name };
            const errors = [];
            if (idx.dup[name]) errors.push('班级内存在重名学生，无法按姓名自动匹配学号');
            else if (!stu) errors.push('花名册中未找到该姓名');
            else data.no = stu.no;
            let touched = 0;
            present.forEach(sub => {
              const rawA = get(sub.key + 'A');
              const rawB = get(sub.key + 'B');
              const rawT = get(sub.key);
              if (rawA === '' && rawB === '' && rawT === '') return;
              if (rawA === '' && rawB === '') { errors.push(sub.name + '缺少A卷/B卷成绩'); return; }
              const a = rawA === '' ? 0 : scScoreValue(rawA);
              const b = rawB === '' ? 0 : scScoreValue(rawB);
              if (isNaN(a)) errors.push(sub.name + 'A卷不是有效数字');
              else if (a < 0 || a > PAPER_A) errors.push(sub.name + 'A卷超出 0-' + PAPER_A);
              if (isNaN(b)) errors.push(sub.name + 'B卷不是有效数字');
              else if (b < 0 || b > PAPER_B) errors.push(sub.name + 'B卷超出 0-' + PAPER_B);
              if (!isNaN(a) && a >= 0 && a <= PAPER_A && !isNaN(b) && b >= 0 && b <= PAPER_B) {
                data[sub.key + 'A'] = a;
                data[sub.key + 'B'] = b;
                touched++;
              }
            });
            if (!touched && !errors.length) continue;
            const gr = String(get('gradeRank')).replace(/[^\d]/g, '');
            if (gr) data.gradeRank = Number(gr);
            rows.push({ data: data, errors: errors, checked: true, touched: touched });
          }
          return { mode: 'ab', headerFound: true, rows: rows, present: present };
        }

        async function handleFile(file) {
          fileName = file.name;
          tip.innerHTML = '正在识别「' + U.esc(file.name) + '」…';
          resultEl.innerHTML = '';
          importBtn.disabled = true;
          try {
            const res = normalize(await App.Importer.readFile(file));
            if (!res.headerFound) {
              tip.innerHTML = '<span style="color:#B54708">未找到表头，请确认表格包含「姓名」与' + (own ? '小题得分列（如「A卷第1题」）' : '「A卷 / B卷」成绩列') + '，或重新下载模板</span>';
              return;
            }
            parsed = res;
            tip.innerHTML = '已识别：<b>' + U.esc(file.name) + '</b>（' + res.rows.length + ' 行 · ' +
              (res.mode === 'q' ? '逐题得分 ' + res.qs.length + ' 题' : res.present.map(x => x.name).join('/')) +
              '）· <button class="link-btn" id="scAgain">重新选择</button>';
            const again = tip.querySelector('#scAgain');
            if (again) again.onclick = e => { e.stopPropagation(); input.click(); };
            paint();
          } catch (err) {
            parsed = null;
            tip.innerHTML = '<span style="color:#B54708">' + U.esc(err.message || '文件解析失败') + '</span>';
          }
        }

        function merged(r) {
          const exist = examRows(exam.id).find(x => x.no === r.data.no);
          const out = {};
          let total = 0, touched = 0;
          SUBJECTS.forEach(s => {
            let a, b;
            if (r.data[s.key + 'A'] !== undefined) { a = r.data[s.key + 'A']; b = r.data[s.key + 'B']; }
            else if (exist) { a = exist[s.key + 'A']; b = exist[s.key + 'B']; }
            out[s.key + 'A'] = a; out[s.key + 'B'] = b;
            if (a !== undefined || b !== undefined) { total += num(a) + num(b); touched++; }
            else if (exist) { total += num(exist[s.key]); }
          });
          return { rec: out, total: total, touched: touched };
        }

        function existSet() {
          const set = {};
          examRows(exam.id).forEach(r => { set[r.no] = true; });
          return set;
        }

        function paint() {
          if (!parsed) { resultEl.innerHTML = ''; importBtn.disabled = true; return; }
          if (parsed.mode === 'q') { paintQ(); return; }
          const exists = existSet();
          const valid = parsed.rows.filter(r => !r.errors.length);
          const invalid = parsed.rows.length - valid.length;
          const preview = parsed.rows.slice(0, 100);
          const cols = parsed.present;
          const colCount = 4 + cols.length * 3 + 1;
          resultEl.innerHTML =
            '<div class="card" style="margin-bottom:0"><div class="card-head"><h3>第三步 · 核对并导入</h3>' +
            '<span class="sub">识别 ' + parsed.rows.length + ' 行 · 可用 ' + valid.length + ' · 错误 ' + invalid + ' · 科目 ' + cols.map(x => x.name).join('、') + '</span></div>' +
            '<div class="table-wrap"><table class="table"><thead><tr>' +
            '<th style="width:44px"><input type="checkbox" id="scAll" class="checkbox"></th>' +
            '<th style="width:76px">状态</th><th>姓名</th><th>匹配学号</th>' +
            cols.map(x => '<th>' + x.name + 'A卷</th><th>' + x.name + 'B卷</th><th>' + x.name + '总分</th>').join('') +
            '<th>六科合计</th>' +
            '</tr></thead><tbody>' +
            (preview.length ? preview.map((r, i) => {
              const bad = r.errors.length;
              const dup = !bad && r.data.no && exists[r.data.no];
              const skipped = dup && mode === 'skip';
              const m = merged(r);
              const nameRed = bad ? ' style="' + RED + '"' : '';
              return '<tr>' +
                '<td><input type="checkbox" class="checkbox" data-sc-check="' + i + '"' +
                (r.checked && !bad && !skipped ? ' checked' : '') + (bad || skipped ? ' disabled' : '') + '></td>' +
                '<td><span class="badge ' + (bad ? 'rose' : (skipped ? 'amber' : 'teal')) + '">' +
                (bad ? '错误' : (skipped ? '跳过' : (dup ? '更新' : '新增'))) + '</span></td>' +
                '<td' + nameRed + '>' + U.esc(r.data.name) + '</td><td>' + (r.data.no ? U.esc(r.data.no) : '<span class="muted">未匹配</span>') + '</td>' +
                cols.map(x => {
                  const a = r.data[x.key + 'A'], b = r.data[x.key + 'B'];
                  const t = (a === undefined && b === undefined) ? undefined : num(a) + num(b);
                  const aRed = a !== undefined && a < PASS_A;
                  const tRed = t !== undefined && t < PASS_SUB;
                  return '<td style="' + (aRed ? RED : '') + '">' + (a === undefined ? '<span class="muted">—</span>' : a) + '</td>' +
                    '<td>' + (b === undefined ? '<span class="muted">—</span>' : b) + '</td>' +
                    '<td><b style="' + (tRed ? RED : '') + '">' + (t === undefined ? '<span class="muted">—</span>' : t) + '</b></td>';
                }).join('') +
                '<td><b>' + m.total + '</b></td>' +
                '</tr>' +
                (bad ? '<tr><td></td><td colspan="' + (colCount - 1) + '"><span style="color:#B54708;font-size:13px">' + U.esc(r.errors.join('；')) + '</span></td></tr>' : '');
            }).join('') : '<tr><td colspan="' + colCount + '" class="muted" style="text-align:center">表格中没有可识别的成绩行</td></tr>') +
            '</tbody></table></div>' +
            (parsed.rows.length > preview.length ? '<p class="muted" style="margin:8px 0 0">仅预览前 100 行，其余 ' + (parsed.rows.length - preview.length) + ' 行将一并处理。</p>' : '') +
            '</div>';

          const all = resultEl.querySelector('#scAll');
          const boxes = Array.from(resultEl.querySelectorAll('[data-sc-check]'));
          function sync() {
            const usable = boxes.filter(b => !b.disabled);
            if (all) {
              all.checked = usable.length > 0 && usable.every(b => b.checked);
              all.indeterminate = usable.some(b => b.checked) && !all.checked;
            }
            const n = boxes.filter(b => b.checked && !b.disabled).length;
            importBtn.disabled = n === 0;
            importBtn.textContent = n ? '一键导入（' + n + ' 条）' : '一键导入';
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

        function paintQ() {
          const qs = parsed.qs;
          const exists = existSet();
          const valid = parsed.rows.filter(r => !r.errors.length);
          const invalid = parsed.rows.length - valid.length;
          const preview = parsed.rows.slice(0, 100);
          const colCount = 4 + qs.length + 4;
          const redCell = (q, v) => (v !== undefined && num(v) < num(q.full) * 0.6) ? RED : '';
          resultEl.innerHTML =
            '<div class="card" style="margin-bottom:0"><div class="card-head"><h3>第三步 · 核对并导入逐题得分</h3>' +
            '<span class="sub">识别 ' + parsed.rows.length + ' 行 · 可用 ' + valid.length + ' · 错误 ' + invalid + ' · ' + parsed.present[0].name + ' ' + qs.length + ' 道小题</span></div>' +
            '<div class="table-wrap"><table class="table"><thead><tr>' +
            '<th style="width:44px"><input type="checkbox" id="scAll" class="checkbox"></th>' +
            '<th style="width:70px">状态</th><th>姓名</th><th>匹配学号</th>' +
            qs.map(q => '<th title="' + U.esc(q.label + ' · 满分 ' + num(q.full) + ' 分') + '">' + U.esc(qShort(q)) + '</th>').join('') +
            '<th>A卷小计</th><th>B卷小计</th><th>' + U.esc(parsed.present[0].name) + '总分</th><th>填报</th>' +
            '</tr></thead><tbody>' +
            (preview.length ? preview.map((r, i) => {
              const bad = r.errors.length;
              const dup = !bad && r.data.no && exists[r.data.no];
              const skipped = dup && mode === 'skip';
              const sub = parsed.present[0];
              const a = r.data[sub.key + 'A'], b = r.data[sub.key + 'B'];
              const t = num(a) + num(b);
              const nameRed = bad ? ' style="' + RED + '"' : '';
              return '<tr>' +
                '<td><input type="checkbox" class="checkbox" data-sc-check="' + i + '"' +
                (r.checked && !bad && !skipped ? ' checked' : '') + (bad || skipped ? ' disabled' : '') + '></td>' +
                '<td><span class="badge ' + (bad ? 'rose' : (skipped ? 'amber' : 'teal')) + '">' +
                (bad ? '错误' : (skipped ? '跳过' : (dup ? '更新' : '新增'))) + '</span></td>' +
                '<td' + nameRed + '>' + U.esc(r.data.name) + '</td><td>' + (r.data.no ? U.esc(r.data.no) : '<span class="muted">未匹配</span>') + '</td>' +
                qs.map(q => {
                  const v = r.data.items[q.id];
                  return '<td style="' + redCell(q, v) + '">' + (v === undefined ? '<span class="muted">—</span>' : v) + '</td>';
                }).join('') +
                '<td style="' + (a < PASS_A ? RED : '') + '"><b>' + a + '</b></td>' +
                '<td><b>' + b + '</b></td>' +
                '<td><b style="' + (t < PASS_SUB ? RED : '') + '">' + t + '</b></td>' +
                '<td>' + r.data.qFilled + '/' + r.data.qCount + '</td></tr>' +
                (bad ? '<tr><td></td><td colspan="' + (colCount - 1) + '"><span style="color:#B54708;font-size:13px">' + U.esc(r.errors.join('；')) + '</span></td></tr>' : '');
            }).join('') : '<tr><td colspan="' + colCount + '" class="muted" style="text-align:center">表格中没有可识别的逐题成绩行</td></tr>') +
            '</tbody></table></div>' +
            (parsed.rows.length > preview.length ? '<p class="muted" style="margin:8px 0 0">仅预览前 100 行，其余 ' + (parsed.rows.length - preview.length) + ' 行将一并处理。</p>' : '') +
            '</div>';

          const all = resultEl.querySelector('#scAll');
          const boxes = Array.from(resultEl.querySelectorAll('[data-sc-check]'));
          function sync() {
            const usable = boxes.filter(b => !b.disabled);
            if (all) {
              all.checked = usable.length > 0 && usable.every(b => b.checked);
              all.indeterminate = usable.some(b => b.checked) && !all.checked;
            }
            const n = boxes.filter(b => b.checked && !b.disabled).length;
            importBtn.disabled = n === 0;
            importBtn.textContent = n ? '一键导入（' + n + ' 条）' : '一键导入';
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
          const checkedIdx = new Set(Array.from(resultEl.querySelectorAll('[data-sc-check]'))
            .filter(b => b.checked && !b.disabled)
            .map(b => Number(b.getAttribute('data-sc-check'))));
          const chosen = parsed.rows.filter((r, i) => !r.errors.length && (i >= 100 || checkedIdx.has(i)));
          if (!chosen.length) { UI.toast('请至少勾选一条可导入的记录', 'warn'); return; }
          if (parsed.mode === 'q') {
            const sub = parsed.present[0];
            const byNo = {};
            examRows(exam.id).forEach(r => { byNo[r.no] = r; });
            let added = 0, updated = 0, skipped = 0;
            chosen.forEach(r => {
              const d = r.data;
              if (!d.no) return;
              const exist = byNo[d.no];
              if (exist) {
                if (mode === 'skip') { skipped++; return; }
                exist.items = Object.assign({}, d.items);
                exist[sub.key + 'A'] = d[sub.key + 'A'];
                exist[sub.key + 'B'] = d[sub.key + 'B'];
                if (d.name) exist.name = d.name;
                if (d.gradeRank) exist.gradeRank = d.gradeRank;
                recalcRow(exist);
                updated++;
              } else {
                const rec = { id: U.uid('sc'), examId: exam.id, no: d.no, name: d.name, items: Object.assign({}, d.items) };
                rec[sub.key + 'A'] = d[sub.key + 'A'];
                rec[sub.key + 'B'] = d[sub.key + 'B'];
                if (d.gradeRank) rec.gradeRank = d.gradeRank;
                recalcRow(rec);
                Store.insert('scores', rec);
                byNo[d.no] = rec;
                added++;
              }
            });
            recomputeRanks(exam.id);
            Store.log('成绩分析', '逐题得分导入', chosen.length + ' 条记录',
              '文件：' + fileName + '；科目：' + sub.name + '；新增 ' + added + ' 条，覆盖 ' + updated + ' 条，跳过 ' + skipped + ' 条，错误 ' + parsed.rows.filter(r => r.errors.length).length + ' 条');
            UI.toast('导入完成：新增 ' + added + ' 条，覆盖 ' + updated + ' 条' + (skipped ? '，跳过 ' + skipped + ' 条' : '') + '，可查看学情分析', 'success');
            close();
            App.render();
            return;
          }
          const byNo = {};
          examRows(exam.id).forEach(r => { byNo[r.no] = r; });
          let added = 0, updated = 0, skipped = 0;
          chosen.forEach(r => {
            const d = r.data;
            if (!d.no) return;
            const exist = byNo[d.no];
            if (exist) {
              if (mode === 'skip') { skipped++; return; }
              SUBJECTS.forEach(sub => {
                if (d[sub.key + 'A'] !== undefined) exist[sub.key + 'A'] = d[sub.key + 'A'];
                if (d[sub.key + 'B'] !== undefined) exist[sub.key + 'B'] = d[sub.key + 'B'];
              });
              if (d.name) exist.name = d.name;
              if (d.gradeRank) exist.gradeRank = d.gradeRank;
              recalcRow(exist);
              updated++;
            } else {
              const rec = { id: U.uid('sc'), examId: exam.id, no: d.no, name: d.name };
              SUBJECTS.forEach(sub => {
                if (d[sub.key + 'A'] !== undefined) rec[sub.key + 'A'] = d[sub.key + 'A'];
                if (d[sub.key + 'B'] !== undefined) rec[sub.key + 'B'] = d[sub.key + 'B'];
              });
              if (d.gradeRank) rec.gradeRank = d.gradeRank;
              recalcRow(rec);
              Store.insert('scores', rec);
              byNo[d.no] = rec;
              added++;
            }
          });
          recomputeRanks(exam.id);
          const invalid = parsed.rows.filter(r => r.errors.length).length;
          Store.log('成绩分析', '批量导入成绩', chosen.length + ' 条记录',
            '文件：' + fileName + '；科目：' + parsed.present.map(x => x.name).join('、') +
            '；按姓名匹配学号；新增 ' + added + ' 条，覆盖 ' + updated + ' 条，跳过 ' + skipped + ' 条，错误 ' + invalid + ' 条');
          UI.toast('导入完成：新增 ' + added + ' 条，覆盖 ' + updated + ' 条' + (skipped ? '，跳过 ' + skipped + ' 条' : '') + '，总分与排名已更新', 'success');
          close();
          App.render();
        };
      }
    });
  }

  /* ---------- 学情分析：试卷/答题卡上传 + 逐题自动分析 ---------- */
  const FILE_KINDS = { paper: '试卷', answer: '答题卡', key: '参考答案', other: '其他材料' };

  function readFileBase64(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const str = String(fr.result || '');
        resolve(str.slice(str.indexOf(',') + 1));
      };
      fr.onerror = () => reject(new Error('文件读取失败'));
      fr.readAsDataURL(file);
    });
  }

  function analysisData(exam, sub) {
    const qs = qsetOf(exam, sub.key);
    if (!qs) return null;
    const rows = examRows(exam.id).filter(r => r.items && qs.some(q => typeof r.items[q.id] === 'number'));
    if (!rows.length) return { qs: qs, rows: [], stats: [], kps: [], suggestions: [], empty: true };
    const ranked = rows.map(r => ({ r: r, t: num(subTotalOf(r, sub)) })).sort((a, b) => a.t - b.t);
    const cut = Math.max(1, Math.round(ranked.length * 0.27));
    const lowSet = {}, highSet = {};
    ranked.slice(0, cut).forEach(x => { lowSet[x.r.id] = true; });
    ranked.slice(-cut).forEach(x => { highSet[x.r.id] = true; });
    const stats = qs.map(q => {
      let sum = 0, n = 0;
      const top = [], low = [];
      rows.forEach(r => {
        const v = r.items[q.id];
        if (typeof v !== 'number') return;
        sum += v; n++;
        if (highSet[r.id]) top.push(v);
        if (lowSet[r.id]) low.push(v);
      });
      const full = num(q.full) || 1;
      const mean = n ? Math.round(sum / n * 10) / 10 : 0;
      const rate = Math.round(mean / full * 1000) / 10;
      const avg = arr => arr.length ? U.sum(arr) / arr.length : 0;
      const d = (top.length && low.length) ? Math.round((avg(top) - avg(low)) / full * 100) / 100 : null;
      return { q: q, full: full, n: n, mean: mean, rate: rate, diff: rate >= 80 ? '易' : (rate >= 60 ? '中' : '难'), d: d };
    });
    const kpMap = {};
    stats.forEach(s => {
      const kp = s.q.kp || (s.q.section === 'A' ? 'A卷综合' : 'B卷综合');
      const it = kpMap[kp] || (kpMap[kp] = { kp: kp, full: 0, got: 0, n: 0 });
      it.full += s.full;
      it.got += s.mean;
      it.n++;
    });
    const kps = Object.keys(kpMap).map(k => {
      const it = kpMap[k];
      return { kp: it.kp, n: it.n, full: Math.round(it.full * 10) / 10, rate: it.full ? Math.round(it.got / it.full * 1000) / 10 : 0 };
    }).sort((a, b) => a.rate - b.rate);
    const all = rows.map(r => num(subTotalOf(r, sub)));
    const avgScore = all.length ? Math.round(U.sum(all) / all.length * 10) / 10 : 0;
    const passN = all.filter(v => v >= PASS_SUB).length;
    const suggestions = [];
    stats.slice().sort((a, b) => a.rate - b.rate).slice(0, 3).forEach(s => {
      suggestions.push('「' + s.q.label + '」得分率 ' + s.rate + '%（难度：' + s.diff + '），建议课堂重点讲评并补充同类变式训练。');
    });
    if (kps.length) suggestions.push('薄弱知识点「' + kps[0].kp + '」整体得分率 ' + kps[0].rate + '%，建议安排专项复习。');
    if (rows.length && passN / rows.length < 0.8) {
      suggestions.push('本科目及格率 ' + Math.round(passN / rows.length * 100) + '%，低于 80%，建议对临界生开展分层辅导。');
    }
    const strong = stats.filter(s => s.d !== null && s.d >= 0.4).map(s => s.q.label);
    const weak = stats.filter(s => s.d !== null && s.d < 0.2).map(s => s.q.label);
    if (strong.length) suggestions.push('区分度较好的题目：' + strong.join('、') + '，可用于分层练习与培优。');
    if (weak.length) suggestions.push('区分度偏低的题目：' + weak.join('、') + '，建议检查命题梯度或调整讲评方式。');
    return { qs: qs, rows: rows, stats: stats, kps: kps, avgScore: avgScore, passN: passN, suggestions: suggestions, empty: false };
  }

  function analysisPayload(exam, sub, data) {
    const st = Store.settings;
    const rows = data.stats.slice().sort((a, b) => a.rate - b.rate).map(s => [
      s.q.label, s.q.section === 'A' ? 'A卷' : 'B卷', s.full, s.n, s.mean, s.rate + '%', s.diff,
      s.d === null ? '—' : s.d.toFixed(2), s.q.kp || '—',
      s.rate < 60 ? '重点讲评，补充基础训练' : (s.rate < 80 ? '巩固易错点，适量变式训练' : '保持训练节奏，适度拓展提升')
    ]);
    return {
      title: sub.name + '学情分析报告',
      subtitle: st.school + ' · ' + st.className + ' · ' + exam.name,
      meta: [
        ['考试日期', exam.date], ['科目', sub.name], ['参考人数', data.rows.length + ' 人'],
        ['班级均分', data.avgScore + ' 分'], ['及格率', U.pct(data.passN, data.rows.length) + '%'],
        ['上传材料', (exam.files || []).length + ' 份']
      ],
      columns: [
        { label: '题号', width: 10 }, { label: '板块', width: 6 }, { label: '满分', width: 6 },
        { label: '作答人数', width: 7 }, { label: '均分', width: 7 }, { label: '得分率', width: 8 },
        { label: '难度', width: 6 }, { label: '区分度', width: 7 }, { label: '知识点', width: 12 }, { label: '讲评建议', width: 20 }
      ],
      rows: rows,
      summary: [
        '本科目参考 ' + data.rows.length + ' 人，均分 ' + data.avgScore + ' 分，及格率 ' + U.pct(data.passN, data.rows.length) + '%。',
        '薄弱知识点：' + (data.kps.length ? data.kps.slice(0, 3).map(k => k.kp + '（' + k.rate + '%）').join('、') : '—') + '。'
      ].concat(data.suggestions.map(x => '建议：' + x)),
      sheetName: sub.name + '学情分析'
    };
  }

  function analysisForm() {
    const exam = currentExam();
    if (!exam) { UI.toast('请先创建考试', 'warn'); return; }
    const can = Store.canEdit('scores');
    const own = teacherSubject();
    const subs = own ? [own] : SUBJECTS;
    let cur = own || subs[0];

    UI.open({
      title: '学情分析 · 试卷与答题卡',
      subtitle: exam.name + ' · 上传试卷/答题卡后结合逐题得分自动生成报告',
      size: 'wide',
      body: '<div id="asWrap"></div>',
      footer: '<button class="btn" data-close>关闭</button>' +
        '<button class="btn" id="asXlsx">导出 Excel</button>' +
        '<button class="btn" id="asDocx">导出 Word</button>' +
        '<button class="btn btn-primary" id="asPrint">在线打印</button>',
      onMount(el, close) {
        const wrap = el.querySelector('#asWrap');

        function payloadNow() {
          const d = analysisData(exam, cur);
          if (!d || d.empty) { UI.toast('暂无逐题得分数据，请先导入每道小题得分', 'warn'); return null; }
          return analysisPayload(exam, cur, d);
        }
        el.querySelector('#asXlsx').onclick = () => {
          const p = payloadNow();
          if (p) App.Docs.exportAndSave({ module: '成绩分析', object: exam.name + '·' + cur.name + '学情分析', kind: 'xlsx', payload: p });
        };
        el.querySelector('#asDocx').onclick = () => {
          const p = payloadNow();
          if (p) App.Docs.exportAndSave({ module: '成绩分析', object: exam.name + '·' + cur.name + '学情分析', kind: 'docx', payload: p });
        };
        el.querySelector('#asPrint').onclick = () => {
          const p = payloadNow();
          if (!p) return;
          App.Docs.print({ name: exam.name + '-' + cur.name + '学情分析', object: cur.name + '学情分析', payload: p });
        };

        function renderAll() {
          const data = analysisData(exam, cur);
          wrap.innerHTML = layout();
          bindHead();
          renderFiles();
          renderReport(data);
        }

        function layout() {
          return '<div class="notice">' + App.icon('chart', 18) +
            '<div>上传「' + U.esc(exam.name) + '」的试卷与答题卡后，系统会结合已导入的逐题得分自动生成学情分析，可导出 Excel / Word 或直接打印。</div></div>' +
            (own ? '' : '<div class="field" style="margin-bottom:12px"><label>学科</label><select class="select" id="asSubject">' +
              subs.map(x => '<option value="' + x.key + '"' + (x.key === cur.key ? ' selected' : '') + '>' + x.name + '</option>').join('') + '</select></div>') +
            '<div class="card" style="margin-bottom:14px"><div class="card-head"><h3>试卷与答题卡</h3><span class="sub">支持 png / jpg / jpeg / gif / webp / bmp / pdf，单文件 ≤ 30MB</span></div>' +
            '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px">' +
            '<select class="select" id="asKind" style="width:140px"><option value="paper">试卷</option><option value="answer">答题卡</option><option value="key">参考答案</option><option value="other">其他材料</option></select>' +
            '<button class="btn btn-primary" id="asPick"' + (can ? '' : ' disabled') + '>选择文件上传</button>' +
            '<input type="file" id="asFile" accept=".png,.jpg,.jpeg,.gif,.webp,.bmp,.pdf" multiple style="display:none">' +
            '<span class="muted" id="asTip">' + (App.Remote.enabled && App.Remote.token() ? '上传后归档到服务器，可随时在线查看' : '当前为本地模式，需启动服务端后才能上传文件') + '</span>' +
            '</div><div id="asFiles"></div></div>' +
            '<div id="asReport"></div>';
        }

        function bindHead() {
          const sel = el.querySelector('#asSubject');
          if (sel) sel.onchange = () => {
            cur = subs.find(x => x.key === sel.value) || subs[0];
            renderAll();
          };
          const pick = el.querySelector('#asPick');
          const input = el.querySelector('#asFile');
          if (!pick || !input) return;
          pick.onclick = () => input.click();
          input.onchange = async () => {
            const files = Array.from(input.files || []);
            input.value = '';
            if (!files.length) return;
            if (!can) { UI.toast('当前角色不可上传文件', 'warn'); return; }
            if (!App.Remote.enabled || !App.Remote.token()) { UI.toast('未连接服务器，暂不能上传文件', 'warn'); return; }
            const kind = el.querySelector('#asKind').value;
            const tip = el.querySelector('#asTip');
            let ok = 0;
            for (const f of files) {
              if (f.size > 30 * 1024 * 1024) { UI.toast(f.name + ' 超过 30MB，已跳过', 'warn'); continue; }
              tip.textContent = '正在上传「' + f.name + '」…';
              try {
                const b64 = await readFileBase64(f);
                const res = await fetch('/api/files', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + App.Remote.token() },
                  body: JSON.stringify({ examId: exam.id, name: f.name, data: b64, kind: kind })
                });
                const j = await res.json().catch(() => ({}));
                if (!res.ok || !j.ok) { UI.toast(j.message || (f.name + ' 上传失败'), 'warn'); continue; }
                exam.files = (exam.files || []).concat([j.file]);
                Store.save();
                ok++;
              } catch (e) {
                UI.toast(f.name + ' 上传失败：' + (e.message || '网络错误'), 'warn');
              }
            }
            if (ok) {
              Store.log('成绩分析', '上传试卷/答题卡', exam.name, ok + ' 个文件（' + (FILE_KINDS[kind] || '材料') + '）');
              UI.toast('已上传 ' + ok + ' 个文件，学情分析已自动更新', 'success');
              renderAll();
            } else {
              const t2 = el.querySelector('#asTip');
              if (t2) t2.textContent = '上传未完成，请重试';
            }
          };
        }

        function renderFiles() {
          const box = el.querySelector('#asFiles');
          if (!box) return;
          const files = exam.files || [];
          box.innerHTML = files.length
            ? '<div class="table-wrap"><table class="table"><thead><tr><th>文件名</th><th>类型</th><th>大小</th><th>上传时间</th><th style="width:110px">操作</th></tr></thead><tbody>' +
              files.map(f => '<tr><td>' + U.esc(f.name) + '</td><td>' + U.esc(FILE_KINDS[f.kind] || '材料') + '</td><td>' + U.fileSize(f.size) + '</td><td>' + U.esc(f.at || '') + '</td>' +
                '<td><a class="link-btn" data-view="' + U.esc(f.id) + '">查看</a>　<a class="link-btn" data-del="' + U.esc(f.id) + '" style="color:#B42318">删除</a></td></tr>').join('') +
              '</tbody></table></div>'
            : '<p class="muted" style="margin:0">还没有上传文件。可先上传试卷扫描件、答题卡照片或 PDF。</p>';
          box.querySelectorAll('[data-view]').forEach(a => {
            a.href = '/api/file?examId=' + encodeURIComponent(exam.id) + '&id=' + encodeURIComponent(a.getAttribute('data-view')) + '&token=' + encodeURIComponent(App.Remote.token());
            a.target = '_blank';
            a.rel = 'noopener';
          });
          box.querySelectorAll('[data-del]').forEach(a => {
            a.onclick = async () => {
              const f = (exam.files || []).find(x => x.id === a.getAttribute('data-del'));
              if (!f) return;
              const ok = await UI.confirm({ title: '删除文件', message: '删除「' + f.name + '」后不可恢复。', danger: true });
              if (!ok) return;
              try {
                await fetch('/api/files', {
                  method: 'DELETE',
                  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + App.Remote.token() },
                  body: JSON.stringify({ examId: exam.id, id: f.id })
                });
              } catch (e) {}
              exam.files = (exam.files || []).filter(x => x.id !== f.id);
              Store.save();
              renderAll();
            };
          });
        }

        function renderReport(data) {
          const box = el.querySelector('#asReport');
          if (!box) return;
          if (!data) {
            box.innerHTML = '<div class="notice amber">' + App.icon('alert', 18) +
              '<div>「' + U.esc(cur.name) + '」尚未设置试卷小题结构，请先关闭本窗口，点击页面右上角「试卷小题」完成设置后再导入逐题得分。</div></div>';
            return;
          }
          if (data.empty) {
            box.innerHTML = '<div class="notice amber">' + App.icon('alert', 18) +
              '<div>「' + U.esc(cur.name) + '」还没有逐题得分数据。请使用「批量导入」下载逐题模板并导入每道小题得分，系统即可自动生成学情分析。</div></div>';
            return;
          }
          const stats = data.stats.slice().sort((a, b) => a.rate - b.rate);
          const tone = s => s.rate < 60 ? 'rose' : (s.rate >= 80 ? 'teal' : 'amber');
          const fileCount = (exam.files || []).length;
          box.innerHTML =
            '<div class="grid g-4" style="margin-bottom:14px">' +
            UI.stat({ label: '参考人数', value: data.rows.length, unit: '人', foot: cur.name + '逐题成绩已录入', icon: App.icon('user', 20) }) +
            UI.stat({ label: cur.name + '均分', value: data.avgScore, unit: '分', foot: '满分 ' + cur.full + ' 分', icon: App.icon('chart', 20), tone: 'blue' }) +
            UI.stat({ label: '及格率', value: U.pct(data.passN, data.rows.length), unit: '%', foot: '总分 ≥ ' + PASS_SUB + ' 分', icon: App.icon('check', 20), tone: 'teal' }) +
            UI.stat({ label: '已上传材料', value: fileCount, unit: '份', foot: '试卷 / 答题卡 / 参考答案', icon: App.icon('folder', 20), tone: 'amber' }) +
            '</div>' +
            '<div class="card mb-16"><div class="card-head"><h3>逐题得分分析</h3><span class="sub">按得分率从低到高排序 · 区分度 =（前27%均分 − 后27%均分）/ 满分</span></div>' +
            '<div class="table-wrap"><table class="table"><thead><tr><th>题号</th><th>板块</th><th>满分</th><th>作答</th><th>均分</th><th>得分率</th><th>难度</th><th>区分度</th><th>知识点</th></tr></thead><tbody>' +
            stats.map(s => '<tr><td><b>' + U.esc(s.q.label) + '</b></td><td>' + (s.q.section === 'A' ? 'A卷' : 'B卷') + '</td><td>' + s.full + '</td><td>' + s.n + '</td><td>' + s.mean + '</td>' +
              '<td><div style="display:flex;align-items:center;gap:8px">' + U.progress(s.rate, s.rate < 60 ? 'rose' : 'teal') + '<span>' + s.rate + '%</span></div></td>' +
              '<td><span class="badge ' + tone(s) + '">' + s.diff + '</span></td><td>' + (s.d === null ? '—' : s.d.toFixed(2)) + '</td><td>' + U.esc(s.q.kp || '—') + '</td></tr>').join('') +
            '</tbody></table></div></div>' +
            '<div class="grid g-2 mb-16" style="align-items:start">' +
            '<div class="card"><div class="card-head"><h3>知识点得分率</h3><span class="sub">按薄弱程度排序</span></div>' +
            (data.kps.length
              ? '<div class="table-wrap"><table class="table"><thead><tr><th>知识点</th><th>题数</th><th>满分</th><th>得分率</th></tr></thead><tbody>' +
                data.kps.map(k => '<tr><td>' + U.esc(k.kp) + '</td><td>' + k.n + '</td><td>' + k.full + '</td><td><b style="' + (k.rate < 60 ? RED : '') + '">' + k.rate + '%</b></td></tr>').join('') +
                '</tbody></table></div>'
              : '<p class="muted">小题尚未设置知识点。</p>') +
            '</div>' +
            '<div class="card"><div class="card-head"><h3>教学建议</h3><span class="sub">依据逐题数据自动生成</span></div>' +
            (data.suggestions.length
              ? '<ol style="margin:0;padding-left:20px;color:#3D4F60;line-height:1.9">' + data.suggestions.map(x => '<li>' + U.esc(x) + '</li>').join('') + '</ol>'
              : '<p class="muted">数据量不足，暂无法生成建议。</p>') +
            '</div></div>';
        }

        renderAll();
      }
    });
  }

  function examForm() {
    UI.form({
      title: '新增考试',
      subtitle: '考试创建后即可录入成绩，支持月考、期中、期末等类型',
      values: { name: '', date: U.today(), type: '月考' },
      fields: [
        { key: 'name', label: '考试名称', required: true, span: 2, placeholder: '如 2026学年第一学期第二次月考' },
        { key: 'date', label: '考试日期', type: 'date', required: true },
        { key: 'type', label: '考试类型', type: 'select', options: ['月考', '期中考试', '期末考试', '模拟考试'], required: true }
      ]
    }).then(v => {
      if (!v) return;
      const exam = Object.assign({ id: U.uid('exam') }, v);
      Store.insert('exams', exam);
      activeExamId = exam.id;
      Store.log('成绩分析', '新增考试', v.name, v.type + ' · ' + v.date);
      UI.toast('考试已创建，可开始录入成绩', 'success');
      App.render();
    });
  }

  /* 删除当前考试：连同该场考试的全部成绩与上传的试卷/答题卡文件一并清除 */
  async function removeExam(exam) {
    if (!exam) return;
    const scoped = examRows(exam.id);
    const files = (exam.files || []).slice();
    const ok = await UI.confirm({
      title: '删除当前考试',
      message: '确定删除考试「' + exam.name + '」吗？',
      impact: '将同时删除该场考试的 ' + scoped.length + ' 条成绩' +
        (files.length ? '、' + files.length + ' 个已上传的试卷/答题卡文件' : '') +
        '，删除后无法恢复。',
      danger: true,
      confirmText: '删除考试'
    });
    if (!ok) return;
    if (App.Remote && App.Remote.enabled && files.length && App.Remote.token()) {
      await Promise.all(files.map(f => fetch('/api/files', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + App.Remote.token() },
        body: JSON.stringify({ examId: exam.id, id: f.id })
      }).catch(() => null)));
    }
    if (scoped.length) Store.removeMany('scores', scoped.map(r => r.id));
    Store.remove('exams', exam.id);
    Store.log('成绩分析', '删除考试', exam.name,
      '删除 ' + scoped.length + ' 条成绩' + (files.length ? '、' + files.length + ' 个文件' : ''));
    if (activeExamId === exam.id) activeExamId = '';
    UI.toast('考试「' + exam.name + '」及其成绩已删除', 'success');
    App.render();
  }

  function scoreForm(row) {
    const exam = currentExam();
    if (!exam) return;
    const own = teacherSubject();
    const isNew = !row;
    const subjects = own ? [own] : SUBJECTS;
    const values = row ? Object.assign({}, row) : { no: '' };
    const fields = [
      { key: 'no', label: '学生', type: 'select', options: App.studentOptions(), required: true, placeholder: '按学号选择学生', disabled: !isNew }
    ];
    subjects.forEach(x => {
      fields.push({ key: x.key + 'A', label: x.name + ' A卷（满分 ' + PAPER_A + '）', type: 'number', min: 0, max: PAPER_A });
      fields.push({ key: x.key + 'B', label: x.name + ' B卷（满分 ' + PAPER_B + '）', type: 'number', min: 0, max: PAPER_B });
    });
    UI.form({
      title: isNew ? '录入学生成绩' : '编辑学生成绩',
      subtitle: exam.name + ' · 每科 A卷 100 + B卷 50 = 150' + (own ? ' · ' + own.name : ''),
      size: 'wide',
      values: values,
      fields: fields,
      validate(v) {
        if (isNew && examRows(exam.id).some(s => s.no === v.no)) return '该生本次考试成绩已录入，请在列表中编辑';
        const filled = subjects.some(x =>
          (v[x.key + 'A'] !== undefined && v[x.key + 'A'] !== '') ||
          (v[x.key + 'B'] !== undefined && v[x.key + 'B'] !== ''));
        if (!filled) return '请至少填写一科 A 卷或 B 卷成绩';
        return '';
      }
    }).then(v => {
      if (!v) return;
      const rec = { no: v.no, name: Store.studentName(v.no) };
      SUBJECTS.forEach(x => {
        rec[x.key + 'A'] = isNew ? undefined : row[x.key + 'A'];
        rec[x.key + 'B'] = isNew ? undefined : row[x.key + 'B'];
      });
      subjects.forEach(x => {
        const a = v[x.key + 'A'], b = v[x.key + 'B'];
        if (a !== undefined && a !== '') rec[x.key + 'A'] = U.clamp(Number(a) || 0, 0, PAPER_A);
        if (b !== undefined && b !== '') rec[x.key + 'B'] = U.clamp(Number(b) || 0, 0, PAPER_B);
      });
      recalcRow(rec);
      if (isNew) {
        Store.insert('scores', Object.assign({ id: U.uid('sc'), examId: exam.id }, rec));
        Store.log('成绩分析', '录入成绩', Store.studentName(v.no) + '（' + v.no + '）', exam.name + ' · 总分 ' + rec.total);
      } else {
        Object.assign(row, rec);
        if (own) delete row.items;
        Store.save();
        Store.log('成绩分析', '编辑成绩', Store.studentName(v.no) + '（' + v.no + '）', exam.name + ' · 总分 ' + rec.total);
      }
      recomputeRanks(exam.id);
      UI.toast('成绩已保存，班级排名已更新', 'success');
      App.render();
    });
  }

  function report(row) {
    const exam = currentExam();
    const own = teacherSubject();
    const examList = examRows(row.examId);
    const subAvg = x => {
      const vals = examList.map(r => subTotalOf(r, x)).filter(v => v !== undefined).map(num);
      return vals.length ? Math.round(U.sum(vals) / vals.length * 10) / 10 : 0;
    };
    const failed = own ? (failA(row, own) || failSub(row, own)) : anyFail(row);
    const headBadge = own
      ? '<span class="badge ' + (failed ? 'rose' : 'blue') + '"' + (failed ? ' style="' + RED + '"' : '') + '>' + U.esc(own.name) + ' ' + disp(subTotalOf(row, own)) + ' 分</span>'
      : '<span class="badge ' + (failed ? 'rose' : 'blue') + '"' + (failed ? ' style="' + RED + '"' : '') + '>综合分 ' + coreVal(row) + ' / ' + CORE_FULL + '</span>';
    const table =
      '<div class="table-wrap"><table class="table"><thead><tr><th>学科</th><th>A卷</th><th>B卷</th><th>学科总分</th><th>满分</th><th>得分率</th><th>班级均分</th></tr></thead><tbody>' +
      (own ? [own] : SUBJECTS).map(x => {
        const a = aOf(row, x), b = bOf(row, x), t = subTotalOf(row, x);
        return '<tr><td>' + x.name + '</td>' +
          '<td style="' + (failA(row, x) ? RED : '') + '">' + disp(a) + '</td>' +
          '<td>' + disp(b) + '</td>' +
          '<td><b style="' + (failSub(row, x) ? RED : '') + '">' + disp(t) + '</b></td>' +
          '<td>' + x.full + '</td><td>' + rateOf(t, x.full) + '%</td><td>' + subAvg(x) + '</td></tr>';
      }).join('') +
      '</tbody></table></div>';
    const body = '<div class="detail-head"><div class="detail-avatar">' + U.esc(U.initials(Store.studentName(row.no))) + '</div>' +
      '<div><div class="detail-name">' + U.esc(Store.studentName(row.no)) + '</div>' +
      '<div class="detail-sub">' + U.esc(row.no) + (own ? ' · ' + U.esc(own.name) + '单科' : ' · 班级排名第 ' + row.classRank + ' 名') + '</div></div>' +
      '<div style="margin-left:auto">' + headBadge + '</div></div>' +
      table +
      (own
        ? UI.kv([[own.name + '总分', disp(subTotalOf(row, own)) + ' / ' + own.full], ['得分率', rateOf(subTotalOf(row, own), own.full) + '%'], ['班级' + own.name + '均分', subAvg(own) + ' 分']])
        : UI.kv([['综合分（语数英）', coreVal(row) + ' / ' + CORE_FULL], ['六科合计', row.total + ' / ' + FULL_TOTAL], ['班级排名', '第 ' + row.classRank + ' 名'], ['年级排名', row.gradeRank ? '第 ' + row.gradeRank + ' 名' : '—'], ['综合得分率', rateOf(coreVal(row), CORE_FULL) + '%']]));
    UI.drawer({
      title: Store.studentName(row.no) + ' · ' + (own ? own.name + '成绩单' : '成绩单'),
      subtitle: exam ? exam.name : '',
      body: body,
      footer: '<button class="btn" data-close>关闭</button>' +
        (Store.canEdit('scores') ? '<button class="btn btn-primary" data-edit>编辑成绩</button>' : ''),
      onMount(el, close) {
        const ed = el.querySelector('[data-edit]');
        if (ed) ed.onclick = () => { close(); scoreForm(row); };
      }
    });
  }

  async function removeScore(row) {
    const ok = await UI.confirm({
      title: '删除成绩记录',
      message: '即将删除「' + Store.studentName(row.no) + '」在本次考试中的成绩。',
      impact: '影响条数：<b>1 条</b>成绩记录，删除后班级排名将重新计算。',
      danger: true
    });
    if (!ok) return;
    Store.remove('scores', row.id);
    recomputeRanks(row.examId);
    Store.log('成绩分析', '删除成绩', Store.studentName(row.no) + '（' + row.no + '）', '删除单科成绩记录');
    UI.toast('已删除成绩记录', 'success');
    App.render();
  }

  App.modules.scores = {
    title: '成绩分析',
    render(view) {
      const can = Store.canEdit('scores');
      const exams = Store.list('exams');
      const exam = currentExam();
      if (exam && activeExamId !== exam.id) activeExamId = exam.id;
      const own = teacherSubject();
      if (Store.roleKey() === 'subject' && !own) {
        view.innerHTML = UI.pageHead('成绩分析', '学科教师仅可查看本人任教考试科目的成绩分析。') +
          '<div class="notice amber">' + App.icon('alert', 18) +
          '<div>当前账号任教科目为「' + U.esc(Store.settings.subject || '未设置') + '」，不属于语文/数学/英语，暂无可查看的考试成绩。如需查看，请联系班主任核对账号任教学科。</div></div>';
        App.bindGo(view);
        return;
      }
      const fullOf = own ? own.full : CORE_FULL;
      const metricOf = r => {
        const v = own ? subTotalOf(r, own) : coreTotalOf(r);
        return v === undefined ? 0 : v;
      };
      const rows = exam ? examRows(exam.id) : [];
      let rankDirty = false;
      rows.slice().sort((a, b) => coreVal(b) - coreVal(a)).forEach((r, i) => {
        if (r.classRank !== i + 1) { r.classRank = i + 1; rankDirty = true; }
      });
      if (rankDirty) Store.save();
      rows.forEach(r => { r.coreTotal = coreVal(r); });
      const avg = rows.length ? Math.round(U.sum(rows, metricOf) / rows.length * 10) / 10 : 0;
      const max = rows.length ? Math.max.apply(null, rows.map(metricOf)) : 0;
      const min = rows.length ? Math.min.apply(null, rows.map(metricOf)) : 0;
      const pass = rows.filter(r => metricOf(r) >= fullOf * 0.6).length;
      const excellent = rows.filter(r => metricOf(r) >= fullOf * 0.85).length;
      const segments = [
        { label: '优秀（≥85%）', test: r => metricOf(r) >= fullOf * 0.85, tone: 'teal' },
        { label: '良好（75%-84%）', test: r => metricOf(r) >= fullOf * 0.75 && metricOf(r) < fullOf * 0.85, tone: '' },
        { label: '及格（60%-74%）', test: r => metricOf(r) >= fullOf * 0.6 && metricOf(r) < fullOf * 0.75, tone: 'amber' },
        { label: '待及格（<60%）', test: r => metricOf(r) < fullOf * 0.6, tone: 'rose' }
      ].map(s => ({ label: s.label, value: rows.filter(s.test).length, tone: s.tone }));
      const subjectStats = (own ? [own] : SUBJECTS).map(s => {
        const vals = rows.map(r => subTotalOf(r, s)).filter(v => v !== undefined).map(num);
        const full = s.full;
        return {
          key: s.key, name: s.name, full,
          avg: vals.length ? Math.round(U.sum(vals) / vals.length * 10) / 10 : 0,
          max: vals.length ? Math.max.apply(null, vals) : 0,
          min: vals.length ? Math.min.apply(null, vals) : 0,
          passRate: vals.length ? Math.round(vals.filter(v => v >= full * 0.6).length / vals.length * 100) : 0
        };
      });
      const passLine = fullOf * 0.6;
      const excellentLine = fullOf * 0.85;
      const criticalPass = rows.filter(r => metricOf(r) >= passLine && metricOf(r) < passLine + fullOf * 0.05).sort((a, b) => metricOf(a) - metricOf(b));
      const criticalExcellent = rows.filter(r => metricOf(r) >= excellentLine && metricOf(r) < excellentLine + fullOf * 0.05).sort((a, b) => metricOf(a) - metricOf(b));

      const sortedMetric = rows.slice().sort((a, b) => metricOf(b) - metricOf(a));
      const topTen = sortedMetric.slice(0, 10).map((r, i) => ({ r: r, rank: i + 1 }));
      const bottomTen = sortedMetric.slice(-10).reverse().map((r, i) => ({ r: r, rank: sortedMetric.length - i }));

      view.innerHTML = UI.pageHead(own ? own.name + '成绩分析' : '成绩分析',
        own
          ? '只展示你所教的「' + own.name + '」学科成绩与班级单科表现；A卷低于 60 分或学科总分低于 90 分以红色标注。'
          : '综合排名只计入语文、数学、英语三科；按综合分查看前 10 名与倒数 10 名，A卷低于 60 分或单科总分低于 90 分以红色标注。',
        UI.exportWrap('scoreExport') +
        (exam ? '<button class="btn" id="analysisBtn">学情分析</button>' : '') +
        (can ? (exam ? '<button class="btn" id="qSetup">试卷小题</button>' : '') +
          '<button class="btn" id="addExam">新增考试</button><button class="btn" id="importScore">批量导入</button>' +
          '<button class="btn btn-primary" id="addScore">' + (own ? '录入' + own.name : '录入成绩') + '</button>' : '')) +
        (exam
          ? '<div class="card mb-16"><div class="card-row"><div><div class="card-label">当前考试</div>' +
          '<select class="select" id="examSelect" style="min-width:320px">' +
          exams.map(e => '<option value="' + e.id + '"' + (e.id === exam.id ? ' selected' : '') + '>' + U.esc(e.name) + '（' + U.esc(e.type) + ' · ' + U.esc(e.date) + '）</option>').join('') +
          '</select></div><div class="muted" style="margin-left:auto;display:flex;align-items:center;gap:12px">' +
          '<span>参考 ' + rows.length + ' 人 · 满分 ' + fullOf + ' 分' + (own ? '' : '（综合分＝语数英）') + '</span>' +
          (can ? '<button class="btn btn-danger" id="delExam">删除当前考试</button>' : '') +
          '</div></div></div>'
          : '<div class="notice amber">' + App.icon('alert', 18) + '<div>还没有考试记录，' + (can ? '点击右上角「新增考试」创建第一次考试。' : '请联系学科教师或班主任创建考试。') + '</div></div>') +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: own ? own.name + '均分' : '班级综合均分', value: avg, unit: '分', foot: '满分 ' + fullOf + ' 分', icon: App.icon('chart', 20) }) +
        UI.stat({ label: '最高 / 最低', value: max + ' / ' + min, unit: '', foot: '分差 ' + (max - min) + ' 分', icon: App.icon('flag', 20), tone: 'blue' }) +
        UI.stat({ label: '及格率', value: U.pct(pass, rows.length), unit: '%', foot: (own ? own.name : '综合分') + ' ≥ ' + Math.round(fullOf * 0.6) + ' 分', icon: App.icon('check', 20), tone: 'teal' }) +
        UI.stat({ label: '优秀率', value: U.pct(excellent, rows.length), unit: '%', foot: (own ? own.name : '综合分') + ' ≥ ' + Math.round(fullOf * 0.85) + ' 分', icon: App.icon('star', 20), tone: 'amber' }) +
        '</div>' +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>' + (own ? own.name : '综合分（语数英）') + '分数段分布</h3><span class="sub">共 ' + rows.length + ' 人</span></div>' +
        UI.barRows(segments, { max: Math.max.apply(null, segments.map(s => s.value).concat([1])) }) + '</div>' +
        (own ? '' : '<div class="card"><div class="card-head"><h3>六科单科均分</h3><span class="sub">按满分折算</span></div>' +
        UI.barRows(subjectStats.map(s => ({ label: s.name, value: s.avg, text: s.avg + ' / ' + s.full })), { max: 150 }) + '</div>') +
        '</div>' +
        '<div class="card mb-16"><div class="card-head"><h3>学科质量分析</h3><span class="sub">均分 / 最高 / 最低 / 及格率</span></div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>学科</th><th>满分</th><th>班级均分</th><th>最高分</th><th>最低分</th><th>及格率</th><th>均分得分率</th></tr></thead><tbody>' +
        subjectStats.map(s => '<tr><td>' + s.name + '</td><td>' + s.full + '</td><td><b>' + s.avg + '</b></td><td>' + s.max + '</td><td>' + s.min + '</td><td>' + s.passRate + '%</td>' +
          '<td><div style="display:flex;align-items:center;gap:8px">' + U.progress(rateOf(s.avg, s.full), rateOf(s.avg, s.full) < 60 ? 'rose' : 'teal') + '<span>' + rateOf(s.avg, s.full) + '%</span></div></td></tr>').join('') +
        '</tbody></table></div></div>' +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        rankCard('班级前 10 名', topTen, own, 'teal') +
        rankCard('班级倒数 10 名', bottomTen, own, 'rose') +
        '</div>' +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        criticalCard(own ? own.name + '及格临界生' : '及格临界生', criticalPass, 'amber',
          own ? '本科目得分处于及格线边缘（60%-65%），建议优先补基础题。' : '总分处于及格线边缘（60%-65%），建议优先补弱科、稳住基础分。', own) +
        criticalCard(own ? own.name + '优秀临界生' : '优秀临界生', criticalExcellent, 'teal',
          own ? '本科目得分接近优秀线（85%-90%），再突破做题细节即可进入优秀档。' : '总分接近优秀线（85%-90%），再突破一门薄弱学科即可进入优秀档。', own) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，成绩信息仅可查看与导出。</div></div>') +
        '<div id="scoreTable"></div>';

      const examSelect = view.querySelector('#examSelect');
      if (examSelect) examSelect.onchange = e => {
        activeExamId = e.target.value;
        App.render();
      };
      const delExam = view.querySelector('#delExam');
      if (delExam) delExam.onclick = () => removeExam(exam);
      const addExam = view.querySelector('#addExam');
      if (addExam) addExam.onclick = examForm;
      const addScore = view.querySelector('#addScore');
      if (addScore) addScore.onclick = () => scoreForm(null);
      const importScore = view.querySelector('#importScore');
      if (importScore) importScore.onclick = scoreImportForm;
      const qSetup = view.querySelector('#qSetup');
      if (qSetup) qSetup.onclick = () => questionSetupForm(own || null);
      const analysisBtn = view.querySelector('#analysisBtn');
      if (analysisBtn) analysisBtn.onclick = analysisForm;

      const dt = UI.dataTable(view.querySelector('#scoreTable'), {
        collection: 'scores',
        logModule: '成绩分析',
        rows: () => exam ? examRows(exam.id) : [],
        rowId: r => r.id,
        search: { keys: ['no', 'name'], placeholder: '搜索学号 / 姓名' },
        filters: [],
        sort: { default: own ? { key: own.key, dir: 'desc' } : { key: 'classRank', dir: 'asc' } },
        columns: own ? [
          { key: 'no', label: '学号', width: '110px', sort: true },
          { key: 'name', label: '姓名', width: '100px', sort: true },
          { key: own.key + 'A', label: 'A卷', width: '70px', sort: true, align: 'right', render: r => '<span style="' + (failA(r, own) ? RED : '') + '">' + disp(aOf(r, own)) + '</span>' },
          { key: own.key + 'B', label: 'B卷', width: '70px', sort: true, align: 'right', render: r => disp(bOf(r, own)) },
          { key: own.key, label: own.name + '总分', width: '90px', sort: true, align: 'right', render: r => '<b style="' + (failSub(r, own) ? RED : '') + '">' + disp(subTotalOf(r, own)) + '</b>' },
          { key: own.key + '_rate', label: '得分率', width: '90px', align: 'right', render: r => rateOf(subTotalOf(r, own), own.full) + '%' }
        ] : [
          { key: 'classRank', label: '排名', width: '64px', sort: true, render: r => '<b>' + r.classRank + '</b>' },
          { key: 'no', label: '学号', width: '100px', sort: true },
          { key: 'name', label: '姓名', width: '90px', sort: true, render: r => '<span style="' + (anyFail(r) ? RED : '') + '">' + U.esc(r.name) + '</span>' }
        ].concat(SUBJECTS.map(s => ({
          key: s.key, label: s.name, width: '96px', sort: true, align: 'right', render: r => subjCell(r, s)
        }))).concat([
          { key: 'coreTotal', label: '综合分（语数英）', width: '126px', sort: true, align: 'right', render: r => '<b style="' + (coreFail(r) ? RED : 'color:#2B6CB0') + '">' + coreVal(r) + '</b>' },
          { key: 'gradeRank', label: '年级排名', width: '90px', sort: true, align: 'right', render: r => r.gradeRank ? '第 ' + r.gradeRank + ' 名' : '—' }
        ]),
        selectable: can,
        actions: can ? [{ label: '录入成绩', primary: true, onClick: () => scoreForm(null) }] : [],
        rowActions: r => {
          const acts = [{ label: '成绩单', onClick: () => report(r) }];
          if (can) {
            acts.push({ label: '编辑', onClick: () => scoreForm(r) });
            acts.push({ label: '删除', danger: true, onClick: () => removeScore(r) });
          }
          return acts;
        },
        onRowClick: r => report(r),
        onBatchDelete(ids) {
          const examId = exam ? exam.id : '';
          Store.removeMany('scores', ids);
          if (examId) recomputeRanks(examId);
          Store.log('成绩分析', '批量删除成绩', ids.length + ' 条成绩', '影响 ' + ids.length + ' 条记录，排名已重算');
        },
        empty: exam
          ? {
            title: '本次考试还没有成绩',
            desc: own ? '可以逐人录入' + own.name + ' A/B 卷成绩，其他学科由对应教师负责录入。' : '可以逐人录入六科 A/B 卷成绩，系统自动汇总总分并按总分生成班级排名。',
            actionLabel: can ? '录入第一位学生成绩' : '',
            action: can ? () => scoreForm(null) : null
          }
          : {
            title: '还没有考试',
            desc: can ? '先创建一次考试，再录入学生成绩。' : '当前没有考试数据，请联系班主任或学科教师。',
            actionLabel: can ? '创建考试' : '',
            action: can ? examForm : null
          }
      });

      UI.bindExport(view.querySelector('#scoreExport'), {
        module: '成绩分析',
        object: exam ? exam.type + '成绩分析' : '成绩分析',
        build() {
          const list = dt ? dt.getRows() : rows;
          if (!list.length) return null;
          if (own) {
            return {
              title: '班级' + own.name + '成绩分析表',
              subtitle: Store.settings.school + ' · ' + Store.settings.className + ' · ' + (exam ? exam.name : ''),
              meta: [['统计周期', '截至 ' + U.today()], ['考试日期', exam ? exam.date : '—'], ['参考人数', list.length + ' 人'], [own.name + '均分', avg + ' 分'], ['及格率', U.pct(pass, list.length) + '%']],
              columns: [
                { label: '学号', width: 15 }, { label: '姓名', width: 12 },
                { label: 'A卷', width: 9 }, { label: 'B卷', width: 9 }, { label: own.name + '总分', width: 10 },
                { label: '满分', width: 9 }, { label: '得分率', width: 10 }
              ],
              rows: list.slice().sort((a, b) => num(subTotalOf(b, own)) - num(subTotalOf(a, own)))
                .map(r => [r.no, r.name, disp(aOf(r, own)), disp(bOf(r, own)), disp(subTotalOf(r, own)), own.full, rateOf(subTotalOf(r, own), own.full) + '%']),
              summary: [
                '参考 ' + list.length + ' 人，' + own.name + '均分 ' + avg + ' 分，最高 ' + max + ' 分，最低 ' + min + ' 分，及格率 ' + U.pct(pass, list.length) + '%，优秀率 ' + U.pct(excellent, list.length) + '%。',
                'A卷低于 60 分或学科总分低于 90 分记为不及格。及格临界 ' + criticalPass.length + ' 人，优秀临界 ' + criticalExcellent.length + ' 人。'
              ],
              signature: ['学科教师签字：________________', '日期：' + U.today()]
            };
          }
          return {
            title: '班级考试成绩分析表',
            subtitle: Store.settings.school + ' · ' + Store.settings.className + ' · ' + (exam ? exam.name : ''),
            meta: [['统计周期', '截至 ' + U.today()], ['考试日期', exam ? exam.date : '—'], ['参考人数', list.length + ' 人'], ['班级均分', avg + ' 分'], ['及格率', U.pct(pass, list.length) + '%']],
            columns: [
              { label: '排名', width: 7 }, { label: '学号', width: 13 }, { label: '姓名', width: 10 },
              { label: '语文', width: 8 }, { label: '数学', width: 8 }, { label: '英语', width: 8 },
              { label: '物理', width: 8 }, { label: '化学', width: 8 }, { label: '生物', width: 8 },
              { label: '综合分（语数英）', width: 14 }, { label: '六科合计', width: 10 }, { label: '年级排名', width: 10 }
            ],
            rows: list.map(r => [r.classRank, r.no, r.name, disp(r.chinese), disp(r.math), disp(r.english), disp(r.physics), disp(r.chemistry), disp(r.biology), coreVal(r), r.total, r.gradeRank || '—']),
            summary: [
              '参考 ' + list.length + ' 人，班级综合均分（语数英） ' + avg + ' 分，最高 ' + max + ' 分，最低 ' + min + ' 分，及格率 ' + U.pct(pass, list.length) + '%，优秀率 ' + U.pct(excellent, list.length) + '%。',
              '学科均分：' + subjectStats.map(s => s.name + ' ' + s.avg).join('，') + '。',
              '每科满分 150（A卷 100 + B卷 50），六科合计满分 ' + FULL_TOTAL + ' 分；综合分只计入语文、数学、英语三科，满分 ' + CORE_FULL + ' 分。A卷低于 60 分或单科总分低于 90 分记为不及格并在系统中红色标注。',
              '两档临界生：及格临界 ' + criticalPass.length + ' 人，优秀临界 ' + criticalExcellent.length + ' 人。'
            ],
            signature: ['学科教师签字：________________', '班主任签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
