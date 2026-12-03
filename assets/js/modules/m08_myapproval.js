/* 我的审批 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const A = () => App.Approval;

  function switchRoleHint() {
    return '<div class="card"><div class="empty"><div class="empty-ico">' + App.icon('check', 26) + '</div>' +
      '<h4>当前角色没有待审批事项</h4>' +
      '<p>「' + U.esc(Store.roleName()) + '」不是审批节点。班主任审批本班学生请假，年级组长、德育处按流程审批其他事项，系统管理员可代为处理。可切换角色查看对应待办。</p>' +
      '<div class="row" style="justify-content:center">' +
      ['grade', 'moral', 'admin'].map(k => '<button class="btn btn-soft" data-role="' + k + '">切换为' + U.esc(Store.roleName(k)) + '</button>').join('') +
      '</div></div></div>';
  }

  App.modules.myapproval = {
    title: '我的审批',
    render(view, sub) {
      const tab = sub === 'processed' ? 'processed' : 'pending';
      const pending = Store.isAdmin()
        ? Store.list('approvals').filter(a => a.status === '待审批')
        : Store.pendingApprovals();
      const processed = Store.list('approvals').filter(a =>
        (a.flow || []).some(f => f.role === Store.roleName() && (f.action === '审批通过' || f.action === '驳回')));
      const can = Store.canApprove();

      view.innerHTML = UI.pageHead('我的审批',
        '处理流转到当前角色的审批事项；审批意见自动写入流程并推送消息给申请人。',
        UI.exportWrap('myApExport')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '待我审批', value: pending.length, unit: '项', foot: '当前节点：' + (can ? U.esc(Store.roleName()) : '非审批角色'), icon: App.icon('list', 20), tone: pending.length ? 'amber' : '' }) +
        UI.stat({ label: '我已处理', value: processed.length, unit: '项', foot: '含通过与驳回', icon: App.icon('check', 20), tone: 'teal' }) +
        UI.stat({ label: '我通过', value: processed.filter(a => (a.flow || []).some(f => f.role === Store.roleName() && f.action === '审批通过')).length, unit: '项', foot: '可追溯审批意见', icon: App.icon('flag', 20) }) +
        UI.stat({ label: '我驳回', value: processed.filter(a => (a.flow || []).some(f => f.role === Store.roleName() && f.action === '驳回')).length, unit: '项', foot: '驳回需说明原因', icon: App.icon('alert', 20), tone: 'slate' }) +
        '</div>' +
        UI.tabs([{ key: 'pending', label: '待我审批（' + pending.length + '）' }, { key: 'processed', label: '已处理（' + processed.length + '）' }], tab) +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色「' + U.esc(Store.roleName()) + '」无审批权限，可通过下方按钮切换角色体验完整流程。</div></div>') +
        '<div id="myApTable"></div>' +
        (can ? '' : switchRoleHint());

      UI.bindTabs(view, key => App.go('myapproval/' + key));

      const rowsFn = () => tab === 'pending' ? pending : processed;
      const dt = UI.dataTable(view.querySelector('#myApTable'), {
        logModule: '我的审批',
        rows: rowsFn,
        search: { keys: ['code', 'title', 'type', 'applicant'], placeholder: '搜索编号 / 事项 / 申请人' },
        filters: [{ key: 'type', label: '类型', options: A().TYPES }],
        sort: { default: { key: 'createdAt', dir: 'desc' } },
        columns: [
          { key: 'code', label: '编号', width: '160px' },
          { key: 'title', label: '事项', render: r => '<div class="cell-title">' + U.esc(r.title) + '</div><div class="cell-sub">' + U.esc(r.type) + ' · ' + U.esc(r.applicant) + '</div>' },
          { key: 'no', label: '关联学生', width: '120px', render: r => r.no ? U.esc(Store.studentName(r.no)) : '<span class="muted">—</span>' },
          { key: 'start', label: '起止', width: '180px', render: r => r.start + ' 至 ' + r.end },
          { key: 'amount', label: '金额', width: '90px', render: r => r.amount ? '¥' + r.amount : '—' },
          {
            key: 'status', label: '节点 / 状态', width: '130px', render: r => r.status === '待审批'
              ? '<span class="badge amber">待' + U.esc(Store.roleName(r.currentRole)) + '审批</span>'
              : '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>'
          },
          { key: 'createdAt', label: '提交时间', sort: true, width: '160px' }
        ],
        rowActions: r => {
          const acts = [{ label: '详情', onClick: () => A().detail(r) }];
          if (A().actionable(r)) {
            acts.push({ label: '通过', onClick: () => A().handle(r, 'approve') });
            acts.push({ label: '驳回', danger: true, onClick: () => A().handle(r, 'reject') });
          }
          return acts;
        },
        onRowClick: r => A().detail(r),
        empty: tab === 'pending'
          ? {
            title: '当前没有待审批事项',
            desc: can ? '所有流转到「' + Store.roleName() + '」的审批均已处理完毕。' : '当前角色不是审批节点，可在下方切换为年级组长或德育处体验审批。',
            actionLabel: can ? '' : '',
            action: null
          }
          : { title: '还没有处理记录', desc: '处理审批后，这里会保留您的审批意见与时间，便于追溯。' }
      });

      view.querySelectorAll('[data-role]').forEach(btn => {
        btn.onclick = () => {
          const key = btn.getAttribute('data-role');
          const before = Store.roleName();
          Store.setRole(key);
          Store.log('角色管理', '切换角色', Store.roleName(), '由「' + before + '」切换为「' + Store.roleName() + '」以处理审批');
          App.render();
          UI.toast('已切换为「' + Store.roleName() + '」', 'success');
        };
      });

      UI.bindExport(view.querySelector('#myApExport'), {
        module: '我的审批',
        object: tab === 'pending' ? '待审批清单' : '已处理清单',
        build(kind) {
          const rows = dt ? dt.getRows() : rowsFn();
          if (!rows.length) return null;
          return {
            title: tab === 'pending' ? '待审批事项清单' : '审批处理记录',
            subtitle: Store.settings.className + ' · 当前角色：' + Store.roleName(),
            meta: [['统计周期', '截至 ' + U.today()], ['处理人', Store.role().owner], ['记录数', rows.length + ' 项']],
            columns: [
              { label: '编号', width: 16 }, { label: '类型', width: 10 }, { label: '事项', width: 28 },
              { label: '申请人', width: 10 }, { label: '关联学生', width: 12 }, { label: '起止', width: 20 },
              { label: '金额', width: 8 }, { label: '状态', width: 10 }
            ],
            rows: rows.map(r => [r.code, r.type, r.title, r.applicant, r.no ? Store.studentName(r.no) : '—', r.start + ' 至 ' + r.end, r.amount || 0, r.status]),
            summary: ['共 ' + rows.length + ' 项，其中待审批 ' + rows.filter(r => r.status === '待审批').length + ' 项。'],
            signature: ['审批人签字：________________', '部门盖章：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
