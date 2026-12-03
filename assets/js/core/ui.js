/* UI 组件库：弹窗、表单、确认、通用数据表格、提示、页头 */
(function () {
  'use strict';
  const App = window.App;
  const U = App.U;

  const UI = App.UI = {};

  /* ---------------- Toast ---------------- */
  UI.toast = function (msg, kind) {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.innerHTML = '<div>' + U.esc(msg) + '</div>';
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity .2s';
      setTimeout(() => el.remove(), 220);
    }, 2800);
  };

  /* ---------------- 通用弹窗 ---------------- */
  UI.open = function (opts) {
    const root = document.getElementById('modalRoot');
    const mask = document.createElement('div');
    mask.className = 'modal-mask' + (opts.drawer ? ' drawer' : '');
    const panelClass = opts.drawer ? 'drawer-panel' : ('modal ' + (opts.size || ''));
    mask.innerHTML = '<div class="' + panelClass + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><div><h3>' + U.esc(opts.title || '') + '</h3>' +
      (opts.subtitle ? '<p>' + U.esc(opts.subtitle) + '</p>' : '') +
      '</div><button class="modal-x" data-close aria-label="关闭">✕</button></div>' +
      '<div class="modal-body">' + (opts.body || '') + '</div>' +
      (opts.footer === null ? '' : '<div class="modal-foot">' + (opts.footer || '<button class="btn" data-close>关闭</button>') + '</div>') +
      '</div>';
    root.appendChild(mask);
    document.body.style.overflow = 'hidden';

    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      mask.remove();
      if (!document.querySelector('.modal-mask')) document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      if (opts.onClose) opts.onClose();
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKey);
    mask.addEventListener('click', e => {
      if (e.target === mask && opts.maskClose !== false) close();
    });
    mask.querySelectorAll('[data-close]').forEach(b => { b.onclick = close; });
    if (opts.onMount) opts.onMount(mask, close);
    return { el: mask, close };
  };

  /* ---------------- 二次确认 ---------------- */
  UI.confirm = function (opts) {
    return new Promise(resolve => {
      const impact = opts.impact || '';
      const body = '<div>' + U.esc(opts.message || '确定执行该操作吗？') + '</div>' +
        (impact ? '<div class="' + (opts.danger ? 'danger-note' : 'confirm-impact') + '">' + impact + '</div>' : '');
      const ctl = UI.open({
        title: opts.title || '操作确认',
        subtitle: opts.subtitle || '',
        size: 'narrow',
        body,
        footer: '<button class="btn" data-no>取消</button>' +
          '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + U.esc(opts.confirmText || '确认') + '</button>',
        onMount(el, close) {
          el.querySelector('[data-no]').onclick = () => { resolve(false); close(); };
          el.querySelector('[data-yes]').onclick = () => { resolve(true); close(); };
        },
        onClose() { resolve(false); }
      });
      setTimeout(() => {
        const btn = ctl.el.querySelector('[data-yes]');
        if (btn) btn.focus();
      }, 30);
    });
  };

  /* ---------------- 表单 ---------------- */
  function fieldHTML(f, value) {
    const v = value === undefined || value === null ? '' : value;
    const cls = 'field' + (f.span === 2 ? ' full' : '');
    const label = '<label>' + U.esc(f.label) + (f.required ? '<span class="req">*</span>' : '') + '</label>';
    if (f.type === 'static') {
      return '<div class="' + cls + '">' + label + '<div class="v" style="font-size:14px">' + (f.html || U.esc(v)) + '</div></div>';
    }
    let control = '';
    if (f.type === 'select') {
      const options = (f.options || []).map(o => {
        const val = Array.isArray(o) ? o[0] : o;
        const text = Array.isArray(o) ? o[1] : o;
        return '<option value="' + U.esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + U.esc(text) + '</option>';
      }).join('');
      control = '<select class="select" name="' + f.key + '"' + (f.disabled ? ' disabled' : '') + '>' +
        (f.placeholder ? '<option value="">' + U.esc(f.placeholder) + '</option>' : '') + options + '</select>';
    } else if (f.type === 'textarea') {
      control = '<textarea class="textarea" name="' + f.key + '" placeholder="' + U.esc(f.placeholder || '') + '"' + (f.readonly ? ' readonly' : '') + '>' + U.esc(v) + '</textarea>';
    } else {
      control = '<input class="input" type="' + (f.type || 'text') + '" name="' + f.key + '" value="' + U.esc(v) + '" placeholder="' +
        U.esc(f.placeholder || '') + '"' + (f.readonly ? ' readonly' : '') + (f.min !== undefined ? ' min="' + f.min + '"' : '') +
        (f.max !== undefined ? ' max="' + f.max + '"' : '') + (f.step ? ' step="' + f.step + '"' : '') + '>';
    }
    return '<div class="' + cls + '">' + label + control + (f.hint ? '<div class="hint">' + U.esc(f.hint) + '</div>' : '') + '</div>';
  }

  UI.form = function (opts) {
    return new Promise(resolve => {
      const fields = opts.fields || [];
      const values = opts.values || {};
      const body = '<form class="form-grid" id="uiForm" autocomplete="off">' +
        fields.map(f => fieldHTML(f, values[f.key])).join('') + '</form>' +
        (opts.note ? '<div class="notice" style="margin-top:16px;margin-bottom:0">' + opts.note + '</div>' : '') +
        '<div class="form-error" id="uiFormErr"></div>';
      UI.open({
        title: opts.title || '编辑',
        subtitle: opts.subtitle || '',
        size: opts.size || '',
        body,
        footer: '<button class="btn" data-cancel>取消</button><button class="btn btn-primary" data-submit>' + U.esc(opts.submitText || '保存') + '</button>',
        onMount(el, close) {
          const form = el.querySelector('#uiForm');
          const errBox = el.querySelector('#uiFormErr');
          el.querySelector('[data-cancel]').onclick = () => { resolve(null); close(); };
          el.querySelector('[data-submit]').onclick = submit;
          form.addEventListener('keydown', e => {
            if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
              e.preventDefault();
              submit();
            }
          });
          const first = form.querySelector('input,select,textarea');
          if (first) setTimeout(() => first.focus(), 40);

          function submit() {
            const out = {};
            fields.forEach(f => {
              if (f.type === 'static') return;
              const input = form.elements[f.key];
              if (!input) return;
              let val = input.value;
              if (typeof val === 'string') val = val.trim();
              if (f.type === 'number' && val !== '') val = Number(val);
              out[f.key] = val;
            });
            let err = '';
            for (const f of fields) {
              if (f.required && (out[f.key] === '' || out[f.key] === undefined)) { err = '请填写「' + f.label + '」'; break; }
              if (f.type === 'number' && out[f.key] !== '' && isNaN(out[f.key])) { err = '「' + f.label + '」需填写数字'; break; }
              if (f.rules) {
                for (const rule of f.rules) {
                  if (rule.test(out[f.key]) !== true) { err = rule.msg; break; }
                }
              }
              if (err) break;
            }
            if (!err && opts.validate) err = opts.validate(out) || '';
            if (err) {
              errBox.textContent = err;
              errBox.classList.add('show');
              errBox.scrollIntoView({ block: 'nearest' });
              return;
            }
            resolve(out);
            close();
          }
        },
        onClose() { resolve(null); }
      });
    });
  };

  /* ---------------- 抽屉 ---------------- */
  UI.drawer = function (opts) {
    return UI.open({
      title: opts.title,
      subtitle: opts.subtitle,
      body: opts.body,
      drawer: true,
      footer: opts.footer === undefined ? '<button class="btn" data-close>关闭</button>' : opts.footer,
      onMount: opts.onMount
    });
  };

  /* ---------------- 页头 / 小部件 ---------------- */
  UI.pageHead = function (title, desc, rightHTML) {
    return '<div class="page-head"><div><h1>' + U.esc(title) + '</h1>' +
      (desc ? '<p>' + desc + '</p>' : '') + '</div>' +
      '<div class="page-actions">' + (rightHTML || '') + '</div></div>';
  };

  UI.exportWrap = function (id) {
    return '<div class="menu-wrap" id="' + (id || 'exportWrap') + '">' +
      '<button class="btn btn-primary" data-export-toggle>一键导出' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 9l6 6 6-6"/></svg>' +
      '</button><div class="menu" hidden>' +
      '<div class="menu-note">导出后自动归档到文档中心</div>' +
      '<button data-kind="docx">Word 文档（.docx）</button>' +
      '<button data-kind="xlsx">Excel 表格（.xlsx）</button>' +
      '</div></div>';
  };

  UI.bindExport = function (wrapEl, cfg) {
    if (!wrapEl) return;
    const toggle = wrapEl.querySelector('[data-export-toggle]');
    const menu = wrapEl.querySelector('.menu');
    toggle.onclick = e => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
    };
    document.addEventListener('click', () => { menu.hidden = true; });
    wrapEl.querySelectorAll('[data-kind]').forEach(btn => {
      btn.onclick = () => {
        menu.hidden = true;
        const kind = btn.getAttribute('data-kind');
        const payload = cfg.build(kind);
        if (!payload) {
          UI.toast('当前没有可导出的数据', 'warn');
          return;
        }
        const objectName = typeof cfg.object === 'function' ? cfg.object() : cfg.object;
        App.Docs.exportAndSave({ module: cfg.module, object: objectName, kind, payload });
      };
    });
  };

  UI.stat = function (o) {
    return '<div class="stat"><div class="stat-ico ' + (o.tone || '') + '">' + (o.icon || '') + '</div><div>' +
      '<div class="stat-label">' + U.esc(o.label) + '</div>' +
      '<div class="stat-value">' + (o.value === undefined ? '—' : o.value) + (o.unit ? '<small>' + U.esc(o.unit) + '</small>' : '') + '</div>' +
      (o.foot ? '<div class="stat-foot">' + o.foot + '</div>' : '') + '</div></div>';
  };

  UI.emptyHTML = function (o) {
    return '<div class="empty"><div class="empty-ico">' +
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 7h16M4 12h16M4 17h10"/></svg>' +
      '</div><h4>' + U.esc(o.title || '暂无数据') + '</h4><p>' + U.esc(o.desc || '') + '</p>' +
      (o.actionLabel ? '<button class="btn btn-primary" id="' + (o.actionId || 'emptyAction') + '">' + U.esc(o.actionLabel) + '</button>' : '') +
      '</div>';
  };

  UI.tabs = function (items, active) {
    return '<div class="tabs">' + items.map(t =>
      '<button class="tab' + (t.key === active ? ' active' : '') + '" data-tab="' + t.key + '">' + U.esc(t.label) + '</button>'
    ).join('') + '</div>';
  };

  UI.bindTabs = function (host, onChange) {
    host.querySelectorAll('[data-tab]').forEach(btn => {
      btn.onclick = () => onChange(btn.getAttribute('data-tab'));
    });
  };

  UI.kv = function (pairs) {
    return '<div class="kv">' + pairs.map(p =>
      '<div><div class="k">' + U.esc(p[0]) + '</div><div class="v">' + (p[2] === true ? p[1] : U.esc(p[1] === undefined || p[1] === null ? '—' : p[1])) + '</div></div>'
    ).join('') + '</div>';
  };

  UI.barRows = function (items, opt) {
    opt = opt || {};
    const max = opt.max || Math.max.apply(null, items.map(i => Number(i.value) || 0).concat([1]));
    return items.map(i => {
      const w = Math.round((Number(i.value) || 0) / max * 100);
      return '<div class="bar-row"><div class="bar-label" title="' + U.esc(i.label) + '">' + U.esc(i.label) + '</div>' +
        '<div class="bar-track"><i class="' + (i.tone || '') + '" style="width:' + w + '%"></i></div>' +
        '<div class="bar-val">' + (i.text !== undefined ? U.esc(i.text) : i.value) + '</div></div>';
    }).join('');
  };

  /* ---------------- 通用数据表格 ---------------- */
  UI.dataTable = function (host, cfg) {
    if (!host) return null;
    const pageSize = Number(cfg.pageSize || App.Store.settings.pageSize || 20);
    const sortableCols = (cfg.columns || []).filter(c => c.sort);
    const defaultSort = cfg.sort && cfg.sort.default ? cfg.sort.default : { key: '', dir: 'asc' };
    const state = {
      q: '',
      filters: {},
      sort: { key: defaultSort.key || '', dir: defaultSort.dir || 'asc' },
      page: 1,
      selected: new Set()
    };

    const filterHTML = (cfg.filters || []).map(f => {
      const opts = (f.options || []).map(o => {
        const val = Array.isArray(o) ? o[0] : o;
        const text = Array.isArray(o) ? o[1] : o;
        return '<option value="' + U.esc(val) + '">' + U.esc(text) + '</option>';
      }).join('');
      return '<select class="dt-filter" data-filter="' + f.key + '"><option value="">' + U.esc(f.label) + '：全部</option>' + opts + '</select>';
    }).join('');

    const sortHTML = sortableCols.length
      ? '<select class="dt-sort"><option value="">排序：默认</option>' +
      sortableCols.map(c => '<option value="' + c.key + ':asc">' + U.esc(c.label) + ' ↑</option>' +
        '<option value="' + c.key + ':desc">' + U.esc(c.label) + ' ↓</option>').join('') + '</select>'
      : '';

    const actionsHTML = (cfg.actions || []).map((a, i) =>
      '<button class="btn ' + (a.primary ? 'btn-primary' : '') + ' btn-sm" data-action="' + i + '"' +
      (a.disabled ? ' disabled title="' + U.esc(a.title || '') + '"' : '') + '>' +
      U.esc(a.label) + '</button>').join('');

    host.innerHTML = '<div class="dt">' +
      '<div class="dt-toolbar"><div class="dt-filters">' +
      (cfg.search ? '<div class="search-box">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
        '<input class="input" type="search" placeholder="' + U.esc(cfg.search.placeholder || '搜索') + '" data-search>' +
        '</div>' : '') +
      filterHTML + sortHTML +
      '<button class="btn btn-ghost btn-sm" data-reset>重置</button>' +
      '</div><div class="dt-actions">' + actionsHTML + '</div></div>' +
      '<div class="dt-selected" hidden>已选 <b data-selected-count>0</b> 条记录' +
      '<button class="link-btn danger" data-batch-delete>批量删除</button>' +
      '<button class="link-btn" data-clear-selection>取消选择</button></div>' +
      '<div data-table-body></div>' +
      '<div data-pager></div>' +
      '</div>';

    const dtRoot = host.querySelector('.dt');
    const bodyHost = host.querySelector('[data-table-body]');
    const pagerHost = host.querySelector('[data-pager]');
    const selBar = host.querySelector('.dt-selected');
    const searchInput = host.querySelector('[data-search]');
    const searchIds = (cfg.search && cfg.search.keys) || [];
    const rowId = cfg.rowId || (r => r.id || r.no);

    function baseRows() {
      let rows = (cfg.rows ? cfg.rows() : []).slice();
      if (state.q && searchIds.length) {
        const q = state.q.toLowerCase();
        rows = rows.filter(r => searchIds.some(k => String(r[k] === undefined || r[k] === null ? '' : r[k]).toLowerCase().includes(q)));
      }
      (cfg.filters || []).forEach(f => {
        const v = state.filters[f.key];
        if (!v) return;
        rows = rows.filter(r => f.match ? f.match(r, v) : String(r[f.key] === undefined ? '' : r[f.key]) === v);
      });
      if (state.sort.key) rows = U.sortRows(rows, state.sort.key, state.sort.dir);
      return rows;
    }

    function columnsHTML() {
      const cols = cfg.columns || [];
      return '<div class="table-wrap"><table class="table"><thead><tr>' +
        (cfg.selectable ? '<th style="width:40px"><input type="checkbox" class="checkbox" data-check-all></th>' : '') +
        cols.map(c => '<th' + (c.width ? ' style="width:' + c.width + '"' : '') + '>' + U.esc(c.label) + '</th>').join('') +
        ((cfg.rowActions) ? '<th style="width:' + (cfg.actionWidth || '150px') + '">操作</th>' : '') +
        '</tr></thead><tbody data-tbody></tbody></table></div>';
    }

    function rowActionHTML(row) {
      const acts = (cfg.rowActions ? cfg.rowActions(row) : []).filter(a => !a.hide);
      return '<div class="cell-actions">' + acts.map((a, i) =>
        '<button class="link-btn ' + (a.danger ? 'danger' : '') + '" data-row-action="' + i + '"' +
        (a.disabled ? ' disabled title="' + U.esc(a.title || '') + '"' : '') + '>' + U.esc(a.label) + '</button>').join('') + '</div>';
    }

    function refresh() {
      const all = baseRows();
      const total = all.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      if (state.page > pages) state.page = pages;
      const start = (state.page - 1) * pageSize;
      const pageRows = all.slice(start, start + pageSize);

      if (!total) {
        const filtered = !!(state.q || Object.keys(state.filters).some(k => state.filters[k]));
        bodyHost.innerHTML = filtered
          ? '<div class="empty"><div class="empty-ico"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></div>' +
          '<h4>没有匹配的记录</h4><p>可调整搜索关键词或筛选条件后重试。</p><button class="btn" data-clear-filter>清空筛选条件</button></div>'
          : UI.emptyHTML({
            title: (cfg.empty && cfg.empty.title) || '暂无记录',
            desc: (cfg.empty && cfg.empty.desc) || '当前模块还没有数据，点击下方按钮开始录入。',
            actionLabel: cfg.empty && cfg.empty.actionLabel,
            actionId: 'emptyAction'
          });
        pagerHost.innerHTML = '';
        if (!filtered && cfg.empty && cfg.empty.action && bodyHost.querySelector('#emptyAction')) {
          bodyHost.querySelector('#emptyAction').onclick = cfg.empty.action;
        }
        const cf = bodyHost.querySelector('[data-clear-filter]');
        if (cf) cf.onclick = reset;
        selBar.hidden = true;
        return;
      }

      bodyHost.innerHTML = columnsHTML();
      const tbody = bodyHost.querySelector('[data-tbody]');
      tbody.innerHTML = pageRows.map(row => {
        const id = String(rowId(row));
        return '<tr data-row-id="' + U.esc(id) + '">' +
          (cfg.selectable ? '<td><input type="checkbox" class="checkbox" data-check="' + U.esc(id) + '"' + (state.selected.has(id) ? ' checked' : '') + '></td>' : '') +
          (cfg.columns || []).map(c => '<td' + (c.align === 'right' ? ' class="num"' : '') + '>' +
            (c.render ? c.render(row) : U.esc(row[c.key] === undefined || row[c.key] === null ? '—' : row[c.key])) + '</td>').join('') +
          (cfg.rowActions ? '<td>' + rowActionHTML(row) + '</td>' : '') +
          '</tr>';
      }).join('');

      // 行操作
      tbody.querySelectorAll('tr[data-row-id]').forEach(tr => {
        const row = pageRows.find(r => String(rowId(r)) === tr.getAttribute('data-row-id'));
        if (!row) return;
        const acts = (cfg.rowActions ? cfg.rowActions(row) : []).filter(a => !a.hide);
        tr.querySelectorAll('[data-row-action]').forEach(btn => {
          const a = acts[Number(btn.getAttribute('data-row-action'))];
          if (!a) return;
          btn.onclick = e => {
            e.stopPropagation();
            if (a.disabled) return;
            a.onClick(row);
          };
        });
        if (cfg.onRowClick) {
          tr.style.cursor = 'pointer';
          tr.onclick = e => {
            if (e.target.closest('button,input,a')) return;
            cfg.onRowClick(row);
          };
        }
      });

      // 选择
      tbody.querySelectorAll('[data-check]').forEach(cb => {
        cb.onchange = () => {
          const id = cb.getAttribute('data-check');
          if (cb.checked) state.selected.add(id); else state.selected.delete(id);
          syncSelection();
        };
      });
      const allCb = tbody.querySelector('[data-check-all]');
      if (allCb) {
        allCb.checked = pageRows.length > 0 && pageRows.every(r => state.selected.has(String(rowId(r))));
        allCb.onchange = () => {
          pageRows.forEach(r => {
            const id = String(rowId(r));
            if (allCb.checked) state.selected.add(id); else state.selected.delete(id);
          });
          refresh();
        };
      }
      syncSelection();
      renderPager(total, pages);
    }

    function syncSelection() {
      const n = state.selected.size;
      selBar.hidden = n === 0;
      const c = host.querySelector('[data-selected-count]');
      if (c) c.textContent = n;
      if (!cfg.selectable) selBar.hidden = true;
    }

    function renderPager(total, pages) {
      const nums = [];
      const cur = state.page;
      let from = Math.max(1, cur - 3), to = Math.min(pages, from + 6);
      from = Math.max(1, to - 6);
      for (let i = from; i <= to; i++) nums.push(i);
      pagerHost.innerHTML = '<div class="dt-pager"><div class="pager-info">共 <b>' + total + '</b> 条记录 · 第 ' + cur + ' / ' + pages +
        ' 页 · 每页 ' + pageSize + ' 条</div><div class="pager">' +
        '<button data-page="prev"' + (cur === 1 ? ' disabled' : '') + '>上一页</button>' +
        nums.map(n => '<button data-page="' + n + '"' + (n === cur ? ' class="active"' : '') + '>' + n + '</button>').join('') +
        '<button data-page="next"' + (cur === pages ? ' disabled' : '') + '>下一页</button>' +
        '</div></div>';
      pagerHost.querySelectorAll('[data-page]').forEach(b => {
        b.onclick = () => {
          const p = b.getAttribute('data-page');
          if (p === 'prev') state.page = Math.max(1, state.page - 1);
          else if (p === 'next') state.page = Math.min(pages, state.page + 1);
          else state.page = Number(p);
          refresh();
          host.scrollIntoView({ block: 'nearest' });
        };
      });
    }

    function reset() {
      state.q = '';
      state.filters = {};
      state.sort = { key: defaultSort.key || '', dir: defaultSort.dir || 'asc' };
      state.page = 1;
      if (searchInput) searchInput.value = '';
      host.querySelectorAll('[data-filter]').forEach(s => { s.value = ''; });
      const sortSel = host.querySelector('.dt-sort');
      if (sortSel) sortSel.value = state.sort.key ? state.sort.key + ':' + state.sort.dir : '';
      refresh();
    }

    if (searchInput) {
      searchInput.addEventListener('input', U.debounce(() => {
        state.q = searchInput.value.trim();
        state.page = 1;
        refresh();
      }, 180));
    }
    host.querySelectorAll('[data-filter]').forEach(sel => {
      sel.onchange = () => {
        state.filters[sel.getAttribute('data-filter')] = sel.value;
        state.page = 1;
        refresh();
      };
    });
    const sortSel = host.querySelector('.dt-sort');
    if (sortSel) {
      sortSel.value = state.sort.key ? state.sort.key + ':' + state.sort.dir : '';
      sortSel.onchange = () => {
        const v = sortSel.value;
        state.sort = v ? { key: v.split(':')[0], dir: v.split(':')[1] } : { key: '', dir: 'asc' };
        state.page = 1;
        refresh();
      };
    }
    host.querySelector('[data-reset]').onclick = reset;
    (cfg.actions || []).forEach((a, i) => {
      const btn = host.querySelector('[data-action="' + i + '"]');
      if (btn) btn.onclick = a.onClick;
    });
    const batchBtn = host.querySelector('[data-batch-delete]');
    if (batchBtn) {
      batchBtn.onclick = async () => {
        const ids = Array.from(state.selected);
        if (!ids.length) return;
        const ok = await UI.confirm({
          title: '批量删除确认',
          message: '即将删除选中的 ' + ids.length + ' 条记录。',
          impact: '影响条数：<b>' + ids.length + '</b> 条。删除后不可恢复，相关统计数据将同步变化。',
          danger: true,
          confirmText: '确认删除'
        });
        if (!ok) return;
        if (cfg.onBatchDelete) cfg.onBatchDelete(ids, state.selected);
        else if (cfg.collection) App.Store.removeMany(cfg.collection, ids);
        App.Store.log(cfg.logModule || cfg.collection || '列表', '批量删除', ids.length + ' 条记录', '批量删除操作，影响 ' + ids.length + ' 条');
        state.selected.clear();
        UI.toast('已删除 ' + ids.length + ' 条记录，操作已写入日志', 'success');
        refresh();
        if (cfg.afterChange) cfg.afterChange();
      };
    }
    const clearSel = host.querySelector('[data-clear-selection]');
    if (clearSel) {
      clearSel.onclick = () => {
        state.selected.clear();
        refresh();
      };
    }

    refresh();
    return {
      refresh,
      reset,
      getRows: baseRows,
      selectedIds: () => Array.from(state.selected),
      state
    };
  };
})();
