// AI 호출 + 간단한 남용 방지. server.js와 Vercel 함수(api/)가 같이 써요.
// 환경변수에 GEMINI_API_KEY가 있으면 구글 Gemini를, ANTHROPIC_API_KEY가 있으면 Claude를 써요.
//
// 선택 환경변수
//   MODEL           기본 모델 (안 넣으면 Gemini: gemini-flash-latest / Claude: claude-sonnet-5-5)
//   ALLOWED_MODELS  방문자가 고를 수 있는 모델을 쉼표로 (예: gemini-flash-latest,gemini-3.5-flash-lite)
//                   안 넣으면 Gemini는 내 키로 쓸 수 있는 대화용 모델을 자동으로 불러와요.
//   MAX_PER_MIN     IP 하나가 1분에 보낼 수 있는 대화 수 (기본 20)
const GEMINI_KEY = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
const CLAUDE_KEY = (process.env.ANTHROPIC_API_KEY || '').trim();
const PROVIDER = GEMINI_KEY ? 'gemini' : CLAUDE_KEY ? 'claude' : null;
const MODEL = (process.env.MODEL || (PROVIDER === 'gemini' ? 'gemini-flash-latest' : 'claude-sonnet-5-5')).trim();
const MAX_PER_MIN = Number(process.env.MAX_PER_MIN) || 20;
const MAX_PROMPT = 30000;
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > MAX_PER_MIN;
}

/* ---------- 모델 목록 ---------- */
const SKIP = /tts|image|imagen|veo|lyria|banana|live|audio|embed|aqa|robotics|computer|native|learnlm|gemma/i;
let cache = null;
async function listModels() {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.list;
  let list = [];
  const env = (process.env.ALLOWED_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (env.length) {
    list = env.map((id) => ({ id, name: id }));
  } else if (PROVIDER === 'gemini') {
    try {
      const r = await fetch(`${GEMINI_BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': GEMINI_KEY } });
      const j = await r.json();
      list = (j.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => ({ id: String(m.name || '').replace(/^models\//, ''), name: m.displayName || '' }))
        .filter((m) => m.id.startsWith('gemini') && !SKIP.test(m.id));
    } catch (e) {
      console.error('모델 목록을 못 불러왔어요', e.message);
    }
  } else if (PROVIDER === 'claude') {
    list = [
      { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
    ];
  }
  if (!list.some((m) => m.id === MODEL)) list.unshift({ id: MODEL, name: MODEL });
  // 기본 모델과 '-latest' 별칭을 앞으로
  list.sort((a, b) => (b.id === MODEL) - (a.id === MODEL) || /latest/.test(b.id) - /latest/.test(a.id) || a.id.localeCompare(b.id));
  cache = { at: Date.now(), list };
  return list;
}

/* ---------- 호출 ---------- */
async function callClaude(prompt, model) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': CLAUDE_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 900, messages: [{ role: 'user', content: prompt }] }),
  });
  const j = await r.json().catch(() => ({}));
  const text = (j.content || []).map((c) => c.text || '').join('');
  const detail = r.ok ? (text ? '' : `빈 응답 (stop_reason: ${j.stop_reason})`) : `Claude ${r.status}: ${(j.error && j.error.message) || ''}`;
  return { ok: r.ok && !!text, status: r.status, text, detail };
}

async function callGemini(prompt, model) {
  const r = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });
  const j = await r.json().catch(() => ({}));
  const cand = (j.candidates || [])[0] || {};
  const parts = (cand.content || {}).parts || [];
  const text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('');
  let detail = '';
  if (!r.ok) detail = `Gemini ${r.status}: ${(j.error && j.error.message) || ''}`;
  else if (!text) detail = `빈 응답 (${(j.promptFeedback && j.promptFeedback.blockReason) || cand.finishReason || '이유 없음'})`;
  return { ok: r.ok && !!text, status: r.status, text, detail };
}

// 반환: { status, body }
async function handleChat({ ip, data }) {
  if (!PROVIDER) return { status: 500, body: { error: 'nokey', detail: '서버에 API 키 환경변수(GEMINI_API_KEY)가 없어요.' } };
  if (limited(ip || '?')) return { status: 429, body: { error: 'rate', detail: '너무 빨리 보내고 있어요.' } };
  const prompt = data && typeof data.prompt === 'string' ? data.prompt : '';
  if (!prompt || prompt.length > MAX_PROMPT) return { status: 400, body: { error: 'bad', detail: '요청이 비었거나 너무 길어요.' } };
  const allowed = await listModels();
  const model = data.model && allowed.some((m) => m.id === data.model) ? data.model : MODEL;
  try {
    const r = PROVIDER === 'gemini' ? await callGemini(prompt, model) : await callClaude(prompt, model);
    if (!r.ok) {
      console.error(`[${model}] ${r.detail}`);
      return { status: r.status === 429 || r.status === 529 ? 429 : 502, body: { error: 'upstream', detail: `[${model}] ${r.detail}`.slice(0, 300) } };
    }
    return { status: 200, body: { text: r.text, model } };
  } catch (e) {
    console.error(e);
    return { status: 502, body: { error: 'upstream', detail: `[${model}] 연결 실패: ${e.message}` } };
  }
}

async function info() {
  return { ok: !!PROVIDER, provider: PROVIDER, model: MODEL, models: PROVIDER ? await listModels() : [] };
}

module.exports = { handleChat, info, MODEL, PROVIDER };
