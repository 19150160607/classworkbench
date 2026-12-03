/* 工作台首页（班主任视图） */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;

  function weeklyStats() {
    const students = Store.students();
    const weekStart = U.addDays(U.today(), -6);
    const conduct = Store.list('conduct').filter(c => c.date >= weekStart && c.date <= U.today());
    const violations = Store.list('violations');
    const weekViolations = violations.filter(v => v.date >= weekStart && v.date <= U.today());
    const prevStart = U.addDays(U.today(), -13);
    const prevEnd = U.addDays(U.today(), -7);
    const prevViolations = violations.filter(v => v.date >= prevStart && v.date <= prevEnd);

    let leaveDays = 0;
    Store.list('approvals').filter(a => a.type === '学生请假' && a.status === '已通过').forEach(a => {
      const s = a.start > weekStart ? a.start : weekStart;
      const e = a.end < U.today() ? a.end : U.today();
      if (e >= s) leaveDays += U.daysBetween(s, e) + 1;
    });
    const totalDays = students.length * 7;
    const attendance = totalDays ? Math.max(0, Math.round((totalDays - leaveDays) / totalDays * 1000) / 10) : 0;

    const map = {};
    conduct.forEach(c => {
      if (!map[c.no]) map[c.no] = { no: c.no, name: Store.studentName(c.no), net: 0, count: 0 };
      const m = map[c.no];
      m.count++;
      m.net += (c.kind === 'add' ? 1 : -1) * (Number(c.score) || 0);
    });
    const weekRank = Object.values(map).sort((a, b) => b.net - a.net);
    const weekPlus = U.sum(conduct.filter(c => c.kind === 'add'), c => c.score);
    const weekMinus = U.sum(conduct.filter(c => c.kind === 'minus'), c => c.score);

    const vTrends = [];
    for (let i = 6; i >= 0; i--) {
      const d = U.addDays(U.today(), -i);
      vTrends.push({ date: d, count: violations.filter(v => v.date === d).length });
    }
    return {
      students, weekStart, conduct, weekViolations, prevViolations,
      attendance, leaveDays, weekRank, weekPlus, weekMinus, vTrends
    };
  }

  function draftComment(total, vCount, talkCount) {
    let base;
    if (total >= 95) base = '本学期表现优秀，学习态度端正，能主动承担班级事务，是同学们学习的榜样。';
    else if (total >= 85) base = '本学期表现良好，遵守校纪校规，学习较为自觉，能积极参与班级活动。';
    else if (total >= 70) base = '本学期基本能遵守校纪校规，学习状态有起伏，建议加强时间管理与课堂专注度。';
    else base = '本学期在行为规范与学习习惯方面仍需加强，请家长配合督促，共同制定改进计划。';
    const vTxt = vCount ? '本学期累计违纪 ' + vCount + ' 次，需在下一阶段重点改进。' : '本学期未出现违纪记录，行为规范良好。';
    const tTxt = talkCount ? '班主任已开展 ' + talkCount + ' 次个别谈话，持续关注其成长。' : '';
    return base + vTxt + tTxt;
  }

  /* ---------- 批量录入操行分 ---------- */
  function batchConductForm() {
    if (!Store.canEdit('conduct')) {
      UI.toast('仅班主任可录入操行分', 'warn');
      return;
    }
    const students = Store.students();
    if (!students.length) {
      UI.toast('请先在个人档案管理中录入学生', 'warn');
      return;
    }
    UI.open({
      title: '批量录入操行分',
      subtitle: '勾选学生后统一记一笔，适用于课堂表现、卫生检查等集体记录',
      size: 'wide',
      body: '<div class="notice">' + App.icon('star', 18) + '<div>基础分 ' + Store.conductBase() + ' 分；本次将为每位勾选学生生成一条操行分记录，并写入操作日志。</div></div>' +
        '<div class="form-grid">' +
        '<div class="field"><label>发生日期</label><input class="input" type="date" id="bcDate" value="' + U.today() + '"></div>' +
        '<div class="field"><label>类型</label><select class="select" id="bcKind"><option value="add">加分</option><option value="minus">扣分</option></select></div>' +
        '<div class="field"><label>项目</label><select class="select" id="bcItem"></select></div>' +
        '<div class="field"><label>分值</label><input class="input" type="number" id="bcScore" min="0.5" step="0.5" value="2"></div>' +
        '<div class="field full"><label>自定义项目名称</label><input class="input" id="bcCustom" placeholder="选择「自定义项目」时填写"></div>' +
        '<div class="field full"><label>事实与依据</label><input class="input" id="bcReason" placeholder="如 本周班级卫生检查全员到位"></div>' +
        '</div>' +
        '<div class="section-title">选择学生（已选 <b id="bcCount">0</b> / ' + students.length + ' 人）</div>' +
        '<label class="check-item" style="margin-bottom:8px"><input type="checkbox" class="checkbox" id="bcAll"><span>全选</span></label>' +
        '<div class="form-grid" style="gap:8px;max-height:300px;overflow:auto">' +
        students.map(s => '<label class="check-item"><input type="checkbox" class="checkbox" data-bc-stu="' + U.esc(s.no) + '"><span>' + U.esc(s.no) + '　' + U.esc(s.name) + '</span></label>').join('') +
        '</div>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" data-save>确认录入</button>',
      onMount(el, close) {
        const kindSel = el.querySelector('#bcKind');
        const itemSel = el.querySelector('#bcItem');
        const scoreInput = el.querySelector('#bcScore');
        const countEl = el.querySelector('#bcCount');
        function paintItems() {
          const list = Store.conductItems(kindSel.value);
          itemSel.innerHTML = list.map(i => '<option value="' + U.esc(i.item) + '" data-score="' + i.score + '">' +
            U.esc(i.item) + '（' + i.score + ' 分）</option>').join('') + '<option value="__custom__">自定义项目</option>';
          if (list[0]) scoreInput.value = list[0].score;
        }
        paintItems();
        kindSel.onchange = paintItems;
        itemSel.onchange = () => {
          const opt = itemSel.options[itemSel.selectedIndex];
          const sc = opt ? opt.getAttribute('data-score') : '';
          if (sc) scoreInput.value = sc;
        };
        const boxes = () => Array.from(el.querySelectorAll('[data-bc-stu]'));
        function syncCount() {
          countEl.textContent = boxes().filter(b => b.checked).length;
        }
        boxes().forEach(cb => { cb.onchange = syncCount; });
        el.querySelector('#bcAll').onchange = e => {
          boxes().forEach(cb => { cb.checked = e.target.checked; });
          syncCount();
        };
        el.querySelector('[data-save]').onclick = () => {
          const nos = boxes().filter(b => b.checked).map(b => b.getAttribute('data-bc-stu'));
          if (!nos.length) { UI.toast('请至少勾选一名学生', 'warn'); return; }
          const score = Number(scoreInput.value);
          if (!(score > 0)) { UI.toast('分值需大于 0', 'warn'); return; }
          const item = itemSel.value === '__custom__'
            ? String(el.querySelector('#bcCustom').value || '').trim()
            : itemSel.value;
          if (!item) { UI.toast('请选择项目或填写自定义项目名称', 'warn'); return; }
          const kind = kindSel.value;
          const date = el.querySelector('#bcDate').value || U.today();
          const reason = String(el.querySelector('#bcReason').value || '').trim() || ('批量记录：' + item);
          nos.forEach(no => {
            Store.insert('conduct', {
              no, date, kind, item, score, reason,
              recorder: Store.settings.teacherName,
              status: '有效',
              createdAt: U.now()
            });
          });
          Store.log('操行分管理', '批量录入操行分', nos.length + ' 名学生', item + ' ' + (kind === 'add' ? '+' : '-') + score + ' 分，共 ' + nos.length + ' 条');
          close();
          UI.toast('已为 ' + nos.length + ' 名学生录入操行分', 'success');
          App.render();
        };
      }
    });
  }

  /* ---------- 四类班级总表导出 ---------- */
  function exportRoster() {
    const st = Store.settings;
    const students = Store.students();
    if (!students.length) { UI.toast('暂无学生档案，无法导出花名册', 'warn'); return; }
    App.Docs.exportAndSave({
      module: '工作台首页', object: '学生花名册', kind: 'docx',
      payload: {
        title: '学生花名册',
        subtitle: st.school + ' · ' + st.className + ' · ' + st.year + '学年' + st.term,
        meta: [['统计周期', '截至 ' + U.today()], ['班级人数', students.length + ' 人'], ['班主任', st.teacherName], ['生成时间', U.now()]],
        columns: [
          { label: '学号', width: 11 }, { label: '姓名', width: 8 }, { label: '性别', width: 6 },
          { label: '民族', width: 7 }, { label: '政治面貌', width: 9 }, { label: '学籍状态', width: 8 },
          { label: '住宿', width: 12 }, { label: '监护人', width: 9 }, { label: '联系电话', width: 13 },
          { label: '家庭住址', width: 17 }
        ],
        rows: students.map(s => [
          s.no, s.name, s.gender, s.nation || '—', s.political || '—', s.status,
          s.boarding ? (s.dorm + (s.bed && s.bed !== '—' ? ' ' + s.bed : '')) : '走读',
          s.guardian, s.guardianPhone, s.address || '—'
        ]),
        summary: ['全班 ' + students.length + ' 人，其中在读 ' + students.filter(s => s.status === '在读').length + ' 人，住宿 ' + students.filter(s => s.boarding).length + ' 人。'],
        signature: ['班主任签字：________________', '年级组长签字：________________', '日期：' + U.today()]
      }
    });
  }

  function exportConduct() {
    const summary = Store.conductSummary();
    if (!summary.length) { UI.toast('暂无操行分数据，无法导出汇总表', 'warn'); return; }
    const st = Store.settings;
    const base = Store.conductBase();
    const avg = Math.round(U.sum(summary, s => s.total) / summary.length * 10) / 10;
    App.Docs.exportAndSave({
      module: '工作台首页', object: '操行分汇总', kind: 'docx',
      payload: {
        title: '学生操行分汇总表',
        subtitle: st.school + ' · ' + st.className + ' · ' + st.year + '学年' + st.term,
        meta: [['统计周期', '截至 ' + U.today()], ['基础分', base + ' 分'], ['班级平均分', avg + ' 分'], ['记录条数', Store.list('conduct').length + ' 条变动']],
        columns: [
          { label: '学号', width: 13 }, { label: '姓名', width: 11 }, { label: '基础分', width: 9 },
          { label: '累计加分', width: 10 }, { label: '累计扣分', width: 10 }, { label: '操行总分', width: 10 },
          { label: '等级', width: 8 }, { label: '记录数', width: 8 }
        ],
        rows: summary.map(s => [s.no, s.name, base, '+' + s.plus, '-' + s.minus, s.total, s.grade, s.count]),
        summary: ['全班 ' + summary.length + ' 人，平均操行分 ' + avg + ' 分；优秀 ' + summary.filter(s => s.grade === '优秀').length + ' 人，待改进 ' + summary.filter(s => s.grade === '待改进').length + ' 人。'],
        signature: ['班主任签字：________________', '德育处审核：________________', '日期：' + U.today()]
      }
    });
  }

  function exportScores() {
    const st = Store.settings;
    const exams = Store.list('exams').slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const exam = exams[0];
    const rows = exam ? Store.list('scores').filter(s => s.examId === exam.id).sort((a, b) => (a.classRank || 999) - (b.classRank || 999)) : [];
    if (!exam || !rows.length) { UI.toast('暂无考试成绩，无法导出成绩分析报告', 'warn'); return; }
    const full = 450;
    const coreOf = r => ['chinese', 'math', 'english'].reduce((n, k) => n + (Number(r[k]) || 0), 0);
    const avg = Math.round(U.sum(rows, coreOf) / rows.length * 10) / 10;
    const max = Math.max.apply(null, rows.map(coreOf));
    const min = Math.min.apply(null, rows.map(coreOf));
    const pass = rows.filter(r => coreOf(r) >= full * 0.6).length;
    const excellent = rows.filter(r => coreOf(r) >= full * 0.85).length;
    const criticalPass = rows.filter(r => coreOf(r) >= full * 0.6 && coreOf(r) < full * 0.65).length;
    const criticalExcellent = rows.filter(r => coreOf(r) >= full * 0.85 && coreOf(r) < full * 0.9).length;
    App.Docs.exportAndSave({
      module: '工作台首页', object: '成绩分析报告', kind: 'docx',
      payload: {
        title: '班级考试成绩分析报告',
        subtitle: st.school + ' · ' + st.className + ' · ' + exam.name,
        meta: [['统计周期', '截至 ' + U.today()], ['考试日期', exam.date], ['参考人数', rows.length + ' 人'], ['综合均分（语数英）', avg + ' 分'], ['及格率', U.pct(pass, rows.length) + '%']],
        columns: [
          { label: '排名', width: 7 }, { label: '学号', width: 12 }, { label: '姓名', width: 9 },
          { label: '语文', width: 8 }, { label: '数学', width: 8 }, { label: '英语', width: 8 },
          { label: '物理', width: 8 }, { label: '化学', width: 8 }, { label: '生物', width: 8 },
          { label: '综合分（语数英）', width: 14 }, { label: '六科合计', width: 10 }, { label: '年级排名', width: 9 }
        ],
        rows: rows.map(r => [r.classRank, r.no, r.name, r.chinese, r.math, r.english, r.physics, r.chemistry, r.biology, coreOf(r), r.total, r.gradeRank || '—']),
        summary: [
          '参考 ' + rows.length + ' 人，语数英综合分均分 ' + avg + ' 分（满分 450 分），最高 ' + max + ' 分，最低 ' + min + ' 分，及格率 ' + U.pct(pass, rows.length) + '%，优秀率 ' + U.pct(excellent, rows.length) + '%。',
          '综合分只计入语文、数学、英语三科；物理、化学、生物成绩保留在六科合计中，不参与综合排名。',
          '及格临界生（60%-65%）' + criticalPass + ' 人，优秀临界生（85%-90%）' + criticalExcellent + ' 人，建议按薄弱学科制定个别辅导计划。'
        ],
        signature: ['学科教师签字：________________', '班主任签字：________________', '日期：' + U.today()]
      }
    });
  }

  function exportComments() {
    const st = Store.settings;
    const students = Store.students();
    if (!students.length) { UI.toast('暂无学生档案，无法生成学期评语表', 'warn'); return; }
    const summary = Store.conductSummary();
    const base = Store.conductBase();
    const violations = Store.list('violations');
    const talks = Store.list('talks');
    const rows = students.map(s => {
      const cs = summary.find(x => x.no === s.no);
      const total = cs ? cs.total : base;
      const grade = cs ? cs.grade : '—';
      const vCount = violations.filter(v => v.no === s.no).length;
      const tCount = talks.filter(t => t.no === s.no).length;
      return [s.no, s.name, total, grade, vCount, draftComment(total, vCount, tCount)];
    });
    App.Docs.exportAndSave({
      module: '工作台首页', object: '学期评语表', kind: 'docx',
      payload: {
        title: '学生学期评语表',
        subtitle: st.school + ' · ' + st.className + ' · ' + st.year + '学年' + st.term,
        meta: [['统计周期', '截至 ' + U.today()], ['班级人数', students.length + ' 人'], ['班主任', st.teacherName], ['依据', '操行分 · 违纪记录 · 谈话记录']],
        columns: [
          { label: '学号', width: 12 }, { label: '姓名', width: 9 }, { label: '操行分', width: 9 },
          { label: '等级', width: 8 }, { label: '违纪次数', width: 8 }, { label: '学期评语', width: 38 }
        ],
        rows,
        summary: ['共 ' + rows.length + ' 人，评语依据操行分、违纪与谈话记录自动草拟，请班主任逐条审核、补充个性化内容后使用。'],
        signature: ['班主任签字：________________', '年级组长签字：________________', '日期：' + U.today()]
      }
    });
  }

  App.modules.dashboard = {
    title: '工作台首页',
    render(view) {
      const st = Store.settings;
      const w = weeklyStats();
      const students = w.students;
      const inSchool = students.filter(s => s.status === '在读').length;
      const summary = Store.conductSummary();
      const avgScore = summary.length ? Math.round(U.sum(summary, s => s.total) / summary.length) : 0;
      const risk = Store.riskList();
      const riskActive = risk.filter(r => r.level);
      const pending = Store.pendingApprovals();
      const unread = Store.unreadCount();
      const pendingViolations = Store.list('violations').filter(v => v.handle === '未处理');
      const unfollowed = Store.list('talks').filter(t => t.nextDate && t.nextDate <= U.addDays(U.today(), 7));
      const missingHomework = Store.list('homework').filter(h => (h.missing || []).length || h.submitted < h.total);
      const missingCount = U.sum(Store.list('homework'), h => (h.missing || []).length || Math.max(0, (h.total || 0) - (h.submitted || 0)));
      const followTotal = pendingViolations.length + unfollowed.length;
      const todoTotal = pending.length + followTotal + missingHomework.length;
      const vTrendMax = Math.max.apply(null, w.vTrends.map(t => t.count).concat([1]));
      const vDiff = w.weekViolations.length - w.prevViolations.length;

      const todoItems = [
        { title: '未审批', sub: pending.length ? pending.length + ' 项审批等待您处理（学生请假优先）' : '暂无待审批事项', n: pending.length, go: 'myapproval' },
        { title: '未跟进', sub: pendingViolations.length + ' 条违纪未处理 · ' + unfollowed.length + ' 名学生谈话需跟进', n: followTotal, go: 'rank' },
        { title: '未交作业', sub: missingHomework.length + ' 项作业仍在收集中，共 ' + missingCount + ' 人次未交', n: missingHomework.length, go: 'homework' }
      ];

      view.innerHTML = UI.pageHead('工作台首页',
        '班主任视角：今日待办、本周班级概览与班级总表一键导出集中在一个入口，数据一次录入、多处复用。',
        UI.exportWrap('dashExport')) +
        '<div class="hero"><div><h2>' + (st.teacherName && st.teacherName !== '待填写' ? U.esc(st.teacherName) + '老师，' : '') + App.greeting() + '</h2>' +
        '<p>今日有 ' + todoTotal + ' 项待办（未审批 ' + pending.length + ' · 未跟进 ' + followTotal + ' · 未交作业 ' + missingHomework.length + '），本周出勤率 ' + (students.length ? w.attendance + '%' : '—') + '，预警学生 ' + riskActive.length + ' 人。</p>' +
        '<div class="hero-meta"><span class="hero-chip">' + U.esc(st.school) + ' ' + U.esc(st.className) + '</span>' +
        '<span class="hero-chip">' + U.esc(st.year) + '学年 ' + U.esc(st.term) + '</span>' +
        '<span class="hero-chip">' + U.esc(st.week) + '</span>' +
        '<span class="hero-chip">学生 ' + students.length + ' 人 · 在读 ' + inSchool + ' 人</span></div></div>' +
        '<div class="hero-actions">' +
        (Store.canView('students') ? '<button class="btn btn-white" data-act="newStudent">一键添加学生</button>' : '') +
        (Store.canView('conduct') ? '<button class="btn" data-act="batchConduct">批量录入分数</button>' : '') +
        '<button class="btn" data-act="classExports">一键导出</button></div></div>' +
        '<div class="grid g-5 mt-16">' +
        UI.stat({ label: '班级人数', value: students.length, unit: '人', foot: '在读 ' + inSchool + ' 人 · 住宿 ' + students.filter(s => s.boarding).length + ' 人', icon: App.icon('user', 20) }) +
        UI.stat({ label: '未审批', value: pending.length, unit: '项', foot: '学生请假由班主任审批', icon: App.icon('list', 20), tone: 'amber' }) +
        UI.stat({ label: '未跟进', value: followTotal, unit: '项', foot: '违纪 ' + pendingViolations.length + ' · 谈话 ' + unfollowed.length, icon: App.icon('chat', 20), tone: 'blue' }) +
        UI.stat({ label: '未交作业', value: missingHomework.length, unit: '项', foot: '涉及 ' + missingCount + ' 人次', icon: App.icon('clipboard', 20), tone: 'slate' }) +
        UI.stat({ label: '预警学生', value: riskActive.length, unit: '人', foot: '红色 ' + risk.filter(r => r.level === '红色预警').length + ' · 黄色 ' + risk.filter(r => r.level === '黄色预警').length, icon: App.icon('alert', 20), tone: 'slate' }) +
        '</div>' +
        '<div class="dash-main mt-16"><div style="display:flex;flex-direction:column;gap:16px">' +
        '<div class="card"><div class="card-head"><h3>本周班级概览</h3><span class="sub">' + w.weekStart + ' 至 ' + U.today() + '</span></div>' +
        '<div class="grid g-3" style="margin-bottom:16px">' +
        '<div><div class="stat-label">本周出勤率</div><div class="stat-value">' + (students.length ? w.attendance : '—') + (students.length ? '<small>%</small>' : '') + '</div>' +
        '<div class="stat-foot">已通过请假 ' + w.leaveDays + ' 人日</div></div>' +
        '<div><div class="stat-label">本周操行净分</div><div class="stat-value">' + (w.weekPlus - w.weekMinus) + '<small>分</small></div>' +
        '<div class="stat-foot">加分 ' + w.weekPlus + ' · 扣分 ' + w.weekMinus + '</div></div>' +
        '<div><div class="stat-label">本周违纪</div><div class="stat-value">' + w.weekViolations.length + '<small>次</small></div>' +
        '<div class="stat-foot">较上周 ' + (vDiff > 0 ? '↑ ' : (vDiff < 0 ? '↓ ' : '持平 ')) + (vDiff ? Math.abs(vDiff) + ' 次' : '') + '</div></div>' +
        '</div>' +
        '<div class="col-chart" style="height:140px">' + w.vTrends.map(t => {
          const h = Math.max(8, Math.round(t.count / vTrendMax * 100));
          return '<div class="col" title="' + t.date + '：' + t.count + ' 次违纪"><b>' + t.count + '</b>' +
            '<i style="height:' + h + '%"></i><span>' + t.date.slice(5) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="muted" style="margin-top:10px">近 7 日违纪趋势 · 本周共 ' + w.weekViolations.length + ' 次，上周 ' + w.prevViolations.length + ' 次</div></div>' +
        '<div class="card"><div class="card-head"><h3>今日待办</h3><span class="sub">未审批 / 未跟进 / 未交作业</span></div>' +
        '<div class="todo-list">' + todoItems.filter(t => Store.canView(t.go)).map(t =>
          '<div class="todo-item"><div class="t-main"><div class="t-title">' + U.esc(t.title) + ' <span class="badge ' + (t.n ? 'amber' : 'teal') + '">' + t.n + '</span></div>' +
          '<div class="t-sub">' + U.esc(t.sub) + '</div></div>' +
          (t.n ? '<button class="btn btn-sm" data-go="' + t.go + '">去处理</button>' : '<span class="badge teal">已完成</span>') +
          '</div>').join('') + '</div></div>' +
        '<div class="card" id="classExports"><div class="card-head"><h3>四类班级总表一键导出</h3><span class="sub">导出后自动归档至文档中心</span></div>' +
        '<p class="muted" style="margin-top:0">按学校检查与存档口径生成 Word 文档，含班级抬头、统计周期、签字栏与页脚页码。</p>' +
        '<div class="quick-grid">' +
        (Store.canView('students') ? '<button class="quick-btn" data-class-export="roster">' + App.icon('user', 18) + '学生花名册</button>' : '') +
        (Store.canView('conduct') ? '<button class="quick-btn" data-class-export="conduct">' + App.icon('star', 18) + '操行分汇总</button>' : '') +
        (Store.canView('scores') && Store.roleKey() !== 'subject' ? '<button class="quick-btn" data-class-export="scores">' + App.icon('chart', 18) + '成绩分析报告</button>' : '') +
        (Store.canView('conduct') && Store.canView('rank') ? '<button class="quick-btn" data-class-export="comments">' + App.icon('chat', 18) + '学期评语表</button>' : '') +
        '</div></div>' +
        '</div><div class="dash-side">' +
        '<div class="card"><div class="card-head"><h3>本周操行分排名</h3>' + (Store.canView('conduct') ? '<button class="link-btn" data-go="conduct">完整汇总</button>' : '') + '</div>' +
        '<div class="rank-list">' + (w.weekRank.slice(0, 5).map((r, i) =>
          '<div class="rank-item"><div class="rank-no ' + (i < 3 ? 'top' : '') + '">' + (i + 1) + '</div>' +
          '<div><div class="rank-name">' + U.esc(r.name) + '</div>' +
          '<div style="font-size:14px;color:var(--muted)">本周 ' + r.count + ' 条记录 · 净得分 ' + r.net + '</div></div>' +
          '<div><div class="progress"><i class="teal" style="width:' + Math.min(100, Math.max(4, Math.abs(r.net) * 8)) + '%"></i></div></div>' +
          '<div class="rank-val">' + r.net + '</div></div>').join('') || '<div class="muted">本周暂无操行记录</div>') + '</div></div>' +
        (Store.canView('messages') ? '<div class="card"><div class="card-head"><h3>最新消息</h3><button class="link-btn" data-go="messages">全部消息</button></div>' +
        '<div class="mini-list">' + (Store.list('messages').slice()
          .sort((a, b) => String(b.time).localeCompare(String(a.time))).slice(0, 5).map(m =>
            '<button class="mini-item" data-msg="' + m.id + '"><span class="mini-dot ' + (m.read ? 'read' : '') + '"></span>' +
            '<span class="mini-main"><span class="mini-title">' + U.esc(m.title) + '</span>' +
            '<span class="mini-sub">' + U.esc(m.type) + ' · ' + U.esc(m.from) + ' · ' + U.esc(String(m.time).slice(5, 16)) + '</span></span></button>'
          ).join('') || '<div class="muted">暂无消息</div>') + '</div></div>' : '') +
        '<div class="card"><div class="card-head"><h3>快捷入口</h3></div><div class="quick-grid">' +
        [['students', '学生档案', 'user'], ['conduct', '操行分', 'star'], ['talks', '谈话记录', 'chat'],
          ['homework', '作业管理', 'clipboard'], ['scores', '成绩分析', 'chart'], ['messages', '消息中心', 'mail']]
          .filter(q => Store.canView(q[0])).map(q =>
          '<button class="quick-btn" data-go="' + q[0] + '">' + App.icon(q[2], 18) + U.esc(q[1]) + '</button>').join('') +
        '</div></div></div></div>';

      UI.bindExport(view.querySelector('#dashExport'), {
        module: '工作台首页',
        object: '班级工作周报',
        build(kind) {
          const period = w.weekStart + ' 至 ' + U.today();
          const cols = kind === 'xlsx'
            ? [{ label: '指标', width: 24 }, { label: '数值', width: 14 }, { label: '说明', width: 46 }]
            : [{ label: '指标', width: 20 }, { label: '数值', width: 12 }, { label: '说明', width: 40 }];
          const rows = [
            ['班级人数', students.length, '在读 ' + inSchool + ' 人，住宿 ' + students.filter(s => s.boarding).length + ' 人'],
            ['本周出勤率', (students.length ? w.attendance + '%' : '—'), '已通过请假 ' + w.leaveDays + ' 人日'],
            ['本周操行净分', w.weekPlus - w.weekMinus, '加分 ' + w.weekPlus + ' 分，扣分 ' + w.weekMinus + ' 分'],
            ['本周违纪', w.weekViolations.length, '上周 ' + w.prevViolations.length + ' 次'],
            ['未审批', pending.length, '学生请假由班主任审批'],
            ['未跟进', followTotal, '违纪 ' + pendingViolations.length + ' 条，谈话 ' + unfollowed.length + ' 人'],
            ['未交作业', missingHomework.length, '共 ' + missingCount + ' 人次未交'],
            ['预警学生', riskActive.length, '红色 ' + risk.filter(r => r.level === '红色预警').length + ' 人'],
            ['未读消息', unread, '含审批、预警、作业、家校等类型']
          ];
          const payload = {
            title: '班主任工作周报',
            subtitle: st.className + ' · ' + st.year + '学年' + st.term + ' · ' + st.week,
            meta: [['统计周期', period], ['班主任', st.teacherName], ['生成时间', U.now()]],
            columns: cols,
            rows,
            summary: ['本周班级整体平稳，出勤率 ' + (students.length ? w.attendance + '%' : '—') + '，操行净分 ' + (w.weekPlus - w.weekMinus) + ' 分；建议重点跟进未审批 ' + pending.length + ' 项、未交作业 ' + missingHomework.length + ' 项。'],
            signature: ['班主任签字：________________', '年级组长签字：________________', '日期：' + U.today()]
          };
          if (kind === 'xlsx') payload.sheetName = '班级工作周报';
          return payload;
        }
      });

      App.bindGo(view);
      const acts = {
        newStudent: () => {
          if (App.StudentImport) App.StudentImport();
          else if (App.StudentForm) App.StudentForm(null);
          else App.go('students');
        },
        batchConduct: batchConductForm,
        classExports: () => {
          const card = view.querySelector('#classExports');
          if (card) {
            card.scrollIntoView({ block: 'center', behavior: 'smooth' });
            card.style.outline = '2px solid var(--primary)';
            setTimeout(() => { card.style.outline = ''; }, 1600);
          }
        }
      };
      view.querySelectorAll('[data-act]').forEach(btn => {
        btn.onclick = () => {
          const fn = acts[btn.getAttribute('data-act')];
          if (fn) fn();
        };
      });
      const exporters = { roster: exportRoster, conduct: exportConduct, scores: exportScores, comments: exportComments };
      view.querySelectorAll('[data-class-export]').forEach(btn => {
        btn.onclick = () => {
          const fn = exporters[btn.getAttribute('data-class-export')];
          if (fn) fn();
        };
      });
      view.querySelectorAll('[data-msg]').forEach(btn => {
        btn.onclick = () => {
          const m = Store.markMessageRead(btn.getAttribute('data-msg'));
          App.render();
          if (m && m.link) App.go(m.link);
        };
      });
    }
  };
})();
