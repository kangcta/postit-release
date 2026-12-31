// 공유: 문서를 그림까지 담아 PDF, 웹문서, 그림 한 장으로 만들고, 싱크메모끼리 주고받는 파일(제목.싱크메모.zip)을 만들고 읽는다.
// PC용 Share.cs, Send.cs와 같은 규칙. zip의 형식은 docs-format.md
'use strict';
class Bad extends Error { }   // 사용자에게 그대로 보여 줄 말

const Zip = (() => {
  const Table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const crc = (b, before = 0) => { let c = ~before; for (let i = 0; i < b.length; i++) c = Table[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; };
  const Broken = '파일이 깨졌거나 덜 받아졌어요. 다시 받아서 해 주세요.', TooBig = '파일이 너무 커서 불러올 수 없어요. 300MB까지 받을 수 있어요.';
  // 파일들을 압축하지 않고 하나로 묶는다. list: [이름, Uint8Array나 Blob, 미리 셈한 crc]. 그림과 첨부파일은 대개 이미 압축된 것이다
  function pack(list) {
    const out = [], toc = [], d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate(); let at = 0, size = 0;
    for (const [name, b, sum = crc(b)] of list) {
      const n = new TextEncoder().encode(name), big = b.size ?? b.length, make = (len, sign, more) => { const v = new DataView(new ArrayBuffer(len)); v.setUint32(0, sign, true); let p = 4; if (more) { v.setUint16(p, 20, true); p += 2; } for (const x of [20, 0x800, 0, time, date]) { v.setUint16(p, x, true); p += 2; } for (const x of [sum, big, big]) { v.setUint32(p, x, true); p += 4; } v.setUint16(p, n.length, true); if (more) v.setUint32(42, at, true); return v; };
      toc.push(make(46, 0x02014B50, true), n); size += 46 + n.length; out.push(make(30, 0x04034B50), n, b); at += 30 + n.length + big;
    }
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054B50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
    return new Blob([...out, ...toc, e], { type: 'application/zip' });
  }
  // 목차를 읽는다. 이름 -> 꺼내는 함수(most: 이만큼까지만). 적힌 크기는 믿지 않고 실제로 나온 양을 센다
  async function open(file, most) {
    if (file.size > most + (20 << 20)) throw new Bad(TooBig); const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer), bad = () => { throw new Bad(Broken); }; let e = b.length - 22;
    for (; e >= 0 && e > b.length - 65600; e--) if (v.getUint32(e, true) === 0x06054B50) break; if (e < 0 || v.getUint32(e, true) !== 0x06054B50) bad();
    const count = v.getUint16(e + 10, true), all = new Map(); let p = v.getUint32(e + 16, true); if (count > 1000) throw new Bad('파일이 너무 많이 들어 있어서 불러올 수 없어요.');
    try {
      for (let i = 0; i < count; i++) {
        if (v.getUint32(p, true) !== 0x02014B50) bad(); const how = v.getUint16(p + 10, true), sum = v.getUint32(p + 16, true), size = v.getUint32(p + 20, true), len = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), secret = v.getUint16(p + 8, true) & 1;
        all.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + len)).replaceAll('\\', '/'), async max => {
          if (secret || how && how !== 8 || at + 30 > b.length || v.getUint32(at, true) !== 0x04034B50) bad(); const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); if (from + size > b.length) bad();
          const raw = b.subarray(from, from + size), l = []; let n = 0; if (!how) { if (size > max) throw new Bad(TooBig); if (crc(raw) !== sum) bad(); return raw; }
          const r = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
          for (;;) { let x; try { x = await r.read(); } catch { bad(); } if (x.done) break; n += x.value.length; if (n > max) { r.cancel().catch(() => { }); throw new Bad(TooBig); } l.push(x.value); }
          const o = new Uint8Array(n); let k = 0; for (const x of l) { o.set(x, k); k += x.length; } if (crc(o) !== sum) bad(); return o;
        });
        p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      }
    } catch (x) { if (x instanceof RangeError) bad(); throw x; }
    return all;
  }
  return { pack, open, crc };
})();

const Send = (() => {
  const Ext = '.싱크메모.zip', Most = 300 * 2 ** 20, MostText = 5 * 2 ** 20, Link = /\]\((?:\.\.\/)*(images|files|포스트잇_이미지|싱크메모_첨부파일)\/([^)/\\]+)\)/g;
  const real = s => { try { return decodeURIComponent(s); } catch { return s; } }, now = d => ({ 포스트잇_이미지: 'images', 싱크메모_첨부파일: 'files' })[d] || d, low = s => s.toLowerCase();
  const plain = n => n.replace(/^[ .]+|[ .]+$/g, '') !== '' && !/[\x00-\x1f"<>|:*?\\/]/.test(n), safe = n => plain(n) && n.length <= 200 && !/[ .]$/.test(n) && !/^(CON|PRN|AUX|NUL|COM\d|LPT\d)\s*(\.|$)/i.test(n), image = n => /\.(png|jpe?g|gif|bmp)$/i.test(n);
  const Mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }, mime = n => Mime[low(n.split('.').pop())] || 'application/octet-stream';
  // 메모 하나를 파일로. 읽지 못해 빠진 그림과 첨부파일의 수도 돌려준다. read(경로) -> Blob이나 null
  async function write(title, text, color, read) {
    text = Md.fixLinks(Md.norm(text), ''); const put = new Map(); let missing = 0, size = 0;
    for (const m of text.matchAll(Link)) {
      const name = real(m[2]), to = now(m[1]) + '/' + name; if (!plain(name) || put.has(low(to))) continue;
      const b = await read(m[1] + '/' + name); if (!b) { put.set(low(to), null); missing++; continue; } if ((size += b.size) > Most) throw new Bad('그림과 첨부파일이 너무 커서 한 파일에 담을 수 없어요. 300MB까지 보낼 수 있어요.'); put.set(low(to), [to, new Uint8Array(await b.arrayBuffer())]);
    }
    text = text.replace(Link, (_, d, n) => `](${now(d)}/${n})`); const u = s => new TextEncoder().encode(s);
    return { file: Zip.pack([['메모.md', u(text)], ['정보.json', u(JSON.stringify({ Color: color, Title: title, Version: 1 }))], ...[...put.values()].filter(Boolean)]), missing };
  }
  // 메모장에서 예전 한글 방식(CP949)으로 저장한 글도 읽는다
  function decode(b) { let t; if (b[0] === 0xFF && b[1] === 0xFE) t = new TextDecoder('utf-16le').decode(b); else try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('euc-kr').decode(b); } return Md.norm(t.replace(/^\uFEFF/, '').replaceAll('\0', '')); }
  // 받은 파일을 읽는다. 남이 보낸 파일이므로 적힌 이름과 크기를 믿지 않는다. put(File) -> 저장한 뒤 글에 적을 "![](images/..)"
  async function read(file, put) {
    if (!/\.zip$/i.test(file.name)) { if (file.size > MostText) throw new Bad('글이 너무 길어서 불러올 수 없어요.'); return { title: file.name.replace(/\.[^.]*$/, ''), text: Md.fixLinks(decode(new Uint8Array(await file.arrayBuffer())), ''), color: null, missing: 0 }; }
    const z = await Zip.open(file, Most), note = z.get('메모.md'); if (!note) throw new Bad('싱크메모에서 보낸 파일이 아니에요.'); let left = Most, info = null, missing = 0;
    let text = Md.fixLinks(decode(await note(MostText)), ''); try { info = z.has('정보.json') ? JSON.parse(decode(await z.get('정보.json')(65536))) : null; } catch { }
    // 글에 나오는 것만, 우리가 아는 두 폴더의 것만 꺼낸다. 저장할 이름은 새로 정한다
    const all = new Map([...z].map(([k, f]) => [low(k), f])), to = new Map();
    for (const m of text.matchAll(Link)) {
      const name = real(m[2]), key = low(m[1] + '/' + name), get = all.get(key); if (to.has(key)) continue; to.set(key, null);
      if (!/^(images|files)$/.test(m[1]) || !safe(name) || m[1] === 'images' && !image(name) || !get) { missing++; continue; }
      const b = await get(m[1] === 'images' ? Math.min(left, 100 * 2 ** 20) : left); left -= b.length; to.set(key, /\]\(([^)]+)\)$/.exec(await put(new File([b], name, { type: mime(name) })))[1]);
    }
    // 파일이 빠진 링크는 내 폴더의 같은 이름 파일을 가리키지 않게 글로만 남긴다
    text = text.replace(new RegExp('(!?\\[)([^\\]\\n]*)' + Link.source, 'g'), (_, a, t, d, n) => { const p = to.get(low(d + '/' + real(n))); return p ? `${a}${t}](${p})` : `(빠진 파일: ${t.replace('📎', '').trim()})`; });
    return { title: typeof info?.Title === 'string' && info.Title.trim() || file.name.replace(/(\.싱크메모)?( \(\d+\))?\.zip$/i, ''), text, missing, color: COLORS.some(c => c[0] === info?.Color) ? info.Color : null };
  }
  return { Ext, write, read, mime, safe, decode };
})();

function sharing({ h, sure, toast, work, blobOf }) {
  // 종이의 모양. 받는 사람에게 싱크메모가 없어도 같게 보여야 해서 웹문서 안에 함께 적는다
  const Paper = `.paper1{font:16px/1.65 Thync,"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:#282828;background:#fff;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.paper1 .l{position:relative;margin-top:.35em;min-height:1.5em}.paper1 .text:has(>br:only-child){min-height:0;line-height:1;margin-top:.1em}.paper1 .block{min-height:0}.paper1 .head{font-weight:700;line-height:1.35;break-after:avoid}.paper1 .h1{font-size:1.4em}.paper1 .h2{font-size:1.25em}.paper1 .h3{font-size:1.12em}
.paper1 .bullet,.paper1 .num,.paper1 .task{padding-left:1.75em}.paper1 .bullet::before{content:"•";position:absolute;left:.4em}.paper1 .num::before{content:attr(data-n);position:absolute;left:.1em}
.paper1 .task::before{content:"";position:absolute;left:.1em;top:.27em;width:1.05em;height:1.05em;box-sizing:border-box;border:1.5px solid #666;border-radius:4px;background:#fff;color:#fff;font-size:1em;line-height:1;text-align:center;font-weight:700}.paper1 .done{color:#777;text-decoration:line-through}.paper1 .done::before{content:"✓";background:#3B6FB5;border-color:#3B6FB5;font-size:1em;text-decoration:none;display:inline-block}
.paper1 .quote{border-left:4px solid #aaa;padding:.2em .7em;color:#444;background:#f4f4f4}.paper1 .quote+.quote{margin-top:0}.paper1 .code{font-family:Consolas,"Malgun Gothic",monospace;font-size:.93em;background:#f0f0f0;margin:0;padding:0 .6em;white-space:pre-wrap}.paper1 code{background:#eee;padding:0 .25em;border-radius:3px}
.paper1 mark{background:#ffe033;color:inherit}.paper1 mark.pink{background:#FF96C2}.paper1 a{color:#145AAA}.paper1 .tag{color:#2E68B0}.paper1 .file::before{content:"📎 "}.paper1 .rule{display:block;height:1px;background:#bbb;margin:.7em 0}
.paper1 .pic{display:inline-block;vertical-align:top}.paper1 .pic img{display:block;max-width:100%;height:auto;margin:.4em 0;break-inside:avoid}.paper1 .table{display:block;overflow-x:auto}.paper1 td.n,.paper1 th.n{white-space:nowrap}.paper1 .w{min-width:4.5em}.paper1 table{border-collapse:collapse;font-size:.94em;margin:.3em 0}.paper1 th,.paper1 td{white-space:normal;border:1px solid #999;padding:.3em .6em;vertical-align:top;min-width:3em}.paper1 th{background:#eee}.paper1 tr{break-inside:avoid}
.paper1 a.link1{display:flex;max-width:32em;border:1px solid #ddd;border-radius:8px;overflow:hidden;color:inherit;text-decoration:none;margin:.4em 0;line-height:1.4;break-inside:avoid}.paper1 .link1 img{width:7em;min-height:5em;object-fit:cover;flex:none}.paper1 .link1>span{padding:.5em .7em;display:grid;align-content:center;flex:1;min-width:0}.paper1 .link1 b,.paper1 .link1 small{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.paper1 .link1 small{font-size:.8em;color:#777}`;
  const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  // 글을 종이로 그린다. 그림은 안에 담고, 첨부파일은 이름만 남긴다
  async function page(text) {
    const el = h('div', { className: 'paper1', html: Md.render(text) }); let missing = 0;
    for (const s of el.querySelectorAll('[data-pic]')) { const b = await blobOf(s.dataset.pic); if (b) s.replaceChildren(h('img', { src: await dataUrl(b.slice(0, b.size, Send.mime(s.dataset.pic))), alt: '' })); else { missing++; s.textContent = '(그림을 찾지 못했어요)'; } }
    // 표의 칸은 글이 몇 자 이상이면 너무 좁아지지 않게 한다. 숫자 칸은 줄을 바꾸지 않는다(PC용 TablePanel과 같은 규칙)
    for (const c of el.querySelectorAll('.table td:not(.n),.table th:not(.n)')) if (c.colSpan === 1 && Math.max(...c.innerText.split('\n').map(s => s.length)) > 4) c.classList.add('w');
    for (const s of el.querySelectorAll('*')) for (const a of [...s.attributes]) if (a.name === 'contenteditable' || a.name.startsWith('data-') && a.name !== 'data-n') s.removeAttribute(a.name);
    return { el, missing };
  }
  // 종이보다 넓은 표는 통째로 줄인다. 종이와 그림은 옆으로 밀어 볼 수 없다
  const fit = el => { for (const t of el.querySelectorAll('.table>table')) { const have = t.parentNode.clientWidth, need = t.offsetWidth; if (need > have + 1) for (let z = have / need * .985, i = 0; i < 9; i++, z *= .98) { t.style.zoom = z.toFixed(3); if (t.getBoundingClientRect().width < have - 2) break; } t.parentNode.style.overflow = 'visible'; } };
  // 화면 밖에 따로 떼어 그린다. 화면의 모양이 섞이지 않는다
  const aside = el => { const o = h('div', { style: 'position:fixed;left:-9999px;top:0' }); o.attachShadow({ mode: 'open' }).append(h('style', {}, Paper), el); document.body.append(o); return o; };
  const save = (name, blob) => { const u = URL.createObjectURL(blob); h('a', { href: u, download: name }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
  const lost = n => n ? sure('빠진 것이 있어요', `그림이나 첨부파일 ${n}개를 구글드라이브에서 찾지 못해 빠졌어요.`, '확인') : null, making = f => work(async () => { try { return await f(); } catch (e) { if (!(e instanceof Bad)) throw e; toast(e.message); return null; } }, '만드는 중');

  async function html(name, text) {
    const p = await making(() => page(text)); if (!p) return; p.el.className = '';
    save(name + '.html', new Blob([`\uFEFF<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${Md.esc(name)}</title>\n<style>${Paper}\nbody{max-width:720px;margin:24px auto;padding:0 18px}</style></head><body class="paper1">\n${p.el.innerHTML}\n</body></html>\n`], { type: 'text/html' })); await lost(p.missing) || toast('웹문서를 저장했어요. 받은 파일 폴더를 봐 주세요.');
  }
  // 브라우저의 인쇄 창에서 "PDF로 저장"한다. 글자가 그림이 아니라 글자로 남아 찾기와 복사가 된다
  async function pdf(name, text) {
    const p = await making(() => page(text)); if (!p) return; await lost(p.missing); document.querySelector('.print1')?.remove(); p.el.style.width = '180mm'; const o = aside(p.el); await document.fonts.ready; fit(p.el); p.el.style.width = ''; o.remove(); const was = document.title;
    const el = h('div', { className: 'print1' }, h('style', {}, Paper + '\n@page{margin:16mm 15mm}.paper1 .pic img{max-height:255mm;width:auto}'), p.el); document.body.append(el); document.title = name; await Promise.all([document.fonts.ready, ...[...el.querySelectorAll('img')].map(i => i.decode().catch(() => { }))]);
    addEventListener('afterprint', () => { document.title = was; el.remove(); }, { once: true }); print();
  }
  // 카톡에 붙일 그림 한 장. 휴대폰에서 읽기 좋게 폭을 좁게 그린다
  async function shot(text) {
    const p = await page(text), font = async f => dataUrl(await (await fetch(f)).blob()), fonts = (await Promise.all([[400, 'ThyncSquare-Regular.woff2'], [700, 'ThyncSquare-Bold.woff2']].map(async ([w, f]) => `@font-face{font-family:Thync;font-weight:${w};src:url(${await font(f)})}`))).join('');
    p.el.style.cssText = 'width:460px;padding:26px;box-sizing:content-box'; const box = aside(p.el);
    try {
      await Promise.all([document.fonts.ready, ...[...p.el.querySelectorAll('img')].map(i => i.decode().catch(() => { }))]); fit(p.el); const w = 512, tall = Math.ceil(p.el.getBoundingClientRect().height); if (tall > 6000) throw new Bad('메모가 너무 길어서 그림 한 장에 담을 수 없어요. 대신 PDF로 저장해 주세요.');
      const x = new XMLSerializer().serializeToString(p.el), i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${tall}"><foreignObject width="100%" height="100%"><style xmlns="http://www.w3.org/1999/xhtml">${Md.esc(fonts + Paper)}</style>${x}</foreignObject></svg>`); await i.decode();
      const c = h('canvas', { width: w * 2, height: tall * 2 }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('그림을 만들지 못함')), 'image/png'));
    } finally { box.remove(); }
  }
  async function picture(name, text) {
    const made = shot(text); made.catch(() => { }); let ok = false;
    if (!await making(async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': made })]); ok = true; } catch { save(name + '.png', await made); } return true; })) return; toast(ok ? '메모를 그림으로 복사했어요. 카톡 대화창에서 Ctrl+V를 누르면 붙어요.' : '메모를 그림으로 저장했어요. 받은 파일 폴더를 봐 주세요.');
  }
  async function send(name, text, color) {
    const r = await making(() => Send.write(name, text, color, blobOf)); if (!r) return; save(name + Send.Ext, r.file); await lost(r.missing) || toast("보낼 파일을 저장했어요. 받은 사람은 '문서 불러오기'로 열어요.");
  }
  return { html, pdf, picture, send, page };
}
