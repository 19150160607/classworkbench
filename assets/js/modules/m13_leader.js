/* 工作台台长（值周轮值） */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const STATUS = ['待交接', '在岗', '已完成'];
  const DUTIES = ['主持晨会与班级日志记录', '检查课间卫生与物品摆放', '汇总当日课堂纪律反馈', '协助作业收交与登记', '组织放学前 5 分钟小结', '维护讲台与多媒体设备'];

  function form(row) {
    const isNew = !row;
    const start = row ? String(row.dateRange).split(' 至 ')[0] : U.today();
    const end = row ? String(row.dateRange).split(' 至 ')[1] : U.addDays(U.today(), 6);
    UI.form({
      title: isNew ? '安排值周台长' : '编辑值周安排',
      subtitle: '每周一名学生担任工作台台长，负责班级日常事务与交接',
      values: row ? Object.assign({ start, end }, row) : {
        week: '第' + (Store.list('leaders').length + 3) + '周', start, end, no: '', duty: DUTIES[0], status: '待交接', evaluation: '', handover: ''
      },
      fields: [
        { key: 'week', label: '周次', required: true, placeholder: '如 第12周' },
        { key: 'no', label: '台长（学生）', type: 'select', options: App.studentOptions(), required: true, placeholder: '按学号选择学生' },
        { key: 'start', label: '开始日期', type: 'date', required: true },
        { key: 'end', label: '结束日期', type: 'date', required: true },
        { key: 'duty', label: '本周职责', type: 'select', options: DUTIES, required: true },
        { key: 'status', label: '状态', type: 'select', options: STATUS, required: true },
        { key: 'evaluation', label: '履职评价', type: 'textarea', span: 2, placeholder: '如 履职认真，记录完整；建议加强课间巡查' },
        { key: 'handover', label: '交接记录', type: 'textarea', span: 2, placeholder: '工作台钥匙、班级日志、值周记录交接情况' }
      ],
      validate(v) {
        if (v.end < v.start) return '结束日期不能早于开始日期';
        return '';
      }
    }).then(v => {
      if (!v) return;
      const data = {
        week: v.week, no: v.no, duty: v.duty, status: v.status,
        evaluation: v.evaluation, handover: v.handover,
        dateRange: v.start + ' 至 ' + v.end
      };
      if (isNew) {
        Store.insert('leaders', Object.assign({ createdAt: v.start }, data));
        Store.log('工作台台长', '安排值周', v.week + ' ' + Store.studentName(v.no), v.duty);
        UI.toast('已安排 ' + v.week + ' 值周台长', 'success');
      } else {
        Store.update('leaders', row.id, data);
        Store.log('工作台台长', '编辑值周', v.week + ' ' + Store.studentName(v.no), '状态：' + v.status);
        UI.toast('已保存值周安排', 'success');
      }
      App.render();
    });
  }

  function review(row) {
    UI.form({
      title: '履职评价与交接',
      subtitle: row.week + ' · ' + Store.studentName(row.no),
      values: { evaluation: row.evaluation || '', handover: row.handover || '', status: row.status },
      fields: [
        { key: 'status', label: '状态', type: 'select', options: STATUS, required: true },
        { key: 'evaluation', label: '履职评价', type: 'textarea', span: 2, required: true, placeholder: '从履职态度、记录完整性、问题反馈三方面评价' },
        { key: 'handover', label: '交接记录', type: 'textarea', span: 2, placeholder: '交接物品、未完成事项' }
      ]
    }).then(v => {
      if (!v) return;
      Store.update('leaders', row.id, v);
      Store.log('工作台台长', '履职评价', row.week + ' ' + Store.studentName(row.no), v.status + '；' + v.evaluation);
      UI.toast('评价已保存', 'success');
      App.render();
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除值周安排',
      message: '即将删除「' + row.week + ' · ' + Store.studentName(row.no) + '」的值周记录。',
      impact: '影响条数：<b>1 条</b>值周安排，删除后轮值表将出现空缺。',
      danger: true
    });
    if (!ok) return;
    Store.remove('leaders', row.id);
    Store.log('工作台台长', '删除值周', row.week, Store.studentName(row.no));
    UI.toast('已删除值周安排', 'success');
    App.render();
  }

  App.modules.leader = {
    title: '工作台台长',
    render(view) {
      const can = Store.canEdit('leader');
      const list = Store.list('leaders').slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      const current = list.find(l => l.status === '在岗') || list[list.length - 1];
      const done = list.filter(l => l.status === '已完成');
      const waiting = list.filter(l => l.status === '待交接');

      view.innerHTML = UI.pageHead('工作台台长',
        '按教学周轮值，明确每周台长职责、履职评价与交接记录，培养学生自我管理能力。',
        UI.exportWrap('leaderExport') + (can ? '<button class="btn btn-primary" id="addLeader">安排值周</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '轮值周次', value: list.length, unit: '周', foot: '覆盖 ' + U.unique(list.map(l => l.no)).length + ' 名学生', icon: App.icon('flag', 20) }) +
        UI.stat({ label: '本周台长', value: current ? Store.studentName(current.no) : '—', unit: '', foot: current ? current.week + ' · ' + current.duty : '尚未安排', icon: App.icon('user', 20), tone: 'blue' }) +
        UI.stat({ label: '已完成评价', value: done.length, unit: '周', foot: '评价完成率 ' + U.pct(done.length, list.length) + '%', icon: App.icon('check', 20), tone: 'teal' }) +
        UI.stat({ label: '待交接', value: waiting.length, unit: '周', foot: '需明确交接物品与事项', icon: App.icon('alert', 20), tone: waiting.length ? 'amber' : 'slate' }) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，值周安排仅可查看。</div></div>') +
        (current
          ? '<div class="card mb-16"><div class="card-head"><h3>本周工作台台长</h3><span class="sub">' + U.esc(current.week) + ' · ' + U.esc(current.dateRange) + '</span></div>' +
          '<div class="detail-head"><div class="detail-avatar">' + U.esc(U.initials(Store.studentName(current.no))) + '</div>' +
          '<div><div class="detail-name">' + U.esc(Store.studentName(current.no)) + '　<span class="badge ' + U.statusTone(current.status) + '">' + U.esc(current.status) + '</span></div>' +
          '<div class="detail-sub">学号 ' + U.esc(current.no) + ' · 本周职责：' + U.esc(current.duty) + '</div></div>' +
          '<div style="margin-left:auto">' + (can ? '<button class="btn btn-sm" id="reviewBtn">履职评价 / 交接</button>' : '') + '</div></div>' +
          (current.evaluation ? '<p style="margin:0" class="muted">评价：' + U.esc(current.evaluation) + '</p>' : '<p style="margin:0" class="muted">本周尚未填写履职评价。</p>') +
          '</div>'
          : '') +
        '<div id="leaderTable"></div>';

      const add = view.querySelector('#addLeader');
      if (add) add.onclick = () => form(null);
      const rv = view.querySelector('#reviewBtn');
      if (rv && current) rv.onclick = () => review(current);

      const dt = UI.dataTable(view.querySelector('#leaderTable'), {
        collection: 'leaders',
        logModule: '工作台台长',
        rows: () => Store.list('leaders').slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
        search: { keys: ['week', 'no', 'duty', 'evaluation'], placeholder: '搜索周次 / 学号 / 职责' },
        filters: [
          { key: 'status', label: '状态', options: STATUS },
          { key: 'no', label: '台长', options: Store.students().map(s => [s.no, s.name]) }
        ],
        sort: { default: { key: 'createdAt', dir: 'desc' } },
        columns: [
          { key: 'week', label: '周次', width: '90px', sort: true },
          { key: 'dateRange', label: '值周日期', width: '210px' },
          {
            key: 'no', label: '台长', width: '140px',
            render: r => '<div class="cell-title">' + U.esc(Store.studentName(r.no)) + '</div><div class="cell-sub">' + U.esc(r.no) + '</div>'
          },
          { key: 'duty', label: '本周职责', render: r => U.esc(r.duty) },
          { key: 'evaluation', label: '履职评价', render: r => r.evaluation ? U.esc(r.evaluation) : '<span class="muted">待评价</span>' },
          { key: 'status', label: '状态', width: '90px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' }
        ],
        selectable: can,
        actions: can ? [{ label: '安排值周', primary: true, onClick: () => form(null) }] : [],
        rowActions: r => can
          ? [
            { label: '评价', onClick: () => review(r) },
            { label: '编辑', onClick: () => form(r) },
            { label: '删除', danger: true, onClick: () => remove(r) }
          ]
          : [{ label: '详情', onClick: () => UI.drawer({
            title: r.week + ' · ' + Store.studentName(r.no),
            subtitle: r.dateRange + ' · ' + r.status,
            body: UI.kv([['台长', Store.studentName(r.no) + '（' + r.no + '）'], ['本周职责', r.duty], ['履职评价', r.evaluation || '待评价'], ['交接记录', r.handover || '—'], ['状态', r.status]])
          }) }],
        onRowClick: r => review(r),
        onBatchDelete(ids) {
          Store.removeMany('leaders', ids);
          Store.log('工作台台长', '批量删除', ids.length + ' 条值周安排', '影响 ' + ids.length + ' 条记录');
        },
        empty: {
          title: '还没有值周安排',
          desc: '按教学周安排学生担任工作台台长，明确职责并记录履职评价，形成班级自主管理档案。',
          actionLabel: can ? '安排第一周台长' : '',
          action: can ? () => form(null) : null
        }
      });

      UI.bindExport(view.querySelector('#leaderExport'), {
        module: '工作台台长',
        object: '值周轮值表',
        build() {
          const rows = dt ? dt.getRows() : list;
          if (!rows.length) return null;
          return {
            title: '工作台台长值周轮值表',
            subtitle: Store.settings.school + ' · ' + Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['周次', rows.length + ' 周'], ['已评价', done.length + ' 周']],
            columns: [
              { label: '周次', width: 10 }, { label: '值周日期', width: 24 }, { label: '学号', width: 13 },
              { label: '台长', width: 11 }, { label: '本周职责', width: 26 }, { label: '状态', width: 9 },
              { label: '履职评价', width: 28 }
            ],
            rows: rows.map(r => [r.week, r.dateRange, r.no, Store.studentName(r.no), r.duty, r.status, r.evaluation || '待评价']),
            summary: ['共安排 ' + rows.length + ' 周值周，已完成履职评价 ' + rows.filter(r => r.evaluation).length + ' 周，待交接 ' + rows.filter(r => r.status === '待交接').length + ' 周。'],
            signature: ['班主任签字：________________', '班长签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
