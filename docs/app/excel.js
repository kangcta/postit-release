// 루틴을 엑셀 파일(.xlsx)로: 기록, 달마다 보기, 통계의 시트 셋. PC용 src/HabitExcel.cs와 글자 하나까지 같아야 한다(test/habit-xlsx.txt)
// 저장용 원본은 그대로 "싱크메모 루틴.json"이고, 엑셀은 다른 곳에서 보거나 보관하는 용도라 다시 불러오지는 않는다
const HabitExcel = (() => {
  // 칸의 모양: styles의 cellXfs 차례
  const S = { no: 0, head: 1, date: 2, mid: 3, yes: 4, miss: 5, box: 6, title: 7, pct: 8, day: 9, time: 10, sun: 11, sat: 12, name: 13, dim: 14, since: 15, text: 16 }, Ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', Top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const esc = t => t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), col = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
  const part = p => p === 100 ? '1' : '0.' + Alarm.two(p);   // 비율. 기기마다 소수의 글자가 다르지 않게
  // 한 줄: [값, 모양]들. 글은 글로만 넣으므로 "="로 시작하는 이름도 셈이 되지 않는다
  const line = (r, cells) => `<row r="${r}">` + cells.map(([v, s], i) => { const at = `<c r="${col(i)}${r}" s="${s}"`; return v === null ? at + '/>' : typeof v === 'number' ? `${at}><v>${v}</v></c>` : v[0] === '#' ? `${at}><v>${v.slice(1)}</v></c>` : `${at} t="inlineStr"><is><t xml:space="preserve">${esc(v.slice(1))}</t></is></c>`; }).join('') + '</row>';
  // o: { wide(칸 너비), stay(위에 늘 보이는 줄 수), filter, print(가로로 한 쪽 너비에 맞춰 인쇄) }
  const sheet = (rows, o) => Top + `<worksheet xmlns="${Ns}">${o.print ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}<sheetViews><sheetView workbookViewId="0"${o.print ? ' showGridLines="0"' : ''}>${o.stay ? `<pane ySplit="${o.stay}" topLeftCell="A${o.stay + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols>${o.wide.map(([a, b, w]) => `<col min="${a}" max="${b}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((c, i) => line(i + 1, c)).join('')}</sheetData>${o.filter ? `<autoFilter ref="A1:${o.filter}"/>` : ''}${o.print ? '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' : ''}</worksheet>`;
  const t = s => "'" + s, date = s => Habit.num(s) + 25569, two = Alarm.two;

  // 기록: 하는 날마다 한 줄. 쉬는 날은 무언가 적었을 때만. 하루에 여러 번 적은 것은 더한다
  function log(list, now) {
    const rows = [['날짜', '요일', '루틴', '했는지', '숫자', '단위', '메모'].map(x => [t(x), S.head])], first = list.reduce((a, x) => x.start < a ? x.start : a, now);
    for (let n = Habit.num(first), e = Habit.num(now); n <= e; n++) { const s = Habit.from(n); for (const x of list) if (Habit.plan(x, s) || x.notes.has(s)) { const sum = Habit.sum(x, s), memo = Habit.memos(x, s); rows.push([[date(s), S.date], [t(Habit.W[Habit.dow(s)]), S.mid], [t(x.name), S.no], [t(x.done.has(s) ? '했음' : s === now ? '아직' : Habit.plan(x, s) ? '안 했음' : '쉬는 날'), S.mid], [sum ? '#' + Habit.raw(sum) : null, S.no], [sum && x.unit ? t(x.unit) : null, S.mid], [memo ? t(memo) : null, S.no]]); } }
    return sheet(rows, { wide: [[1, 1, 13], [2, 2, 7], [3, 3, 26], [4, 6, 11], [7, 7, 40]], stay: 1, filter: 'G' + rows.length });
  }
  // 달마다 보기: 가로는 날짜, 세로는 루틴. 최근 달부터
  function months(list, now) {
    const rows = [[[t('● 한 날    × 빠진 날    빈칸은 쉬는 날이거나 아직 안 한 날'), S.dim]]], first = list.reduce((a, x) => x.start < a ? x.start : a, now);
    for (let m = Habit.month(now, 0); m >= Habit.month(first, 0); m = Habit.month(m, -1)) {
      const end = Habit.add(Habit.month(m, 1), -1), to = end < now ? end : now, days = [...Array(31)].map((_, i) => m.slice(0, 8) + two(i + 1)), hue = s => s > end ? S.head : ({ 7: S.sun, 6: S.sat })[Habit.dow(s)] || S.head;
      rows.push([], [[t(`${m.slice(0, 4)}년 ${+m.slice(5, 7)}월`), S.title]], [[t('루틴'), S.head], ...days.map((s, i) => [s > end ? null : i + 1, hue(s)]), ...['한 날', '하는 날', '비율'].map(x => [t(x), S.head])], [[null, S.head], ...days.map(s => [s > end ? null : t(Habit.W[Habit.dow(s)]), hue(s)]), [null, S.head], [null, S.head], [null, S.head]]);
      for (const x of list) { if (x.start > end) continue; const [p, k] = Habit.count(x, m, to), n = p - (to === now && Habit.wait(x, now) ? 1 : 0); rows.push([[t(x.name), S.name], ...days.map(s => s > to || !Habit.plan(x, s) ? [null, S.box] : x.done.has(s) ? [t('●'), S.yes] : s === now ? [null, S.box] : [t('×'), S.miss]), [k, S.day], [n, S.day], [n ? '#' + part(Habit.pct(k, n)) : null, S.pct]]); }
    }
    return sheet(rows, { wide: [[1, 1, 20], [2, 32, 3.7], [33, 35, 8]], print: true });
  }
  // 통계: 루틴마다 한 줄. 화면의 통계와 같은 셈
  function stats(list, now) {
    const rows = [['루틴', '시작한 날', '하는 요일', '하는 날', '한 날', '빠진 날', '비율', '지금 연속', '최고 연속', '모두 더하면', '단위', '상태'].map(x => [t(x), S.head])];
    for (const x of list) { const r = Habit.total(x, now), e = Habit.ended(x), sum = [...x.notes.keys()].reduce((a, s) => a + (s <= now ? Habit.sum(x, s) : 0), 0), [run, best] = Habit.runs(x, now), u = Habit.unit(x) === '일' ? S.day : S.time; rows.push([[t(x.name), S.name], [date(x.start), S.since], [t(Habit.days(Habit.now(x))), S.text], [r.p, S.day], [r.k, S.day], [r.p - r.k, S.day], [r.p ? '#' + part(r.pct) : null, S.pct], [run, u], [best, u], [sum ? '#' + Habit.raw(sum) : null, S.text], [sum && x.unit ? t(x.unit) : null, S.text], [t(e ? (e.won ? '이룸 ' : '멈춤 ') + e.day : '진행 중'), S.text]]); }
    rows.push([], [[t(`${Habit.text(now, '')}까지의 기록이에요. 비율은 쉬는 요일을 빼고 셈해요. 오늘 것을 아직 안 했으면 오늘도 빼요.`), S.dim]]);
    return sheet(rows, { wide: [[1, 1, 26], [2, 2, 13], [3, 3, 20], [4, 11, 11], [12, 12, 18]], stay: 1, print: true });
  }

  const font = (size, more = '', color = 'FF282828') => `<font>${more}<sz val="${size}"/><color rgb="${color}"/><name val="맑은 고딕"/><family val="2"/></font>`, mid = '<alignment horizontal="center" vertical="center"/>', low = '<alignment vertical="center"/>', pad = '<alignment horizontal="left" vertical="center" indent="1"/>';
  const xf = (num, f, fill, line, a) => `<xf numFmtId="${num}" fontId="${f}" fillId="${fill}" borderId="${line}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${a}</xf>`, side = n => `<${n} style="thin"><color rgb="FFD5CFBE"/></${n}>`;
  const styles = Top + `<styleSheet xmlns="${Ns}"><numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="0&quot;일&quot;"/><numFmt numFmtId="166" formatCode="0&quot;번&quot;"/></numFmts>`
    + `<fonts count="8">${font(11)}${font(11, '<b/>')}${font(11, '<b/>', 'FF1F7F77')}${font(11, '', 'FFD9796F')}${font(14, '<b/>')}${font(11, '<b/>', 'FFC62828')}${font(11, '<b/>', 'FF3B6FB5')}${font(10, '', 'FF77736A')}</fonts>`
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1EDE0"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="17">${[[0, 0, 0, 0, low], [0, 1, 2, 1, mid], [164, 0, 0, 0, mid], [0, 0, 0, 0, mid], [0, 2, 0, 1, mid], [0, 3, 0, 1, mid], [0, 0, 0, 1, mid], [0, 4, 0, 0, low], [9, 0, 0, 1, mid], [165, 0, 0, 1, mid], [166, 0, 0, 1, mid], [0, 5, 2, 1, mid], [0, 6, 2, 1, mid], [0, 0, 0, 1, pad], [0, 7, 0, 0, low], [164, 0, 0, 1, mid], [0, 0, 0, 1, mid]].map(a => xf(...a)).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const Names = ['기록', '달마다 보기', '통계'], Rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', Pack = 'http://schemas.openxmlformats.org/package/2006/', Type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  // 파일 안에 들어가는 것들: [이름, 글]
  function parts(list, now = Habit.day()) {
    return [['[Content_Types].xml', Top + `<Types xmlns="${Pack}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${Type}sheet.main+xml"/>${Names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${Type}worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${Type}styles+xml"/></Types>`],
      ['_rels/.rels', Top + `<Relationships xmlns="${Pack}relationships"><Relationship Id="rId1" Type="${Rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', Top + `<workbook xmlns="${Ns}" xmlns:r="${Rel}"><sheets>${Names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', Top + `<Relationships xmlns="${Pack}relationships">${Names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${Rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId4" Type="${Rel}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', styles], ['xl/worksheets/sheet1.xml', log(list, now)], ['xl/worksheets/sheet2.xml', months(list, now)], ['xl/worksheets/sheet3.xml', stats(list, now)]];
  }
  const fileName = (now = Habit.day()) => `싱크메모 루틴 ${now}.xlsx`, file = (list, now) => new Blob([Zip.pack(parts(list, now).map(([n, s]) => [n, new TextEncoder().encode(s)]))], { type: Type + 'sheet' });
  return { parts, file, fileName };
})();
