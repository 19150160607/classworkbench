/* 教育审批（发起）与审批流转公共逻辑 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const TYPES = ['学生请假', '家访备案', '班级活动', '外出研学', '资助申请', '调课申请'];
  const STATUS = ['待审批', '已通过', '已驳回', '已撤回'];
  const ORDER = ['homeroom', 'grade', 'moral'];

  const Approval = App.Approval = {
    TYPES, STATUS,
    nextRole(afterRole) {
      const i = ORDER.indexOf(afterRole);
      return i >= 0 && i < ORDER.length - 1 ? ORDER[i + 1] : '';
    },
    actionable(row) {
      return row.status === '待审批' && (Store.isAdmin() || row.currentRole === Store.roleKey());
    },
    flowHTML(row) {
      return '<div class="timeline">' + (row.flow || []).map((f, i) => {
        const tone = f.action === '驳回' ? 'rose' : (f.action === '提交申请' ? '' : 'teal');
        return '<div class="tl-item ' + tone + '"><div class="tl-time">' + U.esc(f.time) + '</div>' +
          '<div class="tl-title">' + U.esc(f.role) + ' · ' + U.esc(f.actor) + ' · ' + U.esc(f.action) + '</div>' +
          '<div class="tl-desc">' + U.esc(f.comment || '无附加意见') + '</div></div>';
      }).join('') + '</div>';
    },
    detail(row, onChange) {
      const box = UI.drawer({
        title: '审批详情 · ' + row.code,
        subtitle: row.type + ' · ' + row.title,
        body: '<div class="detail-head"><div class="detail-avatar">' + U.esc(U.initials(row.applicant)) + '</div>' +
          '<div><div class="detail-name">' + U.esc(row.title) + '</div>' +
          '<div class="detail-sub">申请人：' + U.esc(row.applicant) + ' · ' + U.esc(row.createdAt) + '</div></div>' +
          '<div style="margin-left:auto"><span class="badge ' + U.statusTone(row.status) + '">' + U.esc(row.status) + '</span></div></div>' +
          UI.kv([
            ['审批编号', row.code], ['审批类型', row.type],
            ['关联学生', row.no ? Store.studentName(row.no) + '（' + row.no + '）' : '不涉及'],
            ['起止时间', row.start + ' 至 ' + row.end],
            ['涉及金额', row.amount ? '¥ ' + row.amount : '—'],
            ['当前节点', row.status === '待审批' ? Store.roleName(row.currentRole) : '流程已结束']
          ]) +
          '<div class="section-title">申请事由</div><p style="margin:0 0 8px">' + U.esc(row.reason) + '</p>' +
          '<div class="section-title">审批流转</div>' + this.flowHTML(row),
        footer: this.actionable(row)
          ? '<button class="btn" data-close>关闭</button><button class="btn btn-danger" data-reject>驳回</button><button class="btn btn-primary" data-approve>审批通过</button>'
          : '<button class="btn" data-close>关闭</button>',
        onMount(el, close) {
          const ap = el.querySelector('[data-approve]');
          const rj = el.querySelector('[data-reject]');
          if (ap) ap.onclick = () => { close(); Approval.handle(row, 'approve', onChange); };
          if (rj) rj.onclick = () => { close(); Approval.handle(row, 'reject', onChange); };
        }
      });
      return box;
    },
    async handle(row, action, onChange) {
      const isApprove = action === 'approve';
      const v = await UI.form({
        title: isApprove ? '审批通过' : '审批驳回',
        subtitle: row.code + ' · ' + row.title,
        values: { comment: isApprove ? '同意，请按要求做好过程记录。' : '' },
        fields: [{
          key: 'comment', label: isApprove ? '审批意见' : '驳回原因', type: 'textarea', span: 2,
          required: !isApprove, placeholder: isApprove ? '填写审批意见（将写入流转记录）' : '请说明驳回原因，便于申请人修改'
        }]
      });
      if (!v) return;
      const roleKey = Store.roleKey();
      row.flow = row.flow || [];
      row.flow.push({
        role: Store.roleName(), actor: Store.actor(),
        action: isApprove ? '审批通过' : '驳回',
        comment: v.comment,
        time: U.now()
      });
      if (!isApprove) {
        row.status = '已驳回';
        row.currentRole = '';
      } else if (row.type === '学生请假' && roleKey === 'homeroom') {
        row.status = '已通过';
        row.currentRole = '';
      } else {
        const next = roleKey === 'admin' ? '' : Approval.nextRole(roleKey);
        if (!next) {
          row.status = '已通过';
          row.currentRole = '';
        } else {
          row.currentRole = next;
          row.status = '待审批';
        }
      }
      Store.save();
      Store.log('我的审批', isApprove ? '审批通过' : '审批驳回', row.code + ' ' + row.title, v.comment);
      Store.pushMessage({
        type: '审批',
        title: '审批' + (isApprove ? '进展：' : '结果：') + row.title,
        content: row.code + ' 已由' + Store.roleName() + (isApprove ? '审批通过' : '驳回') + '。意见：' + v.comment,
        from: Store.roleName(),
        link: 'approvals'
      });
      UI.toast(isApprove
        ? (row.status === '已通过' ? '审批已通过，流程结束' : '已通过并流转至下一节点')
        : '已驳回，申请人将收到消息', 'success');
      if (onChange) onChange();
      else App.render();
    }
  };

  function submitForm() {
    UI.form({
      title: '发起教育审批',
      subtitle: '学生请假提交后由班主任审批；其他事项进入年级组长审批、德育处终审',
      size: 'wide',
      values: { type: '学生请假', applicant: Store.settings.teacherName, start: U.today(), end: U.today(), amount: 0 },
      fields: [
        { key: 'type', label: '审批类型', type: 'select', options: TYPES, required: true },
        { key: 'title', label: '事项标题', required: true, span: 2, placeholder: '如 陈子昂因发热请假一天' },
        { key: 'no', label: '关联学生', type: 'select', options: App.studentOptions(), placeholder: '不涉及学生可不选' },
        { key: 'applicant', label: '申请人', required: true },
        { key: 'start', label: '开始日期', type: 'date', required: true },
        { key: 'end', label: '结束日期', type: 'date', required: true },
        { key: 'amount', label: '涉及金额（元）', type: 'number', min: 0, hint: '无金额填 0' },
        { key: 'reason', label: '申请事由', type: 'textarea', span: 2, required: true, placeholder: '说明背景、必要性、安全与组织措施' }
      ],
      validate(v) {
        if (v.end < v.start) return '结束日期不能早于开始日期';
        if (v.type === '学生请假' && !v.no) return '学生请假必须关联具体学生';
        return '';
      }
    }).then(v => {
      if (!v) return;
      const row = {
        id: U.uid('ap'),
        code: 'SP' + U.today().replace(/-/g, '') + '-' + String(Store.list('approvals').length + 1).padStart(3, '0'),
        type: v.type,
        title: v.title,
        applicant: v.applicant,
        applicantRole: Store.roleKey(),
        no: v.no || '',
        studentName: v.no ? Store.studentName(v.no) : '不涉及',
        reason: v.reason,
        start: v.start,
        end: v.end,
        amount: Number(v.amount) || 0,
        status: '待审批',
        currentRole: v.type === '学生请假' ? 'homeroom' : 'grade',
        createdAt: U.now(),
        flow: [{ role: Store.roleName(), actor: Store.actor(), action: '提交申请', comment: v.reason, time: U.now() }]
      };
      Store.insert('approvals', row);
      const nodeName = Store.roleName(row.currentRole);
      Store.log('教育审批', '发起审批', row.code + ' ' + row.title, row.type + '，进入' + nodeName + '审批');
      Store.pushMessage({
        type: '审批',
        title: '新审批待处理：' + row.title,
        content: row.code + ' 由 ' + row.applicant + ' 发起，当前节点：' + nodeName + '。',
        from: '审批中心',
        link: 'myapproval'
      });
      UI.toast('已提交审批，流转至' + nodeName, 'success');
      App.render();
    });
  }

  async function withdraw(row) {
    const ok = await UI.confirm({
      title: '撤回审批申请',
      message: '即将撤回「' + row.title + '」。',
      impact: '影响条数：<b>1 条</b>审批记录，撤回后流程终止，可重新发起。',
      confirmText: '确认撤回'
    });
    if (!ok) return;
    row.status = '已撤回';
    row.currentRole = '';
    row.flow.push({ role: Store.roleName(), actor: Store.actor(), action: '撤回申请', comment: '申请人主动撤回', time: U.now() });
    Store.save();
    Store.log('教育审批', '撤回审批', row.code, row.title);
    UI.toast('已撤回该审批申请', 'success');
    App.render();
  }

  App.modules.apply = {
    title: '教育审批',
    render(view) {
      const mine = Store.list('approvals').filter(a => a.applicantRole === Store.roleKey() || a.applicant === Store.settings.teacherName);
      const can = Store.canEdit('apply');

      view.innerHTML = UI.pageHead('教育审批',
        '发起请假、家访、班级活动、研学与资助等审批，流程留痕、结果可追溯。',
        UI.exportWrap('applyExport') + (can ? '<button class="btn btn-primary" id="newApply">发起审批</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '我的申请', value: mine.length, unit: '项', foot: '含已通过 ' + mine.filter(a => a.status === '已通过').length + ' 项', icon: App.icon('send', 20) }) +
        UI.stat({ label: '审批中', value: mine.filter(a => a.status === '待审批').length, unit: '项', foot: '等待当前审批节点处理', icon: App.icon('list', 20), tone: 'amber' }) +
        UI.stat({ label: '已通过', value: mine.filter(a => a.status === '已通过').length, unit: '项', foot: '可归档至文档中心', icon: App.icon('check', 20), tone: 'teal' }) +
        UI.stat({ label: '已驳回', value: mine.filter(a => a.status === '已驳回').length, unit: '项', foot: '可修改后重新提交', icon: App.icon('alert', 20), tone: 'slate' }) +
        '</div>' +
        '<div class="notice">' + App.icon('list', 18) + '<div>学生请假：提交后由班主任审批，通过即生效；其他事项：班主任提交 → 年级组长审批 → 德育处终审。当前角色为「' + U.esc(Store.roleName()) + '」，可发起申请并查看全部流转记录。</div></div>' +
        '<div id="applyTable"></div>';

      const dt = UI.dataTable(view.querySelector('#applyTable'), {
        collection: 'approvals',
        logModule: '教育审批',
        rows: () => Store.list('approvals').filter(a => a.applicantRole === Store.roleKey() || a.applicant === Store.settings.teacherName),
        search: { keys: ['code', 'title', 'type', 'applicant'], placeholder: '搜索编号 / 标题 / 类型' },
        filters: [
          { key: 'type', label: '类型', options: TYPES },
          { key: 'status', label: '状态', options: STATUS }
        ],
        sort: { default: { key: 'createdAt', dir: 'desc' } },
        columns: [
          { key: 'code', label: '编号', width: '160px', sort: true },
          { key: 'title', label: '事项', render: r => '<div class="cell-title">' + U.esc(r.title) + '</div><div class="cell-sub">' + U.esc(r.type) + ' · ' + U.esc(r.createdAt) + '</div>' },
          { key: 'no', label: '关联学生', width: '130px', render: r => r.no ? U.esc(Store.studentName(r.no)) : '<span class="muted">—</span>' },
          { key: 'start', label: '起止', width: '180px', render: r => r.start + ' 至 ' + r.end },
          { key: 'amount', label: '金额', width: '90px', render: r => r.amount ? '¥' + r.amount : '—' },
          { key: 'status', label: '状态', width: '100px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' }
        ],
        rowActions: r => {
          const acts = [{ label: '查看流程', onClick: () => Approval.detail(r) }];
          if (r.status === '待审批') acts.push({ label: '撤回', danger: true, onClick: () => withdraw(r) });
          return acts;
        },
        onRowClick: r => Approval.detail(r),
        empty: {
          title: '还没有审批申请',
          desc: '发起一次学生请假、班级活动或家访备案申请；学生请假提交后由班主任审批，其他事项流转至年级组长审批。',
          actionLabel: can ? '发起第一个审批' : '',
          action: can ? submitForm : null
        }
      });

      const btn = view.querySelector('#newApply');
      if (btn) btn.onclick = submitForm;

      UI.bindExport(view.querySelector('#applyExport'), {
        module: '教育审批',
        object: '审批申请台账',
        build(kind) {
          const rows = dt ? dt.getRows() : mine;
          if (!rows.length) return null;
          return {
            title: '教育审批申请台账',
            subtitle: Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['申请人', Store.role().owner], ['申请数', rows.length + ' 项']],
            columns: [
              { label: '编号', width: 16 }, { label: '类型', width: 10 }, { label: '事项', width: 30 },
              { label: '关联学生', width: 12 }, { label: '起止', width: 20 }, { label: '金额', width: 8 }, { label: '状态', width: 8 }
            ],
            rows: rows.map(r => [r.code, r.type, r.title, r.no ? Store.studentName(r.no) : '—', r.start + ' 至 ' + r.end, r.amount || 0, r.status]),
            summary: ['共 ' + rows.length + ' 项申请，待审批 ' + rows.filter(r => r.status === '待审批').length + ' 项，已通过 ' + rows.filter(r => r.status === '已通过').length + ' 项。'],
            signature: ['申请人签字：________________', '审批人签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
