/* 操行分管理：仅班主任可编辑 */
(function () {
  'use strict';
  const App = window.App, U = App.U, UI = App.UI, Store = App.Store;
  const KINDS = [['add', '加分'], ['minus', '扣分']];
  const baseScore = () => Store.conductBase();

  function itemOptions(row) {
    const opts = Store.conductItems().map(i => [i.item, (i.kind === 'add' ? '加分 · ' : '扣分 · ') + i.item + '（' + i.score + ' 分）']);
    if (row && row.item && !opts.some(o => o[0] === row.item)) opts.unshift([row.item, row.item]);
    opts.push(['__custom__', '自定义项目']);
    return opts;
  }

  function kindHTML(kind) {
    return kind === 'add' ? '<span class="badge teal">加分</span>' : '<span class="badge rose">扣分</span>';
  }

  function recordForm(opts) {
    const row = opts && opts.row;
    const isNew = !row;
    UI.form({
      title: isNew ? '记一笔操行分' : '编辑操行分记录',
      subtitle: '基础分 ' + baseScore() + ' 分，加分与扣分实时计入学生操行总分',
      values: row || {
        no: (opts && opts.no) || '',
        date: U.today(),
        kind: (opts && opts.kind) || 'add',
        item: '',
        score: 2,
        reason: '',
        recorder: Store.settings.teacherName,
        status: '有效'
      },
      fields: [
        { key: 'no', label: '学生', type: 'select', options: App.studentOptions(), required: true, placeholder: '选择学生（按学号）' },
        { key: 'date', label: '发生日期', type: 'date', required: true },
        { key: 'kind', label: '类型', type: 'select', options: KINDS, required: true },
        { key: 'score', label: '分值', type: 'number', min: 0.5, step: 0.5, required: true, hint: '填写正数，类型决定加或扣' },
        { key: 'item', label: '项目', type: 'select', options: itemOptions(row), required: true },
        { key: 'customItem', label: '自定义项目名称', span: 2, placeholder: '选择「自定义项目」时填写' },
        { key: 'reason', label: '事实与依据', type: 'textarea', span: 2, required: true, placeholder: '写明具体事实，便于学校检查时追溯' },
        { key: 'recorder', label: '记录人', required: true },
        { key: 'status', label: '状态', type: 'select', options: ['有效', '已撤销'] }
      ],
      validate(v) {
        if (Number(v.score) <= 0) return '分值需大于 0，加分或扣分由「类型」决定';
        if (v.item === '__custom__' && !v.customItem) return '请填写自定义项目名称';
        return '';
      }
    }).then(v => {
      if (!v) return;
      v.score = Number(v.score);
      if (v.item === '__custom__') v.item = v.customItem;
      delete v.customItem;
      if (isNew) {
        Store.insert('conduct', Object.assign({ createdAt: U.now() }, v));
        Store.log('操行分管理', v.kind === 'add' ? '新增加分' : '新增扣分', Store.studentName(v.no) + '（' + v.no + '）', v.item + ' ' + (v.kind === 'add' ? '+' : '-') + v.score + ' 分');
        UI.toast('已记录 ' + Store.studentName(v.no) + ' ' + (v.kind === 'add' ? '+' : '-') + v.score + ' 分', 'success');
      } else {
        Store.update('conduct', row.id, v);
        Store.log('操行分管理', '编辑记录', Store.studentName(v.no) + '（' + v.no + '）', v.item + ' ' + v.score + ' 分');
        UI.toast('已保存操行分记录', 'success');
      }
      App.render();
    });
  }

  function ruleForm() {
    const items = JSON.parse(JSON.stringify(Store.conductItems()));
    const rowHTML = (it, i) =>
      '<div class="row" style="gap:8px;margin-bottom:8px" data-item-row="' + i + '">' +
      '<select class="select" data-idx="' + i + '" data-field="kind" style="width:110px">' +
      '<option value="add"' + (it.kind === 'add' ? ' selected' : '') + '>加分</option>' +
      '<option value="minus"' + (it.kind === 'minus' ? ' selected' : '') + '>扣分</option></select>' +
      '<input class="input" data-idx="' + i + '" data-field="item" value="' + U.esc(it.item) + '" placeholder="项目名称" style="flex:1">' +
      '<input class="input" type="number" step="0.5" min="0.5" data-idx="' + i + '" data-field="score" value="' + U.esc(it.score) + '" style="width:100px">' +
      '<button class="link-btn danger" data-del="' + i + '">删除</button></div>';

    UI.open({
      title: '操行分规则设置',
      subtitle: '设定全班操行分基础分与加减分项目库，录入时可直接选用',
      body: '<div class="form-grid">' +
        '<div class="field"><label>操行分基础分</label><input class="input" type="number" id="baseInput" min="0" max="100" step="1" value="' + baseScore() + '">' +
        '<div class="hint">全班统一基础分，新生自动按此分值起算</div></div>' +
        '<div class="field"><label>等级口径</label><div style="font-size:14px;line-height:1.9">优秀 ≥95 · 良好 ≥85 · 合格 ≥70 · 待改进 &lt;70</div></div>' +
        '</div>' +
        '<div class="section-title">加减分项目库（' + items.length + ' 项）</div>' +
        '<div id="itemList"></div>',
      footer: '<button class="btn" data-close>取消</button>' +
        '<button class="btn btn-soft" data-add="add">添加加分项</button>' +
        '<button class="btn btn-soft" data-add="minus">添加扣分项</button>' +
        '<button class="btn btn-primary" data-save>保存规则</button>',
      onMount(el, close) {
        const listHost = el.querySelector('#itemList');
        function paint() {
          listHost.innerHTML = items.length
            ? items.map(rowHTML).join('')
            : '<p class="muted">暂无项目，可点击下方按钮添加加分或扣分项目。</p>';
          listHost.querySelectorAll('[data-idx]').forEach(ctl => {
            const i = Number(ctl.getAttribute('data-idx'));
            const f = ctl.getAttribute('data-field');
            const ev = ctl.tagName === 'SELECT' ? 'change' : 'input';
            ctl.addEventListener(ev, () => {
              items[i][f] = f === 'score' ? (Number(ctl.value) || 0) : ctl.value;
            });
          });
          listHost.querySelectorAll('[data-del]').forEach(btn => {
            btn.onclick = () => { items.splice(Number(btn.getAttribute('data-del')), 1); paint(); };
          });
        }
        paint();
        el.querySelectorAll('[data-add]').forEach(btn => {
          btn.onclick = () => {
            items.push({ kind: btn.getAttribute('data-add'), item: '', score: 2 });
            paint();
            const rows = listHost.querySelectorAll('[data-item-row]');
            const last = rows[rows.length - 1];
            if (last) last.querySelector('input[data-field="item"]').focus();
          };
        });
        el.querySelector('[data-save]').onclick = () => {
          const base = Number(el.querySelector('#baseInput').value);
          if (!(base >= 0 && base <= 100)) { UI.toast('基础分需在 0-100 之间', 'warn'); return; }
          const clean = items
            .filter(i => String(i.item || '').trim())
            .map(i => ({ kind: i.kind === 'minus' ? 'minus' : 'add', item: String(i.item).trim(), score: Math.max(0.5, Number(i.score) || 0.5) }));
          Store.settings.conductBase = base;
          Store.settings.conductItems = clean;
          Store.save();
          Store.log('操行分管理', '操行分规则设置', '基础分 ' + base + ' 分', '加减分项目 ' + clean.length + ' 项');
          close();
          UI.toast('操行分规则已保存', 'success');
          App.render();
        };
      }
    });
  }

  async function removeRecord(row) {
    const ok = await UI.confirm({
      title: '删除操行分记录',
      message: '即将删除「' + Store.studentName(row.no) + ' · ' + row.item + '」。',
      impact: '影响条数：<b>1 条</b>记录，该生操行总分将同步变化，删除后不可恢复。',
      danger: true
    });
    if (!ok) return;
    Store.remove('conduct', row.id);
    Store.log('操行分管理', '删除记录', Store.studentName(row.no) + '（' + row.no + '）', row.item + ' ' + row.score + ' 分');
    UI.toast('已删除该条记录', 'success');
    App.render();
  }

  function studentDetail(no) {
    const stu = Store.student(no);
    const summary = Store.conductSummary().find(s => s.no === no);
    const recs = Store.conductOf(no).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (!stu) return;
    UI.drawer({
      title: stu.name + ' · 操行分明细',
      subtitle: stu.no + ' · ' + (summary ? summary.total + ' 分（' + summary.grade + '）' : ''),
      body: '<div class="detail-head"><div class="detail-avatar">' + U.esc(U.initials(stu.name)) + '</div>' +
        '<div><div class="detail-name">' + U.esc(stu.name) + '</div><div class="detail-sub">' +
        U.esc(stu.no) + ' · ' + U.esc(stu.gender) + ' · ' + U.esc(stu.status) + '</div></div>' +
        '<div style="margin-left:auto"><span class="badge ' + (summary && summary.grade === '优秀' ? 'teal' : (summary && summary.grade === '待改进' ? 'rose' : 'amber')) + '">' +
        (summary ? summary.total + ' 分' : baseScore() + ' 分') + '</span></div></div>' +
        UI.kv([['基础分', baseScore() + ' 分'], ['累计加分', '+' + (summary ? summary.plus : 0) + ' 分'], ['累计扣分', '-' + (summary ? summary.minus : 0) + ' 分'], ['记录条数', recs.length + ' 条']]) +
        '<div class="section-title">变动记录（' + recs.length + ' 条）</div>' +
        (recs.length
          ? '<div class="table-wrap"><table class="table"><thead><tr><th>日期</th><th>类型</th><th>项目</th><th>分值</th><th>记录人</th></tr></thead><tbody>' +
          recs.map(r => '<tr><td>' + U.esc(r.date) + '</td><td>' + kindHTML(r.kind) + '</td><td>' + U.esc(r.item) +
            '<div class="cell-sub">' + U.esc(r.reason) + '</div></td><td>' + (r.kind === 'add' ? '+' : '-') + r.score + ' 分</td><td>' + U.esc(r.recorder) + '</td></tr>').join('') +
          '</tbody></table></div>'
          : '<p class="muted">该生暂无操行分变动记录。</p>'),
      footer: '<button class="btn" data-close>关闭</button><button class="btn btn-soft" data-plus>加分</button><button class="btn btn-primary" data-minus>扣分</button>',
      onMount(el, close) {
        el.querySelector('[data-plus]').onclick = () => { close(); recordForm({ no, kind: 'add' }); };
        el.querySelector('[data-minus]').onclick = () => { close(); recordForm({ no, kind: 'minus' }); };
      }
    });
  }

  /* ---------- 批量导入操行分 ---------- */
  const CD_IMPORT_FIELDS = [
    { key: 'no', label: '学号*', width: 14, aliases: ['学号', '学生学号'] },
    { key: 'name', label: '姓名', width: 10, aliases: ['姓名', '学生姓名'] },
    { key: 'kind', label: '类型*', width: 9, aliases: ['类型', '加分扣分', '加减分', '加分/扣分'] },
    { key: 'item', label: '项目*', width: 22, aliases: ['项目', '操行项目', '加减分项目'] },
    { key: 'score', label: '分值*', width: 8, aliases: ['分值', '分数', '加分值', '扣分值'] },
    { key: 'date', label: '发生日期', width: 12, aliases: ['发生日期', '日期'] },
    { key: 'reason', label: '事实与依据', width: 30, aliases: ['事实与依据', '依据', '说明', '备注'] },
    { key: 'recorder', label: '记录人', width: 10, aliases: ['记录人'] }
  ];

  function cdCleanHeader(s) {
    return String(s || '').replace(/[*＊]/g, '').replace(/[（(].*?[）)]/g, '').replace(/\s/g, '').trim();
  }

  function cdToDate(v) {
    const s = String(v || '').trim();
    if (!s) return '';
    if (/^\d{5}(\.\d+)?$/.test(s)) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000);
      const p = n => String(n).padStart(2, '0');
      return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
    }
    const m = s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
    return s;
  }

  function cdTemplatePayload() {
    const st = Store.settings;
    const plus = Store.conductItems('add').map(i => i.item + '（' + i.score + ' 分）').join('、');
    const minus = Store.conductItems('minus').map(i => i.item + '（' + i.score + ' 分）').join('、');
    const who = st.teacherName && st.teacherName !== '待填写' ? st.teacherName : '班主任';
    return {
      title: '操行分批量导入模板',
      meta: [['学校', st.school], ['班级', st.className], ['基础分', baseScore() + ' 分']],
      columns: CD_IMPORT_FIELDS.map(f => ({ label: f.label, width: f.width })),
      rows: [
        ['示例学号', '示例学生', '加分', '课堂发言积极', '2', U.today(), '示例行，导入时自动跳过', who],
        ['示例学号', '示例学生', '扣分', '迟到', '1', U.today(), '示例行，导入时自动跳过', who]
      ],
      summary: [
        '必填列：学号、类型、项目、分值；学号需已在个人档案中存在。',
        '类型填「加分」或「扣分」；分值填正数，由类型决定加或扣。',
        '发生日期格式 2026-09-01，留空按导入当天记录；事实与依据选填。',
        '可选加分项目：' + (plus || '无'),
        '可选扣分项目：' + (minus || '无'),
        '示例行仅用于演示，导入时自动跳过，可直接删除；请勿修改表头名称。'
      ],
      sheetName: '操行分记录'
    };
  }

  function downloadCdTemplate() {
    const blob = App.Docs.buildBlob('xlsx', cdTemplatePayload());
    const name = App.Docs.safeName(Store.settings.className) + '_操行分批量导入模板_' + U.today() + '.xlsx';
    U.downloadBlob(blob, name);
    Store.log('操行分管理', '下载导入模板', name, '含学号、类型、项目、分值等 8 个字段');
    UI.toast('模板已下载：' + name, 'success');
  }

  function cdImportForm() {
    if (!Store.canEdit('conduct')) {
      UI.toast('仅班主任可批量导入操行分', 'warn');
      return;
    }
    let parsed = null;
    let fileName = '';
    const teacher = Store.settings.teacherName && Store.settings.teacherName !== '待填写'
      ? Store.settings.teacherName : Store.roleName();

    UI.open({
      title: '批量导入操行分 · 导入工作台',
      subtitle: '下载模板 → 按模板填写 → 一键上传 → 核对后批量加分 / 扣分',
      size: 'wide',
      body: '<div class="notice">' + App.icon('list', 18) +
        '<div>每一行生成一条操行分记录，自动计入学生操行总分；学号必须已存在于个人档案，示例行会自动跳过。</div></div>' +
        '<div class="grid g-2 mb-16" style="gap:12px">' +
        '<div class="card" style="margin:0"><div class="card-head"><h3>第一步 · 下载模板</h3></div>' +
        '<p class="muted" style="margin-top:0">模板含 8 个字段、可选项目清单与两行示例，可直接用 Excel / WPS 填写。</p>' +
        '<button class="btn btn-primary" id="cdTpl">下载 Excel 模板</button></div>' +
        '<div class="card" style="margin:0"><div class="card-head"><h3>第二步 · 上传填写好的表格</h3></div>' +
        '<div id="cdDrop" style="border:1.5px dashed #B9CBDD;border-radius:10px;padding:18px 14px;text-align:center;cursor:pointer;background:#F7FAFD">' +
        '<div style="font-size:14px;color:#3D4F60">点击选择文件，或把表格拖到这里</div>' +
        '<div class="muted" style="font-size:13px;margin-top:4px">支持 .xlsx / .csv，5MB 以内</div>' +
        '<div id="cdFileTip" class="muted" style="font-size:13px;margin-top:6px"></div></div>' +
        '<input type="file" id="cdFile" accept=".xlsx,.csv" style="display:none"></div>' +
        '</div><div id="cdResult"></div>',
      footer: '<button class="btn" data-close>取消</button><button class="btn btn-primary" data-import disabled>一键导入</button>',
      onMount(el, close) {
        const resultEl = el.querySelector('#cdResult');
        const drop = el.querySelector('#cdDrop');
        const input = el.querySelector('#cdFile');
        const tip = el.querySelector('#cdFileTip');
        const importBtn = el.querySelector('[data-import]');

        el.querySelector('#cdTpl').onclick = downloadCdTemplate;
        drop.onclick = () => input.click();
        drop.ondragover = e => { e.preventDefault(); drop.style.borderColor = '#2B6CB0'; };
        drop.ondragleave = () => { drop.style.borderColor = '#B9CBDD'; };
        drop.ondrop = e => {
          e.preventDefault();
          drop.style.borderColor = '#B9CBDD';
          const f = e.dataTransfer.files && e.dataTransfer.files[0];
          if (f) handleFile(f);
        };
        input.onchange = () => {
          const f = input.files && input.files[0];
          if (f) handleFile(f);
          input.value = '';
        };

        function normalize(rawRows) {
          let headerIdx = -1, map = {};
          for (let i = 0; i < Math.min(rawRows.length, 15); i++) {
            const m = {};
            rawRows[i].forEach((cell, idx) => {
              const h = cdCleanHeader(cell);
              if (!h) return;
              const f = CD_IMPORT_FIELDS.find(x => x.aliases.includes(h) || cdCleanHeader(x.label) === h);
              if (f && m[f.key] === undefined) m[f.key] = idx;
            });
            if (m.no !== undefined && m.kind !== undefined) { headerIdx = i; map = m; break; }
          }
          if (headerIdx < 0) return { headerFound: false, rows: [] };
          const rows = [];
          for (let i = headerIdx + 1; i < rawRows.length; i++) {
            const cells = rawRows[i];
            const get = key => {
              const idx = map[key];
              return idx === undefined ? '' : String(cells[idx] === undefined ? '' : cells[idx]).trim();
            };
            const no = get('no');
            if (!no && !get('name')) continue;
            if (/^[·\-—]/.test(no) || /示例/.test(no)) continue;
            const kindRaw = get('kind');
            let kind = '';
            if (/^(加分|add|\+|加)/i.test(kindRaw)) kind = 'add';
            else if (/^(扣分|minus|-|减)/i.test(kindRaw)) kind = 'minus';
            const score = Number(String(get('score')).replace(/[^\d.]/g, ''));
            const stu = Store.student(no);
            const errors = [];
            if (!no) errors.push('学号为空');
            else if (!stu) errors.push('学号不存在，请先录入学生档案');
            if (!kind) errors.push('类型需填 加分 或 扣分');
            if (!get('item')) errors.push('项目为空');
            if (!(score > 0)) errors.push('分值需为大于 0 的数字');
            rows.push({
              data: {
                no,
                name: stu ? stu.name : get('name'),
                kind: kind || 'add',
                item: get('item') || '未填写项目',
                score: score || 0,
                date: cdToDate(get('date')) || U.today(),
                reason: get('reason') || '批量导入',
                recorder: get('recorder') || teacher,
                status: '有效'
              },
              errors,
              checked: true
            });
          }
          return { headerFound: true, rows };
        }

        async function handleFile(file) {
          fileName = file.name;
          tip.innerHTML = '正在识别「' + U.esc(file.name) + '」…';
          resultEl.innerHTML = '';
          importBtn.disabled = true;
          try {
            const res = normalize(await App.Importer.readFile(file));
            if (!res.headerFound) {
              tip.innerHTML = '<span style="color:#B54708">未找到表头，请确认表格包含「学号」「类型」列，或重新下载模板</span>';
              return;
            }
            parsed = res;
            tip.innerHTML = '已识别：<b>' + U.esc(file.name) + '</b>（' + res.rows.length + ' 行）· <button class="link-btn" id="cdAgain">重新选择</button>';
            const again = tip.querySelector('#cdAgain');
            if (again) again.onclick = e => { e.stopPropagation(); input.click(); };
            paint();
          } catch (err) {
            parsed = null;
            tip.innerHTML = '<span style="color:#B54708">' + U.esc(err.message || '文件解析失败') + '</span>';
          }
        }

        function paint() {
          if (!parsed) { resultEl.innerHTML = ''; importBtn.disabled = true; return; }
          const valid = parsed.rows.filter(r => !r.errors.length);
          const invalid = parsed.rows.length - valid.length;
          const plusCount = valid.filter(r => r.data.kind === 'add').length;
          const minusCount = valid.filter(r => r.data.kind === 'minus').length;
          const view = parsed.rows.slice(0, 100);
          resultEl.innerHTML =
            '<div class="card" style="margin-bottom:0"><div class="card-head"><h3>第三步 · 核对并导入</h3>' +
            '<span class="sub">识别 ' + parsed.rows.length + ' 行 · 可导入 ' + valid.length + '（加分 ' + plusCount + ' · 扣分 ' + minusCount + '）· 错误 ' + invalid + '</span></div>' +
            '<div class="table-wrap"><table class="table"><thead><tr>' +
            '<th style="width:44px"><input type="checkbox" id="cdAll" class="checkbox"></th>' +
            '<th style="width:90px">状态</th><th>学号</th><th>姓名</th><th style="width:64px">类型</th>' +
            '<th>项目</th><th style="width:70px">分值</th><th style="width:110px">发生日期</th><th>说明</th>' +
            '</tr></thead><tbody>' +
            (view.length ? view.map((r, idx) => {
              const bad = r.errors.length;
              return '<tr>' +
                '<td><input type="checkbox" class="checkbox" data-cd-check="' + idx + '"' +
                (r.checked && !bad ? ' checked' : '') + (bad ? ' disabled' : '') + '></td>' +
                '<td><span class="badge ' + (bad ? 'rose' : 'teal') + '">' + (bad ? '错误' : '可导入') + '</span></td>' +
                '<td>' + U.esc(r.data.no || '—') + '</td><td>' + U.esc(r.data.name || '—') + '</td>' +
                '<td>' + (r.data.kind === 'add' ? '<span class="badge teal">加分</span>' : '<span class="badge rose">扣分</span>') + '</td>' +
                '<td>' + U.esc(r.data.item) + '</td><td>' + (r.data.kind === 'add' ? '+' : '-') + r.data.score + '</td>' +
                '<td>' + U.esc(r.data.date) + '</td>' +
                '<td><span style="color:' + (bad ? '#B54708' : '#5B6C7E') + '">' + U.esc(bad ? r.errors.join('；') : '将新增 1 条记录') + '</span></td>' +
                '</tr>';
            }).join('') : '<tr><td colspan="9" class="muted" style="text-align:center">表格中没有可识别的数据行</td></tr>') +
            '</tbody></table></div>' +
            (parsed.rows.length > view.length ? '<p class="muted" style="margin:8px 0 0">仅预览前 100 行，其余 ' + (parsed.rows.length - view.length) + ' 行将一并处理。</p>' : '') +
            '</div>';

          const all = resultEl.querySelector('#cdAll');
          const boxes = Array.from(resultEl.querySelectorAll('[data-cd-check]'));
          function sync() {
            const usable = boxes.filter(b => !b.disabled);
            if (all) {
              all.checked = usable.length > 0 && usable.every(b => b.checked);
              all.indeterminate = usable.some(b => b.checked) && !all.checked;
            }
            const n = boxes.filter(b => b.checked && !b.disabled).length;
            importBtn.disabled = n === 0;
            importBtn.textContent = n ? '一键导入（' + n + ' 条）' : '一键导入';
          }
          if (all) {
            all.onchange = () => {
              boxes.forEach(b => { if (!b.disabled) b.checked = all.checked; });
              sync();
            };
          }
          boxes.forEach(b => { b.onchange = sync; });
          sync();
        }

        importBtn.onclick = () => {
          if (!parsed) return;
          const checkedIdx = new Set(Array.from(resultEl.querySelectorAll('[data-cd-check]'))
            .filter(b => b.checked && !b.disabled)
            .map(b => Number(b.getAttribute('data-cd-check'))));
          const chosen = parsed.rows.filter((r, i) => !r.errors.length && (i >= 100 || checkedIdx.has(i)));
          if (!chosen.length) { UI.toast('请至少勾选一条可导入的记录', 'warn'); return; }
          let plus = 0, minus = 0;
          chosen.forEach(r => {
            Store.insert('conduct', Object.assign({ createdAt: U.now() }, r.data));
            if (r.data.kind === 'add') plus++; else minus++;
          });
          const invalid = parsed.rows.filter(r => r.errors.length).length;
          Store.log('操行分管理', '批量导入操行分', chosen.length + ' 条记录',
            '文件：' + fileName + '；加分 ' + plus + ' 条，扣分 ' + minus + ' 条，错误 ' + invalid + ' 条');
          UI.toast('已导入 ' + chosen.length + ' 条操行分记录（加分 ' + plus + ' · 扣分 ' + minus + '）', 'success');
          close();
          App.render();
        };
      }
    });
  }

  App.modules.conduct = {
    title: '操行分管理',
    render(view) {
      const can = Store.canEdit('conduct');
      const summary = Store.conductSummary();
      const avg = summary.length ? Math.round(U.sum(summary, s => s.total) / summary.length * 10) / 10 : baseScore();
      const excellent = summary.filter(s => s.grade === '优秀').length;
      const low = summary.filter(s => s.grade === '待改进' || s.grade === '合格').length;
      const records = Store.list('conduct');
      const month = U.today().slice(0, 7);
      const monthCount = records.filter(r => String(r.date).slice(0, 7) === month).length;
      const gradeCount = U.groupBy(summary, s => s.grade);
      const trends = Store.trends(7);
      const trendMax = Math.max.apply(null, trends.map(t => t.count).concat([1]));

      view.innerHTML = UI.pageHead('操行分管理',
        '以学号关联学生，基础分 ' + baseScore() + ' 分、加减分项目可自定义，加分与扣分实时汇总；仅班主任可编辑，其他角色只读。',
        UI.exportWrap('cdExport') + (can ? '<button class="btn" id="cdImport">批量导入</button><button class="btn" id="cdRule">操行分规则</button><button class="btn btn-primary" id="addCd">记一笔操行分</button>' : '')) +
        '<div class="grid g-4 mb-16">' +
        UI.stat({ label: '班级平均分', value: avg, unit: '分', foot: '共 ' + summary.length + ' 名学生', icon: App.icon('star', 20) }) +
        UI.stat({ label: '优秀人数', value: excellent, unit: '人', foot: '≥ 95 分，占比 ' + U.pct(excellent, summary.length) + '%', icon: App.icon('flag', 20), tone: 'teal' }) +
        UI.stat({ label: '需重点关注', value: low, unit: '人', foot: '合格及以下，建议约谈', icon: App.icon('alert', 20), tone: 'amber' }) +
        UI.stat({ label: '本月记录', value: monthCount, unit: '条', foot: '累计 ' + records.length + ' 条变动', icon: App.icon('clipboard', 20), tone: 'slate' }) +
        '</div>' +
        (can ? '' : '<div class="notice amber">' + App.icon('alert', 18) + '<div>当前角色为「' + U.esc(Store.roleName()) + '」。按学校权限规定，操行分仅班主任可编辑，您可以查看全部汇总与明细。</div></div>') +
        '<div class="grid g-2 mb-16" style="align-items:start">' +
        '<div class="card"><div class="card-head"><h3>操行分等级分布</h3><span class="sub">优秀 ≥95 / 良好 ≥85 / 合格 ≥70</span></div>' +
        UI.barRows(['优秀', '良好', '合格', '待改进'].map(g => ({
          label: g, value: (gradeCount[g] || []).length,
          text: (gradeCount[g] || []).length + ' 人',
          tone: g === '优秀' ? 'teal' : (g === '待改进' ? 'rose' : '')
        })), { max: Math.max.apply(null, ['优秀', '良好', '合格', '待改进'].map(g => (gradeCount[g] || []).length).concat([1])) }) +
        '</div>' +
        '<div class="card"><div class="card-head"><h3>近 7 日变动趋势</h3><span class="sub">每日记录条数</span></div>' +
        '<div class="col-chart">' + trends.map(t => {
          const h = Math.max(8, Math.round(t.count / trendMax * 100));
          return '<div class="col" title="' + t.date + ' 加分 ' + t.plus + ' / 扣分 ' + t.minus + '"><b>' + t.count + '</b>' +
            '<i style="height:' + h + '%"></i><span>' + t.date.slice(5) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="muted" style="margin-top:10px">近 7 日共 ' + U.sum(trends, t => t.count) + ' 条变动，加分 ' +
        U.sum(trends, t => t.plus) + ' 分、扣分 ' + U.sum(trends, t => t.minus) + ' 分。</div></div>' +
        '</div>' +
        '<div class="card mb-16"><div class="card-head"><h3>学生操行分汇总</h3><span class="sub">点击行查看明细</span></div><div id="cdSummary"></div></div>' +
        '<div class="card"><div class="card-head"><h3>操行分变动记录</h3><span class="sub">全部明细，可编辑与批量删除</span></div><div id="cdTable"></div></div>';

      const add = view.querySelector('#addCd');
      if (add) add.onclick = () => recordForm();
      const ruleBtn = view.querySelector('#cdRule');
      if (ruleBtn) ruleBtn.onclick = ruleForm;
      const importCdBtn = view.querySelector('#cdImport');
      if (importCdBtn) importCdBtn.onclick = cdImportForm;

      const sumDt = UI.dataTable(view.querySelector('#cdSummary'), {
        collection: 'conduct',
        logModule: '操行分管理',
        rows: () => Store.conductSummary(),
        rowId: r => r.no,
        search: { keys: ['no', 'name'], placeholder: '搜索学号 / 姓名' },
        filters: [{ key: 'grade', label: '等级', options: ['优秀', '良好', '合格', '待改进'] }],
        sort: { default: { key: 'total', dir: 'desc' } },
        columns: [
          { key: 'no', label: '学号', width: '120px', sort: true },
          { key: 'name', label: '姓名', width: '110px', sort: true },
          { key: 'plus', label: '累计加分', width: '100px', sort: true, align: 'right', render: r => '+ ' + r.plus },
          { key: 'minus', label: '累计扣分', width: '100px', sort: true, align: 'right', render: r => '- ' + r.minus },
          {
            key: 'total', label: '操行总分', width: '110px', sort: true, align: 'right',
            render: r => '<b style="color:' + (r.total >= 95 ? '#2C7A7B' : (r.total < 70 ? '#B04A5A' : '#2B6CB0')) + '">' + r.total + '</b>'
          },
          { key: 'count', label: '记录数', width: '90px', sort: true, align: 'right', render: r => r.count + ' 条' },
          {
            key: 'grade', label: '等级', width: '90px',
            render: r => '<span class="badge ' + (r.grade === '优秀' ? 'teal' : (r.grade === '良好' ? 'blue' : (r.grade === '合格' ? 'amber' : 'rose'))) + '">' + r.grade + '</span>'
          }
        ],
        rowActions: r => {
          const acts = [{ label: '明细', onClick: () => studentDetail(r.no) }];
          if (can) {
            acts.push({ label: '加分', onClick: () => recordForm({ no: r.no, kind: 'add' }) });
            acts.push({ label: '扣分', onClick: () => recordForm({ no: r.no, kind: 'minus' }) });
          }
          return acts;
        },
        onRowClick: r => studentDetail(r.no),
        empty: {
          title: '暂无操行分数据',
          desc: '先在个人档案管理中录入学生，再为表现记录加分或扣分。',
          actionLabel: can ? '记第一笔操行分' : '',
          action: can ? () => recordForm() : null
        }
      });

      const recDt = UI.dataTable(view.querySelector('#cdTable'), {
        collection: 'conduct',
        logModule: '操行分管理',
        rows: () => Store.list('conduct'),
        search: { keys: ['item', 'reason', 'recorder'], placeholder: '搜索项目 / 依据 / 记录人' },
        filters: [
          { key: 'kind', label: '类型', options: KINDS },
          { key: 'status', label: '状态', options: ['有效', '已撤销'] }
        ],
        sort: { default: { key: 'date', dir: 'desc' } },
        columns: [
          { key: 'date', label: '日期', width: '110px', sort: true },
          { key: 'no', label: '学生', width: '130px', render: r => U.esc(Store.studentName(r.no)) + '<div class="cell-sub">' + U.esc(r.no) + '</div>' },
          { key: 'kind', label: '类型', width: '80px', render: r => kindHTML(r.kind) },
          { key: 'item', label: '项目', render: r => '<div class="cell-title">' + U.esc(r.item) + '</div><div class="cell-sub">' + U.esc(r.reason) + '</div>' },
          { key: 'score', label: '分值', width: '80px', sort: true, align: 'right', render: r => (r.kind === 'add' ? '+' : '-') + r.score },
          { key: 'recorder', label: '记录人', width: '110px' },
          { key: 'status', label: '状态', width: '80px', render: r => '<span class="badge ' + U.statusTone(r.status) + '">' + U.esc(r.status) + '</span>' }
        ],
        selectable: can,
        rowActions: r => can
          ? [{ label: '编辑', onClick: () => recordForm({ row: r }) }, { label: '删除', danger: true, onClick: () => removeRecord(r) }]
          : [{ label: '查看', onClick: () => studentDetail(r.no) }],
        onBatchDelete(ids) {
          Store.removeMany('conduct', ids);
          Store.log('操行分管理', '批量删除', ids.length + ' 条操行分记录', '影响 ' + ids.length + ' 条记录，学生总分同步变化');
        },
        afterChange: () => App.render(),
        empty: { title: '还没有操行分记录', desc: '记录学生的日常表现，加分与扣分将自动汇总到操行总分。' }
      });

      UI.bindExport(view.querySelector('#cdExport'), {
        module: '操行分管理',
        object: '全班操行分汇总',
        build() {
          const rows = sumDt ? sumDt.getRows() : summary;
          if (!rows.length) return null;
          return {
            title: '学生操行分汇总表',
            subtitle: Store.settings.school + ' · ' + Store.settings.className + ' · ' + Store.settings.year + '学年' + Store.settings.term,
            meta: [['统计周期', '截至 ' + U.today()], ['基础分', baseScore() + ' 分'], ['班级平均分', avg + ' 分'], ['记录条数', rows.length + ' 名学生 / ' + records.length + ' 条变动']],
            columns: [
              { label: '学号', width: 13 }, { label: '姓名', width: 11 }, { label: '累计加分', width: 10 },
              { label: '累计扣分', width: 10 }, { label: '操行总分', width: 10 }, { label: '记录数', width: 8 }, { label: '等级', width: 8 }
            ],
            rows: rows.map(r => [r.no, r.name, '+' + r.plus, '-' + r.minus, r.total, r.count, r.grade]),
            summary: ['全班 ' + rows.length + ' 人，平均操行分 ' + avg + ' 分；优秀 ' + rows.filter(r => r.grade === '优秀').length + ' 人，待改进 ' + rows.filter(r => r.grade === '待改进').length + ' 人。'],
            signature: ['班主任签字：________________', '德育处审核：________________', '日期：' + U.today()]
          };
        }
      });
      App.bindGo(view);
    }
  };
})();
