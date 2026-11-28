// 표정 대화방 서버
// - public 폴더의 사이트를 그대로 보여주고
// - /api/chat 으로 들어온 요청을 AI(Gemini 또는 Claude)에 대신 보내요 (API 키는 서버에만 있고, 방문자에게는 안 보여요)
//
// 실행: GEMINI_API_KEY=AIza... node server.js   (또는 ANTHROPIC_API_KEY=sk-ant-...)
// 선택: PORT=3000  MODEL=모델이름  MAX_PER_MIN=20
// Node 18 이상이면 설치할 패키지가 없어요.

const http = require('http');
const fs = require('fs');
const path = require('path');

const { handleChat, MODEL, PROVIDER } = require('./lib/ai');
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');

if (!PROVIDER) {
  console.error('API 키 환경변수가 없어요. 예: GEMINI_API_KEY=AIza... node server.js  또는  ANTHROPIC_API_KEY=sk-ant-... node server.js');
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'content-type': type });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req, limit = 200_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too big')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function chat(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  let data = null;
  try { data = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: 'bad request' }); }
  const { status, body } = await handleChat({ ip, data });
  send(res, status, body);
}

function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'forbidden', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
    send(res, 200, buf, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
  });
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/health') return send(res, 200, { ok: true, provider: PROVIDER, model: MODEL });
  if (url === '/api/chat' && req.method === 'POST') return chat(req, res);
  if (req.method === 'GET') return serveStatic(req, res);
  send(res, 405, 'method not allowed', 'text/plain');
}).listen(PORT, () => console.log(`표정 대화방: http://localhost:${PORT}`));
