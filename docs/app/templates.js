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
// 처음에 한 번 넣어 주는 템플릿(사용자 결정: 누구나 쓰는 것만). 이름, 만든 시각, 글. PC용 Templates.cs의 Starters와 글자까지 같아야 한다
const StartKey = '*templates', Starters = [
  ["오늘의 계획", "2027-01-01T00:00:01Z", "# 오늘의 계획\n\n## 꼭 할 일\n\n- [ ] \n- [ ] \n- [ ] \n\n## 시간표\n\n| 시간 | 할 일 |\n| --- | --- |\n| 오전 |  |\n| 오후 |  |\n| 저녁 |  |\n\n## 오늘의 한 줄\n\n- "],
  ["회의록", "2027-01-01T00:00:02Z", "# 회의록\n\n- 언제: {오늘} {시각}\n- 어디서: \n- 누구와: \n\n## 나눈 이야기\n\n- \n\n## 정한 것\n\n- \n\n## 다음에 할 일\n\n- [ ] 누가, 무엇을, 언제까지"],
  ["장보기 목록", "2027-01-01T00:00:03Z", "# 장보기 목록\n\n## 채소와 과일\n\n- [ ] \n- [ ] \n\n## 고기와 생선\n\n- [ ] \n- [ ] \n\n## 집에서 쓰는 것\n\n- [ ] \n- [ ] \n\n## 메모\n\n- 쓸 돈: "],
  ["여행 준비", "2027-01-01T00:00:04Z", "# 여행 준비\n\n- 어디로: \n- 언제: \n\n## 떠나기 전에\n\n- [ ] 차표나 비행기표 예약\n- [ ] 잘 곳 예약\n- [ ] 날씨 보기\n\n## 챙길 것\n\n- [ ] 신분증과 지갑\n- [ ] 휴대폰 충전기\n- [ ] 갈아입을 옷\n- [ ] 세면도구\n- [ ] 늘 먹는 약\n\n## 집을 나설 때\n\n- [ ] 가스와 전기 끄기\n- [ ] 창문과 문 잠그기\n\n## 일정\n\n| 날짜 | 갈 곳 | 메모 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |"],
  ["독서 기록", "2027-01-01T00:00:05Z", "# 독서 기록\n\n- 책 이름: \n- 지은이: \n- 다 읽은 날: {오늘}\n- 내 점수(5점까지): \n\n## 기억하고 싶은 문장\n\n> \n\n## 읽고 든 생각\n\n- \n\n## 해 보고 싶은 것\n\n- [ ] "],
];
