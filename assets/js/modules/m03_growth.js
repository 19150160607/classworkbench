/* 成长规划管理 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const TYPES = ['学业提升', '习惯养成', '兴趣发展', '升学准备'];
  const STATUS = ['未开始', '进行中', '已完成'];

  function form(row) {
    const isNew = !row;
    return UI.form({
      title: isNew ? '新增成长规划' : '编辑成长规划',
      subtitle: '规划与学生档案通过学号关联，不重复录入学生信息',
      values: row || { period: '2026-2027学年第一学期', stage: '高一上学期', goalType: '学业提升', progress: 0, status: '进行中', mentor: Store.settings.teacherName, reviewDate: U.addDays(U.today(), 14) },
      fields: [
        { key: 'no', label: '学生', type: 'select', required: true, options: App.studentOptions(), placeholder: '请选择学生（按学号）' },
        { key: 'goalType', label: '目标类型', type: 'select', options: TYPES, required: true },
        { key: 'period', label: '规划周期', required: true },
        { key: 'stage', label: '阶段', type: 'select', options: ['高一上学期', '高一下学期', '高二上学期', '高二下学期', '高三上学期', '高三下学期'] },
        { key: 'goal', label: '成长目标', type: 'textarea', span: 2, required: true, placeholder: '目标需可观察、可衡量，例如：期末总分进入班级前 15 名' },
        { key: 'mentor', label: '指导教师', required: true },
        { key: 'progress', label: '完成进度（%）', type: 'number', min: 0, max: 100 },
        { key: 'reviewDate', label: '下次检视日期', type: 'date' },
        { key: 'status', label: '状态', type: 'select', options: STATUS },
        { key: 'measures', label: '落实措施', type: 'textarea', span: 2, placeholder: '每周/双周的具体行动与检查方式' }
      ],
      validate(v) {
        if (v.progress < 0 || v.progress > 100) return '完成进度需在 0-100 之间';
        return '';
      }
    }).then(v => {
      if (!v) return;
      if (isNew) {
        Store.insert('growth', Object.assign({ createdAt: U.today() }, v));
        Store.log('成长规划管理', '新增规划', Store.studentName(v.no) + '（' + v.no + '）', v.goalType + '：' + v.goal);
        UI.toast('已新增成长规划', 'success');
      } else {
        Store.update('growth', row.id, v);
        Store.log('成长规划管理', '编辑规划', Store.studentName(v.no) + '（' + v.no + '）', '更新目标与进度至 ' + v.progress + '%');
        UI.toast('已保存成长规划', 'success');
      }
      App.render();
    });
  }

  function updateProgress(row) {
    UI.form({
      title: '更新成长规划进度',
      subtitle: Store.studentName(row.no) + ' · ' + row.goalType,
      values: { progress: row.progress, status: row.status, reviewNote: row.reviewNote || '', reviewDate: row.reviewDate },
      fields: [
        { key: 'progress', label: '完成进度（%）', type: 'number', min: 0, max: 100, required: true },
        { key: 'status', label: '状态', type: 'select', options: STATUS, required: true },
        { key: 'reviewDate', label: '下次检视日期', type: 'date' },
        { key: 'reviewNote', label: '本次检视记录', type: 'textarea', span: 2, placeholder: '记录本次检视发现、调整与下一步安排' }
      ]
    }).then(v => {
      if (!v) return;
      Store.update('growth', row.id, Object.assign({}, v, { lastReview: U.today() }));
      Store.log('成长规划管理', '检视规划', Store.studentName(row.no) + '（' + row.no + '）', '进度更新为 ' + v.progress + '%，' + v.status);
      UI.toast('已更新进度并记录检视', 'success');
      App.render();
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除成长规划',
      message: '即将删除「' + Store.studentName(row.no) + '」的「' + row.goalType + '」规划。',
      impact: '影响条数：<b>1 条</b>成长规划记录。删除后不可恢复，学生档案不受影响。',
      danger: true
    });
    if (!ok) return;
    Store.remove('growth', row.id);
    Store.log('成长规划管理', '删除规划', Store.studentName(row.no), row.goalType + '：' + row.goal);
    UI.toast('已删除成长规划', 'success');
    App.render();
  }

  App.modules.growth = {
    title: '成长规划管理',
    render(view) {
      const can = Store.canEdit('growth');
      const list = Store.list('growth');
      const avg = list.length ? Math.round(U.sum(list, g => g.progress) / list.length) : 0;
      const upcoming = list.filter(g => g.reviewDate && U.daysBetween(U.today(), g.reviewDate) >= 0 && U.daysBetween(U.today(), g.reviewDate) <= 7);

      view.innerHTML = UI.pageHead('成长规划管理',
        '为每名学生建立可观察、可检视的成长目标，进度与导师跟进留痕。',
        UI.exportWrap('growthExport') + (can ? '<button class="btn" id="addGrowth">新增规划</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '规划总数', value: list.length, unit: '条', foot: '覆盖学生 ' + U.unique(list.map(g => g.no)).length + ' 人', icon: App.icon('target', 20) }) +
        UI.stat({ label: '平均完成度', value: avg, unit: '%', foot: '按全部规划计算', icon: App.icon('chart', 20), tone: 'teal' }) +
        UI.stat({ label: '7 日内待检视', value: upcoming.length, unit: '条', foot: '需安排面谈或自查', icon: App.icon('alert', 20), tone: 'amber' }) +
        UI.stat({ label: '已完成', value: list.filter(g => g.status === '已完成').length, unit: '条', foot: '可归档为成长案例', icon: App.icon('check', 20), tone: 'slate' }) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，仅可查看成长规划。</div></div>') +
        '<div id="growthTable"></div>';

      const dt = UI.dataTable(view.querySelector('#growthTable'), {
        collection: 'growth',
        logModule: '成长规划管理',
        rows: () => Store.list('growth'),
        search: { keys: ['no', 'goal', 'mentor'], placeholder: '搜索学号 / 目标关键词 / 导师' },
        filters: [
          { key: 'goalType', label: '目标类型', options: TYPES },
          { key: 'status', label: '状态', options: STATUS }
        ],
        sort: { default: { key: 'reviewDate', dir: 'asc' } },
        columns: [
          { key: 'no', label: '学生', sort: true, width: '150px', render: r => '<div class="cell-title">' + U.esc(Store.studentName(r.no)) + '</div><div class="cell-sub">' + U.esc(r.no) + '</div>' },
          { key: 'goalType', label: '目标类型', width: '100px', render: r => '<span class="tag">' + U.esc(r.goalType) + '</span>' },
          { key: 'goal', label: '成长目标', render: r => '<span class="ellipsis" title="' + U.esc(r.goal) + '">' + U.esc(r.goal) + '</span>' },
          { key: 'progress', label: '完成度', width: '150px', sort: true, render: r => '<div class="row" style="gap:8px">' + U.progress(r.progress) + '<span style="width:38px">' + r.progress + '%</span></div>' },
          { key: 'mentor', label: '导师', width: '90px' },
          { key: 'reviewDate', label: '下次检视', sort: true, width: '110px', render: r => r.reviewDate || '—' },
          { key: 'status', label: '状态', width: '90px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' }
        ],
        selectable: can,
        actions: can ? [{ label: '新增规划', primary: true, onClick: () => form(null) }] : [],
        rowActions: r => {
          const acts = [];
          if (can) {
            acts.push({ label: '更新进度', onClick: () => updateProgress(r) });
            acts.push({ label: '编辑', onClick: () => form(r) });
            acts.push({ label: '删除', danger: true, onClick: () => remove(r) });
          } else {
            acts.push({ label: '查看', onClick: () => UI.drawer({ title: '成长规划详情', subtitle: Store.studentName(r.no), body: '<div class="section-title">目标</div><p>' + U.esc(r.goal) + '</p><div class="section-title">措施</div><p>' + U.esc(r.measures) + '</p>' + UI.kv([['导师', r.mentor], ['阶段', r.stage], ['状态', r.status], ['进度', r.progress + '%'], ['下次检视', r.reviewDate]]) }) });
          }
          return acts;
        },
        onBatchDelete(ids) {
          Store.removeMany('growth', ids);
          Store.log('成长规划管理', '批量删除', ids.length + ' 条规划', '影响 ' + ids.length + ' 条记录');
        },
        afterChange: () => App.render(),
        empty: {
          title: '还没有成长规划',
          desc: '为每名学生设定一个可衡量的阶段目标，例如"期末总分进入班级前 15 名"，并约定检视日期。',
          actionLabel: can ? '新增第一条规划' : '',
          action: can ? () => form(null) : null
        }
      });

      const add = view.querySelector('#addGrowth');
      if (add) add.onclick = () => form(null);

      UI.bindExport(view.querySelector('#growthExport'), {
        module: '成长规划管理',
        object: '成长规划台账',
        build(kind) {
          const rows = dt ? dt.getRows() : Store.list('growth');
          if (!rows.length) return null;
          return {
            title: '学生成长规划台账',
            subtitle: Store.settings.className + ' · 共 ' + rows.length + ' 条规划',
            meta: [['统计周期', '截至 ' + U.today()], ['记录人', Store.role().owner], ['平均完成度', avg + '%']],
            columns: [
              { label: '学号', width: 12 }, { label: '姓名', width: 10 }, { label: '目标类型', width: 12 },
              { label: '成长目标', width: 32 }, { label: '完成度', width: 10 }, { label: '导师', width: 10 },
              { label: '下次检视', width: 12 }, { label: '状态', width: 10 }
            ],
            rows: rows.map(r => kind === 'xlsx'
              ? [r.no, Store.studentName(r.no), r.goalType, r.goal, r.progress, r.mentor, r.reviewDate, r.status]
              : [r.no, Store.studentName(r.no), r.goalType, r.goal, r.progress + '%', r.mentor, r.reviewDate, r.status]),
            summary: ['共 ' + rows.length + ' 条规划，平均完成度 ' + avg + '%，其中已完成 ' + rows.filter(r => r.status === '已完成').length + ' 条。'],
            signature: ['班主任签字：________________', '年级组长签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
