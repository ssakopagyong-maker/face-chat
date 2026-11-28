// Vercel 서버리스 함수: GET /api/health
// 사이트가 "서버 모드"인지 확인하고, 고를 수 있는 모델 목록을 알려줘요.
const { info } = require('../lib/ai');

module.exports = async (req, res) => {
  const i = await info();
  res.status(i.ok ? 200 : 503).json(i);
};
