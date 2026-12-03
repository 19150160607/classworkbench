/* 文档中心：我的文档库 / 收到的文档 / 我的发送 / 打印中心 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const SUBS = [
    { key: 'mine', label: '我的文档库' },
    { key: 'inbox', label: '收到的文档' },
    { key: 'sent', label: '我的发送' },
    { key: 'print', label: '打印中心' }
  ];

  function preview(row) {
    const p = row.payload || {};
    UI.open({
      title: '文档预览 · ' + row.object,
      subtitle: row.name,
      size: 'wide',
      body: '<div class="print-preview"><h2>' + U.esc(p.title || row.object) + '</h2>' + App.Docs.previewHTML(row) + '</div>',
      footer: '<button class="btn" data-close>关闭</button>' +
        '<button class="btn" data-dl>下载文件</button>' +
        '<button class="btn btn-primary" data-pr>打印 / 另存 PDF</button>',
      onMount(el) {
        el.querySelector('[data-dl]').onclick = () => App.Docs.download(row);
        el.querySelector('[data-pr]').onclick = () => App.Docs.print(row);
      }
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除文档',
      message: '即将从文档中心删除「' + row.name + '」。',
      impact: '影响条数：<b>1 条</b>文档记录。删除后该归档记录不可恢复，但不影响学校其他存档件。',
      danger: true
    });
    if (!ok) return;
    Store.remove('documents', row.id);
    Store.log('文档中心', '删除文档', row.name, '删除归档记录');
    UI.toast('已删除该文档记录', 'success');
    App.render();
  }

  App.modules.docs = {
    title: '文档中心',
    render(view, sub) {
      const tab = SUBS.some(s => s.key === sub) ? sub : 'mine';
      const all = Store.list('documents');
      const outDocs = all.filter(d => d.direction !== 'in');
      const inDocs = all.filter(d => d.direction === 'in');
      const wordCount = all.filter(d => d.kind === 'docx').length;
      const excelCount = all.filter(d => d.kind === 'xlsx').length;
      const size = U.sum(all, d => d.size);
      const rowsFn = () => tab === 'inbox' ? inDocs : outDocs;

      view.innerHTML = UI.pageHead(SUBS.find(s => s.key === tab).label,
        '所有模块的「一键导出」结果自动归档到这里，可重新下载、打印或另存 PDF，文件名格式为“班级_模块_对象_日期_版本”。',
        UI.exportWrap('docExport')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '归档文档', value: all.length, unit: '份', foot: '覆盖 ' + U.unique(all.map(d => d.module)).length + ' 个模块', icon: App.icon('folder', 20) }) +
        UI.stat({ label: 'Word 文档', value: wordCount, unit: '份', foot: '含抬头、签字栏与页码', icon: App.icon('book', 20), tone: 'blue' }) +
        UI.stat({ label: 'Excel 表格', value: excelCount, unit: '份', foot: '冻结表头、可直接统计', icon: App.icon('chart', 20), tone: 'teal' }) +
        UI.stat({ label: '存储占用', value: U.fileSize(size), unit: '', foot: '仅存数据快照，不占额外空间', icon: App.icon('clipboard', 20), tone: 'slate' }) +
        '</div>' +
        UI.tabs(SUBS.map(s => ({ key: s.key, label: s.label + '（' + (s.key === 'inbox' ? inDocs.length : outDocs.length) + '）' })), tab) +
        (tab === 'print'
          ? '<div class="notice">' + App.icon('clipboard', 18) + '<div>打印中心会按 A4 版式重新排版文档，班主任签字栏与页脚说明会自动带入。点击「打印预览」后在浏览器中选择打印机或“另存为 PDF”。</div></div>'
          : '') +
        (tab === 'inbox'
          ? '<div class="notice">' + App.icon('mail', 18) + '<div>收到的文档来自德育处、年级组等部门的检查通报与通知，可下载留档，不能在此修改原文。</div></div>'
          : '') +
        '<div id="docTable"></div>';

      UI.bindTabs(view, key => App.go('docs/' + key));

      const dt = UI.dataTable(view.querySelector('#docTable'), {
        collection: 'documents',
        logModule: '文档中心',
        rows: rowsFn,
        search: { keys: ['name', 'module', 'object', 'owner', 'version'], placeholder: '搜索文件名 / 模块 / 对象' },
        filters: [
          { key: 'module', label: '模块', options: U.unique(all.map(d => d.module)) },
          { key: 'kind', label: '格式', options: [['docx', 'Word 文档'], ['xlsx', 'Excel 表格']] }
        ],
        sort: { default: { key: 'createdAt', dir: 'desc' } },
        columns: [
          {
            key: 'name', label: '文件名', render: r => '<div class="cell-title">' + U.esc(r.name) + '</div>' +
              '<div class="cell-sub">' + U.esc(r.module) + ' · ' + U.esc(r.object) + ' · ' + U.esc(r.version || 'v1.0') + '</div>'
          },
          { key: 'kind', label: '格式', width: '110px', render: r => '<span class="badge ' + (r.kind === 'xlsx' ? 'teal' : 'blue') + '">' + (r.kind === 'xlsx' ? 'Excel' : 'Word') + '</span>' },
          { key: 'owner', label: '归属', width: '130px', render: r => r.direction === 'in' ? '<span class="muted">' + U.esc(r.owner) + '</span>' : U.esc(r.owner) },
          { key: 'date', label: '生成日期', sort: true, width: '120px' },
          { key: 'size', label: '大小', width: '90px', render: r => U.fileSize(r.size) },
          { key: 'createdAt', label: '归档时间', sort: true, width: '170px' }
        ],
        selectable: true,
        rowActions: r => {
          const acts = [{ label: '预览', onClick: () => preview(r) }];
          if (r.payload) acts.push({ label: '下载', onClick: () => { App.Docs.download(r); App.render(); } });
          if (tab === 'print' || r.direction !== 'in') acts.push({ label: '打印', onClick: () => App.Docs.print(r) });
          if (r.direction !== 'in' || Store.isAdmin()) acts.push({ label: '删除', danger: true, onClick: () => remove(r) });
          return acts;
        },
        onRowClick: r => preview(r),
        onBatchDelete(ids) {
          Store.removeMany('documents', ids);
          Store.log('文档中心', '批量删除文档', ids.length + ' 份文档', '影响 ' + ids.length + ' 条记录');
        },
        empty: {
          title: '文档库还是空的',
          desc: '在任意业务页面点击右上角「一键导出」，导出的 Word / Excel 会自动出现在这里，可反复下载与打印。',
          actionLabel: '去学生档案试试导出',
          action: () => App.go('students')
        }
      });

      UI.bindExport(view.querySelector('#docExport'), {
        module: '文档中心',
        object: tab === 'inbox' ? '收到文档台账' : (tab === 'print' ? '打印清单' : '文档台账'),
        build() {
          const rows = dt ? dt.getRows() : rowsFn();
          if (!rows.length) return null;
          return {
            title: '文档中心归档台账',
            subtitle: Store.settings.school + ' · ' + Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['导出人', Store.role().owner], ['文档数', rows.length + ' 份'], ['存储占用', U.fileSize(U.sum(rows, d => d.size))]],
            columns: [
              { label: '文件名', width: 48 }, { label: '模块', width: 14 }, { label: '对象', width: 20 },
              { label: '格式', width: 8 }, { label: '版本', width: 8 }, { label: '日期', width: 12 }, { label: '大小', width: 10 }
            ],
            rows: rows.map(r => [r.name, r.module, r.object, r.kind === 'xlsx' ? 'Excel' : 'Word', r.version || 'v1.0', r.date, U.fileSize(r.size)]),
            summary: ['共归档 ' + rows.length + ' 份文档，其中 Word ' + rows.filter(r => r.kind === 'docx').length + ' 份、Excel ' + rows.filter(r => r.kind === 'xlsx').length + ' 份，合计 ' + U.fileSize(U.sum(rows, d => d.size)) + '。'],
            signature: ['档案管理员签字：________________', '班主任签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
