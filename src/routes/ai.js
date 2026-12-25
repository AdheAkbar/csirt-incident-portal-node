// Express Proxy Router untuk Integrasi 9Router (OpenAI-Compatible)
// Pasang di server.js / app.js setelah express.json():
//   app.use('/api/ai', require('./src/routes/ai'));

const express = require('express');
const router = express.Router();

const NINEROUTER_BASE_URL = (process.env.NINEROUTER_BASE_URL || 'http://16.176.98.99:20128/v1').replace(/\/+$/, '');
const NINEROUTER_API_KEY = process.env.NINEROUTER_API_KEY || 'sk-f3a0eacae7b8c282-rm4sr9-7c00c4e6';
const NINEROUTER_MODEL = process.env.NINEROUTER_MODEL || 'AdheRouter';

router.get('/health', async (req, res) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const r = await fetch(`${NINEROUTER_BASE_URL}/models`, {
      signal: controller.signal,
      headers: NINEROUTER_API_KEY ? { Authorization: `Bearer ${NINEROUTER_API_KEY}` } : {}
    });
    clearTimeout(timer);
    res.json({ ok: r.ok, status: r.status, baseUrl: NINEROUTER_BASE_URL, model: NINEROUTER_MODEL });
  } catch (err) {
    clearTimeout(timer);
    res.status(502).json({ ok: false, error: err.message, baseUrl: NINEROUTER_BASE_URL });
  }
});

router.post('/chat', async (req, res) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const { messages = [], model } = req.body || {};
    const targetModel = model || NINEROUTER_MODEL;
    const r = await fetch(`${NINEROUTER_BASE_URL}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(NINEROUTER_API_KEY ? { Authorization: `Bearer ${NINEROUTER_API_KEY}` } : {})
      },
      body: JSON.stringify({
        model: targetModel,
        temperature: 0.3,
        messages
      })
    });
    clearTimeout(timer);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return res.status(r.status).json({ error: data?.error?.message || `9Router HTTP ${r.status}` });
    }
    res.json({
      reply: data?.choices?.[0]?.message?.content || '',
      model: data?.model || targetModel
    });
  } catch (err) {
    clearTimeout(timer);
    res.status(502).json({ error: err.message || 'Gagal menghubungi server 9Router' });
  }
});

module.exports = router;
