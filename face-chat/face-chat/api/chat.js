// Vercel 서버리스 함수: POST /api/chat
const { handleChat } = require('../lib/ai');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  let data = req.body;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch { data = null; } }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const { status, body } = await handleChat({ ip, data });
  res.status(status).json(body);
};
