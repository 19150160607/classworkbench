/* 审批中心 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const A = () => App.Approval;

  App.modules.approvals = {
    title: '审批中心',
    render(view) {
      const list = Store.list('approvals');
      const pending = list.filter(a => a.status === '待审批');
      const nodeCount = role => pending.filter(a => a.currentRole === role).length;

      view.innerHTML = UI.pageHead('审批中心',
        '全校/全班审批数据总览：按类型、状态、节点检索全部流转记录。',
        UI.exportWrap('apCenterExport')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '审批总数', value: list.length, unit: '项', foot: '本学期累计', icon: App.icon('list', 20) }) +
        UI.stat({ label: '待审批', value: pending.length, unit: '项', foot: '年级组 ' + nodeCount('grade') + ' · 德育处 ' + nodeCount('moral'), icon: App.icon('send', 20), tone: 'amber' }) +
        UI.stat({ label: '已通过', value: list.filter(a => a.status === '已通过').length, unit: '项', foot: '通过率 ' + U.pct(list.filter(a => a.status === '已通过').length, list.length) + '%', icon: App.icon('check', 20), tone: 'teal' }) +
        UI.stat({ label: '已驳回', value: list.filter(a => a.status === '已驳回').length, unit: '项', foot: '需修改后重提', icon: App.icon('alert', 20), tone: 'slate' }) +
        '</div>' +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>审批节点负载</h3><span class="sub">待处理数量</span></div>' +
        UI.barRows([
          { label: '年级组长', value: nodeCount('grade'), text: nodeCount('grade') + ' 项' },
          { label: '德育处', value: nodeCount('moral'), text: nodeCount('moral') + ' 项' }
        ], { max: Math.max(nodeCount('grade'), nodeCount('moral'), 1) }) +
        '<div class="muted" style="margin-top:10px">节点顺序：班主任提交 → 年级组长 → 德育处终审</div></div>' +
        '<div class="card"><div class="card-head"><h3>审批类型分布</h3><span class="sub">全部记录</span></div>' +
        UI.barRows(A().TYPES.map(t => ({ label: t, value: list.filter(a => a.type === t).length, text: list.filter(a => a.type === t).length + ' 项' })), { max: Math.max.apply(null, A().TYPES.map(t => list.filter(a => a.type === t).length).concat([1])) }) +
        '</div></div>' +
        '<div id="apTable"></div>';

      const dt = UI.dataTable(view.querySelector('#apTable'), {
        logModule: '审批中心',
        rows: () => Store.list('approvals'),
        search: { keys: ['code', 'title', 'applicant', 'type'], placeholder: '搜索编号 / 事项 / 申请人' },
        filters: [
          { key: 'type', label: '类型', options: A().TYPES },
          { key: 'status', label: '状态', options: A().STATUS },
          { key: 'currentRole', label: '当前节点', options: [['grade', '年级组长'], ['moral', '德育处']] }
        ],
        sort: { default: { key: 'createdAt', dir: 'desc' } },
        columns: [
          { key: 'code', label: '编号', width: '160px' },
          { key: 'title', label: '事项', render: r => '<div class="cell-title">' + U.esc(r.title) + '</div><div class="cell-sub">' + U.esc(r.type) + '</div>' },
          { key: 'applicant', label: '申请人', width: '120px', render: r => U.esc(r.applicant) },
          { key: 'no', label: '关联学生', width: '110px', render: r => r.no ? U.esc(Store.studentName(r.no)) : '<span class="muted">—</span>' },
          { key: 'amount', label: '金额', width: '90px', render: r => r.amount ? '¥' + r.amount : '—' },
          {
            key: 'status', label: '节点 / 状态', width: '140px', render: r => r.status === '待审批'
              ? '<span class="badge amber">待' + U.esc(Store.roleName(r.currentRole)) + '审批</span>'
              : '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>'
          },
          { key: 'createdAt', label: '提交时间', sort: true, width: '160px' }
        ],
        rowActions: r => {
          const acts = [{ label: '详情', onClick: () => A().detail(r) }];
          if (A().actionable(r)) acts.push({ label: '处理', onClick: () => A().detail(r) });
          return acts;
        },
        onRowClick: r => A().detail(r),
        empty: { title: '暂无审批记录', desc: '在"教育审批"中发起申请后，全部流转记录会汇总到这里。' }
      });

      UI.bindExport(view.querySelector('#apCenterExport'), {
        module: '审批中心',
        object: '全校审批台账',
        build(kind) {
          const rows = dt ? dt.getRows() : Store.list('approvals');
          if (!rows.length) return null;
          return {
            title: '审批中心台账',
            subtitle: Store.settings.school + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['导出人', Store.actor()], ['记录数', rows.length + ' 项']],
            columns: [
              { label: '编号', width: 16 }, { label: '类型', width: 10 }, { label: '事项', width: 28 },
              { label: '申请人', width: 10 }, { label: '关联学生', width: 12 }, { label: '金额', width: 8 },
              { label: '当前节点', width: 12 }, { label: '状态', width: 9 }, { label: '提交时间', width: 16 }
            ],
            rows: rows.map(r => [r.code, r.type, r.title, r.applicant, r.no ? Store.studentName(r.no) : '—', r.amount || 0, r.status === '待审批' ? Store.roleName(r.currentRole) : '已结束', r.status, r.createdAt]),
            summary: ['共 ' + rows.length + ' 项审批，待审批 ' + rows.filter(r => r.status === '待审批').length + ' 项，已通过 ' + rows.filter(r => r.status === '已通过').length + ' 项。'],
            signature: ['德育处签字：________________', '年级组长签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
