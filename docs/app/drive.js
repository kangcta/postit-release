// 구글 로그인과 구글드라이브. 메모는 브라우저와 구글 사이에서만 오가고, 우리 서버를 거치지 않는다.
class NeedLogin extends Error {}
class DriveError extends Error { constructor(code, why) { super('구글드라이브 오류 ' + code + ' ' + why); this.code = code; this.why = why; } }

const Login = (() => {
  // drive.file: 싱크메모가 만든 파일만 보이는 권한. 다른 권한을 더하면 구글 심사가 필요하다.
  const scope = 'https://www.googleapis.com/auth/drive.file', Key = 'thync-login';
  let token = null, until = 0, client = null;
  try { const s = JSON.parse(sessionStorage.getItem(Key)); if (s && s.until > Date.now()) ({ token, until } = s); } catch { }
  const forget = () => { token = null; until = 0; try { sessionStorage.removeItem(Key); } catch { } };
  const load = () => window.google?.accounts?.oauth2 ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => no(new Error('구글 로그인 창을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')); document.head.append(s);
  });
  return {
    get token() { return token && Date.now() < until ? token : null; }, load, forget,
    // 누른 직후에 불러야 브라우저가 창을 막지 않는다. 그래서 load는 미리 해 둔다.
    ask(email) {
      return new Promise((ok, no) => {
        if (!window.google?.accounts?.oauth2) return no(new Error('구글 로그인 창을 준비하는 중이에요. 잠시 뒤 다시 눌러 주세요.'));
        client = google.accounts.oauth2.initTokenClient({
          client_id: CONFIG.clientId, scope, hint: email || undefined, prompt: '',
          callback: r => {
            if (r.error) return no(new Error('로그인하지 못했어요. (' + r.error + ')'));
            if (!google.accounts.oauth2.hasGrantedAllScopes(r, scope)) return no(new Error('구글드라이브 칸에 체크해야 메모를 볼 수 있어요. 다시 로그인하면서 체크해 주세요.'));
            token = r.access_token; until = Date.now() + (r.expires_in - 60) * 1000;
            try { sessionStorage.setItem(Key, JSON.stringify({ token, until })); } catch { }
            ok();
          },
          error_callback: e => no(new Error(e.type === 'popup_failed_to_open' ? '브라우저가 로그인 창을 막았어요. 주소창 옆의 팝업 차단을 풀어 주세요.' : '로그인 창이 닫혔어요.'))
        });
        client.requestAccessToken();
      });
    }
  };
})();

const FOLDER = 'application/vnd.google-apps.folder';

class GoogleDrive {
  api = 'https://www.googleapis.com/drive/v3'; up = 'https://www.googleapis.com/upload/drive/v3';
  fields = 'id,name,mimeType,md5Checksum,modifiedTime,createdTime,parents,appProperties,trashed,size,version';
  // 구글의 파일 목록(list)은 방금 바뀐 것을 늦게 보여 줄 때가 있다. 그대로 믿으면 새 카테고리가 사라지고 지운 것이 되살아난다.
  // 그래서 방금 알게 된 것을 10분 동안 기억했다가, 목록에 없거나 목록의 것이 더 옛것(version)이면 기억한 것으로 바로잡는다
  fresh = new Map();
  learn(i) { const f = this.fresh.get(i.id); if (!f || !(+f.i.version > +i.version)) this.fresh.set(i.id, { i, t: Date.now() }); return i; }
  lost(id) { this.fresh.set(id, { i: { id, trashed: true, version: Infinity }, t: Date.now() }); }
  async send(url, o = {}) {
    for (let n = 0; ; n++) {
      if (!Login.token) throw new NeedLogin('로그인이 필요해요');
      let r; try { r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + Login.token } }); } catch { throw new DriveError(0, '인터넷 연결이 끊겼어요'); }
      if (r.ok) return r;
      if (r.status === 401) { Login.forget(); throw new NeedLogin('로그인이 풀렸어요'); }
      let why = ''; try { why = (await r.json()).error.errors[0].reason; } catch { }
      // 만들기(POST)는 다시 보내면 둘이 될 수 있어, 구글이 받지 않은 것이 분명할 때만 다시 보낸다
      const slow = r.status === 429 || /rateLimit/i.test(why);
      if (n < 4 && (slow || r.status >= 500 && o.method !== 'POST')) { await new Promise(k => setTimeout(k, 500 * 2 ** n + Math.random() * 300)); continue; }
      throw new DriveError(r.status, why);
    }
  }
  q(o) { return new URLSearchParams(o); }
  async json(url, o) { return (await this.send(url, o)).json(); }
  body(o) { return { headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(o) }; }
  async email() { return (await this.json(this.api + '/about?fields=user(emailAddress)')).user.emailAddress; }
  async list() {
    const all = []; let next;
    do {
      const p = await this.json(this.api + '/files?' + this.q({ q: "trashed = false and 'me' in owners", pageSize: 1000, spaces: 'drive', fields: `nextPageToken,files(${this.fields})`, ...(next && { pageToken: next }) }));
      all.push(...p.files || []); next = p.nextPageToken;
    } while (next);
    const at = new Map(all.map(i => [i.id, i]));
    for (const [id, { i, t }] of this.fresh) {
      if (Date.now() - t > 6e5) { this.fresh.delete(id); continue; }
      if (+at.get(id)?.version >= +i.version) continue; if (i.trashed) at.delete(id); else at.set(id, i);
    }
    return [...at.values()];
  }
  async mark() { return (await this.json(this.api + '/changes/startPageToken')).startPageToken; }
  async changes(token) {   // 바뀐 것이 있는지와 다음에 쓸 표시
    let any = false;
    for (;;) {
      const c = await this.json(this.api + '/changes?' + this.q({ pageToken: token, pageSize: 1000, spaces: 'drive', fields: `nextPageToken,newStartPageToken,changes(fileId,removed,file(${this.fields},ownedByMe))` }));
      for (const x of c.changes || []) if (x.removed) this.lost(x.fileId); else if (x.file && x.file.ownedByMe !== false) this.learn(x.file);
      any ||= !!c.changes?.length; if (!c.nextPageToken) return { any, token: c.newStartPageToken }; token = c.nextPageToken;
    }
  }
  async find(id) {
    try { const i = await this.json(this.api + '/files/' + id + '?fields=' + this.fields); this.learn(i); return i.trashed ? null : i; } catch (e) { if (e.code === 404) { this.lost(id); return null; } throw e; }
  }
  async named(name, parent) { const r = await this.json(this.api + '/files?' + this.q({ q: `name = '${name}' and '${parent}' in parents and trashed = false and 'me' in owners`, orderBy: 'createdTime', spaces: 'drive', fields: `files(${this.fields})` })), i = (r.files || []).find(f => f.name === name && f.parents?.includes(parent)); if (i) this.learn(i); return i || null; }   // 폴더 안에서 이름으로 찾기
  async blob(id) { return (await this.send(this.api + '/files/' + id + '?alt=media')).blob(); }
  async dir(name, parent, appProperties) { return this.learn(await this.json(this.api + '/files?fields=' + this.fields, { method: 'POST', ...this.body({ name, mimeType: FOLDER, parents: [parent], appProperties }) })); }
  // 드라이브의 휴지통에 싱크메모 폴더가 있는지
  async binned() { return !!(await this.json(this.api + '/files?' + this.q({ q: "trashed = true and 'me' in owners and appProperties has { key='thync' and value='root' }", pageSize: 10, spaces: 'drive', fields: 'files(id)' }))).files?.length; }
  // 이름만 바꾼 것이므로 수정한 시각은 그대로 둔다
  async move(i, name, parent) {
    const from = i.parents?.[0];
    return this.learn(await this.json(this.api + '/files/' + i.id + '?fields=' + this.fields + (from === parent ? '' : '&' + this.q({ addParents: parent, removeParents: from || '' })), { method: 'PATCH', ...this.body({ name, modifiedTime: i.modifiedTime }) }));
  }
  // 버전 관리에 남은 옛 내용을 지운다. 문서를 잠갔을 때 잠그기 전 글이 남지 않게
  async dropOld(id) {
    const now = (await this.json(this.api + '/files/' + id + '?fields=headRevisionId')).headRevisionId; if (!now) return; const old = []; let next;
    do { const r = await this.json(this.api + '/files/' + id + '/revisions?' + this.q({ pageSize: 200, fields: 'nextPageToken,revisions(id)', ...(next && { pageToken: next }) })); old.push(...(r.revisions || []).map(x => x.id).filter(x => x !== now)); next = r.nextPageToken; } while (next);
    for (const v of old) {
      const url = this.api + '/files/' + id + '/revisions/' + encodeURIComponent(v), drop = async () => { try { await this.send(url, { method: 'DELETE' }); } catch (e) { if (e.code !== 404) throw e; } };
      // "계속 보관" 표시가 있는 버전만 지울 수 있을 때가 있어, 그냥 안 지워지면 표시한 뒤 지운다
      try { await drop(); } catch (e) { if (e.code !== 400 && e.code !== 403) throw e; await this.send(url, { method: 'PATCH', ...this.body({ keepForever: true }) }); await drop(); }
    }
  }
  async trash(id) { try { this.learn(await this.json(this.api + '/files/' + id + '?fields=id,version,trashed', { method: 'PATCH', ...this.body({ trashed: true }) })); } catch (e) { if (e.code !== 404) throw e; this.lost(id); } }
  // id가 있으면 내용을 바꾸고, 없으면 새로 만든다
  async put(data, { id, name, parent, type = 'text/markdown', time }) {   // time: 고친 시각을 지금이 아닌 때로(백업에서 되살릴 때)
    if ((data.size ?? data.length) > 5e6) {   // 한 번에 보내는 방식은 5MB까지다. 큰 파일은 자리를 먼저 받고 거기로 보낸다
      const r = await this.send(this.up + '/files' + (id ? '/' + id : '') + '?uploadType=resumable&fields=' + this.fields, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type }, body: JSON.stringify(id ? {} : { name, mimeType: type, parents: [parent], modifiedTime: time }) }), to = r.headers.get('Location');
      if (to?.startsWith(this.up + '/')) return this.learn(await this.json(to, { method: 'PUT', headers: { 'Content-Type': type }, body: data })); throw new Error('구글드라이브가 큰 파일을 받을 자리를 주지 않았어요. 잠시 뒤 다시 해 주세요.');
    }
    const mark = 'thync' + crypto.randomUUID().replace(/-/g, ''), info = id ? {} : { name, mimeType: type, parents: [parent], modifiedTime: time };
    const body = new Blob([`--${mark}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(info)}\r\n--${mark}\r\nContent-Type: ${type}\r\n\r\n`, data, `\r\n--${mark}--\r\n`]);
    return this.learn(await this.json(this.up + '/files' + (id ? '/' + id : '') + '?uploadType=multipart&fields=' + this.fields, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + mark }, body }));
  }
}

// 연습용: 구글 없이 이 화면 안에서만 움직이는 드라이브. 새로고침하면 처음으로 돌아간다.
class DemoDrive {
  all = new Map(); n = 0; tick = 0;
  now() { return new Date().toISOString(); }
  out(f) { const { data, ...o } = f; return { ...o }; }
  make(name, parent, data, time, type) {
    const id = 'd' + ++this.n, t = time || this.now(), f = { id, name, parents: [parent], createdTime: t, modifiedTime: t, mimeType: data == null ? FOLDER : type || 'text/markdown', data };
    if (data != null) f.md5Checksum = 'm' + ++this.tick; this.all.set(id, f); this.tick++; return f;
  }
  constructor(files) {
    const root = this.make('싱크메모', 'root'); root.appProperties = { thync: 'root' }; const dirs = { '': root.id };
    for (const [p, data, time] of files) {
      const k = p.lastIndexOf('/'), d = k < 0 ? '' : p.slice(0, k);
      dirs[d] ??= this.make(d, root.id).id; if (p.slice(k + 1)) this.make(p.slice(k + 1), dirs[d], data, time);
    }
  }
  async email() { return '연습용'; }
  async list() { return [...this.all.values()].filter(f => !f.trashed).map(f => this.out(f)); }
  async mark() { return this.tick; }
  async changes(t) { return { any: t !== this.tick, token: this.tick }; }
  async find(id) { const f = this.all.get(id); return f && !f.trashed ? this.out(f) : null; }
  async blob(id) { return new Blob([this.all.get(id).data]); }
  async dir(name, parent) { return this.out(this.make(name, parent)); }
  async move(i, name, parent) { const f = this.all.get(i.id); f.name = name; f.parents = [parent]; this.tick++; return this.out(f); }
  async trash(id) { this.all.get(id).trashed = true; this.tick++; }
  async put(data, { id, name, parent, type, time }) {
    const f = id ? this.all.get(id) : this.make(name, parent, data, null, type);
    f.data = data; f.size = data.size ?? data.length; f.modifiedTime = time || this.now(); f.md5Checksum = 'm' + ++this.tick; return this.out(f);
  }
}
