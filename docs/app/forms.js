// 자주 쓰는 양식으로 새 문서 만들기. 내 양식은 "양식" 카테고리의 보통 문서다. PC용 Forms.cs와 같은 규칙(docs-format.md)
'use strict';
const FormCat = '양식', Forms = (() => {
  const two = x => String(x).padStart(2, '0'), day = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const bare = name => name.replace(/ *\d{4}-\d\d-\d\d( \d+)?$/, '').trim() || name;   // 이름 뒤의 날짜를 뺀다
  // 첫 줄의 제목을 name으로 바꾼다. 첫 줄이 제목(was)이 아니면 앞에 넣는다
  function head(text, was, name) {
    const l = text.replace(/^\s*\n/, '').split('\n'), h = Md.write([{ kind: 'head', pre: '# ', segs: [{ t: name }] }]);
    if (/^ {0,3}#{1,6}\s/.test(l[0]) || l[0].trim() && !/^\s*([-*+>|]|\d+[.)]\s)/.test(l[0]) && Md.isTitle(was, Md.title(l[0]))) { l[0] = h; return l.join('\n'); } return h + '\n\n' + l.join('\n');
  }
  const untick = t => t.replace(/^(\s*(?:[-*+]|\d+[.)]) +\[)[xX]\]/gm, '$1 ]');
  // 양식으로 만들 문서: 제목 뒤에 오늘 날짜를 붙이고, {오늘}과 {시각}을 채우고, 체크는 모두 푼다
  function fill(name, text, cat, now = new Date()) {
    const title = bare(name) + ' ' + day(now); text = head(untick(text), name, title).replaceAll('{오늘}', day(now)).replaceAll('{시각}', two(now.getHours()) + ':' + two(now.getMinutes()));
    return { title, text: Md.fixLinks(text, cat) };
  }
  return { fill, bare, save: (was, name, text) => Md.fixLinks(head(untick(text), was, name), FormCat) };
})();

// 양식 고르는 창. 고른 것 { name, text }나, 고칠 내 양식 { edit }을 돌려준다
const formBoxes = ({ h, box }) => ({
  pick(mine) {
    const go = v => e => e.currentTarget.closest('.box').done(v), row = (name, about, v, more) => h('div', { className: 'form1' }, h('button', { type: 'button', onclick: go(v) }, h('b', {}, name), about ? h('small', {}, about) : null), more);
    const own = mine.map(n => row(leafOf(n.name), '', { name: leafOf(n.name), text: n.text }, h('button', { className: 'edit1', type: 'button', title: `'${leafOf(n.name)}' 양식 고치기`, onclick: go({ edit: n }) }, '고치기')));
    const group = (t, l) => l.length ? [h('h3', {}, t), h('div', { className: 'forms2' }, l)] : [], base = [...new Set(FORMS.map(f => f[0]))].flatMap(g => group(g, FORMS.filter(f => f[0] === g).map(([, name, about, text]) => row(name, about, { name, text }))));
    return box('양식으로 새 문서', h('div', { className: 'forms1' }, group('내 양식', own), base, h('p', { className: 'tip' }, `내 문서도 양식으로 쓸 수 있어요. 문서의 점 세 개(…) 메뉴에서 "양식으로 저장하기"를 누르세요.`)), [['닫기', null]], true);
  }
});
