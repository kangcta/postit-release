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
  const bare = r => { const o = { v: r.v || 1, id: r.id, n: r.n, ps: r.ps, pk: r.pk, rs: r.rs ?? null, rk: r.rk ?? null }; if (r.mk) o.mk = r.mk; if (r.at) o.at = r.at; if (r.own === 1) o.own = 1; return o; };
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
  const hex = () => [...dice(6)].map(x => x.toString(16).padStart(2, '0')).join('');
  async function password(r, key, pw) { const s = dice(16); return { ...bare(r), ps: b64(s), pk: await box(await derive(pw, s, r.n), key) }; }
  // 새로 잠글 문서의 열쇠. who: 지금의 마스터 { mid, n }
  async function fresh(pw, who) {
    const key = dice(32), r = await link({ v: 1, id: hex(), n: Rounds, own: 1, at: stamp(new Date()) }, key, who);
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
    const r = ring(text), same = r => JSON.stringify({ ...bare(r), at: 0 }); if (!r || r.id !== now.id || same(r) === same(now)) return text;
    const o = { ...bare(now), data: r.data }, a = text.indexOf(Start + '{') + Start.length; let b = text.indexOf('\n', a); if (b < 0) b = text.length; delete o.at; return text.slice(0, a) + JSON.stringify(o) + text.slice(b);
  }

  // ---- 마스터 비밀번호: 어느 문서든 연다. 문서의 열쇠를 공개키로 싸 두어서 잠글 때마다 묻지 않는다 ----
  const Rsa = { name: 'RSA-OAEP', hash: 'SHA-1' }, Parts = ['n', 'e', 'd', 'p', 'q', 'dp', 'dq', 'qi'], url = s => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unurl = s => bin(s.replace(/-/g, '+').replace(/_/g, '/'));
  const trim = b => { let i = 0; while (i < b.length - 1 && !b[i]) i++; return b.slice(i); }, wide = b => { b = trim(b); return cat(new Uint8Array(Math.max(0, 384 - b.length)), b); };   // 크롬은 앞에 0이 붙은 수를 받지 않는다
  const boxOf = r => r?.mk || (r?.rk?.startsWith('M1.') ? r.rk : null), midOf = r => boxOf(r)?.split('.')[1] || null;
  // 문서의 열쇠를 마스터에 잇는다. 예전 복구 번호가 든 rk는 그대로 둔다
  async function link(r, key, who) {
    const pub = await S.importKey('jwk', { kty: 'RSA', n: url(b64(trim(bin(who.n)))), e: 'AQAB' }, Rsa, false, ['encrypt']), v = `M1.${who.mid}.` + b64(new Uint8Array(await S.encrypt(Rsa, pub, key))), o = bare(r);
    if (!o.rk || o.rk.startsWith('M1.')) { o.rk = v; delete o.mk; } else o.mk = v; return o;
  }
  // 잠금 파일의 master: 항목들. 앞의 것이 지금의 마스터다
  const masters = d => Object.entries(d || {}).filter(([k]) => k.startsWith('master:')).map(([k, v]) => { try { const m = JSON.parse(v); return 'master:' + m.mid === k && /^[0-9a-f]{12}$/.test(m.mid) && m.ps && m.pk && bin(m.pub).length === 384 && m.n > 0 && m.n <= 1e7 ? m : null; } catch { return null; } }).filter(Boolean).sort((a, b) => (a.at || '') < (b.at || '') || a.at === b.at && a.mid < b.mid ? 1 : -1);
  async function masterPassword(m, text, pw) { const s = dice(16); return { ...m, n: Rounds, ps: b64(s), pk: await box(await derive(pw, s, Rounds), utf(text)), t: stamp(new Date(Math.max(Date.now(), (Date.parse(m.t) || 0) + 1000))) }; }
  async function newMaster(pw, last) {   // last: 지금까지의 마스터. 그보다 늦은 것이 되어야 한다
    const k = await S.generateKey({ ...Rsa, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']), j = await S.exportKey('jwk', k.privateKey), pub = b64(wide(unurl(j.n))), at = stamp(new Date(Math.max(Date.now(), (Date.parse(last?.at) || 0) + 1000)));
    return masterPassword({ v: 1, mid: hex(), n: Rounds, ps: '', pk: '', pub, at }, JSON.stringify({ kty: 'RSA', ...Object.fromEntries(Parts.map(p => [p, j[p]])) }), pw);
  }
  // 마스터 비밀번호가 맞으면 { mid, n(개인키에서 꺼낸 공개키), text, priv }, 틀리면 null
  async function openMaster(m, pw) {
    const b = pw && await unbox(await derive(pw, bin(m.ps), m.n), m.pk); if (!b) return null; const text = new TextDecoder().decode(b), j = JSON.parse(text), k = { kty: 'RSA' }; for (const p of Parts) k[p] = url(b64(trim(unurl(j[p]))));
    const n = b64(wide(unurl(j.n))); if (n !== m.pub) return null; return { mid: m.mid, n, text, priv: await S.importKey('jwk', k, Rsa, false, ['decrypt']) };
  }
  async function byMaster(r, m, pw) {   // { key, who }나 null
    const who = await openMaster(m, pw); if (!who) return null; try { const key = new Uint8Array(await S.decrypt(Rsa, who.priv, bin(boxOf(r).split('.')[2]))); return key.length === 32 ? { key, who } : null; } catch { return null; }
  }
  return { ring, bare, keyOf, fresh, password, seal, open, rewrap, digits, Most, boxOf, midOf, link, masters, newMaster, masterPassword, openMaster, byMaster };
})();

// 비밀번호를 묻고 정하는 창들. 안내와 차례는 PC용(src/LockWindow.cs)과 같다. 화면 부품은 app.js에서 받는다.
// keep: 마스터를 다루는 것 { known(m): 이 기기가 믿는지, trust(who, m): 믿는 것으로 기억, save(m): 잠금 파일에 적기 }. all: 잠금 파일의 마스터들(앞의 것이 지금 것)
function lockBoxes({ h, svg, keep }) {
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
  const warn = t => t ? h('p', { className: 'warn' }, t) : null, Wrong = '비밀번호가 달라요. 한/영 키와 Caps Lock을 확인해 주세요.', Gone = '마스터 비밀번호와 문서 비밀번호를 둘 다 잊으면 잠긴 글은 누구도 되살릴 수 없어요.';
  const next = f => setTimeout(f);   // 지금 장면의 단추가 제자리로 돌아온 뒤에 넘어간다

  // 문서 비밀번호나 마스터 비밀번호로 연다. o: { ring, all, title, go, warn, change }
  const masterOf = o => { const mid = Lock.midOf(o.ring); return mid && o.all.find(m => m.mid === mid) || null; };
  async function byMaster(o, pw) { const m = masterOf(o), r = m && await Lock.byMaster(o.ring, m, pw); if (r) keep.trust(r.who, m); return r?.key || null; }
  const anyMaster = async (o, pw) => !!o.all[0] && !!await Lock.openMaster(o.all[0], pw);
  function old(v, o) {
    const [el, i] = secret(''), m = masterOf(o);
    v.show(o.title, [h('p', {}, (o.ring.own === 1 ? '이 문서의 비밀번호' : '공통 비밀번호') + '를 적어 주세요.' + (m ? ' 마스터 비밀번호로도 열려요.' : '')), el, see(i), v.bad, warn(o.warn)], o.go, async () => {
      if (!i.value) return v.tell('비밀번호를 적어 주세요.', i); const key = await Lock.keyOf(o.ring, i.value) || await byMaster(o, i.value);
      if (!key) v.tell(!m && await anyMaster(o, i.value) ? '마스터 비밀번호는 맞지만, 이 문서는 아직 마스터와 이어지지 않았어요. 문서 비밀번호로 한 번 열면 이어져요.' : Wrong, i); else if (o.change) next(() => word(v, { ...o, key })); else v.end({ key, ring: o.ring });
    }, ['비밀번호를 잊었어요', () => m ? lost(v, o) : o.ring.rs ? number(v, o) : v.tell('이 문서를 잠근 마스터를 찾지 못했어요. 싱크메모를 쓰던 다른 기기에서 먼저 열어 주세요.')]);
  }
  function lost(v, o) {   // 마스터 비밀번호로 열고 새 문서 비밀번호를 정한다
    const [el, i] = secret('');
    v.show('마스터 비밀번호로 열기', [h('p', {}, '마스터 비밀번호를 적으면 새 비밀번호를 정할 수 있어요.'), el, see(i), v.bad, warn(Gone)], '다음', async () => {
      if (!i.value) return v.tell('마스터 비밀번호를 적어 주세요.', i); const key = await byMaster(o, i.value); if (!key) v.tell('마스터 ' + Wrong, i); else next(() => word(v, { ...o, key }));
    }, o.ring.rs ? ['복구 번호로 열기', () => number(v, o)] : null);
  }
  function number(v, o) {   // 2.75까지 복구 번호를 받고 잠근 문서
    const i = h('input', { maxLength: 40, inputMode: 'numeric', autocomplete: 'off', ariaLabel: '복구 번호' });
    v.show('복구 번호로 열기', [h('p', {}, '예전에 잠글 때 종이에 적어 둔 숫자 24자리를 적어 주세요.'), i, v.bad], '다음', async () => {
      const n = Lock.digits(i.value).length; if (n !== 24) return v.tell(`복구 번호는 숫자 24자리예요. 지금 ${n}자리를 적었어요.`, i);
      const key = await Lock.keyOf(o.ring, i.value, true); if (!key) v.tell('복구 번호가 달라요. 적어 둔 종이를 다시 확인해 주세요.', i); else next(() => word(v, { ...o, key }));
    });
  }
  // 비밀번호를 두 번 적게 한다. done(비밀번호)
  function twice(v, title, say, least, warns, go, done, left, paper) {
    const note = h('input', { type: 'checkbox' }), [ea, a] = secret(`비밀번호 (${least}글자 이상)`), [eb, b] = secret('한 번 더');
    v.show(title, [h('p', {}, say), ea, eb, see(a, b), paper ? h('label', { className: 'check' }, note, '종이에 적어 안전한 곳에 두었어요') : null, v.bad, ...warns.map(warn)], go, async () => {
      if (a.value.length < least) return v.tell(`비밀번호를 ${least}글자 이상 적어 주세요.`, a); if (a.value !== b.value) { b.value = ''; return v.tell('두 번 적은 비밀번호가 서로 달라요.', b); }
      if (paper && !note.checked) return v.tell('종이에 적은 뒤 위에 표시해 주세요. 잊으면 되살릴 길이 없어요.', note); await done(a.value, a);
    }, left);
  }
  // 문서 비밀번호를 정한다. key가 있으면 그 열쇠의 비밀번호만 바꾸고, 없으면 who(마스터)에 이어 새로 만든다
  function word(v, o) {
    if (o.key) return twice(v, '새 비밀번호를 정해 주세요', o.ring.own === 1 ? '이 문서의 비밀번호만 바뀌어요.' : '예전에 공통 비밀번호로 잠근 문서가 모두 새 비밀번호로 바뀌어요.', 4, [], '바꾸기', async pw => v.end({ key: o.key, ring: await Lock.password(o.ring, o.key, pw), changed: true }));
    twice(v, o.title, '이 문서를 열 비밀번호를 정해 주세요. 잊으면 마스터 비밀번호로 열 수 있어요.', 4, [o.warn], '문서 잠그기', async pw => v.end({ ...await Lock.fresh(pw, o.who), changed: true }));
  }

  // ---- 마스터 ----
  function setMaster(v, o) {   // o: { all, then(who), again: 잊어서 새로 정하는 것 }
    twice(v, o.again ? '마스터 비밀번호를 새로 정하기' : '마스터 비밀번호를 정해 주세요', o.again ? '지금부터 잠그는 문서는 새 마스터로 열려요. 이미 잠근 문서는 그 문서의 비밀번호로 한 번 열면 새 마스터와 이어져요.' : '문서 비밀번호를 잊었을 때 어느 문서든 여는 비밀번호예요. 처음 한 번만 정하면 돼요.', 8, [Gone + '\n이 비밀번호를 아는 사람은 모든 문서를 열 수 있으니 직원에게는 알려 주지 마세요.'], '정하기', async pw => {
      const m = await Lock.newMaster(pw, o.all[0]), who = await Lock.openMaster(m, pw); await keep.save(m); keep.trust(who, m); next(() => o.then({ mid: who.mid, n: who.n }));
    }, null, true);
  }
  function askMaster(v, o) {   // o: { all, title, say, go, then(who, 비밀번호로 푼 것) }
    const [el, i] = secret(''), m = o.all[0];
    v.show(o.title, [h('p', {}, o.say), el, see(i), v.bad], '다음', async () => {
      if (!i.value) return v.tell('마스터 비밀번호를 적어 주세요.', i); const who = await Lock.openMaster(m, i.value); if (!who) return v.tell('마스터 ' + Wrong, i); keep.trust(who, m); next(() => o.then(who));
    }, ['잊었거나, 내가 정한 것이 아니에요', () => setMaster(v, { all: o.all, again: true, then: who => o.renew ? o.renew() : o.then(who) })]);
  }
  return {
    // 문서를 잠글 때: 마스터가 없으면 먼저 정하고, 이 기기에서 처음 보는 마스터면 한 번 확인한 뒤, 문서 비밀번호를 정한다
    lock: (all, doc, say) => dialog(v => {
      const go = who => word(v, { title: `'${doc}' 잠그기`, warn: say, who }), m = all[0], who = m && keep.known(m); if (!m) setMaster(v, { all, then: go }); else if (who) go(who);
      else askMaster(v, { all, title: '마스터 비밀번호 확인', say: '이 기기에서는 처음이라 한 번만 확인해요. 지금 쓰는 마스터 비밀번호를 적어 주세요.', then: go });
    }),
    ask: (ring, all, title, go, say) => dialog(v => old(v, { ring, all, title, go, warn: say })),
    change: (ring, all) => dialog(v => old(v, { ring, all, title: '지금 비밀번호를 적어 주세요', go: '다음', change: true })),
    // 마스터 비밀번호를 정하거나 바꾼다. 했으면 'new'나 'changed'
    master: all => dialog(v => {
      const made = () => v.end('new'); if (!all.length) return setMaster(v, { all, then: made });
      askMaster(v, { all, title: '지금 마스터 비밀번호를 적어 주세요', say: '맞으면 새 마스터 비밀번호를 정할 수 있어요.', renew: made, then: who => twice(v, '새 마스터 비밀번호를 정해 주세요', '잠긴 문서는 그대로 두고 마스터 비밀번호만 바뀌어요.', 8, [Gone], '바꾸기', async pw => { const m = await Lock.masterPassword(all[0], who.text, pw); await keep.save(m); keep.trust(who, m); v.end('changed'); }, null, true) });
    })
  };
}
