/* 表格解析：读取 .xlsx / .csv，输出表头与数据行（纯前端，不上传第三方） */
(function () {
  'use strict';
  const App = window.App;

  /* ---------- ZIP 读取（xlsx 本质是 zip） ---------- */
  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('当前浏览器不支持解析 xlsx，请用 Excel 另存为 CSV 后上传');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(bytes.buffer);
    let eocd = -1;
    const start = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= start; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('文件不是有效的 xlsx（可能是旧版 .xls，请另存为 .xlsx 或 .csv）');
    const count = view.getUint16(eocd + 10, true);
    const cdOffset = view.getUint32(eocd + 16, true);
    const entries = [];
    let p = cdOffset;
    for (let i = 0; i < count; i++) {
      if (view.getUint32(p, true) !== 0x02014b50) break;
      const method = view.getUint16(p + 10, true);
      const compSize = view.getUint32(p + 20, true);
      const nameLen = view.getUint16(p + 28, true);
      const extraLen = view.getUint16(p + 30, true);
      const commentLen = view.getUint16(p + 32, true);
      const localOff = view.getUint32(p + 42, true);
      const name = new TextDecoder('utf-8').decode(bytes.slice(p + 46, p + 46 + nameLen));
      entries.push({ name, method, compSize, localOff });
      p += 46 + nameLen + extraLen + commentLen;
    }
    const out = {};
    for (const e of entries) {
      const nameLen = view.getUint16(e.localOff + 26, true);
      const extraLen = view.getUint16(e.localOff + 28, true);
      const dataStart = e.localOff + 30 + nameLen + extraLen;
      const comp = bytes.slice(dataStart, dataStart + e.compSize);
      if (e.method === 0) out[e.name] = comp;
      else if (e.method === 8) out[e.name] = await inflateRaw(comp);
    }
    return out;
  }

  /* ---------- XML ---------- */
  function xmlDoc(text) {
    return new DOMParser().parseFromString(text, 'application/xml');
  }

  function parseSharedStrings(text) {
    if (!text) return [];
    const doc = xmlDoc(text);
    return Array.from(doc.getElementsByTagName('si')).map(si =>
      Array.from(si.getElementsByTagName('t')).map(t => t.textContent || '').join('')
    );
  }

  function colIndex(ref) {
    const m = String(ref || '').match(/^[A-Z]+/);
    if (!m) return 0;
    let n = 0;
    for (const ch of m[0]) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }

  function parseSheet(text, shared) {
    const doc = xmlDoc(text);
    const rows = [];
    Array.from(doc.getElementsByTagName('row')).forEach(row => {
      const arr = [];
      Array.from(row.getElementsByTagName('c')).forEach(c => {
        const idx = colIndex(c.getAttribute('r'));
        const t = c.getAttribute('t');
        let val = '';
        if (t === 's') {
          const v = c.getElementsByTagName('v')[0];
          val = v ? (shared[Number(v.textContent)] || '') : '';
        } else if (t === 'inlineStr') {
          val = Array.from(c.getElementsByTagName('t')).map(x => x.textContent || '').join('');
        } else if (t === 'b') {
          const v = c.getElementsByTagName('v')[0];
          val = v && v.textContent === '1' ? '是' : '否';
        } else {
          const v = c.getElementsByTagName('v')[0];
          val = v ? v.textContent : '';
        }
        arr[idx] = String(val === null || val === undefined ? '' : val);
      });
      rows.push(arr);
    });
    return rows;
  }

  async function readXlsx(buffer) {
    const files = await unzip(buffer);
    const decoder = new TextDecoder('utf-8');
    const shared = parseSharedStrings(files['xl/sharedStrings.xml'] ? decoder.decode(files['xl/sharedStrings.xml']) : '');
    const sheetName = Object.keys(files)
      .filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))[0];
    if (!sheetName) throw new Error('未在 xlsx 中找到工作表，请确认文件是否完整');
    const rows = parseSheet(decoder.decode(files[sheetName]), shared);
    return rows.filter(r => r.some(v => String(v || '').trim() !== ''));
  }

  /* ---------- CSV ---------- */
  function parseCsv(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = text.split(/\r?\n/)[0] || '';
    const delim = firstLine.indexOf('\t') >= 0 && firstLine.indexOf(',') < 0 ? '\t' : ',';
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else quoted = false;
        } else field += ch;
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === delim) {
        row.push(field); field = '';
      } else if (ch === '\n') {
        row.push(field); rows.push(row); row = []; field = '';
      } else if (ch !== '\r') {
        field += ch;
      }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(v => String(v || '').trim() !== ''));
  }

  App.Importer = {
    async readFile(file) {
      if (!file) throw new Error('请选择文件');
      const name = String(file.name || '').toLowerCase();
      if (!/\.(xlsx|csv)$/.test(name)) {
        throw new Error('仅支持 .xlsx 或 .csv 文件，请用 Excel 另存后重试');
      }
      if (file.size > 5 * 1024 * 1024) throw new Error('文件超过 5MB，请拆分后再导入');
      if (/\.csv$/.test(name)) {
        return parseCsv(await file.text());
      }
      return readXlsx(await file.arrayBuffer());
    }
  };
})();
