// 문서 잠금의 암호와 파일 형식(docs-format.md). PC용 src/Lock.cs와 같은 규칙이라 서로 잠근 문서를 연다.
// 비밀번호와 풀린 글, 열쇠는 이 화면의 메모리에만 있고 어디에도 적지 않는다.
const Lock = (() => {
  const S = crypto.subtle, Rounds = 600000, Most = 290000, utf = s => new TextEncoder().encode(s), bin = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  const cat = (...l) => { const r = new Uint8Array(l.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of l) { r.set(b, at); at += b.length; } return r; }, dice = n => crypto.getRandomValues(new Uint8Array(n));
  const Say = '🔒 잠긴 문서예요. 싱크메모에서 비밀번호로 열 수 있어요. 아래 글자를 고치거나 지우면 다시 열 수 없으니 그대로 두세요.', Start = '\n```thync-lock\n';
  // 문서에 적힌 열쇠 정보. 모양이 다르면 null
  function ring(text) {
    let a = text.indexOf(Start + '{'); if (a < 0) return null; a += Start.length; let b = text.indexOf('\n', a); if (b < 0) b = text.length;
    try { const r = JSON.parse(text.slice(a, b)); return r.id && r.data && r.ps && r.pk ? r : null; } catch { return null; }
  }
  const bare = r => { const o = { v: r.v || 1, id: r.id, n: r.n, ps: r.ps, pk: r.pk, rs: r.rs, rk: r.rk }; if (r.at) o.at = r.at; if (r.own === 1) o.own = 1; return o; };
  const mac = async (k, d) => new Uint8Array(await S.sign('HMAC', await S.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), d));
  const aes = async (k, use) => S.importKey('raw', await mac(k, utf('thync-enc')), 'AES-CBC', false, [use]);
  async function box(k, what) { const iv = dice(16), body = cat(iv, new Uint8Array(await S.encrypt({ name: 'AES-CBC', iv }, await aes(k, 'encrypt'), what))); return b64(cat(body, await mac(await mac(k, utf('thync-mac')), body))); }
  async function unbox(k, s) {   // 열쇠가 다르거나 내용이 망가졌으면 null
    let b; try { b = bin(s || ''); } catch { return null; } if (b.length < 64) return null;
    const body = b.slice(0, -32), sum = b.slice(-32), my = await mac(await mac(k, utf('thync-mac')), body); let bad = 0; my.forEach((x, i) => bad |= x ^ sum[i]); if (bad) return null;
    try { return new Uint8Array(await S.decrypt({ name: 'AES-CBC', iv: body.slice(0, 16) }, await aes(k, 'decrypt'), body.slice(16))); } catch { return null; }
  }
  const derive = async (secret, salt, n) => new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: n }, await S.importKey('raw', utf(secret.normalize('NFC')), 'PBKDF2', false, ['deriveBits']), 256));
  const digits = s => s.replace(/[^0-9]/g, '');
  // 복구 번호: 무작위 숫자 24자리 (4자리씩 여섯 묶음)
  function recovery() { let s = ''; while (s.length < 24) for (const b of dice(32)) if (b < 250 && s.length < 24) s += b % 10; return s.match(/..../g).join('-'); }
  async function password(r, key, pw) { const s = dice(16); return { ...bare(r), ps: b64(s), pk: await box(await derive(pw, s, r.n), key) }; }
  async function fresh(pw, rec, own) {
    const key = dice(32), s = dice(16), r = { v: 1, id: [...dice(6)].map(x => x.toString(16).padStart(2, '0')).join(''), n: Rounds, rs: b64(s), rk: await box(await derive(digits(rec), s, Rounds), key), at: stamp(new Date()) }; if (own) r.own = 1;
    return { key, ring: await password(r, key, pw) };
  }
  async function keyOf(r, secret, rec) {   // 비밀번호나 복구 번호로 원래 열쇠를 꺼낸다. 틀리면 null
    if (rec) secret = digits(secret); const salt = rec ? r.rs : r.ps; if (!secret || !salt || !(r.n > 0 && r.n <= 1e7)) return null;
    return unbox(await derive(secret, bin(salt), r.n), rec ? r.rk : r.pk);
  }
  async function seal(plain, r, key, name, past) {   // past: 수정기록의 옛 글. 첫 줄이 지금 제목과 달라 보이면 안 된다
    const o = { ...bare(r), data: await box(key, utf(plain)) }; delete o.at;
    const used = [...new Set(plain.match(/\]\((?:\.\.\/)*(?:images|files|포스트잇_이미지|싱크메모_첨부파일)\/[^)\/\\]+\)/g) || [])];
    return '# ' + (!past && Md.title(plain) || name) + '\n\n' + Say + '\n' + (used.length ? '<!-- 쓰는 파일: [' + used.join(' [') + ' -->\n' : '') + Start + JSON.stringify(o) + '\n```';
  }
  async function open(text, key) { const r = ring(text), b = r && await unbox(key, r.data); return b ? Md.norm(new TextDecoder().decode(b)) : null; }
  function rewrap(text, now) {   // 비밀번호를 바꾼 뒤, 글은 그대로 두고 싸 둔 열쇠만 바꿔 적는다
    const r = ring(text); if (!r || r.id !== now.id || r.pk === now.pk) return text;
    const o = { ...bare(now), data: r.data }, a = text.indexOf(Start + '{') + Start.length; let b = text.indexOf('\n', a); if (b < 0) b = text.length; delete o.at; return text.slice(0, a) + JSON.stringify(o) + text.slice(b);
  }
  return { ring, bare, keyOf, fresh, password, seal, open, rewrap, recovery, digits, Most };
})();

// 비밀번호를 묻고 정하는 창들. 안내와 차례는 PC용(src/LockWindow.cs)과 같다. 화면 부품은 app.js에서 받는다.
function lockBoxes({ h, svg }) {
  // 창 하나가 여러 장면을 넘긴다. 맞게 적으면 { key, ring, changed }, 그만두면 null
  function dialog(start) {
    return new Promise(done => {
      const was = document.activeElement; let busy = false; const b = h('div', { className: 'box lock1', role: 'dialog', ariaModal: 'true', ariaLabel: '문서 잠금' });
      const end = v => { veil.remove(); was?.focus?.(); done(v); }, bad = h('p', { className: 'bad', role: 'alert', hidden: true }), tell = (t, f) => { bad.textContent = t; bad.hidden = !t; f?.focus(); f?.select?.(); };
      const veil = h('div', { className: 'veil', onkeydown: e => { if (e.isComposing) return; if (e.key === 'Escape' && !busy) { e.stopPropagation(); end(null); } if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); b.querySelector('.main1:not(:disabled)')?.click(); } } }, b);
      const view = {
        end, tell, bad,
        show(title, body, go, act, left) {
          bad.hidden = true; const ok = h('button', { type: 'button', className: 'btn main1', onclick: async () => {
            if (busy) return; busy = true; ok.disabled = true; ok.textContent = '확인하는 중...'; tell('');
            try { await act(); } catch (e) { console.error(e); tell('확인하지 못했어요. 다시 해 주세요.'); } finally { busy = false; ok.disabled = false; ok.textContent = go; }
          } }, go);
          b.replaceChildren(h('h2', {}, h('span', { html: svg('LockOn', 24) }), title), ...body.filter(Boolean), h('div', { className: 'acts' }, left ? h('button', { type: 'button', className: 'link2', onclick: () => busy || left[1]() }, left[0]) : null, h('button', { type: 'button', className: 'btn', onclick: () => busy || end(null) }, '취소'), ok));
          (b.querySelector('input:not([type=checkbox])') || ok).focus(); return ok;
        }
      };
      document.body.append(veil); start(view);
    });
  }
  const secret = name => { const i = h('input', { type: 'password', maxLength: 100, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, ariaLabel: name || '비밀번호' }); return [name ? h('label', {}, name, i) : i, i]; };
  const see = (...l) => h('label', { className: 'check' }, h('input', { type: 'checkbox', onchange: e => l.forEach(i => { i.type = e.target.checked ? 'text' : 'password'; }) }), '비밀번호 보기');
  const warn = t => t ? h('p', { className: 'warn' }, t) : null, Gone = '비밀번호와 복구 번호를 모두 잃어버리면 잠긴 글은 누구도 되살릴 수 없어요.';

  function old(v, o) {   // 비밀번호를 묻는다. o: { ring, title, go, warn, change, tabs }
    const [el, i] = secret('');
    v.show(o.title, [o.tabs, h('p', {}, o.ring.own === 1 ? '이 문서만 따로 정한 비밀번호를 적어 주세요.' : '공통 비밀번호를 적어 주세요.'), el, see(i), v.bad, warn(o.warn)], o.go, async () => {
      if (!i.value) return v.tell('비밀번호를 적어 주세요.', i); const key = await Lock.keyOf(o.ring, i.value);
      if (!key) v.tell('비밀번호가 달라요. 한/영 키와 Caps Lock을 확인해 주세요.', i); else if (o.change) fresh(v, { ring: o.ring, key, title: '새 비밀번호를 정해 주세요' }); else v.end({ key, ring: o.ring });
    }, ['비밀번호를 잊었어요', () => lost(v, o)]);
  }
  function lost(v, o) {
    const i = h('input', { maxLength: 40, inputMode: 'numeric', autocomplete: 'off', ariaLabel: '복구 번호' });
    v.show('복구 번호로 열기', [h('p', {}, '처음 잠글 때 종이에 적어 둔 숫자 24자리를 적어 주세요.' + (o.ring.own === 1 ? ' 이 문서만의 번호예요.' : '')), i, v.bad, h('p', {}, Gone)], '다음', async () => {
      const n = Lock.digits(i.value).length; if (n !== 24) return v.tell(`복구 번호는 숫자 24자리예요. 지금 ${n}자리를 적었어요.`, i);
      const key = await Lock.keyOf(o.ring, i.value, true); if (!key) v.tell('복구 번호가 달라요. 적어 둔 종이를 다시 확인해 주세요.', i); else fresh(v, { ring: o.ring, key, title: '새 비밀번호를 정해 주세요' });
    });
  }
  function fresh(v, o) {   // key가 없으면 처음 정하는 것, 있으면 그 열쇠의 비밀번호만 바꾼다. o: { ring, key, own, doc, title, warn, tabs }
    const [ea, a] = secret('비밀번호 (4글자 이상)'), [eb, b] = secret('한 번 더');
    v.show(o.title, [o.tabs, h('p', {}, o.own || o.key && o.ring.own === 1 ? '이 문서만 이 비밀번호로 열어요. 다른 문서는 그대로예요.' : o.key ? '공통 비밀번호로 잠근 문서가 모두 새 비밀번호로 바뀌어요.' : '공통 비밀번호를 정해 주세요. 한 번 정하면 여러 문서를 이 비밀번호 하나로 열어요.'), ea, eb, see(a, b), v.bad, warn(o.warn)], o.key ? '바꾸기' : '다음', async () => {
      if (a.value.length < 4) return v.tell('비밀번호를 4글자 이상 적어 주세요.', a); if (a.value !== b.value) { b.value = ''; return v.tell('두 번 적은 비밀번호가 서로 달라요.', b); }
      if (o.key) return v.end({ key: o.key, ring: await Lock.password(o.ring, o.key, a.value), changed: true });
      const rec = Lock.recovery(), r = await Lock.fresh(a.value, rec, o.own); setTimeout(() => paper(v, o, r, rec));
    });
  }
  function paper(v, o, r, rec) {   // 복구 번호를 한 번 보여 준다. 종이에 적었다고 해야 잠근다
    const g = rec.split('-'), sure = h('input', { type: 'checkbox', onchange: () => { ok.disabled = !sure.checked; } });
    const ok = v.show('복구 번호를 종이에 적어 두세요', [h('p', {}, o.own ? `'${o.doc}' 문서만의 번호예요. 종이에 문서 이름도 함께 적어 주세요. 지금 한 번만 보여 드려요.` : '공통 비밀번호를 잊었을 때 문서를 열 수 있는 번호예요. 지금 한 번만 보여 드려요.'), h('div', { className: 'paper' }, g.slice(0, 3).join('  '), h('br'), g.slice(3).join('  ')), warn(Gone), h('label', { className: 'check' }, sure, '종이에 적었어요')], '문서 잠그기', async () => v.end({ ...r, changed: true }));
    ok.disabled = true;
  }
  return {
    // 문서를 잠글 때: 공통 비밀번호로 잠글지, 이 문서만 따로 정할지. common이 없으면 공통 비밀번호를 아직 정하지 않은 것이다
    lock: (common, doc, say) => dialog(v => {
      const pick = own => { const tab = (t, on) => h('button', { type: 'button', className: on === own ? 'on' : '', onclick: () => pick(on) }, t), tabs = h('div', { className: 'two' }, tab('공통 비밀번호', false), tab('이 문서만 따로', true)), title = `'${doc}' 잠그기`; if (!own && common) old(v, { ring: common, title, go: '잠그기', warn: say, tabs }); else fresh(v, { own, doc, title, warn: say, tabs }); };
      pick(false);
    }),
    ask: (ring, title, go, say) => dialog(v => old(v, { ring, title, go, warn: say })),
    change: ring => dialog(v => old(v, { ring, title: ring.own === 1 ? '이 문서의 지금 비밀번호를 적어 주세요' : '지금 공통 비밀번호를 적어 주세요', go: '다음', change: true })),
    own: doc => dialog(v => fresh(v, { own: true, doc, title: `'${doc}'만의 비밀번호를 정해 주세요` })),
    common: () => dialog(v => fresh(v, { title: '비밀번호를 정해 주세요' }))
  };
}
