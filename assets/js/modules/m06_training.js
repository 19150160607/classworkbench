/* 培训项目 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const TYPES = ['班主任培训', '学科教研', '心理健康', '安全教育', '家校共育', '升学指导', '德育管理'];
  const STATUS = ['未开始', '进行中', '已完成'];

  function form(row) {
    const isNew = !row;
    return UI.form({
      title: isNew ? '新增培训项目' : '编辑培训项目',
      subtitle: '记录培训学时、学分与参与对象，作为教师继续教育档案依据',
      values: row || { type: '班主任培训', status: '未开始', start: U.today(), end: U.today(), hours: 8, credit: 1 },
      fields: [
        { key: 'name', label: '项目名称', required: true, span: 2, placeholder: '如 班级安全管理实务' },
        { key: 'type', label: '项目类型', type: 'select', options: TYPES, required: true },
        { key: 'organizer', label: '主办单位', required: true },
        { key: 'start', label: '开始日期', type: 'date', required: true },
        { key: 'end', label: '结束日期', type: 'date', required: true },
        { key: 'hours', label: '学时', type: 'number', min: 1, required: true },
        { key: 'credit', label: '学分', type: 'number', min: 0, step: 0.5, required: true },
        { key: 'participants', label: '参与对象', required: true, placeholder: '如 全体班主任' },
        { key: 'status', label: '状态', type: 'select', options: STATUS },
        { key: 'note', label: '备注 / 结业要求', type: 'textarea', span: 2 }
      ],
      validate(v) {
        if (v.end < v.start) return '结束日期不能早于开始日期';
        return '';
      }
    }).then(v => {
      if (!v) return;
      if (isNew) {
        Store.insert('trainings', v);
        Store.log('培训项目', '新增项目', v.name, v.type + '，' + v.hours + ' 学时');
        UI.toast('已新增培训项目', 'success');
      } else {
        Store.update('trainings', row.id, v);
        Store.log('培训项目', '编辑项目', v.name, '状态：' + v.status);
        UI.toast('已保存培训项目', 'success');
      }
      App.render();
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除培训项目',
      message: '即将删除「' + row.name + '」。',
      impact: '影响条数：<b>1 条</b>培训项目，删除后不可恢复，已统计学时将同步变化。',
      danger: true
    });
    if (!ok) return;
    Store.remove('trainings', row.id);
    Store.log('培训项目', '删除项目', row.name, row.type);
    UI.toast('已删除培训项目', 'success');
    App.render();
  }

  App.modules.training = {
    title: '培训项目',
    render(view) {
      const can = Store.canEdit('training');
      const list = Store.list('trainings');
      const totalHours = U.sum(list, t => t.hours);
      const totalCredit = Math.round(U.sum(list, t => t.credit) * 10) / 10;
      const doing = list.filter(t => t.status === '进行中');
      const typeCount = U.groupBy(list, t => t.type);

      view.innerHTML = UI.pageHead('培训项目',
        '汇总班主任与学科教师的培训、教研项目，学时学分一键统计导出。',
        UI.exportWrap('trainExport') + (can ? '<button class="btn" id="addTrain">新增项目</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '培训项目', value: list.length, unit: '项', foot: '覆盖 ' + U.unique(list.map(t => t.type)).length + ' 种类型', icon: App.icon('cap', 20) }) +
        UI.stat({ label: '累计学时', value: totalHours, unit: '学时', foot: '已完成 ' + U.sum(list.filter(t => t.status === '已完成'), t => t.hours) + ' 学时', icon: App.icon('chart', 20), tone: 'teal' }) +
        UI.stat({ label: '累计学分', value: totalCredit, unit: '分', foot: '按项目认定学分汇总', icon: App.icon('star', 20), tone: 'amber' }) +
        UI.stat({ label: '进行中', value: doing.length, unit: '项', foot: doing[0] ? '最近：' + doing[0].name : '暂无', icon: App.icon('flag', 20), tone: 'slate' }) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，培训项目仅可查看。</div></div>') +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>项目类型分布</h3><span class="sub">按项目数</span></div>' +
        UI.barRows(TYPES.map(t => ({ label: t, value: (typeCount[t] || []).length, text: (typeCount[t] || []).length + ' 项' })), { max: Math.max.apply(null, TYPES.map(t => (typeCount[t] || []).length).concat([1])) }) +
        '</div>' +
        '<div class="card"><div class="card-head"><h3>近期培训安排</h3><span class="sub">按开始日期</span></div><div class="timeline">' +
        list.slice().sort((a, b) => String(b.start).localeCompare(String(a.start))).slice(0, 4).map(t =>
          '<div class="tl-item ' + (t.status === '进行中' ? 'teal' : (t.status === '未开始' ? 'amber' : '')) + '">' +
          '<div class="tl-time">' + U.esc(t.start) + (t.end !== t.start ? ' 至 ' + U.esc(t.end) : '') + '</div>' +
          '<div class="tl-title">' + U.esc(t.name) + '</div>' +
          '<div class="tl-desc">' + U.esc(t.organizer) + ' · ' + t.hours + ' 学时 · ' + U.esc(t.participants) + '</div></div>'
        ).join('') + '</div></div></div>' +
        '<div id="trainTable"></div>';

      const dt = UI.dataTable(view.querySelector('#trainTable'), {
        collection: 'trainings',
        logModule: '培训项目',
        rows: () => Store.list('trainings'),
        search: { keys: ['name', 'organizer', 'participants'], placeholder: '搜索项目 / 主办单位 / 参与对象' },
        filters: [
          { key: 'type', label: '类型', options: TYPES },
          { key: 'status', label: '状态', options: STATUS }
        ],
        sort: { default: { key: 'start', dir: 'desc' } },
        columns: [
          { key: 'name', label: '项目名称', sort: true, render: r => '<div class="cell-title">' + U.esc(r.name) + '</div><div class="cell-sub">' + U.esc(r.organizer) + '</div>' },
          { key: 'type', label: '类型', width: '110px', render: r => '<span class="tag">' + U.esc(r.type) + '</span>' },
          { key: 'start', label: '起止时间', sort: true, width: '190px', render: r => r.start + (r.end !== r.start ? ' 至 ' + r.end : '') },
          { key: 'hours', label: '学时', sort: true, width: '80px', render: r => r.hours + ' 学时' },
          { key: 'credit', label: '学分', width: '70px', render: r => r.credit + ' 分' },
          { key: 'participants', label: '参与对象', width: '150px' },
          { key: 'status', label: '状态', width: '90px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' }
        ],
        selectable: can,
        actions: can ? [{ label: '新增项目', primary: true, onClick: () => form(null) }] : [],
        rowActions: r => can
          ? [{ label: '编辑', onClick: () => form(r) }, { label: '删除', danger: true, onClick: () => remove(r) }]
          : [{ label: '查看', onClick: () => UI.drawer({ title: r.name, subtitle: r.type + ' · ' + r.organizer, body: UI.kv([['起止时间', r.start + ' 至 ' + r.end], ['学时', r.hours + ' 学时'], ['学分', r.credit + ' 分'], ['参与对象', r.participants], ['状态', r.status], ['备注', r.note || '—']]) }) }],
        onBatchDelete(ids) {
          Store.removeMany('trainings', ids);
          Store.log('培训项目', '批量删除', ids.length + ' 个项目', '影响 ' + ids.length + ' 条记录');
        },
        afterChange: () => App.render(),
        empty: {
          title: '还没有培训项目',
          desc: '录入本学期参加的班主任培训、学科教研等项目，系统会自动汇总学时与学分。',
          actionLabel: can ? '新增第一个项目' : '',
          action: can ? () => form(null) : null
        }
      });

      const add = view.querySelector('#addTrain');
      if (add) add.onclick = () => form(null);

      UI.bindExport(view.querySelector('#trainExport'), {
        module: '培训项目',
        object: '培训项目台账',
        build(kind) {
          const rows = dt ? dt.getRows() : Store.list('trainings');
          if (!rows.length) return null;
          return {
            title: '培训项目与学时学分台账',
            subtitle: Store.settings.school + ' · ' + Store.settings.year + '学年',
            meta: [['统计周期', '截至 ' + U.today()], ['记录人', Store.role().owner], ['项目数', rows.length + ' 项'], ['总学时', totalHours + ' 学时']],
            columns: [
              { label: '项目名称', width: 26 }, { label: '类型', width: 12 }, { label: '主办单位', width: 16 },
              { label: '开始', width: 11 }, { label: '结束', width: 11 }, { label: '学时', width: 8 },
              { label: '学分', width: 8 }, { label: '参与对象', width: 16 }, { label: '状态', width: 8 }
            ],
            rows: rows.map(r => [r.name, r.type, r.organizer, r.start, r.end, r.hours, r.credit, r.participants, r.status]),
            summary: ['共 ' + rows.length + ' 个项目，累计 ' + U.sum(rows, r => r.hours) + ' 学时、' + Math.round(U.sum(rows, r => r.credit) * 10) / 10 + ' 学分。'],
            signature: ['班主任签字：________________', '年级组长签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
