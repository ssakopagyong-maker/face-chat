# 표정 대화방

캐릭터와 대화하면 감정에 따라 얼굴이 바뀌는 웹사이트예요. 선택지 5개를 누르거나 직접 타자를 쳐서 대화해요.

---

## 인터넷에 올리기 (Vercel, 무료)

다 올리고 나면 `https://내프로젝트.vercel.app` 같은 주소가 생겨요. 친구들은 그 주소만 열면 로그인이나 키 없이 바로 대화할 수 있어요. 대화에 드는 사용량은 전부 내 API 키로 나가요.

구글 Gemini 키와 Claude(Anthropic) 키 둘 다 돼요. 둘 다 넣으면 Gemini를 써요.

### 1. API 키 만들기
- **Gemini**: https://aistudio.google.com 에서 **Get API key**로 키를 만들어요 (`AIza...`로 시작). 무료 사용량 안에서는 돈이 안 들 수 있어요. 무료 등급의 조건(사용 한도, 데이터 사용 방식)은 구글 약관에서 확인해요.
- **Claude**: https://console.anthropic.com 에서 크레딧을 충전하고 **API Keys**에서 키를 만들어요 (`sk-ant-...`로 시작).
- 어느 쪽이든, 결제를 연결했다면 월 사용 한도를 꼭 걸어두세요. 공개 사이트라 누가 많이 쓰면 그만큼 요금이 나와요.

### 2. GitHub에 올리기
1. https://github.com 에 가입해요.
2. 오른쪽 위 **+** → **New repository**에서 이름(예: `face-chat`)을 정하고 **Create repository**를 눌러요.
3. 새 저장소 화면에서 **uploading an existing file**을 눌러요.
4. 압축을 푼 `face-chat` 폴더 **안에 있는 것 전부**(api, lib, public 폴더와 파일들)를 끌어다 놓고 **Commit changes**를 눌러요.

### 3. Vercel에 연결하기
1. https://vercel.com 에 **GitHub 계정으로** 가입해요.
2. **Add New… → Project**에서 방금 만든 저장소 옆의 **Import**를 눌러요.
3. **Environment Variables**를 펼쳐서 다음을 넣어요.
   - Gemini 키면 Name: `GEMINI_API_KEY` / Value: 아까 복사한 키
   - Claude 키면 Name: `ANTHROPIC_API_KEY` / Value: 아까 복사한 키
   - (선택) Name: `MODEL` / Value: 쓸 모델 이름. 안 넣으면 Gemini는 `gemini-flash-latest`, Claude는 `claude-sonnet-5-5`를 써요.
4. **Deploy**를 누르고 1분쯤 기다리면 주소가 나와요. 그 주소를 친구들한테 보내면 끝이에요.

### 나중에 고칠 때
GitHub 저장소에서 파일을 고치거나 새로 올리면 Vercel이 알아서 다시 배포해요.
키나 모델을 바꾸려면 Vercel 프로젝트의 **Settings → Environment Variables**에서 바꾸고 **Redeploy**를 눌러요.

---

## 내 컴퓨터에서만 쓰기

**가장 간단한 방법:** `public/index.html`을 크롬으로 열고, 첫 화면에 API 키(Gemini나 Claude)를 한 번 넣어요. 키는 그 브라우저에만 저장돼요.

**서버로 띄우는 방법** (Node.js 18 이상 필요):
```bash
# macOS / Linux
GEMINI_API_KEY=AIza여기에키 node server.js
# Windows PowerShell
$env:GEMINI_API_KEY="AIza여기에키"; node server.js
```
그다음 http://localhost:3000 으로 들어가요. `server.js`는 Render, Railway 같은 다른 호스팅에서도 `npm start`로 돌릴 수 있어요.

| 환경변수 | 기본값 | 설명 |
|---|---|---|
| `GEMINI_API_KEY` | | 구글 Gemini 키 (이게 있으면 Gemini를 씀) |
| `ANTHROPIC_API_KEY` | | Claude 키 |
| `MODEL` | gemini-flash-latest / claude-sonnet-5-5 | 기본 모델 |
| `ALLOWED_MODELS` | (자동) | 방문자가 고를 수 있는 모델을 쉼표로. 안 넣으면 Gemini는 키로 쓸 수 있는 대화용 모델을 자동으로 보여줘요. 비싼 모델을 막고 싶을 때 넣어요. |
| `MAX_PER_MIN` | 20 | IP 하나가 1분에 보낼 수 있는 대화 수 |
| `PORT` | 3000 | server.js 포트 (Vercel에서는 안 씀) |

---

## 폴더 구조

```
face-chat/
├─ public/            사이트 화면
│  ├─ index.html
│  ├─ character.js    캐릭터 데이터 (설정, 프롬프트, 대화 상대, 표정 목록)
│  └─ img/            표정 이미지
├─ api/               Vercel용 서버 함수 (chat.js, health.js)
├─ lib/ai.js          AI 호출(Gemini/Claude)과 사용량 제한 (Vercel과 server.js가 같이 씀)
├─ server.js          Vercel 말고 직접 서버를 돌릴 때
├─ vercel.json
└─ package.json
```

## 캐릭터 바꾸기 / 늘리기

`public/character.js`를 고치면 모든 방문자에게 적용돼요.
- `per`: 캐릭터 설정 (프롬프트 본문)
- `rules`: 말투, 표정 고르는 기준 같은 추가 규칙
- `roles`: 첫 화면의 "○○로 대화하기" 버튼들. 하나를 복사해서 이름, 상황, 말투를 바꾸면 새 상대가 생겨요.
- `emos`: 표정 목록. 첫 번째가 기본 표정이에요. 이미지를 `img/`에 넣고 경로를 적어요.

방문자가 사이트 안 **캐릭터 설정**에서 바꾼 내용은 그 사람 브라우저에만 저장돼요. `character.js`를 고치면 다음에 열 때 새 내용으로 바뀌어요.
