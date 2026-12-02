// Serveur Mini App Telegram : catalogue, validation sécurisée, envoi des commandes.
// Node 18+ requis, aucune dépendance. Le token du bot reste UNIQUEMENT ici (variables d'environnement).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { BOT_TOKEN, ADMIN_CHAT_ID, WEBAPP_URL, PORT = 3000 } = process.env;
if (!BOT_TOKEN || !ADMIN_CHAT_ID || !WEBAPP_URL) {
  console.error('Variables manquantes : BOT_TOKEN, ADMIN_CHAT_ID, WEBAPP_URL (voir .env.example)');
  process.exit(1);
}

// ⚠️ Les prix vivent ICI (en centimes) : le client ne peut pas les falsifier.
// price = prix en centimes (1000 = 10,00 €), category = nom de la catégorie.
// Pour une même catégorie, écris exactement le même nom sur tous ses produits.
const CATALOG = [
  { id: 'p1', name: 'DRY',          desc: 'Exemple description', price: 1000, category: 'DRY' },
  { id: 'p2', name: 'JAUNE', desc: 'Exemple description', price: 1200, category: 'JAUNE' },
  { id: 'p3', name: 'FILTRER',   desc: 'Exemple description', price: 900,  category: 'FILTRER' },
  { id: 'p4', name: 'BHEU',  desc: 'Exemple description', price: 400,  category: '  WEED' },
  { id: 'p5', name: 'CALI',        desc: 'Exemple description', price: 600,  category: 'CALI' },
  { id: 'p6', name: 'FROZEN',        desc: 'Exemple description', price: 300,  category: 'FROZEN' },
  { id: 'p7', name: '2G', desc: 'Exemple description', price: 1000, category: 'JAUNE' },
  { id: 'p8', name: '4G', desc: 'Exemple description', price: 2000, category: 'JAUNE' },
  { id: 'p9', name: '6G', desc: 'Exemple description', price: 3000, category: 'JAUNE' },
   { id: 'p10', name: '10G', desc: 'Exemple description', price: 10000, category: 'JAUNE' },
   { id: 'p11', name: '25G', desc: 'Exemple description', price: 16000, category: 'JAUNE' },
   { id: 'p12', name: '100G', desc: 'Exemple description', price: 30000, category: 'JAUNE' },
    { id: 'p13', name: '1.1G',  desc: 'Exemple description', price: 1000,  category: '  WEED' },
    { id: 'p14', name: '2.2G',  desc: 'Exemple description', price: 2000,  category: '  WEED' },
    { id: 'p15', name: '3.3G',  desc: 'Exemple description', price: 3000,  category: '  WEED' },
    { id: 'p16', name: '5.5G',  desc: 'Exemple description', price: 5000,  category: '  WEED' },
    { id: 'p17', name: '12G',  desc: 'Exemple description', price: 10000,  category: '  WEED' },
    { id: 'p18', name: '25G',  desc: 'Exemple description', price: 18000,  category: '  WEED' },
    { id: 'p19', name: '50G',  desc: 'Exemple description', price: 35000,  category: '  WEED' },
    { id: 'p20', name: '480G',  desc: 'Exemple description', price: 53000,  category: '  WEED' },
  { id: 'p21', name: '1.1G',          desc: 'Exemple description', price: 1000, category: 'DRY' },
  { id: 'p22', name: '2.2G',          desc: 'Exemple description', price: 2000, category: 'DRY' },
  { id: 'p23', name: '3.3G',          desc: 'Exemple description', price: 3000, category: 'DRY' },
  { id: 'p24', name: '5.5G',          desc: 'Exemple description', price: 5000, category: 'DRY' },
  { id: 'p25', name: '12G',          desc: 'Exemple description', price: 10000, category: 'DRY' },
  { id: 'p26', name: '25G',          desc: 'Exemple description', price: 18000, category: 'DRY' },
  { id: 'p27', name: '50G',          desc: 'Exemple description', price: 30000, category: 'DRY' },
  { id: 'p28', name: '100G',          desc: 'Exemple description', price: 48000, category: 'DRY' },
  { id: 'p29', name: '1.5G',        desc: 'Exemple description', price: 2000,  category: 'FROZEN' },
  { id: 'p30', name: '2.5G',        desc: 'Exemple description', price: 3000,  category: 'FROZEN' },
  { id: 'p31', name: '4.5G',        desc: 'Exemple description', price: 5000,  category: 'FROZEN' },
  { id: 'p32', name: '10G',        desc: 'Exemple description', price: 10000,  category: 'FROZEN' },
];
const text =
  `🍕 <b>Nouvelle commande</b>\n\n` +
  lines.join('\n') +          // ← cette ligne affiche les produits
  `\n\n<b>Total : ${eur(total)}</b>` +
  `\n👤 ${name}` +
  `\n📞 ${phone}` +
  `\n📍 ${address}`;
const API = `https://api.telegram.org/bot${BOT_TOKEN}`;
const tgCall = (method, body) =>
  fetch(`${API}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then(r => r.json());

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const eur = c => (c / 100).toFixed(2).replace('.', ',') + ' €';

// --- Vérification de l'identité Telegram (HMAC officiel) ---
function verifyInitData(initData) {
  if (typeof initData !== 'string' || initData.length > 4096) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const check = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const calc = crypto.createHmac('sha256', secret).update(check).digest('hex');
  const a = Buffer.from(calc), b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (Date.now() / 1000 - Number(params.get('auth_date')) > 3600) return null; // expire après 1 h
  try { return JSON.parse(params.get('user')); } catch { return null; }
}

// --- Limitation de débit : 5 commandes / 10 min / utilisateur ---
const hits = new Map();
function rateLimited(uid) {
  const now = Date.now();
  const list = (hits.get(uid) || []).filter(t => now - t < 600000);
  if (list.length >= 5) return true;
  list.push(now); hits.set(uid, list);
  return false;
}

const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self' https://telegram.org; style-src 'self'; " +
    "img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; " +
    'frame-ancestors https://web.telegram.org https://webk.telegram.org https://webz.telegram.org',
};
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { ...HEADERS, 'Content-Type': type });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const ls = d => { try { return fs.readdirSync(d).join(', '); } catch (e) { return '(dossier introuvable)'; } };

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};

async function handleOrder(req, res) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20000) return send(res, 413, { error: 'Requête trop grande' });
  }
  let data;
  try { data = JSON.parse(raw); } catch { return send(res, 400, { error: 'JSON invalide' }); }

  const user = verifyInitData(data.initData);
  if (!user || !user.id) return send(res, 401, { error: 'Identité Telegram invalide ou expirée' });
  if (rateLimited(user.id)) return send(res, 429, { error: 'Trop de commandes, réessayez plus tard' });

  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 30)
    return send(res, 400, { error: 'Panier invalide' });

  let total = 0;
  const lines = [];
  for (const it of data.items) {
    const p = BY_ID.get(it && it.id);
    const qty = Number(it && it.qty);
    if (!p || !Number.isInteger(qty) || qty < 1 || qty > 20)
      return send(res, 400, { error: 'Article invalide' });
    total += p.price * qty;
    lines.push(`• ${qty} × ${esc(p.name)} — ${eur(p.price * qty)}`);
  }
  const note = typeof data.note === 'string' ? data.note.trim().slice(0, 300) : '';
  const who = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const handle = user.username ? `@${esc(user.username)}` : `id ${user.id}`;
  const orderId = crypto.randomBytes(3).toString('hex').toUpperCase();

  const text =
    `🛒 <b>Nouvelle commande #${orderId}</b>\n` +
    `Client : ${esc(who)} (${handle})\n\n${lines.join('\n')}\n\n` +
    `<b>Total : ${eur(total)}</b>` + (note ? `\n\n📝 ${esc(note)}` : '');

  const r = await tgCall('sendMessage', { chat_id: ADMIN_CHAT_ID, text, parse_mode: 'HTML' });
  if (!r.ok) { console.error('Erreur Telegram :', r.description); return send(res, 502, { error: 'Envoi impossible' }); }

  // Confirmation au client (échec ignoré s'il a bloqué le bot)
  tgCall('sendMessage', {
    chat_id: user.id,
    text: `✅ Commande #${orderId} reçue.\n\n${lines.join('\n')}\n\nTotal : ${eur(total)}`,
    parse_mode: 'HTML',
  }).catch(() => {});
  send(res, 200, { ok: true, orderId });
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && url === '/api/products') return send(res, 200, CATALOG);
  if (req.method === 'POST' && url === '/api/order')
    return handleOrder(req, res).catch(e => { console.error(e); send(res, 500, { error: 'Erreur serveur' }); });
  if (req.method === 'GET' && FILES[url]) {
    const [file, type] = FILES[url];
    const tries = [path.join(__dirname, 'public', file), path.join(__dirname, file)];
    return fs.readFile(tries[0], (err, buf) => err
      ? fs.readFile(tries[1], (err2, buf2) => err2
          ? (console.error('Fichier introuvable :', tries), send(res, 500, 'Erreur : fichier introuvable : ' + file +
              '\nFichiers vus a la racine : ' + ls(__dirname) +
              '\nFichiers vus dans public : ' + ls(path.join(__dirname, 'public')), 'text/plain; charset=utf-8'))
          : send(res, 200, buf2, type))
      : send(res, 200, buf, type));
  }
  send(res, 404, 'Introuvable', 'text/plain');
}).listen(PORT, () => console.log(`Serveur sur le port ${PORT}`));

// --- Bot : répond à /start avec un bouton qui ouvre la boutique ---
(async function poll(offset = 0) {
  try {
    const r = await tgCall('getUpdates', { offset, timeout: 30, allowed_updates: ['message'] });
    for (const u of r.result || []) {
      offset = u.update_id + 1;
      const m = u.message;
      if (m && m.chat.type === 'private' && /^\/start/.test(m.text || ''))
        await tgCall('sendMessage', {
          chat_id: m.chat.id,
          text: 'Bienvenue ! Ouvrez la boutique pour passer commande.',
          reply_markup: { inline_keyboard: [[{ text: '🛍️ Ouvrir la boutique', web_app: { url: WEBAPP_URL } }]] },
        });
    }
  } catch (e) { await new Promise(r => setTimeout(r, 3000)); }
  poll(offset);
})();
