// AI 호출 + 간단한 남용 방지. server.js와 Vercel 함수(api/)가 같이 써요.
// 환경변수에 GEMINI_API_KEY가 있으면 구글 Gemini를, ANTHROPIC_API_KEY가 있으면 Claude를 써요.
const GEMINI_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const CLAUDE_KEY = process.env.ANTHROPIC_API_KEY;
const PROVIDER = GEMINI_KEY ? 'gemini' : CLAUDE_KEY ? 'claude' : null;
const MODEL = process.env.MODEL || (PROVIDER === 'gemini' ? 'gemini-flash-latest' : 'claude-sonnet-5-5');
const MAX_PER_MIN = Number(process.env.MAX_PER_MIN) || 20; // IP 하나가 1분에 보낼 수 있는 대화 수
const MAX_PROMPT = 30000; // 글자 수 상한

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > MAX_PER_MIN;
}

async function callClaude(prompt) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': CLAUDE_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 900, messages: [{ role: 'user', content: prompt }] }),
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, raw: j, text: (j.content || []).map((c) => c.text || '').join('') };
}

async function callGemini(prompt) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });
  const j = await r.json().catch(() => ({}));
  const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
  return { ok: r.ok, status: r.status, raw: j, text: parts.filter((p) => !p.thought).map((p) => p.text || '').join('') };
}

// 반환: { status, body }
async function handleChat({ ip, data }) {
  if (!PROVIDER) return { status: 500, body: { error: 'no key on server' } };
  if (limited(ip || '?')) return { status: 429, body: { error: 'rate' } };
  const prompt = data && typeof data.prompt === 'string' ? data.prompt : '';
  if (!prompt || prompt.length > MAX_PROMPT) return { status: 400, body: { error: 'bad prompt' } };
  try {
    const r = PROVIDER === 'gemini' ? await callGemini(prompt) : await callClaude(prompt);
    if (!r.ok || !r.text) {
      console.error(`${PROVIDER} API 오류`, r.status, JSON.stringify(r.raw).slice(0, 400));
      return { status: r.status === 429 || r.status === 529 ? 429 : 502, body: { error: r.ok ? 'empty' : 'upstream' } };
    }
    return { status: 200, body: { text: r.text } };
  } catch (e) {
    console.error(e);
    return { status: 502, body: { error: 'upstream' } };
  }
}

module.exports = { handleChat, MODEL, PROVIDER };
