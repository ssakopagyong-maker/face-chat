// Vercel 서버리스 함수: GET /api/health  (사이트가 "서버 모드"인지 확인하는 용도)
const { MODEL, PROVIDER } = require('../lib/ai');

module.exports = (req, res) => {
  res.status(PROVIDER ? 200 : 503).json({ ok: !!PROVIDER, provider: PROVIDER, model: MODEL });
};
