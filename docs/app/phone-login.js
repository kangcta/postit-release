// 안드로이드 앱의 할일 로그인: 구글이 이 주소로 돌려준 답을 앱에 그대로 넘긴다. 어디에도 보내거나 적어 두지 않는다.
// 받을 앱을 패키지 이름으로 못 박아 다른 앱이 가로채지 못한다. 앱은 자기가 물은 것(state)인지 확인하고 받는다.
{
const q = new URLSearchParams(location.hash.slice(1)), o = new URLSearchParams(), go = document.getElementById('go'), say = document.getElementById('say'); history.replaceState(null, '', location.pathname);
for (const k of ['access_token', 'expires_in', 'scope', 'state', 'error']) if (q.get(k)) o.set(k, q.get(k));
if (!q.get('state')) say.textContent = '싱크메모 앱에서 할일 로그인을 누르면 쓰는 페이지예요.';
else { go.href = 'intent://task?' + o + '#Intent;scheme=com.officeapplab.thyncmemo;package=com.officeapplab.thyncmemo;end'; go.hidden = false; location.href = go.href; }   // 브라우저가 저절로 넘기는 것을 막으면 단추를 누른다
}
