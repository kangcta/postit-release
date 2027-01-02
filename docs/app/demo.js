// 연습용 메모. 실제 사람이나 회사 이야기가 아니다.
const demoFiles = () => {
  const t = (d, h = 9) => { const x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 12, 0, 0); return x.toISOString(); };
  const list = [
    ['세무 › 부가세/부가세 신고 준비.md', '# 부가세 신고 준비\n\n#부가세 자료 모으기\n\n- [x] 매출 세금계산서 내려받기\n- [ ] 매입 세금계산서 확인\n- [ ] 카드 사용내역 정리\n\n==1월 25일==까지 <span style="color:red">꼭 신고</span>하기\n\n| 구분 | 공급가액 | 세액 |\n| --- | ---: | ---: |\n| 매출 | 52,000,000 | 5,200,000 |\n| 매입 | 31,000,000 | 3,100,000 |', t(0, 8)],
    ['유튜브/간이과세자 대본 아이디어.md', '# 간이과세자 대본 아이디어\n\n#유튜브 #부가세\n\n1. 첫 문장: "사장님, 세금계산서 끊어 달래요"\n2. 간이과세자와 일반과세자의 차이\n3. 자주 하는 실수 세 가지\n\n> 어려운 말은 **쉬운 말로** 바꾸기', t(1)],
    ['스크랩/국세청 홈택스.md', '# 국세청 홈택스\n\n> 신고 기간에는 접속이 몰리니 미리 자료를 내려받아 두기\n\n[국세청 홈택스](https://www.hometax.go.kr)\n\n#스크랩', t(1, 15)],
    ['세무/양도세 상담 메모.md', '# 양도세 상담 메모\n\n#상담\n\n- 1세대 1주택인지 먼저 확인\n- 보유 기간과 거주 기간\n- 필요한 서류: 등기부등본, 매매계약서', t(3)],
    ['화재보험 갱신.md', '# 화재보험 갱신\n\n사무실 화재보험 2월 만기\n\n- [ ] 보험료 확인', t(4)],
    ['유튜브/촬영 준비물.md', '# 촬영 준비물\n\n- [x] 카메라 배터리\n- [ ] 마이크\n- [ ] <mark style="background:pink">조명</mark> 두 개\n\n촬영 전에 꼭 **소리 시험**하기', t(6)]
  ];
  const names = list.map(([p, , d]) => [p.slice(0, -3), d.slice(0, 19) + 'Z']);
  return [...list, ['thyncmemo 만든 시각.json', JSON.stringify(Object.fromEntries(names)), t(6)], ['thyncmemo 카테고리.json', JSON.stringify(['스크랩', '세무', '세무 › 부가세', '유튜브']), t(6)],
    ['thyncmemo 루틴.json', JSON.stringify(demoHabits()), t(0)],
    ['thyncmemo 색상.json', JSON.stringify({ '세무/': 'blue', '유튜브/': 'pink', '스크랩/': 'green', '세무/*icon': '1f9fe', '유튜브/*icon': '1f3ac', '스크랩/*icon': '1f4ce', '세무 › 부가세/부가세 신고 준비*star': '1' }), t(6)]];
};
// 연습용 루틴 여섯 개. 오늘은 몇 개만 해 둔 모습이다
function demoHabits() {
  const t = Habit.day(), o = {}, l = [['영어공부', '1f524', 'blue', '1234567', '21:00', 74, .85, 1], ['독서', '1f4d6', 'green', '1234567', '22:30', 60, .75, 0], ['운동', '1f3c3', 'yellow', '135', '07:00', 67, .85, 1], ['영양제', '1f48a', 'purple', '1234567', '', 45, .92, 1], ['블로그 쓰기', '270f', 'pink', '24', '14:00', 40, .8, 1], ['유튜브 대본', '1f3ac', 'orange', '15', '', 31, .8, 0]];
  l.forEach(([name, icon, color, days, alarm, back, good, now], i) => {
    const id = 'd0000' + (i + 1), from = Habit.add(t, -back); o['h:' + id] = [name, icon, color, from + '=' + days, alarm, i + 1].join('\n'); o['z ' + id] = t + ' off';
    for (let k = 0; k <= back; k++) { const s = Habit.add(from, k), x = Math.abs(Math.sin((k + 1) * (i + 2) * 12.9898) * 43758.5453) % 1; if (days.includes(Habit.dow(s)) && (k === back ? now : x < good || back - k < 3 + i && i < 4)) o[id + ' ' + s] = '1'; }
  }); return o;
}
