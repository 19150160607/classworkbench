/* 学习管理 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const SUBJECTS = ['语文', '数学', '英语', '物理', '化学', '生物'];
  const LEVELS = ['待提升', '达标', '良好', '优秀'];
  const STATUS = ['进行中', '已完成'];

  function form(row) {
    const isNew = !row;
    return UI.form({
      title: isNew ? '新增学情记录' : '编辑学情记录',
      subtitle: '按学科记录学生当前水平与帮扶措施，班主任与学科教师协同',
      values: row || { subject: '数学', level: '待提升', status: '进行中', teacher: Store.settings.teacherName, reviewDate: U.addDays(U.today(), 14) },
      fields: [
        { key: 'no', label: '学生', type: 'select', required: true, options: App.studentOptions(), placeholder: '请选择学生' },
        { key: 'subject', label: '学科', type: 'select', options: SUBJECTS, required: true },
        { key: 'level', label: '当前水平', type: 'select', options: LEVELS, required: true },
        { key: 'teacher', label: '帮扶教师', required: true },
        { key: 'target', label: '阶段目标', required: true, placeholder: '如 期末达到班级均分以上' },
        { key: 'reviewDate', label: '复盘日期', type: 'date' },
        { key: 'measure', label: '帮扶措施', type: 'textarea', span: 2, required: true, placeholder: '具体到频次与检查方式，如每周两次一对一辅导 + 错题复盘' },
        { key: 'status', label: '状态', type: 'select', options: STATUS },
        { key: 'note', label: '备注', placeholder: '课堂表现、家庭配合等' }
      ]
    }).then(v => {
      if (!v) return;
      if (isNew) {
        Store.insert('learning', Object.assign({ createdAt: U.today() }, v));
        Store.log('学习管理', '新增学情', Store.studentName(v.no) + '（' + v.no + '）', v.subject + '：' + v.level + '，' + v.target);
        UI.toast('已新增学情记录', 'success');
      } else {
        Store.update('learning', row.id, v);
        Store.log('学习管理', '编辑学情', Store.studentName(v.no) + '（' + v.no + '）', v.subject + '：' + v.level + ' / ' + v.status);
        UI.toast('已保存学情记录', 'success');
      }
      App.render();
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除学情记录',
      message: '即将删除「' + Store.studentName(row.no) + ' · ' + row.subject + '」的学情记录。',
      impact: '影响条数：<b>1 条</b>学情记录，删除后不可恢复。',
      danger: true
    });
    if (!ok) return;
    Store.remove('learning', row.id);
    Store.log('学习管理', '删除学情', Store.studentName(row.no), row.subject + ' ' + row.level);
    UI.toast('已删除学情记录', 'success');
    App.render();
  }

  App.modules.learning = {
    title: '学习管理',
    render(view) {
      const can = Store.canEdit('learning');
      const list = Store.list('learning');
      const weak = list.filter(l => l.level === '待提升');
      const subjectCount = U.groupBy(list, l => l.subject);

      view.innerHTML = UI.pageHead('学习管理',
        '记录学科学情、帮扶措施与复盘节点，与作业、成绩模块联动分析。',
        UI.exportWrap('learnExport') + (can ? '<button class="btn" id="addLearn">新增学情</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '学情记录', value: list.length, unit: '条', foot: '覆盖学生 ' + U.unique(list.map(l => l.no)).length + ' 人', icon: App.icon('book', 20) }) +
        UI.stat({ label: '待提升', value: weak.length, unit: '条', foot: '需重点帮扶', icon: App.icon('alert', 20), tone: 'amber' }) +
        UI.stat({ label: '覆盖学科', value: U.unique(list.map(l => l.subject)).length, unit: '门', foot: '语文/数学/英语等', icon: App.icon('list', 20), tone: 'slate' }) +
        UI.stat({ label: '已完成帮扶', value: list.filter(l => l.status === '已完成').length, unit: '条', foot: '可转入常态跟踪', icon: App.icon('check', 20), tone: 'teal' }) +
        '</div>' +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>学科待提升分布</h3><span class="sub">按记录条数</span></div>' +
        UI.barRows(SUBJECTS.map(s => ({ label: s, value: (subjectCount[s] || []).filter(x => x.level === '待提升').length, text: (subjectCount[s] || []).filter(x => x.level === '待提升').length + ' 条', tone: 'amber' })), { max: Math.max.apply(null, SUBJECTS.map(s => (subjectCount[s] || []).filter(x => x.level === '待提升').length).concat([1])) }) +
        '</div>' +
        '<div class="card"><div class="card-head"><h3>重点帮扶对象</h3><span class="sub">待提升学生</span></div>' +
        '<div class="mini-list">' + (weak.slice(0, 5).map(l =>
          '<div class="mini-item"><span class="mini-dot"></span><span class="mini-main"><span class="mini-title">' + U.esc(Store.studentName(l.no)) + ' · ' + U.esc(l.subject) + '</span>' +
          '<span class="mini-sub">' + U.esc(l.measure) + ' · 复盘 ' + U.esc(l.reviewDate || '待定') + '</span></span><span class="badge amber">待提升</span></div>'
        ).join('') || '<div class="muted">暂无待提升记录</div>') + '</div></div></div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，学习管理仅可查看。</div></div>') +
        '<div id="learnTable"></div>';

      const dt = UI.dataTable(view.querySelector('#learnTable'), {
        collection: 'learning',
        logModule: '学习管理',
        rows: () => Store.list('learning'),
        search: { keys: ['no', 'measure', 'teacher', 'target'], placeholder: '搜索学号 / 措施 / 教师' },
        filters: [
          { key: 'subject', label: '学科', options: SUBJECTS },
          { key: 'level', label: '水平', options: LEVELS },
          { key: 'status', label: '状态', options: STATUS }
        ],
        sort: { default: { key: 'reviewDate', dir: 'asc' } },
        columns: [
          { key: 'no', label: '学生', sort: true, width: '150px', render: r => '<div class="cell-title">' + U.esc(Store.studentName(r.no)) + '</div><div class="cell-sub">' + U.esc(r.no) + '</div>' },
          { key: 'subject', label: '学科', width: '80px' },
          { key: 'level', label: '当前水平', width: '100px', render: r => '<span class="badge ' + (r.level === '待提升' ? 'amber' : (r.level === '优秀' ? 'teal' : 'blue')) + '">' + U.esc(r.level) + '</span>' },
          { key: 'target', label: '阶段目标', render: r => '<span class="ellipsis" title="' + U.esc(r.target) + '">' + U.esc(r.target) + '</span>' },
          { key: 'measure', label: '帮扶措施', width: '240px', render: r => '<span class="ellipsis" title="' + U.esc(r.measure) + '">' + U.esc(r.measure) + '</span>' },
          { key: 'teacher', label: '教师', width: '90px' },
          { key: 'reviewDate', label: '复盘日期', sort: true, width: '110px' },
          { key: 'status', label: '状态', width: '90px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' }
        ],
        selectable: can,
        actions: can ? [{ label: '新增学情', primary: true, onClick: () => form(null) }] : [],
        rowActions: r => can
          ? [{ label: '编辑', onClick: () => form(r) }, { label: '删除', danger: true, onClick: () => remove(r) }]
          : [{ label: '查看', onClick: () => UI.drawer({ title: Store.studentName(r.no) + ' · ' + r.subject, subtitle: r.level + ' · ' + r.teacher, body: '<div class="section-title">阶段目标</div><p>' + U.esc(r.target) + '</p><div class="section-title">帮扶措施</div><p>' + U.esc(r.measure) + '</p>' + UI.kv([['复盘日期', r.reviewDate], ['状态', r.status], ['备注', r.note || '—']]) }) }],
        onBatchDelete(ids) {
          Store.removeMany('learning', ids);
          Store.log('学习管理', '批量删除', ids.length + ' 条学情', '影响 ' + ids.length + ' 条记录');
        },
        afterChange: () => App.render(),
        empty: {
          title: '还没有学情记录',
          desc: '为薄弱学科建立一条学情记录，写清当前水平、帮扶措施与复盘日期，便于持续跟踪。',
          actionLabel: can ? '新增第一条学情' : '',
          action: can ? () => form(null) : null
        }
      });

      const add = view.querySelector('#addLearn');
      if (add) add.onclick = () => form(null);

      UI.bindExport(view.querySelector('#learnExport'), {
        module: '学习管理',
        object: '学情帮扶台账',
        build(kind) {
          const rows = dt ? dt.getRows() : Store.list('learning');
          if (!rows.length) return null;
          return {
            title: '学科学情与帮扶台账',
            subtitle: Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['记录人', Store.role().owner], ['记录数', rows.length + ' 条']],
            columns: [
              { label: '学号', width: 12 }, { label: '姓名', width: 10 }, { label: '学科', width: 8 },
              { label: '当前水平', width: 10 }, { label: '阶段目标', width: 24 }, { label: '帮扶措施', width: 30 },
              { label: '教师', width: 9 }, { label: '复盘日期', width: 12 }, { label: '状态', width: 8 }
            ],
            rows: rows.map(r => [r.no, Store.studentName(r.no), r.subject, r.level, r.target, r.measure, r.teacher, r.reviewDate, r.status]),
            summary: ['共 ' + rows.length + ' 条学情记录，其中待提升 ' + rows.filter(r => r.level === '待提升').length + ' 条，已完成帮扶 ' + rows.filter(r => r.status === '已完成').length + ' 条。'],
            signature: ['班主任签字：________________', '学科教师签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
