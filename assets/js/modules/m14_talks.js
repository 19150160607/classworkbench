/* 学生谈话记录 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const TYPES = ['学业指导', '心理疏导', '行为纠正', '家校沟通', '生涯规划'];
  const LEVELS = ['常规', '关注', '保密'];

  function levelBadge(level) {
    return '<span class="badge ' + (level === '保密' ? 'rose' : (level === '关注' ? 'amber' : 'gray')) + '">' + level + '</span>';
  }

  function form(row) {
    const isNew = !row;
    UI.form({
      title: isNew ? '新增谈话记录' : '编辑谈话记录',
      subtitle: '记录谈话主题、过程与跟进结论，保密级记录仅班主任可查看全文',
      size: 'wide',
      values: row || {
        no: '', date: U.today(), type: '学业指导', place: '班主任办公室',
        participants: Store.settings.teacherName, theme: '', content: '', conclusion: '',
        nextDate: U.addDays(U.today(), 14), level: '常规', teacher: Store.settings.teacherName
      },
      fields: [
        { key: 'no', label: '学生', type: 'select', options: App.studentOptions(), required: true, placeholder: '按学号选择学生' },
        { key: 'date', label: '谈话日期', type: 'date', required: true },
        { key: 'type', label: '谈话类型', type: 'select', options: TYPES, required: true },
        { key: 'level', label: '保密级别', type: 'select', options: LEVELS, required: true, hint: '保密级仅班主任可见全文' },
        { key: 'place', label: '谈话地点', required: true },
        { key: 'participants', label: '参与人员', required: true, placeholder: '如 王静、学生本人、家长' },
        { key: 'theme', label: '谈话主题', required: true, span: 2, placeholder: '用一句话概括本次谈话要解决的问题' },
        { key: 'content', label: '谈话过程记录', type: 'textarea', span: 2, required: true, placeholder: '记录学生陈述、教师观察与关键事实' },
        { key: 'conclusion', label: '结论与约定', type: 'textarea', span: 2, required: true, placeholder: '写明达成的一致意见与可执行的小目标' },
        { key: 'nextDate', label: '下次跟进日期', type: 'date', required: true },
        { key: 'teacher', label: '谈话教师', required: true }
      ]
    }).then(v => {
      if (!v) return;
      if (isNew) {
        Store.insert('talks', Object.assign({ createdAt: U.now() }, v));
        Store.log('学生谈话记录', '新增谈话', Store.studentName(v.no) + '（' + v.no + '）', v.type + '：' + v.theme);
        UI.toast('谈话记录已保存', 'success');
      } else {
        Store.update('talks', row.id, v);
        Store.log('学生谈话记录', '编辑谈话', Store.studentName(v.no) + '（' + v.no + '）', v.type + '：' + v.theme);
        UI.toast('已更新谈话记录', 'success');
      }
      App.render();
    });
  }

  function detail(row) {
    const can = Store.canEdit('talks');
    const masked = row.level === '保密' && !can;
    UI.drawer({
      title: '谈话详情 · ' + Store.studentName(row.no),
      subtitle: row.date + ' · ' + row.type + ' · ' + row.level,
      body: '<div class="detail-head"><div class="detail-avatar">' + U.esc(U.initials(Store.studentName(row.no))) + '</div>' +
        '<div><div class="detail-name">' + U.esc(Store.studentName(row.no)) + '</div>' +
        '<div class="detail-sub">' + U.esc(row.no) + ' · ' + U.esc(row.place) + '</div></div>' +
        '<div style="margin-left:auto">' + levelBadge(row.level) + '</div></div>' +
        UI.kv([['谈话日期', row.date], ['谈话类型', row.type], ['参与人员', row.participants], ['谈话教师', row.teacher], ['下次跟进', row.nextDate], ['保密级别', row.level]]) +
        '<div class="section-title">谈话主题</div><p style="margin:0 0 12px">' + U.esc(row.theme) + '</p>' +
        '<div class="section-title">谈话过程记录</div><p style="margin:0 0 12px">' + (masked ? '<span class="muted">该记录为保密级，当前角色无权查看全文，请联系班主任。</span>' : U.esc(row.content)) + '</p>' +
        '<div class="section-title">结论与约定</div><p style="margin:0">' + (masked ? '<span class="muted">保密级内容已隐藏。</span>' : U.esc(row.conclusion)) + '</p>' +
        (row.level === '保密' ? '<div class="notice amber" style="margin-top:18px">' + App.icon('alert', 18) + '<div>本记录涉及学生隐私，仅用于班主任个别化教育，不得在班级公开或随意外传。</div></div>' : ''),
      footer: can
        ? '<button class="btn" data-close>关闭</button><button class="btn btn-primary" data-edit>编辑记录</button>'
        : '<button class="btn" data-close>关闭</button>',
      onMount(el, close) {
        const ed = el.querySelector('[data-edit]');
        if (ed) ed.onclick = () => { close(); form(row); };
      }
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除谈话记录',
      message: '即将删除「' + Store.studentName(row.no) + ' · ' + row.theme + '」。',
      impact: '影响条数：<b>1 条</b>谈话记录，删除后不可恢复，相关跟进提醒同步消失。',
      danger: true
    });
    if (!ok) return;
    Store.remove('talks', row.id);
    Store.log('学生谈话记录', '删除谈话', Store.studentName(row.no) + '（' + row.no + '）', row.theme);
    UI.toast('已删除谈话记录', 'success');
    App.render();
  }

  App.modules.talks = {
    title: '学生谈话记录',
    render(view) {
      const can = Store.canEdit('talks');
      const list = Store.list('talks');
      const month = U.today().slice(0, 7);
      const monthCount = list.filter(t => String(t.date).slice(0, 7) === month).length;
      const secret = list.filter(t => t.level === '保密').length;
      const follow = list.filter(t => t.nextDate >= U.today());
      const keyCount = U.groupBy(list, t => t.type);

      view.innerHTML = UI.pageHead('学生谈话记录',
        '记录个别谈话的主题、过程与跟进结论，形成学生成长档案；保密级内容仅在班主任权限下可见。',
        UI.exportWrap('talkExport') + (can ? '<button class="btn btn-primary" id="addTalk">新增谈话</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '累计谈话', value: list.length, unit: '人次', foot: '覆盖 ' + U.unique(list.map(t => t.no)).length + ' 名学生', icon: App.icon('chat', 20) }) +
        UI.stat({ label: '本月谈话', value: monthCount, unit: '人次', foot: month + ' 记录', icon: App.icon('list', 20), tone: 'blue' }) +
        UI.stat({ label: '待跟进', value: follow.length, unit: '人次', foot: '按下次跟进日期统计', icon: App.icon('flag', 20), tone: 'amber' }) +
        UI.stat({ label: '保密级记录', value: secret, unit: '条', foot: '仅班主任可查看全文', icon: App.icon('alert', 20), tone: 'slate' }) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，谈话记录仅可查看，保密级记录正文已隐藏。</div></div>') +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>谈话类型分布</h3><span class="sub">按人次统计</span></div>' +
        UI.barRows(TYPES.map(t => ({ label: t, value: (keyCount[t] || []).length, text: (keyCount[t] || []).length + ' 人次' })), { max: Math.max.apply(null, TYPES.map(t => (keyCount[t] || []).length).concat([1])) }) +
        '</div>' +
        '<div class="card"><div class="card-head"><h3>近期跟进提醒</h3><span class="sub">按跟进日期</span></div><div class="timeline">' +
        (follow.length
          ? follow.slice().sort((a, b) => String(a.nextDate).localeCompare(String(b.nextDate))).slice(0, 4).map(t =>
            '<div class="tl-item ' + (t.nextDate <= U.addDays(U.today(), 3) ? 'amber' : '') + '">' +
            '<div class="tl-time">' + U.esc(t.nextDate) + '</div>' +
            '<div class="tl-title">' + U.esc(Store.studentName(t.no)) + ' · ' + U.esc(t.type) + '</div>' +
            '<div class="tl-desc">' + U.esc(t.conclusion) + '</div></div>').join('')
          : '<p class="muted">暂无待跟进事项。</p>') +
        '</div></div></div>' +
        '<div id="talkTable"></div>';

      const add = view.querySelector('#addTalk');
      if (add) add.onclick = () => form(null);

      const dt = UI.dataTable(view.querySelector('#talkTable'), {
        collection: 'talks',
        logModule: '学生谈话记录',
        rows: () => Store.list('talks'),
        search: { keys: ['no', 'theme', 'participants', 'content', 'teacher'], placeholder: '搜索学号 / 主题 / 参与人' },
        filters: [
          { key: 'type', label: '类型', options: TYPES },
          { key: 'level', label: '级别', options: LEVELS },
          { key: 'no', label: '学生', options: Store.students().map(s => [s.no, s.name]) }
        ],
        sort: { default: { key: 'date', dir: 'desc' } },
        columns: [
          { key: 'date', label: '日期', width: '110px', sort: true },
          { key: 'no', label: '学生', width: '130px', render: r => '<div class="cell-title">' + U.esc(Store.studentName(r.no)) + '</div><div class="cell-sub">' + U.esc(r.no) + '</div>' },
          { key: 'type', label: '类型', width: '100px', render: r => '<span class="tag">' + U.esc(r.type) + '</span>' },
          { key: 'theme', label: '主题与结论', render: r => '<div class="cell-title">' + U.esc(r.theme) + '</div><div class="cell-sub">' + U.esc(r.conclusion) + '</div>' },
          { key: 'place', label: '地点', width: '130px' },
          { key: 'level', label: '级别', width: '80px', render: r => levelBadge(r.level) },
          { key: 'nextDate', label: '下次跟进', sort: true, width: '110px' }
        ],
        selectable: can,
        actions: can ? [{ label: '新增谈话', primary: true, onClick: () => form(null) }] : [],
        rowActions: r => can
          ? [
            { label: '详情', onClick: () => detail(r) },
            { label: '编辑', onClick: () => form(r) },
            { label: '删除', danger: true, onClick: () => remove(r) }
          ]
          : [{ label: '详情', onClick: () => detail(r) }],
        onRowClick: r => detail(r),
        onBatchDelete(ids) {
          Store.removeMany('talks', ids);
          Store.log('学生谈话记录', '批量删除', ids.length + ' 条谈话记录', '影响 ' + ids.length + ' 条记录');
        },
        empty: {
          title: '还没有谈话记录',
          desc: '约谈学业波动、行为偏差或情绪困扰的学生，记录主题、过程与约定，形成可追溯的教育过程。',
          actionLabel: can ? '记录第一次谈话' : '',
          action: can ? () => form(null) : null
        }
      });

      UI.bindExport(view.querySelector('#talkExport'), {
        module: '学生谈话记录',
        object: '谈话记录汇编',
        build() {
          const rows = dt ? dt.getRows() : list;
          if (!rows.length) return null;
          const masked = Store.isFamily();
          return {
            title: '学生谈话记录汇编',
            subtitle: Store.settings.school + ' · ' + Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['谈话教师', Store.settings.teacherName], ['记录数', rows.length + ' 条'], ['保密级', rows.filter(r => r.level === '保密').length + ' 条']],
            columns: [
              { label: '日期', width: 12 }, { label: '学号', width: 13 }, { label: '姓名', width: 10 },
              { label: '类型', width: 11 }, { label: '主题', width: 26 }, { label: '结论与约定', width: 30 },
              { label: '级别', width: 8 }, { label: '下次跟进', width: 12 }
            ],
            rows: rows.map(r => [r.date, r.no, Store.studentName(r.no), r.type, r.theme,
              (masked && r.level === '保密') ? '（保密内容已隐藏）' : r.conclusion, r.level, r.nextDate]),
            summary: ['共 ' + rows.length + ' 条谈话记录，覆盖 ' + U.unique(rows.map(r => r.no)).length + ' 名学生，待跟进 ' + rows.filter(r => r.nextDate >= U.today()).length + ' 人次。'],
            signature: ['谈话教师签字：________________', '德育处抽查：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
