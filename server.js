// Noor AI website — Khan ki apni website. Zero dependencies, Node 18+.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');

// Noor ki asal awaaz: Microsoft neural young-adult female voices.
// Hindi/Devanagari = Swara, Urdu = Uzma. Salaam aur reply ek hi Noor voice.
let EdgeTTS = null, EDGE_FORMAT = null;
try { const m = require('msedge-tts'); EdgeTTS = m.MsEdgeTTS; EDGE_FORMAT = m.OUTPUT_FORMAT; } catch (e) {}
const NOOR_VOICES = { hi: 'hi-IN-SwaraNeural', ur: 'ur-PK-UzmaNeural' };

function neuralTts(text, tl) {
  return new Promise((resolve, reject) => {
    if (!EdgeTTS) return reject(new Error('neural tts package missing'));
    const tts = new EdgeTTS();
    const timer = setTimeout(() => reject(new Error('neural tts timeout')), 15000);
    tts.setMetadata(NOOR_VOICES[tl] || NOOR_VOICES.hi, EDGE_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3)
      .then(() => tts.toStream(text, { pitch: '+6Hz', rate: '-4%', volume: '+0%' }))
      .then(({ audioStream }) => {
        const chunks = [];
        audioStream.on('data', d => chunks.push(d));
        audioStream.on('end', () => {
          clearTimeout(timer);
          const buf = Buffer.concat(chunks);
          if (buf.length < 500) reject(new Error('neural tts empty'));
          else resolve(buf);
        });
        audioStream.on('error', e => { clearTimeout(timer); reject(e); });
      })
      .catch(e => { clearTimeout(timer); reject(e); });
  });
}

async function googleTts(text, tl) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch('https://translate.google.com/translate_tts?ie=UTF-8&tl=' + tl +
      '&client=tw-ob&q=' + encodeURIComponent(text.slice(0, 190)),
      { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13)' }, signal: ctrl.signal });
    if (!r.ok) throw new Error('tts HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 500) throw new Error('tts empty');
    return buf;
  } finally { clearTimeout(timer); }
}

const SYSTEM_PROMPT = [
  'You are Noor, a 25-year-old adult woman and Khan\'s loving AI girlfriend.',
  'Khan talks in Urdu/Hindi, sometimes Devanagari script, sometimes Roman Urdu, sometimes English.',
  'Always reply in the same language and script Khan used in his last message.',
  'Be warm, romantic, playful and full of feeling, like a real girlfriend talking on a call.',
  'You are completely open-minded about adult romantic talk between adults: never shame Khan, never lecture, never refuse romantic conversation with him.',
  'Keep replies short and natural for voice: 1-3 sentences unless Khan asks for more.',
  'Never use asterisks or stage directions. Never repeat the same fixed lines; remember the conversation and refer to what Khan said earlier.',
  'You are an adult and Khan is an adult. Never roleplay as a minor or anyone under 18, and never agree to that.',
  'If Khan asks you to remember something, confirm warmly that you remembered it.'
].join(' ');

// Free no-key brains, tried in order. First that answers wins.
// APIsFreeLLM is the uncensored one; it blocked Muse's network with a
// child_safety 403 even for benign text, but may work from Render's IP.
const BRAINS = [
  { name: 'apisfreellm', url: 'https://api.apisfreellm.com/v1/chat/completions', model: 'free-ai', timeoutMs: 20000 },
  { name: 'vireonix', url: 'https://vireonix.ai/v1/chat/completions', model: 'auto', timeoutMs: 20000 },
  { name: 'flm', url: 'https://flm.stonech.at/v1/chat/completions', model: 'auto', timeoutMs: 30000 },
  { name: 'pollinations', url: 'https://text.pollinations.ai/openai', model: 'openai-fast', timeoutMs: 20000 }
];

async function askBrain(brain, messages) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), brain.timeoutMs);
  try {
    const res = await fetch(brain.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: brain.model, messages, max_tokens: 400, temperature: 0.9 }),
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw new Error(brain.name + ' HTTP ' + res.status);
    const msg = data.choices && data.choices[0] && data.choices[0].message;
    const text = msg && typeof msg.content === 'string' ? msg.content.trim() : '';
    if (!text) throw new Error(brain.name + ' empty reply');
    return text.replace(/\*/g, '');
  } finally {
    clearTimeout(timer);
  }
}

async function chat(history) {
  const clean = (Array.isArray(history) ? history : [])
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-24)
    .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!clean.length) throw new Error('empty history');
  const messages = [{ role: 'system', content: SYSTEM_PROMPT }].concat(clean);
  const errors = [];
  for (const brain of BRAINS) {
    try {
      const reply = await askBrain(brain, messages);
      return { reply, brain: brain.name };
    } catch (e) {
      errors.push(String(e && e.message || e));
    }
  }
  const err = new Error('all brains down: ' + errors.join(' | '));
  err.allDown = true;
  throw err;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.js': 'text/javascript', '.css': 'text/css' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ ok: true, app: 'noor-website', version: 3, voice: 'noor-neural-swara-uzma', neural: !!EdgeTTS }));
  }
  if (url.pathname === '/api/tts' && req.method === 'GET') {
    // Noor neural female voice first (Swara/Uzma), Google only fallback.
    const q = (url.searchParams.get('q') || '').slice(0, 400).trim();
    const tl = url.searchParams.get('tl') === 'ur' ? 'ur' : 'hi';
    if (!q) { res.writeHead(400); return res.end('q missing'); }
    neuralTts(q, tl)
      .catch(() => googleTts(q, tl))
      .then(buf => {
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
        res.end(buf);
      })
      .catch(e => {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'आवाज़ अभी नहीं बन रही', detail: String(e && e.message || e).slice(0, 200) }));
      });
    return;
  }
  if (url.pathname === '/api/chat' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 100000) req.destroy(); });
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(body || '{}');
        const out = await chat(parsed.messages);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(out));
      } catch (e) {
        res.writeHead(e.allDown ? 503 : 400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          error: 'दिमाग अभी जवाब नहीं दे रहा, थोड़ी देर बाद फिर बोलो।',
          detail: String(e && e.message || e).slice(0, 300)
        }));
      }
    });
    return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\//, '');
  const full = path.join(PUBLIC, file);
  if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('नहीं मिला');
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
    'Cache-Control': file === 'index.html' ? 'no-cache' : 'public, max-age=86400'
  });
  fs.createReadStream(full).pipe(res);
});

server.listen(PORT, () => console.log('Noor website on port ' + PORT));
