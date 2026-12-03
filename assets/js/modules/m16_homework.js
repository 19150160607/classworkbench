/* 作业管理 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const SUBJECTS = ['语文', '数学', '英语', '物理', '化学', '生物', '道德与法治', '历史', '地理', '体育', '音乐', '美术', '信息科技'];
  const STATUS = ['进行中', '已截止'];

  function rateOf(r) {
    return r.total ? Math.round(r.submitted / r.total * 1000) / 10 : 0;
  }

  function form(row) {
    const isNew = !row;
    const total = Store.students().length;
    UI.form({
      title: isNew ? '布置作业 / 录入作业' : '编辑作业',
      subtitle: '登记应交与实交人数，未交名单可按学号勾选，提交率自动计算',
      size: 'wide',
      values: row || {
        subject: '数学', title: '', date: U.today(), due: U.addDays(U.today(), 2),
        total, submitted: total, avgScore: 0, status: '进行中',
        teacher: Store.settings.teacherName, note: ''
      },
      fields: [
        { key: 'subject', label: '学科', type: 'select', options: SUBJECTS, required: true },
        { key: 'title', label: '作业名称', required: true, placeholder: '如 函数单调性练习' },
        { key: 'date', label: '布置日期', type: 'date', required: true },
        { key: 'due', label: '截止日期', type: 'date', required: true },
        { key: 'total', label: '应交人数', type: 'number', min: 1, required: true },
        { key: 'submitted', label: '实交人数', type: 'number', min: 0, required: true },
        { key: 'avgScore', label: '平均分', type: 'number', min: 0, max: 100, step: 0.1, hint: '未批改可填 0' },
        { key: 'status', label: '状态', type: 'select', options: STATUS, required: true },
        { key: 'teacher', label: '布置教师', required: true },
        { key: 'note', label: '作业说明', type: 'textarea', span: 2, placeholder: '如 含周末分层选做题' }
      ],
      validate(v) {
        if (Number(v.submitted) > Number(v.total)) return '实交人数不能大于应交人数';
        if (v.due < v.date) return '截止日期不能早于布置日期';
        return '';
      }
    }).then(v => {
      if (!v) return;
      v.total = Number(v.total);
      v.submitted = Number(v.submitted);
      v.avgScore = Number(v.avgScore) || 0;
      if (isNew) {
        Store.insert('homework', Object.assign({ missing: [], createdAt: U.now() }, v));
        Store.log('作业管理', '布置作业', v.subject + '·' + v.title, '应交 ' + v.total + ' 人，实交 ' + v.submitted + ' 人');
        UI.toast('作业已登记', 'success');
      } else {
        Store.update('homework', row.id, v);
        Store.log('作业管理', '编辑作业', v.subject + '·' + v.title, '实交 ' + v.submitted + '/' + v.total);
        UI.toast('已保存作业信息', 'success');
      }
      App.render();
    });
  }

  function missingList(row) {
    const students = Store.students();
    const missing = new Set(row.missing || []);
    UI.drawer({
      title: '未交名单 · ' + row.title,
      subtitle: row.subject + ' · ' + row.date + ' 布置 · ' + row.due + ' 截止',
      body: '<div class="notice">' + App.icon('clipboard', 18) + '<div>勾选未提交学生，保存后实交人数与提交率自动重算，并写入操作日志。</div></div>' +
        '<div class="form-grid" style="gap:8px;max-height:420px;overflow:auto">' +
        students.map(s => '<label class="check-item"><input type="checkbox" class="checkbox" data-stu="' + U.esc(s.no) + '"' + (missing.has(s.no) ? ' checked' : '') + '>' +
          '<span>' + U.esc(s.no) + '　' + U.esc(s.name) + '</span></label>').join('') +
        '</div>' +
        '<div class="muted" style="margin-top:14px">已勾选 <b id="missCount">' + missing.size + '</b> 人未交；应交 ' + row.total + ' 人。</div>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" data-save>保存未交名单</button>',
      onMount(el, close) {
        const count = el.querySelector('#missCount');
        el.querySelectorAll('[data-stu]').forEach(cb => {
          cb.onchange = () => {
            const n = el.querySelectorAll('[data-stu]:checked').length;
            count.textContent = n;
          };
        });
        el.querySelector('[data-save]').onclick = () => {
          const list = Array.from(el.querySelectorAll('[data-stu]:checked')).map(cb => cb.getAttribute('data-stu'));
          row.missing = list;
          row.submitted = Math.max(0, row.total - list.length);
          Store.save();
          Store.log('作业管理', '更新未交名单', row.subject + '·' + row.title, '未交 ' + list.length + ' 人：' + list.map(no => Store.studentName(no)).join('、'));
          close();
          UI.toast('已保存未交名单，实交 ' + row.submitted + ' 人', 'success');
          App.render();
        };
      }
    });
  }

  function viewMissing(row) {
    const list = (row.missing || []).map(no => Store.studentName(no) + '（' + no + '）');
    UI.drawer({
      title: '未交名单 · ' + row.title,
      subtitle: row.subject + ' · 未交 ' + list.length + ' 人',
      body: list.length
        ? '<div class="table-wrap"><table class="table"><thead><tr><th style="width:70px">序号</th><th>学生</th><th>学号</th><th>处理建议</th></tr></thead><tbody>' +
        (row.missing || []).map((no, i) => '<tr><td>' + (i + 1) + '</td><td>' + U.esc(Store.studentName(no)) + '</td><td>' + U.esc(no) +
          '</td><td>当日补交并当面订正</td></tr>').join('') +
        '</tbody></table></div>'
        : '<p class="muted">本次作业全部按时提交。</p>'
    });
  }

  async function remove(row) {
    const ok = await UI.confirm({
      title: '删除作业',
      message: '即将删除「' + row.subject + ' · ' + row.title + '」。',
      impact: '影响条数：<b>1 条</b>作业记录，提交率统计与未交名单同步移除。',
      danger: true
    });
    if (!ok) return;
    Store.remove('homework', row.id);
    Store.log('作业管理', '删除作业', row.subject + '·' + row.title, '删除作业记录');
    UI.toast('已删除作业记录', 'success');
    App.render();
  }

  App.modules.homework = {
    title: '作业管理',
    render(view) {
      const can = Store.canEdit('homework');
      const list = Store.list('homework');
      const done = list.filter(h => h.status === '已截止');
      const avgRate = done.length ? Math.round(U.sum(done, h => rateOf(h)) / done.length * 10) / 10 : 0;
      const missCount = U.sum(list, h => (h.missing || []).length);
      const doing = list.filter(h => h.status === '进行中');
      const bySubject = U.groupBy(list, h => h.subject);
      const subjectAvg = SUBJECTS.map(s => {
        const rows = (bySubject[s] || []).filter(h => h.status === '已截止');
        return { label: s, value: rows.length ? Math.round(U.sum(rows, h => rateOf(h)) / rows.length) : 0, text: rows.length ? Math.round(U.sum(rows, h => rateOf(h)) / rows.length) + '%' : '—' };
      });

      view.innerHTML = UI.pageHead('作业管理',
        '按学科登记作业布置、提交与批改情况，未交名单按学号勾选，提交率自动计算，可用于教学常规检查。',
        UI.exportWrap('hwExport') + (can ? '<button class="btn btn-primary" id="addHw">录入作业</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '作业总数', value: list.length, unit: '项', foot: '覆盖 ' + U.unique(list.map(h => h.subject)).length + ' 个学科', icon: App.icon('clipboard', 20) }) +
        UI.stat({ label: '平均提交率', value: avgRate, unit: '%', foot: '按已截止作业统计', icon: App.icon('chart', 20), tone: 'teal' }) +
        UI.stat({ label: '未交人次', value: missCount, unit: '人次', foot: '需逐一跟进补交', icon: App.icon('alert', 20), tone: 'amber' }) +
        UI.stat({ label: '进行中', value: doing.length, unit: '项', foot: doing[0] ? '最近：' + doing[0].title : '暂无', icon: App.icon('flag', 20), tone: 'slate' }) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」，作业信息仅可查看。</div></div>') +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>学科平均提交率</h3><span class="sub">仅统计已截止作业</span></div>' +
        UI.barRows(subjectAvg, { max: 100 }) + '</div>' +
        '<div class="card"><div class="card-head"><h3>待跟进作业</h3><span class="sub">未交人数较多</span></div>' +
        (list.filter(h => (h.missing || []).length).length
          ? '<div class="timeline">' + list.slice().sort((a, b) => (b.missing || []).length - (a.missing || []).length).slice(0, 4).map(h =>
            '<div class="tl-item ' + ((h.missing || []).length >= 5 ? 'amber' : '') + '">' +
            '<div class="tl-time">' + U.esc(h.subject) + ' · ' + U.esc(h.date) + '</div>' +
            '<div class="tl-title">' + U.esc(h.title) + '</div>' +
            '<div class="tl-desc">未交 ' + (h.missing || []).length + ' 人 · 提交率 ' + rateOf(h) + '% · ' + U.esc(h.teacher) + '</div></div>').join('') + '</div>'
          : '<p class="muted">当前没有未交记录。</p>') +
        '</div></div>' +
        '<div id="hwTable"></div>';

      const add = view.querySelector('#addHw');
      if (add) add.onclick = () => form(null);

      const dt = UI.dataTable(view.querySelector('#hwTable'), {
        collection: 'homework',
        logModule: '作业管理',
        rows: () => Store.list('homework'),
        search: { keys: ['title', 'subject', 'teacher', 'note'], placeholder: '搜索作业名称 / 学科 / 教师' },
        filters: [
          { key: 'subject', label: '学科', options: SUBJECTS },
          { key: 'status', label: '状态', options: STATUS }
        ],
        sort: { default: { key: 'date', dir: 'desc' } },
        columns: [
          { key: 'title', label: '作业', render: r => '<div class="cell-title">' + U.esc(r.title) + '</div><div class="cell-sub">' + U.esc(r.subject) + ' · ' + U.esc(r.teacher) + (r.note ? ' · ' + U.esc(r.note) : '') + '</div>' },
          { key: 'date', label: '布置 / 截止', width: '180px', sort: true, render: r => r.date + ' / ' + r.due },
          { key: 'submitted', label: '实交 / 应交', width: '110px', render: r => r.submitted + ' / ' + r.total },
          {
            key: 'rate', label: '提交率', width: '150px', sort: true,
            render: r => '<div style="display:flex;align-items:center;gap:8px">' + U.progress(rateOf(r), rateOf(r) < 85 ? 'rose' : 'teal') + '<b style="min-width:52px">' + rateOf(r) + '%</b></div>'
          },
          { key: 'avgScore', label: '平均分', width: '80px', sort: true, render: r => r.avgScore ? r.avgScore : '<span class="muted">—</span>' },
          { key: 'status', label: '状态', width: '90px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' }
        ],
        selectable: can,
        actions: can ? [{ label: '录入作业', primary: true, onClick: () => form(null) }] : [],
        rowActions: r => {
          const acts = [(r.missing || []).length ? { label: '未交名单（' + r.missing.length + '）', onClick: () => viewMissing(r) } : { label: '未交名单', onClick: () => viewMissing(r) }];
          if (can) {
            acts.push({ label: '登记未交', onClick: () => missingList(r) });
            acts.push({ label: '编辑', onClick: () => form(r) });
            acts.push({ label: '删除', danger: true, onClick: () => remove(r) });
          }
          return acts;
        },
        onRowClick: r => viewMissing(r),
        onBatchDelete(ids) {
          Store.removeMany('homework', ids);
          Store.log('作业管理', '批量删除', ids.length + ' 项作业', '影响 ' + ids.length + ' 条记录');
        },
        empty: {
          title: '还没有作业记录',
          desc: '录入一次作业布置，登记实交人数与未交名单，系统自动计算提交率并形成教学常规台账。',
          actionLabel: can ? '录入第一项作业' : '',
          action: can ? () => form(null) : null
        }
      });

      UI.bindExport(view.querySelector('#hwExport'), {
        module: '作业管理',
        object: '作业提交台账',
        build() {
          const rows = dt ? dt.getRows() : list;
          if (!rows.length) return null;
          return {
            title: '作业布置与提交情况台账',
            subtitle: Store.settings.school + ' · ' + Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', U.addDays(U.today(), -30) + ' 至 ' + U.today()], ['作业数', rows.length + ' 项'], ['平均提交率', avgRate + '%'], ['未交人次', missCount + ' 人次']],
            columns: [
              { label: '学科', width: 9 }, { label: '作业名称', width: 28 }, { label: '布置日期', width: 12 },
              { label: '截止日期', width: 12 }, { label: '应交', width: 8 }, { label: '实交', width: 8 },
              { label: '提交率', width: 9 }, { label: '平均分', width: 8 }, { label: '状态', width: 8 }
            ],
            rows: rows.map(r => [r.subject, r.title, r.date, r.due, r.total, r.submitted, rateOf(r) + '%', r.avgScore || '—', r.status]),
            summary: ['共 ' + rows.length + ' 项作业，平均提交率 ' + avgRate + '%，未交 ' + missCount + ' 人次；提交率低于 85% 的作业 ' + rows.filter(r => rateOf(r) < 85).length + ' 项，建议重点跟进。'],
            signature: ['任课教师签字：________________', '班主任签字：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
