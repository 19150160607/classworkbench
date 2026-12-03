/* 消息中心 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const TYPES = ['审批', '预警', '作业', '家校', '年级组', '德育处', '培训', '成绩', '系统'];

  function detail(row, onChange) {
    const box = UI.drawer({
      title: row.title,
      subtitle: row.type + ' · ' + row.from + ' · ' + row.time,
      body: '<div class="detail-head"><div class="detail-avatar">' + U.esc(U.initials(row.from)) + '</div>' +
        '<div><div class="detail-name">' + U.esc(row.title) + '</div>' +
        '<div class="detail-sub">' + U.esc(row.from) + ' · ' + U.esc(row.time) + '</div></div>' +
        '<div style="margin-left:auto"><span class="badge ' + (row.read ? 'gray' : 'amber') + '">' + (row.read ? '已读' : '未读') + '</span></div></div>' +
        '<p style="font-size:15px;line-height:1.9;margin:18px 0">' + U.esc(row.content) + '</p>' +
        UI.kv([['消息类型', row.type], ['消息来源', row.from], ['接收对象', row.to || '本班班主任'], ['关联模块', row.link || '—']]),
      footer: '<button class="btn" data-close>关闭</button>' +
        (row.read ? '' : '<button class="btn" data-read>标为已读</button>') +
        (row.link ? '<button class="btn btn-primary" data-go-msg>前往处理</button>' : ''),
      onMount(el, close) {
        const rd = el.querySelector('[data-read]');
        if (rd) rd.onclick = () => {
          Store.markMessageRead(row.id);
          Store.log('消息中心', '标记已读', row.title, row.type + ' 消息');
          close();
          UI.toast('已标记为已读', 'success');
          if (onChange) onChange();
        };
        const go = el.querySelector('[data-go-msg]');
        if (go) go.onclick = () => {
          Store.markMessageRead(row.id);
          close();
          App.go(row.link);
        };
      }
    });
    return box;
  }

  function sendForm() {
    UI.form({
      title: '发送班级通知',
      subtitle: '通知将出现在消息中心，并同步顶栏未读红点',
      values: { type: '家校', to: 'all', title: '', content: '' },
      fields: [
        { key: 'type', label: '消息类型', type: 'select', options: ['家校', '作业', '审批', '预警', '系统'], required: true },
        { key: 'to', label: '接收对象', type: 'select', options: [['all', '班级全体'], ['family', '学生与家长'], ['subject', '学科教师'], ['grade', '年级组长'], ['moral', '德育处']], required: true },
        { key: 'title', label: '通知标题', required: true, span: 2, placeholder: '如 本周五家长会时间调整' },
        { key: 'content', label: '通知正文', type: 'textarea', required: true, span: 2, placeholder: '写清楚时间、地点、需要家长配合的事项' }
      ]
    }).then(v => {
      if (!v) return;
      const toName = { all: '班级全体', family: '学生与家长', subject: '学科教师', grade: '年级组长', moral: '德育处' }[v.to] || v.to;
      Store.pushMessage({
        type: v.type,
        title: v.title,
        content: v.content,
        from: Store.actor(),
        to: toName,
        link: 'messages'
      });
      Store.log('消息中心', '发送通知', v.title, '接收对象：' + toName + '，类型：' + v.type);
      UI.toast('通知已发送', 'success');
      App.render();
    });
  }

  function parentNotify() {
    const students = Store.students();
    if (!students.length) {
      UI.toast('请先在个人档案管理中录入学生', 'warn');
      return;
    }
    const missingNos = U.unique(Store.list('homework').reduce((a, h) => a.concat(h.missing || []), []));
    const riskNos = Store.riskList().filter(r => r.level).map(r => r.no);
    const weekStart = U.addDays(U.today(), -6);
    const leaveNos = U.unique(Store.list('approvals')
      .filter(a => a.type === '学生请假' && a.status === '已通过' && a.end >= weekStart && a.start <= U.today())
      .map(a => a.no).filter(Boolean));
    const scopes = [
      ['all', '全班家长', students.map(s => s.no)],
      ['missing', '未交作业学生家长', missingNos],
      ['risk', '预警学生家长', riskNos],
      ['leave', '本周请假学生家长', leaveNos]
    ];

    UI.form({
      title: '一键通知家长',
      subtitle: '按范围批量推送给家长，通知同步进入消息中心并记录操作日志',
      values: { scope: 'all', title: '本周班级情况家校沟通', content: '各位家长好，现将本周班级学习、纪律与作业情况反馈如下，请配合学校做好家庭督促，如有疑问请及时与班主任联系。' },
      fields: [
        { key: 'scope', label: '通知范围', type: 'select', options: scopes.map(s => [s[0], s[1] + '（' + s[2].length + ' 人）']), required: true },
        { key: 'title', label: '通知标题', required: true, span: 2, placeholder: '如 本周作业完成情况反馈' },
        { key: 'content', label: '通知正文', type: 'textarea', required: true, span: 2, placeholder: '写清楚需要家长了解与配合的事项' }
      ],
      validate(v) {
        const sc = scopes.find(s => s[0] === v.scope);
        if (!sc || !sc[2].length) return '所选范围暂无学生，请先补充相关数据';
        return '';
      }
    }).then(v => {
      if (!v) return;
      const sc = scopes.find(s => s[0] === v.scope);
      const nos = sc[2];
      nos.forEach(no => {
        const name = Store.studentName(no);
        Store.pushMessage({
          type: '家校',
          title: v.title,
          content: v.content + '（学生：' + name + ' ' + no + '）',
          from: Store.actor(),
          to: '家长·' + name,
          link: 'messages'
        });
      });
      Store.log('消息中心', '一键通知家长', v.title, '范围：' + sc[1] + '，共发送 ' + nos.length + ' 位家长');
      UI.toast('已向 ' + nos.length + ' 位家长发送通知', 'success');
      App.render();
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除消息',
      message: '即将删除「' + row.title + '」。',
      impact: '影响条数：<b>1 条</b>消息，删除后不可恢复。',
      danger: true
    });
    if (!ok) return;
    Store.remove('messages', row.id);
    Store.log('消息中心', '删除消息', row.title, row.type);
    UI.toast('已删除该消息', 'success');
    App.render();
  }

  App.modules.messages = {
    title: '消息中心',
    render(view, sub) {
      const tab = sub === 'unread' ? 'unread' : 'all';
      const all = Store.list('messages');
      const unread = all.filter(m => !m.read);
      const today = all.filter(m => U.fmtDate(m.time) === U.today());
      const todoMsgs = all.filter(m => m.type === '审批' || m.type === '预警');

      view.innerHTML = UI.pageHead('消息中心',
        '汇总审批进展、危机预警、作业缺交与家校沟通消息，未读消息同步顶栏红点与左侧徽标。',
        UI.exportWrap('msgExport') +
        '<button class="btn" id="readAll">全部标为已读</button>' +
        '<button class="btn" id="sendMsg">发送通知</button>' +
        '<button class="btn btn-primary" id="notifyParents">一键通知家长</button>') +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '消息总数', value: all.length, unit: '条', foot: '含系统与业务消息', icon: App.icon('mail', 20) }) +
        UI.stat({ label: '未读消息', value: unread.length, unit: '条', foot: '顶栏红点实时同步', icon: App.icon('mail', 20), tone: unread.length ? 'amber' : 'teal' }) +
        UI.stat({ label: '今日到达', value: today.length, unit: '条', foot: U.today(), icon: App.icon('list', 20), tone: 'blue' }) +
        UI.stat({ label: '审批与预警', value: todoMsgs.length, unit: '条', foot: '建议优先处理', icon: App.icon('alert', 20), tone: 'slate' }) +
        '</div>' +
        UI.tabs([{ key: 'all', label: '全部消息（' + all.length + '）' }, { key: 'unread', label: '未读（' + unread.length + '）' }], tab) +
        '<div id="msgTable"></div>';

      UI.bindTabs(view, key => App.go('messages/' + key));

      const rowsFn = () => tab === 'unread' ? Store.list('messages').filter(m => !m.read) : Store.list('messages');
      const dt = UI.dataTable(view.querySelector('#msgTable'), {
        collection: 'messages',
        logModule: '消息中心',
        rows: rowsFn,
        search: { keys: ['title', 'content', 'from', 'type'], placeholder: '搜索标题 / 正文 / 来源' },
        filters: [
          { key: 'type', label: '类型', options: TYPES },
          { key: 'read', label: '状态', options: [['0', '未读'], ['1', '已读']], match: (r, v) => (v === '1' ? r.read : !r.read) }
        ],
        sort: { default: { key: 'time', dir: 'desc' } },
        columns: [
          { key: 'title', label: '消息', render: r => '<div class="cell-title">' + (r.read ? '' : '<i class="dot-unread"></i>') + U.esc(r.title) + '</div>' +
            '<div class="cell-sub">' + U.esc(String(r.content).slice(0, 42)) + (String(r.content).length > 42 ? '…' : '') + '</div>' },
          { key: 'type', label: '类型', width: '90px', render: r => '<span class="tag">' + U.esc(r.type) + '</span>' },
          { key: 'from', label: '来源', width: '150px' },
          { key: 'time', label: '时间', sort: true, width: '170px' },
          { key: 'read', label: '状态', width: '80px', render: r => '<span class="badge ' + (r.read ? 'gray' : 'amber') + '">' + (r.read ? '已读' : '未读') + '</span>' }
        ],
        selectable: true,
        rowActions: r => [
          { label: '查看', onClick: () => detail(r, () => App.render()) },
          { label: r.read ? '标为未读' : '标为已读', onClick: () => {
            r.read = !r.read;
            Store.save();
            Store.log('消息中心', r.read ? '标记已读' : '标记未读', r.title, '单条操作');
            dt.refresh();
            UI.toast(r.read ? '已标记为已读' : '已恢复为未读', 'success');
            App.render();
          } },
          { label: '删除', danger: true, onClick: () => remove(r) }
        ],
        onRowClick: r => detail(r, () => App.render()),
        onBatchDelete(ids) {
          Store.removeMany('messages', ids);
          Store.log('消息中心', '批量删除', ids.length + ' 条消息', '影响 ' + ids.length + ' 条记录');
        },
        empty: tab === 'unread'
          ? { title: '没有未读消息', desc: '所有消息均已阅读，顶栏红点已消失。可在「全部消息」中回看历史通知。' }
          : { title: '还没有消息', desc: '审批流转、危机预警与作业提醒会自动生成消息；也可以点击右上角「发送通知」发布班级通知。', actionLabel: '发送第一条通知', action: sendForm }
      });

      const readAll = view.querySelector('#readAll');
      readAll.onclick = async () => {
        const n = Store.unreadCount();
        if (!n) { UI.toast('当前没有未读消息', 'warn'); return; }
        const ok = await UI.confirm({
          title: '全部标为已读',
          message: '即将把 ' + n + ' 条未读消息全部标记为已读。',
          impact: '影响条数：<b>' + n + '</b> 条消息，标记后顶栏消息红点将消失。',
          confirmText: '确认标记'
        });
        if (!ok) return;
        Store.markAllMessagesRead();
        Store.log('消息中心', '全部标为已读', '未读消息', '共标记 ' + n + ' 条');
        UI.toast('已将 ' + n + ' 条消息标为已读', 'success');
        App.render();
      };
      view.querySelector('#sendMsg').onclick = sendForm;
      view.querySelector('#notifyParents').onclick = parentNotify;

      UI.bindExport(view.querySelector('#msgExport'), {
        module: '消息中心',
        object: tab === 'unread' ? '未读消息清单' : '消息台账',
        build() {
          const rows = dt ? dt.getRows() : rowsFn();
          if (!rows.length) return null;
          return {
            title: '消息中心台账',
            subtitle: Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['导出人', Store.role().owner], ['消息数', rows.length + ' 条'], ['未读', rows.filter(r => !r.read).length + ' 条']],
            columns: [
              { label: '时间', width: 18 }, { label: '类型', width: 10 }, { label: '标题', width: 28 },
              { label: '来源', width: 16 }, { label: '状态', width: 8 }, { label: '内容摘要', width: 30 }
            ],
            rows: rows.map(r => [r.time, r.type, r.title, r.from, r.read ? '已读' : '未读', r.content]),
            summary: ['共 ' + rows.length + ' 条消息，未读 ' + rows.filter(r => !r.read).length + ' 条，审批与预警类 ' + rows.filter(r => r.type === '审批' || r.type === '预警').length + ' 条。'],
            signature: ['班主任签字：________________', '德育处签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
