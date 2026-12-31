// 템플릿: 내 문서를 템플릿으로 등록하고, 새 문서에서 불러오기. 템플릿은 "템플릿" 카테고리의 보통 문서다. PC용 Templates.cs와 같은 규칙(docs-format.md)
'use strict';
const TplCat = '템플릿', Templates = (() => {
  const two = x => String(x).padStart(2, '0'), day = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const bare = name => name.replace(/ *\d{4}-\d\d-\d\d( \d+)?$/, '').trim() || name;   // 이름 뒤의 날짜를 뺀다
  // 첫 줄의 제목을 name으로 바꾼다. 첫 줄이 제목(was)이 아니면 앞에 넣는다
  function head(text, was, name) {
    const l = text.replace(/^\s*\n/, '').split('\n'), h = Md.write([{ kind: 'head', pre: '# ', segs: [{ t: name }] }]);
    if (/^ {0,3}#{1,6}\s/.test(l[0]) || l[0].trim() && !/^\s*([-*+>|]|\d+[.)]\s)/.test(l[0]) && Md.isTitle(was, Md.title(l[0]))) { l[0] = h; return l.join('\n'); } return h + '\n\n' + l.join('\n');
  }
  const untick = t => t.replace(/^(\s*(?:[-*+]|\d+[.)]) +\[)[xX]\]/gm, '$1 ]');
  // 불러온 글: 제목 뒤에 오늘 날짜를 붙이고, {오늘}과 {시각}을 채우고, 체크는 모두 푼다. had: 새 문서에 이미 있던 태그 줄
  function fill(name, text, cat, now = new Date(), had = '') {
    text = head(untick(text), name, bare(name) + ' ' + day(now)).replaceAll('{오늘}', day(now)).replaceAll('{시각}', two(now.getHours()) + ':' + two(now.getMinutes())); had = had.trim();
    return Md.fixLinks(had ? text.replace(/\n+$/, '') + '\n\n' + had : text, cat);
  }
  // 아직 아무것도 적지 않은 문서. 고른 태그로 만들어 태그만 있는 것도 넣는다
  const empty = text => text.length < 1000 && text.split('\n').every(l => !l.trim() || Md.onlyTags(l.trim()));
  return { fill, bare, empty, save: (was, name, text) => Md.fixLinks(head(untick(text), was, name), TplCat) };
})();
