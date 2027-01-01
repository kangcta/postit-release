// 그림과 PDF 속 글자: 문서에 붙인 그림과 PDF를 이 기기 안에서 읽어(어디로도 보내지 않는다) 저장 폴더의 "싱크메모 글자.json"에 적어 둔다.
// 검색은 그 파일을 본다. PC용은 src/Read.cs(윈도우에 든 글자 읽기). 형식과 나눠 읽는 규칙은 docs-format.md
const Letters = {
  key: p => p.replace(/^포스트잇_이미지\//, 'images/').replace(/^싱크메모_첨부파일\//, 'files/'),
  kind: p => /\.(png|jpe?g|gif|webp|bmp)$/i.test(p) ? 'pic' : /\.pdf$/i.test(p) ? 'pdf' : '',
  // 값: "솜씨|파일 크기\n글자". 솜씨 1: 웹과 폰이 그림을 읽은 것(PC가 다시 읽는다), 2: PC가 읽었거나 PDF에 든 글자를 그대로 꺼낸 것
  read(v) { const m = /^(\d)\|(\d+)\n/.exec(v || ''); return m ? { rank: +m[1], size: +m[2], text: v.slice(m[0].length) } : null; },
  write: (rank, size, text) => `${rank}|${size}\n${text}`,
  // 빈칸은 잘못 읽기 쉬워서 빼고 견준다
  flat: s => s.normalize('NFC').toLowerCase().replace(/\s+/g, ''),
  tidy(s, most) { const had = new Set(); return s.normalize('NFC').replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\ufffd]/g, ' ').replace(/[\uff01-\uff5e]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l && !had.has(l) && had.add(l)).join('\n').slice(0, most); },
  // 닮은 모양이라 잘못 읽기 쉬운 첫소리, 가운뎃소리, 끝소리(붙여넣기를 푿여넣기로). PC용 Letters.Twins와 같게 둔다
  twins: [
    ['ㄱㅋ ㄱㄲ ㄷㅌ ㄷㄸ ㅂㅍ ㅂㅁ ㅂㅃ ㅍㅁ ㅅㅆ ㅅㅈ ㅅㅊ ㅈㅊ ㅈㅉ ㅊㅆ ㅇㅎ ㅇㅁ', 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'],
    ['ㅜㅡ ㅜㅠ ㅗㅛ ㅏㅑ ㅓㅕ ㅐㅔ ㅐㅒ ㅔㅖ ㅐㅓ ㅝㅟ', 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'],
    ['ㄷㅌ ㄷㄹ ㅌㄹ ㅅㅈ ㅅㅊ ㅅㅆ ㅈㅊ ㅁㅇ ㄱㅋ ㄱㄲ ㅂㅍ ㅂㅁ', ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']
  ].map(([l, all]) => new Set(l.split(' ').flatMap(([a, b]) => [all.indexOf(a) * 32 + all.indexOf(b), all.indexOf(b) * 32 + all.indexOf(a)]))),
  // 두 글자가 몇 군데 다른지. 닮지 않은 데가 있으면 9
  apart(a, b) {
    if (a === b) return 0; a -= 0xac00; b -= 0xac00; if (a < 0 || b < 0 || a > 11171 || b > 11171) return 9;
    const one = (k, x, y) => x === y ? 0 : Letters.twins[k].has(x * 32 + y) ? 1 : 9; return one(0, Math.floor(a / 588), Math.floor(b / 588)) + one(1, Math.floor(a % 588 / 28), Math.floor(b % 588 / 28)) + one(2, a % 28, b % 28);
  },
  // 우리말에 없다시피 한 글자(푿, 붇, 쌧). 이런 글자로 적힌 것은 잘못 읽은 것이 거의 틀림없다. 받침 ㄷㅈㅊㅋㅌㅍ은 쓰는 글자가 몇 없어 적어 두고, 나머지는 흔히 쓰는 2350자(KS X 1001)에 없는 것. PC용 Letters.Odd와 같게 둔다
  ends: new Set('갇걷곧굳귿긷낟닫돋듣딛뜯맏묻믿받뻗섣숟싣쏟얻엳짇갖곶궂꽂낮늦딪맞맺멎빚잊잦젖짖찢찾엊꽃낯닻덫돛및몇벚빛숯좇쫓녘엌같겉곁깥끝낱맡뭍밑밭뱉볕붙샅솥숱얕옅짙팥흩갚겊깊높늪닢덮릎섶숲싶앞엎옆잎짚'), plain: null,
  odd(c) {
    if (!Letters.plain) { const b = new Uint8Array(4700); for (let i = 0; i < 2350; i++) { b[i * 2] = 0xb0 + Math.floor(i / 94); b[i * 2 + 1] = 0xa1 + i % 94; } Letters.plain = new Set(new TextDecoder('euc-kr').decode(b)); }
    const x = c.charCodeAt(0) - 0xac00, e = x % 28; return x >= 0 && x < 11172 && (e === 7 || e > 21 && e < 27 ? !Letters.ends.has(c) : !Letters.plain.has(c));
  },
  // 빈칸을 뺀 글에서 찾은 자리, 없으면 -1. 그대로 있는 것이 먼저이고, 없으면 닮은 글자로 잘못 읽은 것을 찾는다. 한글이 세 글자면 한 군데, 네 글자부터 두 군데까지.
  // 두 글자(붙여)는 엉뚱한 것이 나오기 쉬워서, 한 글자만 다르고 그 글자가 우리말에 없다시피 할 때만(푿여). 한 글자는 그대로만
  spot(flat, w) {
    const i = flat.indexOf(w); if (i >= 0 || !flat) return i; const n = (w.match(/[가-힣]/g) || []).length, most = n < 2 ? 0 : n === 3 ? 1 : 2, L = w.length, c = Array.from({ length: L }, (_, k) => w.charCodeAt(k)); if (!most) return -1;
    for (let s = 0; s + L <= flat.length; s++) { let off = 0, at = -1; for (let k = 0; k < L && off <= most; k++) { const x = flat.charCodeAt(s + k); if (x !== c[k]) { off += n === 2 && at >= 0 ? 9 : Letters.apart(x, c[k]); at = s + k; } } if (off <= most && (n > 2 || Letters.odd(flat[at]))) return s; }
    return -1;
  },
  // 찾은 말의 앞뒤를 한 줄로. 못 찾으면 ''
  near(text, w) {
    const f = Letters.flat(w), z = Letters.flat(text); if (!z.includes(f)) { const s = Letters.spot(z, f); if (s < 0) return ''; let k = 0, i = 0; while (i < text.length && (/\s/.test(text[i]) || k++ < s)) i++; w = ''; for (let j = i, left = f.length; j < text.length && left; j++) if (!/\s/.test(text[j])) { w += text[j]; left--; } }
    const m = new RegExp([...w.normalize('NFC').replace(/\s+/g, '')].map(c => c.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&')).join('\\s*'), 'iu').exec(text); if (!m) return '';
    const a = Math.max(0, m.index - 16), b = m.index + m[0].length + 44; return (a ? '…' : '') + text.slice(a, b).replace(/\s+/g, ' ').trim() + (b < text.length ? '…' : '');
  }
};

// 글자를 읽는 도구. 14MB쯤이라 읽을 것이 있을 때만 받아서 켠다. tesseract.js(글자)와 pdf.js(PDF), 둘 다 Apache-2.0
const Eye = (() => {
  const at = new URL('read/', document.baseURI).href; let engine = null, fix = null, pdf = null;
  const script = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('글자 읽기를 준비하지 못했어요')); }; document.head.append(s); });
  async function open() {
    if (engine) return engine; if (!window.Tesseract) await script(at + 'tesseract.min.js');
    engine = await Tesseract.createWorker('kor', 1, { workerPath: at + 'worker.min.js', corePath: at + 'tesseract-core-simd-lstm.wasm.js', langPath: at.replace(/\/$/, ''), workerBlobURL: false, gzip: false, cacheMethod: 'none' });
    await engine.setParameters({ tessedit_pageseg_mode: '6', user_defined_dpi: '200' }); return engine;
  }
  const clean = (c, g) => new Promise((ok, no) => { fix ||= new Worker(at + 'prep.js'); const d = g.getImageData(0, 0, c.width, c.height); fix.onmessage = e => ok(new ImageData(new Uint8ClampedArray(e.data), c.width, c.height)); fix.onerror = no; fix.postMessage({ w: c.width, h: c.height, buf: d.data.buffer }, [d.data.buffer]); });
  // 있는 그대로 한 번, 손본 것으로 한 번 읽는다. 서로 놓치는 것이 다르다
  async function canvas(c) {
    const e = await open(), g = c.getContext('2d', { willReadFrequently: true }), one = async () => (await e.recognize(c)).data.text; const a = await one(); g.putImageData(await clean(c, g), 0, 0); return a + '\n' + await one();
  }
  const blank = (w, h) => { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); g.fillStyle = 'white'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; return [c, g]; };
  async function picture(blob) {
    const i = await createImageBitmap(blob), w = i.width, h = i.height, big = Math.max(w, h); if (Math.min(w, h) < 24) return '';
    // 긴 화면 캡처는 잘라서 읽는다. 줄이면 글자가 뭉개진다. 자른 곳의 줄은 조금 겹쳐 두 번 읽는다
    const long = h > w * 3, k = long ? Math.min(3, Math.max(.5, 1100 / w)) : big < 1800 ? Math.min(3, 1800 / big) : Math.min(1, 2400 / big), step = long ? Math.round(2200 / k) : h, out = [];
    for (let y = 0; y < h && out.length < 20; y += step) { const part = Math.min(h - y, step + (long ? Math.round(60 / k) : 0)), [c, g] = blank(w * k, part * k); g.drawImage(i, 0, y, w, part, 0, 0, c.width, c.height); out.push(await canvas(c)); c.width = 0; }
    i.close(); return out.join('\n');
  }
  // 글자가 든 PDF는 그대로 꺼내고, 스캔한 쪽은 그림으로 그려 읽는다. all: 글자를 그대로 꺼냈는지
  const Pages = 300, Scans = 30;
  async function paper(blob, go) {
    if (!pdf) { pdf = await import(at + 'pdf/pdf.min.mjs'); pdf.GlobalWorkerOptions.workerSrc = at + 'pdf/pdf.worker.min.mjs'; }
    const job = pdf.getDocument({ data: await blob.arrayBuffer(), cMapUrl: at + 'pdf/cmaps/', cMapPacked: true, standardFontDataUrl: at + 'pdf/fonts/', wasmUrl: at + 'pdf/wasm/', isEvalSupported: false, verbosity: 0 }), out = []; let all = true, scans = 0;
    try {
      const d = await job.promise; if (d.numPages > Pages) all = false;
      for (let n = 1; n <= Math.min(d.numPages, Pages) && go(); n++) {
        const p = await d.getPage(n), t = (await p.getTextContent()).items.map(i => (i.str || '') + (i.hasEOL ? '\n' : '')).join(''), z = t.replace(/\s/g, ''), good = (z.match(/[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9.,()%:\/\-~·]/g) || []).length;
        if (z.length >= 20 && good > z.length * .6) out.push(t);
        else {
          const v = p.getViewport({ scale: 1 }), ops = z.length ? null : (await p.getOperatorList()).fnArray; if (ops && !ops.length) { p.cleanup(); continue; } all = false; out.push(t); if (++scans > Scans) { p.cleanup(); continue; }
          const [c, g] = blank(v.width * 2200 / Math.max(v.width, v.height), v.height * 2200 / Math.max(v.width, v.height)); await p.render({ canvas: c, canvasContext: g, viewport: p.getViewport({ scale: 2200 / Math.max(v.width, v.height) }) }).promise; out.push(await canvas(c)); c.width = 0;
        }
        p.cleanup();
      }
    } finally { await job.destroy().catch(() => { }); }
    return { text: out.join('\n'), all };
  }
  return { picture, paper, async close() { const e = engine; engine = null; fix?.terminate(); fix = null; await e?.terminate(); } };
})();

// 읽을 것을 찾아 하나씩 읽고, 모아서 적는다. 화면이 보이고 글을 적지 않을 때만 일한다
class Reader {
  done = new Map(); flats = new Map(); bad = new Map(); busy = false; over = false; wait = 0; onread = () => { }; idle = () => true;
  constructor(store) { this.store = store; }
  value(k) { return this.done.get(k) ?? this.store.letters[k]; }
  text(p) { return Letters.read(this.value(Letters.key(p)))?.text || ''; }
  flat(p) { const k = Letters.key(p), v = this.value(k); if (!v) return ''; let f = this.flats.get(k); if (f?.v !== v) this.flats.set(k, f = { v, flat: Letters.flat(Letters.read(v)?.text || '') }); return f.flat; }
  parts(n) { return n.locked ? [] : partsOf(n).filter(t => t.kind !== 'link'); }
  all(n) { return this.parts(n).map(t => this.flat(t.at)).join('\n'); }
  // 아직 읽지 않은 것들, 새것부터
  left() {
    const r = new Map(), net = navigator.connection, far = net && (net.type === 'cellular' || net.saveData);
    for (const n of this.store.notes) if (!n.dead) for (const t of this.parts(n)) {
      const k = Letters.key(t.at), kind = Letters.kind(k), f = kind && !r.has(k) && this.store.fileOf(t.at), size = +f?.size || 0; if (!f || !size || size > 5e7) continue;
      const v = Letters.read(this.value(k)); if (v && v.size === size || this.bad.get(k) > Date.now()) continue;
      r.set(k, { k, kind, f, size, far: far && (size > 3e6 || !(Date.now() - new Date(f.createdTime) < 864e5)) });   // 데이터를 쓰는 중이면 요즘 붙인 작은 것만
    }
    return [...r.values()].sort((a, b) => a.f.createdTime < b.f.createdTime ? 1 : -1);
  }
  // PC가 켜져 있으면 PC가 더 잘 읽는다. 갓 붙인 것은 2분 기다린다
  next() { return this.left().find(x => !x.far && !(Date.now() - new Date(x.f.createdTime) < Reader.Wait)); }
  static Wait = 120000;
  async tick() {
    if (this.busy || this.over || Date.now() < this.wait) return; this.busy = true; const go = () => !this.over && document.visibilityState === 'visible';
    try {
      this.drop();
      for (let x; go() && (x = this.next());) {
        while (go() && !this.idle()) await new Promise(k => setTimeout(k, 1000)); if (!go()) break;
        const b = await (this.store.drive.peek || this.store.drive.blob).call(this.store.drive, x.f.id); let r = { text: '', all: false };
        try { r = x.kind === 'pdf' ? await Eye.paper(b, go) : { text: await Eye.picture(b), all: false }; }
        catch (e) { if (/준비하지 못했어요|import|fetch|network/i.test(e?.message || e)) throw e; console.warn('글자를 읽지 못함', x.k, e); }   // 망가졌거나 비밀번호가 걸린 파일은 빈 글로 적어 다시 읽지 않는다. PC가 한 번 더 본다
        if (!go()) break; this.done.set(x.k, Letters.write(r.all ? 2 : 1, x.size, Letters.tidy(r.text, 100000))); this.onread();
        if (this.done.size >= 20) await this.save(); await new Promise(k => setTimeout(k, 200));
      }
    } catch (e) { if (!(e instanceof NeedLogin || e instanceof DriveError)) console.warn(e); this.wait = Date.now() + 3e5; }
    finally { try { await this.save(); } catch { this.wait = Date.now() + 6e4; } await Eye.close().catch(() => { }); this.busy = false; }
  }
  // 문서를 잠그면 그 문서에만 붙은 것의 글자는 지운다. 잠긴 문서의 내용이 글자 파일로 보이지 않게
  drop() {
    const shut = new Set(), use = new Set(); for (const n of this.store.notes) if (n.locked) { for (const m of n.text.matchAll(/\]\(([^)\s]+)\)/g)) { const f = Md.fileOf(m[1]); if (f) shut.add(Letters.key(f)); } } else for (const t of this.parts(n)) use.add(Letters.key(t.at));
    for (const k of shut) if (!use.has(k) && this.value(k) != null) this.done.set(k, null);
  }
  async save() {
    if (!this.done.size || this.over) return; const l = [...this.done];
    const d = await this.store.run(() => this.store.edit(Names.letters, d => {
      let sum = Object.values(d).reduce((a, v) => a + v.length, 0);
      for (const [k, v] of l) { if (v == null) { delete d[k]; continue; } const now = Letters.read(v), was = Letters.read(d[k]); if (was && was.size === now.size && was.rank >= now.rank) continue; const t = sum > 3e6 ? v.slice(0, 5000) : v; d[k] = t; sum += t.length; }   // 글자 파일이 너무 커지지 않게
    }));
    this.store.letters = d; for (const [k, v] of l) if (this.done.get(k) === v) this.done.delete(k);
  }
  stop() { this.over = true; }
}
