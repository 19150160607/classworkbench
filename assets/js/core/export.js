/* 导出引擎：原生生成真正的 .docx / .xlsx（ZIP + OOXML），并归档到文档中心 */
(function () {
  'use strict';
  const App = window.App;
  const U = App.U;

  /* ================= ZIP (store, no compression) ================= */
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function toBytes(data) {
    if (data instanceof Uint8Array) return data;
    return new TextEncoder().encode(String(data));
  }

  function zip(files) {
    const chunks = [], central = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

    files.forEach(f => {
      const name = toBytes(f.name);
      const data = toBytes(f.data);
      const crc = crc32(data);

      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      local.set(name, 30);

      chunks.push(local, data);

      const cd = new Uint8Array(46 + name.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(name, 46);
      central.push(cd);

      offset += local.length + data.length;
    });

    let cdSize = 0;
    central.forEach(c => { cdSize += c.length; });

    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    return new Blob(chunks.concat(central, [end]), { type: 'application/zip' });
  }

  /* ================= 通用 ================= */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function plain(s) {
    return String(s === null || s === undefined ? '' : s).replace(/\r?\n/g, ' ');
  }

  /* ================= DOCX ================= */
  function wRun(text, o) {
    o = o || {};
    const rpr = '<w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体"/>' +
      (o.bold ? '<w:b/>' : '') +
      '<w:sz w:val="' + (o.size || 21) + '"/><w:szCs w:val="' + (o.size || 21) + '"/>' +
      (o.color ? '<w:color w:val="' + o.color + '"/>' : '') + '</w:rPr>';
    return '<w:r>' + rpr + '<w:t xml:space="preserve">' + esc(plain(text)) + '</w:t></w:r>';
  }

  function wPara(text, o) {
    o = o || {};
    const ppr = '<w:pPr><w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after === undefined ? 80 : o.after) +
      '" w:line="' + (o.line || 320) + '" w:lineRule="auto"/><w:jc w:val="' + (o.align || 'left') + '"/>' +
      (o.border ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="3" w:color="B7C8DA"/></w:pBdr>' : '') +
      (o.keepNext ? '<w:keepNext/>' : '') + '</w:pPr>';
    return '<w:p>' + ppr + wRun(text, o) + '</w:p>';
  }

  function wTable(columns, rows) {
    const total = 9026;
    const weights = columns.map(c => Number(c.width) || 10);
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    const widths = weights.map(w => Math.max(600, Math.round(total * w / sum)));
    const borders = '<w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s =>
        '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="B8C7D9"/>').join('') +
      '</w:tblBorders>';
    const tblPr = '<w:tblPr><w:tblW w:w="' + total + '" w:type="dxa"/>' + borders +
      '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>';
    const grid = '<w:tblGrid>' + widths.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>';

    function cell(text, w, head) {
      return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' +
        (head ? '<w:shd w:val="clear" w:color="auto" w:fill="DCE9F7"/>' : '') +
        '<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20" w:line="260" w:lineRule="auto"/><w:jc w:val="' + (head ? 'center' : 'left') + '"/></w:pPr>' +
        wRun(text, { bold: head, size: 18, color: head ? '1F3F60' : '1A2733' }) + '</w:p></w:tc>';
    }

    let xml = '<w:tbl>' + tblPr + grid;
    xml += '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + columns.map((c, i) => cell(c.label, widths[i], true)).join('') + '</w:tr>';
    if (!rows.length) {
      xml += '<w:tr>' + columns.map((c, i) => cell(i === 0 ? '暂无记录' : '', widths[i], false)).join('') + '</w:tr>';
    } else {
      rows.forEach(r => {
        xml += '<w:tr>' + columns.map((c, i) => cell(r[i] === undefined ? '' : r[i], widths[i], false)).join('') + '</w:tr>';
      });
    }
    xml += '</w:tbl>';
    return xml;
  }

  function buildDocx(p) {
    const columns = p.columns || [];
    const rows = p.rows || [];
    const store = App.Store;
    const school = store.settings.school || '学校';
    const cls = store.settings.className || '班级';
    const term = store.settings.year + '学年' + store.settings.term;

    let body = '';
    body += wPara(p.title || '导出文档', { align: 'center', bold: true, size: 34, after: 60, line: 360 });
    if (p.subtitle) body += wPara(p.subtitle, { align: 'center', size: 21, color: '4A5E72', after: 140 });
    body += '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="2B6CB0"/></w:pBdr><w:spacing w:after="120"/></w:pPr></w:p>';

    const meta = p.meta || [];
    if (meta.length) {
      body += meta.map(m => wPara(m[0] + '：' + m[1], { size: 19, after: 40 })).join('');
      body += wPara('', { after: 60 });
    }

    if (columns.length) {
      body += wTable(columns, rows);
      body += wPara('', { after: 60 });
    }

    (p.summary || []).forEach(s => {
      body += wPara('· ' + s, { size: 19, before: 40, after: 40 });
    });

    if ((p.signature || []).length) {
      body += wPara('', { before: 240, after: 120 });
      body += '<w:p><w:pPr><w:spacing w:before="120" w:after="160"/></w:pPr></w:p>';
      const sig = p.signature;
      body += '<w:tbl><w:tblPr><w:tblW w:w="9026" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="4513"/><w:gridCol w:w="4513"/></w:tblGrid>';
      for (let i = 0; i < sig.length; i += 2) {
        body += '<w:tr>';
        body += '<w:tc><w:tcPr><w:tcW w:w="4513" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr>' + wRun(sig[i], { size: 21 }) + '</w:p></w:tc>';
        body += '<w:tc><w:tcPr><w:tcW w:w="4513" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr>' + wRun(sig[i + 1] || '', { size: 21 }) + '</w:p></w:tc>';
        body += '</w:tr>';
      }
      body += '</w:tbl>';
    }

    body += wPara('本文件由班级管理系统生成 · 数据仅存储于本机浏览器，未上传第三方平台', { align: 'center', size: 17, color: '7B8FA4', before: 360, after: 0 });

    const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<w:p><w:pPr><w:jc w:val="left"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="B7C8DA"/></w:pBdr></w:pPr>' +
      wRun(school + ' · ' + cls + ' · ' + term, { size: 18, color: '5B6C7E' }) +
      '<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:tab/></w:r>' + wRun('班级管理系统存档件', { size: 18, color: '5B6C7E' }) +
      '</w:p></w:hdr>';

    const footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<w:p><w:pPr><w:jc w:val="center"/><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="B7C8DA"/></w:pBdr></w:pPr>' +
      wRun('第 ', { size: 18, color: '5B6C7E' }) +
      '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="5B6C7E"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="5B6C7E"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>' +
      '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="5B6C7E"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>' +
      wRun('1', { size: 18, color: '5B6C7E' }) +
      '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="5B6C7E"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>' +
      wRun(' 页 / 共 ', { size: 18, color: '5B6C7E' }) +
      '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="5B6C7E"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="5B6C7E"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>' +
      '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="5B6C7E"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>' +
      wRun('1', { size: 18, color: '5B6C7E' }) +
      '<w:r><w:rPr><w:sz w:val="18"/><w:color w:val="5B6C7E"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>' +
      wRun(' 页', { size: 18, color: '5B6C7E' }) +
      '</w:p></w:ftr>';

    const document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<w:body>' + body +
      '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/>' +
      '<w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="720" w:footer="720" w:gutter="0"/>' +
      '<w:cols w:space="720"/><w:docGrid w:linePitch="312"/></w:sectPr>' +
      '</w:body></w:document>';

    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体" w:hAnsi="宋体" w:cs="宋体"/>' +
      '<w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:line="320" w:lineRule="auto" w:after="80"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '</w:styles>';

    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
      '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';

    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';

    const docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
      '</Relationships>';

    const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(p.title || '导出文档') + '</dc:title>' +
      '<dc:creator>班级管理系统</dc:creator>' +
      '<cp:lastModifiedBy>班级管理系统</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:modified>' +
      '</cp:coreProperties>';

    const app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
      '<Application>班级管理系统</Application><Company>' + esc(school) + '</Company></Properties>';

    return zip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: 'docProps/core.xml', data: core },
      { name: 'docProps/app.xml', data: app },
      { name: 'word/document.xml', data: document },
      { name: 'word/styles.xml', data: styles },
      { name: 'word/header1.xml', data: header },
      { name: 'word/footer1.xml', data: footer },
      { name: 'word/_rels/document.xml.rels', data: docRels }
    ]);
  }

  /* ================= XLSX ================= */
  function colLetter(n) {
    let s = '';
    let x = n;
    while (x > 0) {
      const m = (x - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      x = Math.floor((x - 1) / 26);
    }
    return s;
  }

  function xCell(ref, value, style) {
    const s = style === undefined ? 0 : style;
    if (value === null || value === undefined || value === '') {
      return '<c r="' + ref + '" s="' + s + '"/>';
    }
    if (typeof value === 'number' && isFinite(value)) {
      return '<c r="' + ref + '" s="' + s + '"><v>' + value + '</v></c>';
    }
    return '<c r="' + ref + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + esc(plain(value)) + '</t></is></c>';
  }

  function buildXlsx(p) {
    const columns = p.columns || [];
    const rows = p.rows || [];
    const colCount = Math.max(1, columns.length);
    const sheetRows = [];
    let r = 0;
    const push = cells => { r++; sheetRows.push('<row r="' + r + '">' + cells.join('') + '</row>'); };

    // 标题
    const titleCells = [xCell('A1', p.title || '导出表格', 2)];
    for (let i = 2; i <= colCount; i++) titleCells.push(xCell(colLetter(i) + '1', '', 2));
    push(titleCells);

    // 元信息
    const metaPairs = (p.meta || []).map(m => m[0] + '：' + m[1]).join('    ');
    const metaCells = [xCell('A2', metaPairs || ('班级：' + App.Store.settings.className + '    导出时间：' + U.now()), 0)];
    for (let i = 2; i <= colCount; i++) metaCells.push(xCell(colLetter(i) + '2', '', 0));
    push(metaCells);
    push([]); // 空行

    // 表头
    const headRow = r + 1;
    push(columns.map((c, i) => xCell(colLetter(i + 1) + headRow, c.label, 1)));

    // 数据
    if (rows.length) {
      rows.forEach(row => {
        const next = r + 1;
        push(columns.map((c, i) => xCell(colLetter(i + 1) + next, row[i], 3)));
      });
    } else {
      const next = r + 1;
      const emptyCells = [xCell('A' + next, '暂无记录', 3)];
      for (let i = 2; i <= colCount; i++) emptyCells.push(xCell(colLetter(i) + next, '', 3));
      push(emptyCells);
    }

    // 汇总
    if ((p.summary || []).length) {
      push([]);
      (p.summary || []).forEach(s => {
        const next = r + 1;
        const cells = [xCell('A' + next, '· ' + s, 0)];
        for (let i = 2; i <= colCount; i++) cells.push(xCell(colLetter(i) + next, '', 0));
        push(cells);
      });
    }

    const lastRef = colLetter(colCount) + r;
    const merges = ['A1:' + colLetter(colCount) + '1'];
    if (metaPairs || colCount > 1) merges.push('A2:' + colLetter(colCount) + '2');
    (p.summary || []).forEach((s, idx) => {
      const rowNo = r - (p.summary.length - 1 - idx);
      if (colCount > 1) merges.push('A' + rowNo + ':' + colLetter(colCount) + rowNo);
    });

    const colsXml = '<cols>' + columns.map((c, i) =>
      '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (Number(c.width) || 14) + '" customWidth="1"/>').join('') + '</cols>';

    const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<dimension ref="A1:' + lastRef + '"/>' +
      '<sheetViews><sheetView tabSelected="1" workbookViewId="0">' +
      '<pane ySplit="' + headRow + '" topLeftCell="A' + (headRow + 1) + '" activePane="bottomLeft" state="frozen"/>' +
      '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="20"/>' + colsXml +
      '<sheetData>' + sheetRows.join('') + '</sheetData>' +
      (merges.length ? '<mergeCells count="' + merges.length + '">' + merges.map(m => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '') +
      '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
      '</worksheet>';

    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="' + esc((p.sheetName || '导出数据').slice(0, 28)) + '" sheetId="1" r:id="rId1"/></sheets>' +
      '<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">\'' + esc((p.sheetName || '导出数据').slice(0, 28)) + '\'!$1:$' + headRow + '</definedName></definedNames>' +
      '</workbook>';

    const workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="3">' +
      '<font><sz val="11"/><color rgb="FF1A2733"/><name val="宋体"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF1F3F60"/><name val="宋体"/></font>' +
      '<font><b/><sz val="16"/><color rgb="FF1A2733"/><name val="宋体"/></font>' +
      '</fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFDCE9F7"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FFB8C7D9"/></left><right style="thin"><color rgb="FFB8C7D9"/></right>' +
      '<top style="thin"><color rgb="FFB8C7D9"/></top><bottom style="thin"><color rgb="FFB8C7D9"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="4">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
      '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';

    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';

    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';

    const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(p.title || '导出表格') + '</dc:title><dc:creator>班级管理系统</dc:creator>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:modified></cp:coreProperties>';

    const app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
      '<Application>班级管理系统</Application></Properties>';

    return zip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: 'docProps/core.xml', data: core },
      { name: 'docProps/app.xml', data: app },
      { name: 'xl/workbook.xml', data: workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { name: 'xl/styles.xml', data: styles },
      { name: 'xl/worksheets/sheet1.xml', data: sheet }
    ]);
  }

  /* ================= 文档中心 ================= */
  function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\s]/g, '').slice(0, 40) || '未命名';
  }

  const Docs = App.Docs = {
    safeName,
    filename(moduleName, objectName, ext) {
      const st = App.Store.settings;
      const version = App.Store.nextDocVersion(moduleName, objectName);
      return [safeName(st.className), safeName(moduleName), safeName(objectName), U.today(), version].join('_') + '.' + ext;
    },
    buildBlob(kind, payload) {
      return kind === 'xlsx' ? buildXlsx(payload) : buildDocx(payload);
    },
    exportAndSave(opt) {
      const moduleName = opt.module;
      const objectName = opt.object || '导出数据';
      const kind = opt.kind === 'xlsx' ? 'xlsx' : 'docx';
      const payload = opt.payload;
      const name = opt.name || this.filename(moduleName, objectName, kind);
      const blob = this.buildBlob(kind, payload);
      const version = (name.match(/_(v\d+\.\d+)\.\w+$/) || [])[1] || App.Store.nextDocVersion(moduleName, objectName);
      const record = {
        id: U.uid('doc'),
        name,
        module: moduleName,
        object: objectName,
        kind,
        type: kind === 'xlsx' ? 'Excel 表格' : 'Word 文档',
        direction: 'out',
        owner: App.Store.actor(),
        date: U.today(),
        version,
        createdAt: U.now(),
        size: blob.size,
        payload
      };
      App.Store.insert('documents', record);
      U.downloadBlob(blob, name);
      App.Store.log(moduleName, '导出文档', objectName, name + '（' + U.fileSize(blob.size) + '），已归档至我的文档库');
      if (App.UI) App.UI.toast('已导出并归档：' + name, 'success');
      return record;
    },
    download(record) {
      if (!record || !record.payload) {
        if (App.UI) App.UI.toast('该文档缺少可还原的数据快照，无法下载', 'warn');
        return;
      }
      const blob = this.buildBlob(record.kind, record.payload);
      U.downloadBlob(blob, record.name);
      App.Store.log('文档中心', '下载文档', record.name, U.fileSize(blob.size));
      if (App.UI) App.UI.toast('开始下载：' + record.name, 'success');
    },
    previewHTML(record) {
      const p = record.payload || {};
      const meta = (p.meta || []).map(m => '<span><b>' + U.esc(m[0]) + '：</b>' + U.esc(m[1]) + '</span>').join('　');
      const columns = p.columns || [];
      const rows = p.rows || [];
      const head = columns.length ? '<tr>' + columns.map(c => '<th>' + U.esc(c.label) + '</th>').join('') + '</tr>' : '';
      const body = rows.length
        ? rows.map(r => '<tr>' + columns.map((c, i) => '<td>' + U.esc(r[i] === undefined ? '' : r[i]) + '</td>').join('') + '</tr>').join('')
        : '<tr><td colspan="' + Math.max(1, columns.length) + '" style="text-align:center;color:#62748A">暂无记录</td></tr>';
      const summary = (p.summary || []).map(s => '<div style="margin-top:8px">· ' + U.esc(s) + '</div>').join('');
      return '<div class="p-sub">' + U.esc(p.subtitle || '') + '</div>' +
        '<div style="font-size:14px;color:#3D4F60;margin-bottom:6px">' + meta + '</div>' +
        '<table><thead>' + head + '</thead><tbody>' + body + '</tbody></table>' +
        summary +
        '<div class="p-sign"><span>班主任签字：____________</span><span>年级组长签字：____________</span><span>日期：____年__月__日</span></div>' +
        '<div class="p-foot">本文件由班级管理系统生成 · 数据仅存储于本机浏览器</div>';
    },
    print(record) {
      const html = this.previewHTML(record);
      const p = record.payload || {};
      const doc = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + U.esc(record.name) + '</title>' +
        '<style>body{font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:14px;color:#1A2733;padding:28px 34px}' +
        'h2{text-align:center;font-size:19px;margin:0 0 4px}.p-sub{text-align:center;color:#62748A;margin-bottom:16px}' +
        'table{width:100%;border-collapse:collapse;font-size:13px;margin-top:12px}th,td{border:1px solid #C9D5E2;padding:6px 8px;text-align:left}' +
        'th{background:#EDF4FC}.p-sign{display:flex;justify-content:space-between;margin-top:34px;font-size:13px;color:#3D4F60}' +
        '.p-foot{margin-top:26px;text-align:center;color:#62748A;font-size:12px;border-top:1px solid #E3E9F0;padding-top:8px}' +
        '@page{size:A4;margin:16mm}</style></head><body>' +
        '<h2>' + U.esc(p.title || record.object) + '</h2>' + html + '</body></html>';
      const frame = document.getElementById('printFrame');
      frame.onload = null;
      const fdoc = frame.contentWindow.document;
      fdoc.open();
      fdoc.write(doc);
      fdoc.close();
      setTimeout(() => {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      }, 220);
      App.Store.log('打印中心', '打印文档', record.name, '调用浏览器打印');
    }
  };
})();
