// Đọc tên sheet, dòng tiêu đề sheet 1 và cột A sheet 3 của file xlsx (không cần thư viện: giải nén bằng unzip).
function xlsxSheets(file) {
  const { execFileSync } = require('node:child_process');
  const read = entry => { try { return execFileSync('unzip', ['-p', file, entry], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); } catch { return ''; } };
  const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  const names = [...read('xl/workbook.xml').matchAll(/<sheet [^>]*name="([^"]+)"/g)].map(m => decode(m[1]));
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => decode([...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(x => x[1]).join('')));
  const cells = xml => [...xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(m => {
    const v = (m[4] || '').match(/<v>([^<]*)<\/v>/)?.[1];
    const inline = (m[4] || '').match(/<t[^>]*>([^<]*)<\/t>/)?.[1];
    return { col: m[1], row: +m[2], text: /t="s"/.test(m[3]) ? shared[+v] : decode(inline ?? v ?? '') };
  });
  const s1 = cells(read('xl/worksheets/sheet1.xml'));
  const s3 = cells(read('xl/worksheets/sheet3.xml'));
  return {
    names,
    header: s1.filter(c => c.row === 1 && c.text).map(c => c.text),
    stores: s3.filter(c => c.text).map(c => c.text),
  };
}

module.exports = { xlsxSheets };
