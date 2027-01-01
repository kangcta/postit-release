// 구글에 등록한 웹용 클라이언트 ID. 비밀값이 아니며, 비어 있으면 로그인 단추 대신 연습용 메모만 열린다.
// tasksId: 할일용(Google Tasks) 클라이언트 ID. 비어 있으면 할일 기능이 보이지 않는다. 지금은 시험용 등록(thync-memo-tasks-test)이라 미리 등록한 아이디만 된다. 할일 심사가 끝나면 진짜 등록의 웹용 ID로 바꾼다.
// mail: 의견 보내기를 받을 메일 주소. 비어 있으면 단추가 보이지 않는다. PC용(src/Feedback.cs)과 폰(tools/android.py)도 여기서 읽는다
const CONFIG = { clientId: '143910656780-a4bkcglmb43ukpn95amk7u8fos785ehi.apps.googleusercontent.com', tasksId: '236037527643-lr80nq08g4o3ccrol3didvvm7d5fpma4.apps.googleusercontent.com', demo: false, starters: true, mail: 'kangcta@gmail.com' };
