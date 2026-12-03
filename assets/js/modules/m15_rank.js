/* 违纪与危机预警排行榜 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const TYPES = ['迟到', '课堂违纪', '作业未交', '仪容仪表', '自习讲话', '手机违规', '宿舍违纪', '卫生不达标', '课间追逐', '其他'];
  const LEVELS = ['一般', '较重', '严重'];
  const HANDLE = ['未处理', '已处理'];

  function markHandled(no) {
    const pending = Store.filter('violations', v => v.no === no && v.handle === '未处理');
    if (!pending.length) return 0;
    pending.forEach(v => {
      v.handle = '已处理';
      v.handler = Store.settings.teacherName;
      v.handledAt = U.now();
    });
    Store.save();
    Store.log('违纪与危机预警', '标记已处理', Store.studentName(no) + '（' + no + '）', '共处理 ' + pending.length + ' 条违纪记录');
    return pending.length;
  }

  function violationForm(row) {
    const isNew = !row;
    UI.form({
      title: isNew ? '登记违纪记录' : '编辑违纪记录',
      subtitle: '违纪记录与操行扣分、危机预警联动，请如实填写事实',
      values: row || { no: '', date: U.today(), type: '迟到', level: '一般', detail: '', score: 2, handle: '未处理', handler: '' },
      fields: [
        { key: 'no', label: '学生', type: 'select', options: App.studentOptions(), required: true, placeholder: '按学号选择学生' },
        { key: 'date', label: '发生日期', type: 'date', required: true },
        { key: 'type', label: '违纪类型', type: 'select', options: TYPES, required: true },
        { key: 'level', label: '严重程度', type: 'select', options: LEVELS, required: true },
        { key: 'score', label: '扣分', type: 'number', min: 0.5, step: 0.5, required: true },
        { key: 'handle', label: '处理状态', type: 'select', options: HANDLE, required: true },
        { key: 'detail', label: '事实描述', type: 'textarea', span: 2, required: true, placeholder: '写清时间、地点、经过与已采取的教育措施' },
        { key: 'handler', label: '处理人', hint: '处理完成后填写' }
      ]
    }).then(v => {
      if (!v) return;
      v.score = Number(v.score);
      if (isNew) {
        Store.insert('violations', Object.assign({ createdAt: U.now() }, v));
        Store.log('违纪与危机预警', '登记违纪', Store.studentName(v.no) + '（' + v.no + '）', v.type + ' · ' + v.level + ' · 扣 ' + v.score + ' 分');
        Store.pushMessage({
          type: '预警',
          title: Store.studentName(v.no) + ' 新增违纪记录',
          content: v.type + '（' + v.level + '）：' + v.detail + '，请及时跟进处理。',
          from: '违纪登记',
          link: 'rank'
        });
        UI.toast('已登记违纪记录并推送预警消息', 'success');
      } else {
        Store.update('violations', row.id, v);
        Store.log('违纪与危机预警', '编辑违纪', Store.studentName(v.no) + '（' + v.no + '）', v.type + ' · ' + v.handle);
        UI.toast('已保存违纪记录', 'success');
      }
      App.render();
    });
  }

  function studentViolations(no, onChange) {
    const stu = Store.student(no);
    const list = Store.filter('violations', v => v.no === no).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const risk = Store.riskList().find(x => x.no === no);
    const pending = list.filter(v => v.handle === '未处理').length;
    UI.drawer({
      title: (stu ? stu.name : no) + ' · 违纪与预警明细',
      subtitle: '风险分 ' + (risk ? risk.riskScore : 0) + ' · ' + (risk && risk.level ? risk.level : '未达预警线'),
      body: '<div class="detail-head"><div class="detail-avatar">' + U.esc(U.initials(stu ? stu.name : no)) + '</div>' +
        '<div><div class="detail-name">' + U.esc(stu ? stu.name : no) + '</div>' +
        '<div class="detail-sub">' + U.esc(no) + ' · 违纪 ' + list.length + ' 次 · 未处理 ' + pending + ' 次</div></div>' +
        '<div style="margin-left:auto">' + (risk && risk.level ? '<span class="badge ' + risk.tone + '">' + risk.level + '</span>' : '<span class="badge gray">正常</span>') + '</div></div>' +
        (list.length
          ? '<div class="table-wrap"><table class="table"><thead><tr><th>日期</th><th>类型</th><th>程度</th><th>事实描述</th><th>扣分</th><th>状态</th></tr></thead><tbody>' +
          list.map(v => '<tr><td>' + U.esc(v.date) + '</td><td>' + U.esc(v.type) + '</td><td>' + U.esc(v.level) + '</td>' +
            '<td>' + U.esc(v.detail) + '</td><td>' + v.score + '</td><td><span class="badge ' + U.statusTone(v.handle) + '">' + U.esc(v.handle) + '</span></td></tr>').join('') +
          '</tbody></table></div>'
          : '<p class="muted">该生暂无违纪记录，请继续保持。</p>') +
        '<div class="notice" style="margin-top:16px">' + App.icon('alert', 18) + '<div>风险分算法：违纪次数×3 + 严重违纪×2 + 操行扣分×0.6。≥20 红色预警，≥11 黄色预警，≥4 蓝色提示。</div></div>',
      footer: '<button class="btn" data-close>关闭</button>' +
        (pending ? '<button class="btn" data-handle>全部标为已处理</button>' : '') +
        '<button class="btn btn-primary" data-add>登记新违纪</button>',
      onMount(el, close) {
        const h = el.querySelector('[data-handle]');
        if (h) h.onclick = async () => {
          const ok = await UI.confirm({
            title: '批量处理违纪记录',
            message: '即将把 ' + (stu ? stu.name : no) + ' 的 ' + pending + ' 条未处理违纪标记为已处理。',
            impact: '影响条数：<b>' + pending + '</b> 条违纪记录，处理后预警排行榜状态同步更新。',
            confirmText: '确认处理'
          });
          if (!ok) return;
          const n = markHandled(no);
          close();
          UI.toast('已处理 ' + n + ' 条违纪记录', 'success');
          if (onChange) onChange(); else App.render();
        };
        el.querySelector('[data-add]').onclick = () => { close(); violationForm({ no }); };
      }
    });
  }

  async function removeViolation(row) {
    const ok = await UI.confirm({
      title: '删除违纪记录',
      message: '即将删除「' + Store.studentName(row.no) + ' · ' + row.type + '」。',
      impact: '影响条数：<b>1 条</b>违纪记录，风险分与预警等级将同步变化。',
      danger: true
    });
    if (!ok) return;
    Store.remove('violations', row.id);
    Store.log('违纪与危机预警', '删除违纪', Store.studentName(row.no) + '（' + row.no + '）', row.type + ' · ' + row.level);
    UI.toast('已删除违纪记录', 'success');
    App.render();
  }

  App.modules.rank = {
    title: '违纪与危机预警排行榜',
    render(view) {
      const can = Store.canEdit('rank');
      const risk = Store.riskList();
      const red = risk.filter(r => r.level === '红色预警');
      const yellow = risk.filter(r => r.level === '黄色预警');
      const blue = risk.filter(r => r.level === '蓝色提示');
      const violations = Store.list('violations');
      const pending = violations.filter(v => v.handle === '未处理');

      view.innerHTML = UI.pageHead('违纪与危机预警排行榜',
        '按违纪次数、严重程度与操行扣分计算风险分，自动生成红/黄/蓝三级预警，支持逐条处理与留痕。',
        UI.exportWrap('rankExport') + (can ? '<button class="btn btn-primary" id="addVio">登记违纪</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '红色预警', value: red.length, unit: '人', foot: '风险分 ≥ 20，需立即干预', icon: App.icon('alert', 20), tone: 'rose' }) +
        UI.stat({ label: '黄色预警', value: yellow.length, unit: '人', foot: '风险分 11-19，建议本周约谈', icon: App.icon('alert', 20), tone: 'amber' }) +
        UI.stat({ label: '蓝色提示', value: blue.length, unit: '人', foot: '风险分 4-10，持续关注', icon: App.icon('flag', 20), tone: 'blue' }) +
        UI.stat({ label: '未处理违纪', value: pending.length, unit: '条', foot: '共登记 ' + violations.length + ' 条', icon: App.icon('clipboard', 20), tone: pending.length ? 'slate' : 'teal' }) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，可查看预警排行榜，违纪登记与处理由班主任完成。</div></div>') +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>重点关注排行榜</h3><span class="sub">TOP ' + Math.min(8, risk.length) + ' · 按风险分</span></div>' +
        (risk.length
          ? '<div class="rank-list">' + risk.slice(0, 8).map((r, i) =>
            '<div class="rank-item" data-no="' + U.esc(r.no) + '" style="cursor:pointer">' +
            '<div class="rank-no ' + (i < 3 ? 'top' : '') + '">' + (i + 1) + '</div>' +
            '<div><div class="rank-name">' + U.esc(r.name) + ' <span class="badge ' + r.tone + '">' + r.level + '</span></div>' +
            '<div style="font-size:14px;color:var(--muted)">违纪 ' + r.violations + ' 次 · 待处理 ' + r.pending + ' 次 · 扣分 ' + r.minus + '</div></div>' +
            '<div><div class="progress"><i class="rose" style="width:' + Math.min(100, r.riskScore * 4) + '%"></i></div></div>' +
            '<div class="rank-val">' + r.riskScore + '</div></div>').join('') + '</div>'
          : '<p class="muted" style="padding:8px 0">当前没有达到预警线的学生，班级状态良好。</p>') +
        '</div>' +
        '<div class="card"><div class="card-head"><h3>预警处置建议</h3><span class="sub">按等级执行</span></div>' +
        '<div class="timeline">' +
        '<div class="tl-item rose"><div class="tl-time">红色预警</div><div class="tl-title">24 小时内启动干预</div><div class="tl-desc">班主任约谈 + 联系家长 + 报德育处备案，形成个案跟踪表。</div></div>' +
        '<div class="tl-item amber"><div class="tl-time">黄色预警</div><div class="tl-title">本周内完成谈话</div><div class="tl-desc">了解原因，明确改进约定，安排同伴帮扶并记录跟进。</div></div>' +
        '<div class="tl-item"><div class="tl-time">蓝色提示</div><div class="tl-title">日常关注</div><div class="tl-desc">在操行分与作业管理中持续观察，防止问题累积。</div></div>' +
        '</div></div></div>' +
        '<div class="card mb-16"><div class="card-head"><h3>预警排行榜明细</h3><span class="sub">点击行查看违纪明细</span></div><div id="rankTable"></div></div>' +
        '<div class="card"><div class="card-head"><h3>违纪记录台账</h3><span class="sub">全部违纪事实与处理状态</span></div><div id="vioTable"></div></div>';

      const add = view.querySelector('#addVio');
      if (add) add.onclick = () => violationForm(null);

      const dt = UI.dataTable(view.querySelector('#rankTable'), {
        collection: 'violations',
        logModule: '违纪与危机预警',
        rows: () => Store.riskList(),
        rowId: r => r.no,
        search: { keys: ['no', 'name'], placeholder: '搜索学号 / 姓名' },
        filters: [
          { key: 'level', label: '预警等级', options: ['红色预警', '黄色预警', '蓝色提示'] },
          { key: 'status', label: '处理状态', options: ['未处理', '已处理'] }
        ],
        sort: { default: { key: 'riskScore', dir: 'desc' } },
        columns: [
          { key: 'name', label: '学生', width: '150px', render: (r, i) => '<div class="cell-title">' + U.esc(r.name) + '</div><div class="cell-sub">' + U.esc(r.no) + '</div>' },
          { key: 'violations', label: '违纪次数', width: '100px', sort: true, align: 'right', render: r => r.violations + ' 次' },
          { key: 'pending', label: '待处理', width: '90px', sort: true, align: 'right', render: r => r.pending ? '<b style="color:#B04A5A">' + r.pending + '</b>' : '0' },
          { key: 'minus', label: '操行扣分', width: '100px', sort: true, align: 'right', render: r => r.minus + ' 分' },
          { key: 'total', label: '操行总分', width: '100px', align: 'right', render: r => r.total + ' 分' },
          { key: 'riskScore', label: '风险分', width: '90px', sort: true, align: 'right' },
          { key: 'level', label: '预警等级', width: '110px', render: r => '<span class="badge ' + r.tone + '">' + r.level + '</span>' },
          { key: 'status', label: '状态', width: '90px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + r.status + '</span>' }
        ],
        rowActions: r => {
          const acts = [{ label: '明细', onClick: () => studentViolations(r.no) }];
          if (can) {
            acts.push({ label: '登记', onClick: () => violationForm({ no: r.no }) });
            if (r.pending) acts.push({
              label: '标记已处理', onClick: async () => {
                const ok = await UI.confirm({
                  title: '标记违纪已处理',
                  message: '即将把 ' + r.name + ' 的 ' + r.pending + ' 条未处理违纪标记为已处理。',
                  impact: '影响条数：<b>' + r.pending + '</b> 条违纪记录。',
                  confirmText: '确认处理'
                });
                if (!ok) return;
                markHandled(r.no);
                UI.toast('已标记为已处理', 'success');
                App.render();
              }
            });
          }
          return acts;
        },
        onRowClick: r => studentViolations(r.no),
        empty: { title: '暂无预警对象', desc: '当前没有学生触发风险预警，说明违纪与操行扣分处于可控范围。' }
      });

      view.querySelectorAll('.rank-item').forEach(el => {
        el.onclick = () => studentViolations(el.getAttribute('data-no'));
      });

      const vioDt = UI.dataTable(view.querySelector('#vioTable'), {
        collection: 'violations',
        logModule: '违纪与危机预警',
        rows: () => Store.list('violations'),
        search: { keys: ['no', 'type', 'detail', 'handler'], placeholder: '搜索学号 / 类型 / 事实描述' },
        filters: [
          { key: 'type', label: '类型', options: TYPES },
          { key: 'level', label: '程度', options: LEVELS },
          { key: 'handle', label: '状态', options: HANDLE }
        ],
        sort: { default: { key: 'date', dir: 'desc' } },
        columns: [
          { key: 'date', label: '日期', width: '110px', sort: true },
          { key: 'no', label: '学生', width: '130px', render: r => '<div class="cell-title">' + U.esc(Store.studentName(r.no)) + '</div><div class="cell-sub">' + U.esc(r.no) + '</div>' },
          { key: 'type', label: '类型', width: '100px', render: r => '<span class="tag">' + U.esc(r.type) + '</span>' },
          { key: 'level', label: '程度', width: '80px', render: r => '<span class="badge ' + (r.level === '严重' ? 'rose' : (r.level === '较重' ? 'amber' : 'gray')) + '">' + U.esc(r.level) + '</span>' },
          { key: 'detail', label: '事实描述', render: r => U.esc(r.detail) },
          { key: 'score', label: '扣分', width: '70px', sort: true, align: 'right', render: r => '-' + r.score },
          { key: 'handle', label: '状态', width: '80px', render: r => '<span class="badge ' + U.statusTone(r.handle) + '">' + U.esc(r.handle) + '</span>' },
          { key: 'handler', label: '处理人', width: '100px', render: r => r.handler || '<span class="muted">—</span>' }
        ],
        selectable: can,
        actions: can ? [{ label: '登记违纪', primary: true, onClick: () => violationForm(null) }] : [],
        rowActions: r => can
          ? [{ label: '编辑', onClick: () => violationForm(r) }, { label: '删除', danger: true, onClick: () => removeViolation(r) }]
          : [{ label: '查看', onClick: () => studentViolations(r.no) }],
        onBatchDelete(ids) {
          Store.removeMany('violations', ids);
          Store.log('违纪与危机预警', '批量删除', ids.length + ' 条违纪记录', '影响 ' + ids.length + ' 条记录，风险分同步变化');
        },
        empty: {
          title: '还没有违纪记录',
          desc: '当出现迟到、课堂违纪、作业未交等情况时登记违纪，系统会自动计算风险分并生成预警。',
          actionLabel: can ? '登记第一条违纪' : '',
          action: can ? () => violationForm(null) : null
        }
      });

      UI.bindExport(view.querySelector('#rankExport'), {
        module: '违纪与危机预警',
        object: '预警排行榜',
        build() {
          const rows = dt ? dt.getRows() : risk;
          if (!rows.length) return null;
          return {
            title: '违纪与危机预警排行榜',
            subtitle: Store.settings.school + ' · ' + Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['预警人数', rows.length + ' 人'], ['未处理违纪', pending.length + ' 条'], ['导出人', Store.role().owner]],
            columns: [
              { label: '排名', width: 8 }, { label: '学号', width: 13 }, { label: '姓名', width: 11 },
              { label: '违纪次数', width: 10 }, { label: '待处理', width: 9 }, { label: '操行扣分', width: 10 },
              { label: '操行总分', width: 10 }, { label: '风险分', width: 9 }, { label: '预警等级', width: 12 }
            ],
            rows: rows.map((r, i) => [i + 1, r.no, r.name, r.violations, r.pending, r.minus, r.total, r.riskScore, r.level]),
            summary: ['共 ' + rows.length + ' 人触发预警：红色 ' + red.length + ' 人、黄色 ' + yellow.length + ' 人、蓝色 ' + blue.length + ' 人；未处理违纪 ' + pending.length + ' 条。'],
            signature: ['班主任签字：________________', '德育处主任签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
