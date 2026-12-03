/* 教育规划 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const TYPES = ['主题班会', '德育活动', '安全教育', '心理健康', '家校共育'];
  const STATUS = ['未开始', '进行中', '已完成'];

  function form(row) {
    const isNew = !row;
    return UI.form({
      title: isNew ? '新增教育计划' : '编辑教育计划',
      subtitle: '按周落实主题班会、德育活动与安全教育，形成可检查的过程记录',
      values: row || { week: '第12周', date: U.addDays(U.today(), 3), type: '主题班会', owner: Store.settings.teacherName, status: '未开始' },
      fields: [
        { key: 'week', label: '周次', required: true, placeholder: '如 第12周' },
        { key: 'date', label: '实施日期', type: 'date', required: true },
        { key: 'theme', label: '主题', required: true, placeholder: '如 诚信考试教育' },
        { key: 'type', label: '活动类型', type: 'select', options: TYPES },
        { key: 'owner', label: '负责人', required: true },
        { key: 'status', label: '状态', type: 'select', options: STATUS },
        { key: 'target', label: '育人目标', type: 'textarea', span: 2, required: true, placeholder: '期望学生形成的认知、态度或行为' },
        { key: 'content', label: '实施内容', type: 'textarea', span: 2, placeholder: '流程安排、所需材料、评价方式' },
        { key: 'evaluation', label: '效果评估', type: 'textarea', span: 2, placeholder: '活动后填写，如学生参与度、达成情况、改进点' }
      ]
    }).then(v => {
      if (!v) return;
      if (isNew) {
        Store.insert('eduPlans', Object.assign({ createdAt: U.today() }, v));
        Store.log('教育规划', '新增计划', v.week + ' ' + v.theme, v.type + '，负责人 ' + v.owner);
        UI.toast('已新增教育计划', 'success');
      } else {
        Store.update('eduPlans', row.id, v);
        Store.log('教育规划', '编辑计划', v.week + ' ' + v.theme, '状态：' + v.status);
        UI.toast('已保存教育计划', 'success');
      }
      App.render();
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除教育计划',
      message: '即将删除「' + row.week + ' · ' + row.theme + '」。',
      impact: '影响条数：<b>1 条</b>教育计划记录，删除后不可恢复。',
      danger: true
    });
    if (!ok) return;
    Store.remove('eduPlans', row.id);
    Store.log('教育规划', '删除计划', row.theme, row.week);
    UI.toast('已删除教育计划', 'success');
    App.render();
  }

  App.modules.eduplan = {
    title: '教育规划',
    render(view) {
      const can = Store.canEdit('eduplan');
      const list = Store.list('eduPlans');
      const done = list.filter(p => p.status === '已完成');
      const upcoming = list.filter(p => p.status !== '已完成' && p.date >= U.today()).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const typeCount = U.groupBy(list, p => p.type);

      view.innerHTML = UI.pageHead('教育规划',
        '按学期编排主题班会与德育活动，计划、实施、评估三段留痕，可直接导出存档。',
        UI.exportWrap('planExport') + (can ? '<button class="btn" id="addPlan">新增计划</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '学期计划', value: list.length, unit: '项', foot: '覆盖 ' + U.unique(list.map(p => p.week)).length + ' 个教学周', icon: App.icon('compass', 20) }) +
        UI.stat({ label: '已完成', value: done.length, unit: '项', foot: '完成率 ' + U.pct(done.length, list.length) + '%', icon: App.icon('check', 20), tone: 'teal' }) +
        UI.stat({ label: '进行中', value: list.filter(p => p.status === '进行中').length, unit: '项', foot: '本周实施', icon: App.icon('flag', 20), tone: 'amber' }) +
        UI.stat({ label: '待实施', value: upcoming.length, unit: '项', foot: upcoming[0] ? '下一项：' + upcoming[0].theme : '暂无', icon: App.icon('list', 20), tone: 'slate' }) +
        '</div>' +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>下一阶段安排</h3><span class="sub">按日期排序</span></div><div class="timeline">' +
        (upcoming.slice(0, 4).map((p, i) => '<div class="tl-item ' + (p.status === '进行中' ? 'teal' : '') + '"><div class="tl-time">' + U.esc(p.date) + ' ' + U.weekdayCn(p.date) + ' · ' + U.esc(p.week) + '</div>' +
          '<div class="tl-title">' + U.esc(p.theme) + ' <span class="badge ' + U.statusTone(p.status) + '">' + U.esc(p.status) + '</span></div>' +
          '<div class="tl-desc">' + U.esc(p.type) + ' · ' + U.esc(p.owner) + ' · ' + U.esc(p.target) + '</div></div>').join('') || '<div class="muted">暂无待实施计划</div>') +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h3>活动类型分布</h3><span class="sub">共 ' + list.length + ' 项</span></div>' +
        UI.barRows(TYPES.map(t => ({ label: t, value: (typeCount[t] || []).length, text: (typeCount[t] || []).length + ' 项' })), { max: Math.max.apply(null, TYPES.map(t => (typeCount[t] || []).length).concat([1])) }) +
        '<div class="notice teal" style="margin-top:14px;margin-bottom:0">' + App.icon('check', 18) +
        '<div>每项计划实施后请在"效果评估"中填写结论，导出 Word 时会自动带入签字栏与页码。</div></div></div></div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，教育规划为只读视图。</div></div>') +
        '<div id="planTable"></div>';

      const dt = UI.dataTable(view.querySelector('#planTable'), {
        collection: 'eduPlans',
        logModule: '教育规划',
        rows: () => Store.list('eduPlans'),
        search: { keys: ['theme', 'week', 'owner', 'target'], placeholder: '搜索主题 / 周次 / 负责人' },
        filters: [
          { key: 'type', label: '类型', options: TYPES },
          { key: 'status', label: '状态', options: STATUS }
        ],
        sort: { default: { key: 'date', dir: 'desc' } },
        columns: [
          { key: 'week', label: '周次', width: '80px' },
          { key: 'date', label: '实施日期', sort: true, width: '110px' },
          { key: 'theme', label: '主题', sort: true, render: r => '<div class="cell-title">' + U.esc(r.theme) + '</div><div class="cell-sub">' + U.esc(r.target) + '</div>' },
          { key: 'type', label: '类型', width: '100px', render: r => '<span class="tag">' + U.esc(r.type) + '</span>' },
          { key: 'owner', label: '负责人', width: '100px' },
          { key: 'status', label: '状态', width: '90px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' },
          { key: 'evaluation', label: '效果评估', width: '180px', render: r => r.evaluation ? '<span class="ellipsis" title="' + U.esc(r.evaluation) + '">' + U.esc(r.evaluation) + '</span>' : '<span class="muted">待填写</span>' }
        ],
        selectable: can,
        actions: can ? [{ label: '新增计划', primary: true, onClick: () => form(null) }] : [],
        rowActions: r => can
          ? [{ label: '编辑', onClick: () => form(r) }, { label: '删除', danger: true, onClick: () => remove(r) }]
          : [{ label: '查看', onClick: () => UI.drawer({ title: r.week + ' · ' + r.theme, subtitle: r.type + ' · ' + r.owner, body: '<div class="section-title">育人目标</div><p>' + U.esc(r.target) + '</p><div class="section-title">实施内容</div><p>' + U.esc(r.content) + '</p><div class="section-title">效果评估</div><p>' + U.esc(r.evaluation || '待填写') + '</p>' }) }],
        onBatchDelete(ids) {
          Store.removeMany('eduPlans', ids);
          Store.log('教育规划', '批量删除', ids.length + ' 条计划', '影响 ' + ids.length + ' 条记录');
        },
        afterChange: () => App.render(),
        empty: {
          title: '还没有教育计划',
          desc: '建议按教学周编排主题班会与德育活动，并明确负责人、育人目标与评估方式。',
          actionLabel: can ? '新增第一项计划' : '',
          action: can ? () => form(null) : null
        }
      });

      const add = view.querySelector('#addPlan');
      if (add) add.onclick = () => form(null);

      UI.bindExport(view.querySelector('#planExport'), {
        module: '教育规划',
        object: '学期教育计划',
        build(kind) {
          const rows = dt ? dt.getRows() : Store.list('eduPlans');
          if (!rows.length) return null;
          return {
            title: '学期教育计划与实施记录',
            subtitle: Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '全学期'], ['记录人', Store.role().owner], ['计划数', rows.length + ' 项'], ['完成率', U.pct(rows.filter(r => r.status === '已完成').length, rows.length) + '%']],
            columns: [
              { label: '周次', width: 8 }, { label: '日期', width: 10 }, { label: '主题', width: 22 },
              { label: '类型', width: 10 }, { label: '负责人', width: 9 }, { label: '状态', width: 8 }, { label: '育人目标', width: 28 }
            ],
            rows: rows.map(r => [r.week, r.date, r.theme, r.type, r.owner, r.status, r.target]),
            summary: ['本学期共编排 ' + rows.length + ' 项教育计划，已完成 ' + rows.filter(r => r.status === '已完成').length + ' 项，进行中 ' + rows.filter(r => r.status === '进行中').length + ' 项。'],
            signature: ['班主任签字：________________', '德育处签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
