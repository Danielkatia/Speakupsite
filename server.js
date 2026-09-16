'use strict';

require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const WATI_API_ENDPOINT = String(process.env.WATI_API_ENDPOINT || '').replace(/\/$/, '');
const WATI_API_TOKEN = process.env.WATI_API_TOKEN || '';
const WATI_CHANNEL_NUMBER = (process.env.WATI_CHANNEL_NUMBER || '254740217065').replace(/\D/g, '');
const WATI_WEBHOOK_SECRET = process.env.WATI_WEBHOOK_SECRET || '';
const AUTO_REPLY = String(process.env.WATI_AUTO_REPLY ?? 'true').toLowerCase() === 'true';

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);

if (!WATI_API_ENDPOINT || !WATI_API_TOKEN) {
  console.warn('WATI is not configured. Add WATI_API_ENDPOINT and WATI_API_TOKEN to .env before using WhatsApp messaging.');
}

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false
}));

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed'));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '64kb' }));

const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many requests. Please try again later.' }
});

const webhookLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false
});

const normalizePhone = value => String(value || '').replace(/\D/g, '');

const cleanText = (value, max = 4096) => String(value || '').trim().slice(0, max);

function requireWatiConfig() {
  if (!WATI_API_ENDPOINT || !WATI_API_TOKEN) {
    const error = new Error('WATI is not configured on the server.');
    error.status = 503;
    throw error;
  }
}

async function watiRequest(endpoint, options = {}) {
  requireWatiConfig();

  const response = await fetch(`${WATI_API_ENDPOINT}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${WATI_API_TOKEN}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(options.headers || {})
    }
  });

  const raw = await response.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { raw };
  }

  if (!response.ok) {
    const error = new Error(data?.message || data?.error || `WATI API returned HTTP ${response.status}`);
    error.status = response.status;
    error.details = data;
    throw error;
  }

  return data;
}

// WATI's documented session-message endpoint accepts an active WhatsApp session.
async function sendWatiSessionMessage(target, messageText, replyContextId = '') {
  const phone = normalizePhone(target);
  if (!phone) throw Object.assign(new Error('A valid WhatsApp number is required.'), { status: 400 });

  const text = cleanText(messageText);
  if (!text) throw Object.assign(new Error('Message cannot be empty.'), { status: 400 });

  const query = new URLSearchParams({ messageText: text });
  if (replyContextId) query.set('replyContextId', cleanText(replyContextId, 200));
  if (WATI_CHANNEL_NUMBER) query.set('channelPhoneNumber', WATI_CHANNEL_NUMBER);

  return watiRequest(`/api/v1/sendSessionMessage/${encodeURIComponent(phone)}?${query.toString()}`, {
    method: 'POST'
  });
}

function extractIncomingMessage(payload) {
  // WATI webhook schemas have evolved, so tolerate common field-name variants.
  const eventType = String(payload?.eventType || payload?.event || '').toLowerCase();
  const isMessageEvent = eventType.includes('message') || eventType === 'newmessage' || !eventType;
  if (!isMessageEvent) return null;

  const phone = normalizePhone(
    payload?.waId ?? payload?.whatsappNumber ?? payload?.phone ?? payload?.contact?.phone ?? payload?.contact?.waId
  );
  const text = cleanText(
    payload?.text ?? payload?.messageText ?? payload?.message?.text ?? payload?.body ?? payload?.message?.body
  );
  const messageId = cleanText(
    payload?.whatsappMessageId ?? payload?.id ?? payload?.messageId ?? payload?.message?.id,
    200
  );

  if (!phone || !text) return null;
  return { phone, text, messageId, eventType };
}

function assistantReply(message) {
  const text = message.toLowerCase();

  if (/^(hi|hello|hey|jambo|habari)\b/.test(text)) {
    return 'Hi 👋 Welcome to Speak Up. You can ask about our services, request guidance, or tell us what you would like support with.';
  }
  if (text.includes('service')) {
    return 'We offer consultations, guidance, motivational talks, business guidance, career coaching, and lifestyle coaching. Which one would you like to know more about?';
  }
  if (text.includes('career')) {
    return 'Our career coaching can help you explore options, set goals, and plan your next steps. Tell us a little about your career question.';
  }
  if (text.includes('business')) {
    return 'We provide practical guidance for entrepreneurs and small business owners. Tell us what stage your business is at and what challenge you are facing.';
  }
  if (text.includes('talk') || text.includes('someone') || text.includes('support')) {
    return 'Absolutely. Please tell us briefly what you are dealing with. A member of the Speak Up team can continue the conversation with you.';
  }
  if (text.includes('help') || text.includes('guidance')) {
    return 'I’m here to help you get started. What kind of guidance are you looking for?';
  }
  return 'Thank you for reaching out to Speak Up. Tell us a little more about what you need, and we will guide you from there.';
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'Speak Up WATI backend',
    watiConfigured: Boolean(WATI_API_ENDPOINT && WATI_API_TOKEN),
    autoReply: AUTO_REPLY,
    time: new Date().toISOString()
  });
});

// Browser -> backend -> WATI. Keep the WATI token server-side.
app.post('/api/wati/send', publicLimiter, async (req, res, next) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    const message = cleanText(req.body?.message);

    if (!/^\d{8,15}$/.test(phone)) {
      return res.status(400).json({ ok: false, error: 'Enter a valid WhatsApp number with country code.' });
    }
    if (!message) {
      return res.status(400).json({ ok: false, error: 'Message is required.' });
    }

    const result = await sendWatiSessionMessage(phone, message);
    return res.json({ ok: true, result });
  } catch (error) {
    return next(error);
  }
});

// WATI -> backend webhook. Configure this URL in WATI Webhooks.
app.post('/webhooks/wati', webhookLimiter, async (req, res, next) => {
  try {
    if (WATI_WEBHOOK_SECRET) {
      const supplied = String(req.query.secret || req.get('x-wati-webhook-secret') || '');
      if (!supplied || supplied !== WATI_WEBHOOK_SECRET) {
        return res.status(401).json({ ok: false, error: 'Unauthorized webhook.' });
      }
    }

    const incoming = extractIncomingMessage(req.body);

    // Acknowledge quickly. WATI expects a 200 response and may retry failed webhooks.
    res.status(200).json({ ok: true, received: Boolean(incoming) });

    if (!incoming || !AUTO_REPLY) return;

    const reply = assistantReply(incoming.text);
    try {
      await sendWatiSessionMessage(incoming.phone, reply, incoming.messageId);
    } catch (error) {
      console.error('WATI auto-reply failed:', error.message, error.details || '');
    }
  } catch (error) {
    if (!res.headersSent) return next(error);
    console.error('WATI webhook processing error:', error);
  }
});

// Serve the website from the same Node process.
app.use(express.static(path.join(__dirname), {
  extensions: ['html'],
  maxAge: '1h'
}));

app.use((req, res) => {
  if (req.method === 'GET') return res.sendFile(path.join(__dirname, 'index.html'));
  return res.status(404).json({ ok: false, error: 'Route not found.' });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  const status = Number(error.status) || 500;
  res.status(status).json({
    ok: false,
    error: status === 500 ? 'Internal server error.' : error.message
  });
});

app.listen(PORT, () => {
  console.log(`Speak Up server running on http://localhost:${PORT}`);
});
