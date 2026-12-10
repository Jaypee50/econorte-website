// Eco Norte local web server + secure AI assistant proxy.
// Requires Node.js 18+ for the built-in fetch API.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

const ROOT = __dirname;

function loadEnvFile() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/i);
    if (!match || process.env[match[1]] !== undefined) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}
loadEnvFile();

const PORT = Number(process.env.PORT || 5501);
// Render and other cloud hosts require 0.0.0.0. Local .env can override this with 127.0.0.1.
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR
  ? (path.isAbsolute(process.env.DATA_DIR) ? path.resolve(process.env.DATA_DIR) : path.resolve(ROOT, process.env.DATA_DIR))
  : path.join(ROOT, 'data');
const AUTH_DB_PATH = path.join(DATA_DIR, 'accounts.json');
const SESSION_COOKIE = 'econorte_session';
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const PASSWORD_MIN_LENGTH = 10;
const PASSWORD_MAX_BYTES = 256;
const authRateBuckets = new Map();
let authDb = { version: 1, users: [], sessions: [] };
let authDbWriteQueue = Promise.resolve();
const AI_MODEL = process.env.AI_MODEL || process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const AI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 12;
const rateBuckets = new Map();

const LOCAL_ECONORTE_CONTEXT = `Eco Norte is an environmental learning website about Camarines Norte, Philippines. Its records include: Basud - August 2026 tree-growing in Barangay Tuaca, 200 seedlings of Narra, White Lauan, and Banaba; Capalonga - a 41-hectare mangrove plantation established under the National Greening Program, including Bakauan babae; Daet - Bagasbas Beach was one of three cleanup sites where 2,206 kg was collected across all three sites combined in September 2025; Jose Panganiban - a 2023 assessment of Mambulao Bay reported elevated mercury and other potentially toxic elements, with untreated artisanal gold-mining tailings entering nearby rivers as the most likely major source; Labo - 208 pieces of undocumented Red and White Lauan lumber, approximately 7,023 board feet or 16.68 cubic meters; Mercedes - 264 waterbirds counted at Catandunganon during the 2025 Asian Waterbird Census; Paracale - a 2018 study of wastewater from a small-scale gold-mining ball mill reported arsenic, cadmium, mercury, lead, and total suspended solids above the limits used in that study; San Lorenzo Ruiz - potable water shortage and state of calamity in September 2026 during a wider water crisis; San Vicente - 1,312 families or 5,904 people affected by water shortage in 2026; Santa Elena - 2026 planned site development totaling 85 hectares, 45 hectares for other fruit species and 40 hectares for timber species; Talisay - mangrove planting in Barangay San Nicolas for World Wetlands Day; Vinzons - 200 mangroves planted in Barangay Cagbalogo in July 2022. Treat these as project-provided records, not as proof that every condition is current.`;

const SYSTEM_INSTRUCTIONS = `You are Eco Norte AI, an environmental learning assistant for students and the public. Answer open-ended questions across environmental science and practice: ecology, ecosystems, biodiversity, wildlife, forests, mangroves, oceans, rivers, water quality, soil, pollution, waste, climate science and climate change, renewable energy, conservation, environmental monitoring, sustainability, environmental policy concepts, disaster risk reduction, and the responsible use of artificial intelligence for environmental learning. The only emerging technology implemented as a feature on this website is its text-based Eco Norte AI assistant. Do not claim that Eco Norte operates smart sensors, GIS or satellite analysis, drones, or automated environmental image detection; those features are not implemented in this website.

Give useful, direct answers rather than limiting yourself to a prepared FAQ. Explain unfamiliar terms in plain language. For broad questions, organize the answer with short headings or concise steps. For technical questions, explain assumptions and distinguish established evidence from estimates or uncertainty. Never invent statistics, scientific studies, citations, local ordinances, or government announcements. Do not present AI output as an official environmental assessment. Do not claim that you have checked live websites or current events. For safety-critical situations (unsafe drinking water, chemical exposure, wildlife handling, disasters), recommend relevant local authorities or qualified professionals and avoid unsafe do-it-yourself instructions.

For questions about Eco Norte's Camarines Norte records, use this project context and clearly state when something is only a documented historical/project record rather than a current condition: ${LOCAL_ECONORTE_CONTEXT}

If asked for the latest law, regulation, local alert, current measurement, or breaking environmental event, say that you cannot confirm the latest status without live verification and direct the user to the relevant official authority. Stay focused on the environment, but answer a closely related question when helpful. Be respectful, educational, and concise.`;

function hasAiApiKey() {
  const key = process.env.AI_API_KEY || process.env.GEMINI_API_KEY;
  return Boolean(key && !['replace_with_your_ai_api_key', 'replace_with_your_gemini_key'].includes(key));
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(data));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length,
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    ...extraHeaders
  });
  res.end(body);
}

function checkRateLimit(req) {
  // Render sits behind Cloudflare; use its client-IP header so visitors get separate buckets.
  const edgeClientIp = req.headers['cf-connecting-ip'];
  const key = (typeof edgeClientIp === 'string' && edgeClientIp.trim())
    ? edgeClientIp.trim()
    : (req.socket.remoteAddress || 'unknown');
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.start >= WINDOW_MS) {
    rateBuckets.set(key, { start: now, count: 1 });
    return true;
  }
  if (bucket.count >= MAX_REQUESTS_PER_WINDOW) return false;
  bucket.count += 1;
  return true;
}

function readJson(req, maxBytes = 30_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        const error = new Error('Request body is too large.');
        error.statusCode = 413;
        reject(error);
        return;
      }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch {
        const error = new Error('Invalid request data. Please try again.');
        error.statusCode = 400;
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function normalizeProgress(input = {}) {
  const uniqueStrings = (value, maxItems, maxLength = 100) => {
    if (!Array.isArray(value)) return [];
    return [...new Set(value
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim().slice(0, maxLength))
      .filter(Boolean))].slice(0, maxItems);
  };
  const quizHistory = Array.isArray(input.quizHistory) ? input.quizHistory.slice(-30).map((item) => {
    const score = Number(item?.score);
    const total = Number(item?.total);
    const date = new Date(item?.dateTaken);
    if (!Number.isInteger(score) || !Number.isInteger(total) || total < 1 || total > 30 || score < 0 || score > total || Number.isNaN(date.getTime())) return null;
    return { score, total, dateTaken: date.toISOString() };
  }).filter(Boolean) : [];
  return {
    completedRecords: uniqueStrings(input.completedRecords, 12),
    completedResources: uniqueStrings(input.completedResources, 4),
    quizCompleted: Boolean(input.quizCompleted),
    quizHistory
  };
}

async function initializeAuthDatabase() {
  await fs.promises.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.promises.readFile(AUTH_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.users) || !Array.isArray(parsed.sessions)) {
      throw new Error('The account database has an unsupported structure.');
    }
    authDb = parsed;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    authDb = { version: 1, users: [], sessions: [] };
    await persistAuthDatabase();
  }
  const now = Date.now();
  const originalCount = authDb.sessions.length;
  authDb.sessions = authDb.sessions.filter((session) => Number(session.expiresAt) > now);
  if (authDb.sessions.length !== originalCount) await persistAuthDatabase();
}

function persistAuthDatabase() {
  const snapshot = JSON.stringify(authDb, null, 2);
  authDbWriteQueue = authDbWriteQueue.catch(() => {}).then(async () => {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    const tempPath = `${AUTH_DB_PATH}.${process.pid}.tmp`;
    await fs.promises.writeFile(tempPath, snapshot, { encoding: 'utf8', mode: 0o600 });
    await fs.promises.rename(tempPath, AUTH_DB_PATH);
  });
  return authDbWriteQueue;
}

function getClientAddress(req) {
  const forwarded = req.headers['cf-connecting-ip'];
  return (typeof forwarded === 'string' && forwarded.trim()) ? forwarded.trim() : (req.socket.remoteAddress || 'unknown');
}

function checkAuthRateLimit(req, identifier = '') {
  const now = Date.now();
  const ipKey = `ip:${getClientAddress(req)}`;
  const ipBucket = authRateBuckets.get(ipKey);
  if (!ipBucket || now - ipBucket.start >= 15 * 60_000) authRateBuckets.set(ipKey, { start: now, count: 1 });
  else if (ipBucket.count >= 30) return false;
  else ipBucket.count += 1;

  if (identifier) {
    const userKey = `user:${String(identifier).toLowerCase()}`;
    const userBucket = authRateBuckets.get(userKey);
    if (!userBucket || now - userBucket.start >= 15 * 60_000) authRateBuckets.set(userKey, { start: now, count: 1 });
    else if (userBucket.count >= 8) return false;
    else userBucket.count += 1;
  }
  return true;
}

function hasValidOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const protocol = forwardedProto || (req.socket.encrypted ? 'https' : 'http');
  const host = forwardedHost || req.headers.host;
  if (!host) return false;
  try { return new URL(origin).origin === `${protocol}://${host}`; }
  catch { return false; }
}

function parseCookies(req) {
  const result = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) result[name] = value;
  }
  return result;
}

function cookieOptions(req, maxAgeSeconds) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const secure = req.socket.encrypted || forwardedProto === 'https';
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}

function setSessionCookie(req, res, token) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const secure = req.socket.encrypted || forwardedProto === 'https';
  const cookie = `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_LIFETIME_MS / 1000)}${secure ? '; Secure' : ''}`;
  res.setHeader('Set-Cookie', cookie);
}

function clearSessionCookie(req, res) {
  res.setHeader('Set-Cookie', cookieOptions(req, 0));
}

function publicUser(user) {
  return { id: user.id, username: user.username, displayName: user.displayName, createdAt: user.createdAt };
}

function createSession(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  authDb.sessions = authDb.sessions.filter((session) => Number(session.expiresAt) > now);
  authDb.sessions.push({
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    userId: user.id,
    createdAt: new Date(now).toISOString(),
    expiresAt: now + SESSION_LIFETIME_MS
  });
  return token;
}

function getAuthenticatedUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const session = authDb.sessions.find((item) => item.tokenHash === tokenHash && Number(item.expiresAt) > Date.now());
  if (!session) return null;
  return authDb.users.find((user) => user.id === session.userId) || null;
}

function validateUsername(value) {
  if (typeof value !== 'string') return '';
  const username = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_.-]{2,23}$/.test(username) ? username : '';
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = await scrypt(password, salt, 64, { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return { salt, passwordHash: Buffer.from(derived).toString('hex') };
}

async function passwordMatches(password, user) {
  const salt = user?.salt || 'econorte-invalid-user-salt';
  const expected = user?.passwordHash ? Buffer.from(user.passwordHash, 'hex') : Buffer.alloc(64, 0x5a);
  const derived = Buffer.from(await scrypt(password, salt, 64, { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }));
  return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}

function authRequestDenied(req, res) {
  if (hasValidOrigin(req)) return false;
  sendJson(res, 403, { error: 'This request could not be verified. Refresh the page and try again.' });
  return true;
}

async function handleRegister(req, res) {
  if (authRequestDenied(req, res)) return;
  let body;
  try { body = await readJson(req, 12_000); }
  catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }

  const username = validateUsername(body.username);
  const displayName = (typeof body.displayName === 'string' ? body.displayName : '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!checkAuthRateLimit(req, username || String(body.username || 'invalid'))) {
    return sendJson(res, 429, { error: 'Too many account attempts. Please wait a little while and try again.' });
  }
  if (!username) return sendJson(res, 400, { error: 'Choose a username with 3–24 characters using letters, numbers, dots, dashes, or underscores.' });
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES || password.length < PASSWORD_MIN_LENGTH) {
    return sendJson(res, 400, { error: 'Your password must be at least 10 characters long.' });
  }
  if (!displayName) return sendJson(res, 400, { error: 'Please enter the name you want shown on your profile.' });
  if (authDb.users.some((user) => user.username === username)) return sendJson(res, 409, { error: 'That username is already taken. Please choose another.' });

  try {
    const credentials = await hashPassword(password);
    if (authDb.users.some((user) => user.username === username)) return sendJson(res, 409, { error: 'That username is already taken. Please choose another.' });
    const user = {
      id: crypto.randomUUID(), username, displayName,
      salt: credentials.salt,
      passwordHash: credentials.passwordHash,
      createdAt: new Date().toISOString(),
      progress: normalizeProgress()
    };
    authDb.users.push(user);
    const token = createSession(user);
    try {
      await persistAuthDatabase();
    } catch (error) {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      authDb.users = authDb.users.filter((item) => item.id !== user.id);
      authDb.sessions = authDb.sessions.filter((item) => item.tokenHash !== tokenHash);
      throw error;
    }
    setSessionCookie(req, res, token);
    return sendJson(res, 201, { user: publicUser(user), progress: user.progress });
  } catch (error) {
    console.error('Eco Norte could not create an account.');
    return sendJson(res, 500, { error: 'We could not create your account right now. Please try again.' });
  }
}

async function handleLogin(req, res) {
  if (authRequestDenied(req, res)) return;
  let body;
  try { body = await readJson(req, 12_000); }
  catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
  const username = validateUsername(body.username);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!checkAuthRateLimit(req, username || String(body.username || 'invalid'))) {
    return sendJson(res, 429, { error: 'Too many sign-in attempts. Please wait a little while and try again.' });
  }
  if (!username || !password || Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    return sendJson(res, 401, { error: 'Incorrect username or password.' });
  }
  const user = authDb.users.find((item) => item.username === username) || null;
  try {
    const matches = await passwordMatches(password, user);
    if (!user || !matches) return sendJson(res, 401, { error: 'Incorrect username or password.' });
    const token = createSession(user);
    try {
      await persistAuthDatabase();
    } catch (error) {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      authDb.sessions = authDb.sessions.filter((item) => item.tokenHash !== tokenHash);
      throw error;
    }
    setSessionCookie(req, res, token);
    return sendJson(res, 200, { user: publicUser(user), progress: normalizeProgress(user.progress) });
  } catch (error) {
    console.error('Eco Norte sign-in could not be completed.');
    return sendJson(res, 500, { error: 'We could not sign you in right now. Please try again.' });
  }
}

async function handleLogout(req, res) {
  if (authRequestDenied(req, res)) return;
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    authDb.sessions = authDb.sessions.filter((session) => session.tokenHash !== tokenHash);
    try { await persistAuthDatabase(); }
    catch { return sendJson(res, 500, { error: 'We could not sign you out right now. Please try again.' }); }
  }
  clearSessionCookie(req, res);
  return sendJson(res, 200, { ok: true });
}

async function handleSaveProgress(req, res) {
  if (authRequestDenied(req, res)) return;
  const user = getAuthenticatedUser(req);
  if (!user) return sendJson(res, 401, { error: 'Please sign in to save your learning progress.' });
  let body;
  try { body = await readJson(req, 20_000); }
  catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }); }
  user.progress = normalizeProgress(body.progress || {});
  try {
    await persistAuthDatabase();
    return sendJson(res, 200, { ok: true, progress: user.progress });
  } catch {
    return sendJson(res, 500, { error: 'Your progress could not be saved right now. Please try again.' });
  }
}

function extractAiText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts || [];
  return parts.map((part) => typeof part.text === 'string' ? part.text : '').filter(Boolean).join('\n').trim();
}

function mapAiError(status) {
  // Keep technical service, model, credential, and quota details out of user-facing messages.
  if (status === 429) return 'Sorry, I can’t respond right now. Please try again later.';
  if (status >= 500) return 'Sorry, I can’t respond right now. Please try again later.';
  return 'Sorry, I can’t respond right now. Please try again later.';
}

async function handleChat(req, res) {
  const apiKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY;
  if (!hasAiApiKey()) {
    return sendJson(res, 503, { error: 'Sorry, I can’t respond right now. Please try again later.' });
  }
  if (!checkRateLimit(req)) return sendJson(res, 429, { error: 'Too many questions in a short time. Please wait a minute and try again.' });

  let body;
  try { body = await readJson(req); }
  catch (error) { return sendJson(res, 400, { error: error.message }); }

  const messages = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
  const safeMessages = messages
    .filter((message) => message && ['user', 'assistant'].includes(message.role) && typeof message.content === 'string')
    .map((message) => ({ role: message.role, content: message.content.trim().slice(0, 1600) }))
    .filter((message) => message.content.length > 0);

  if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== 'user') {
    return sendJson(res, 400, { error: 'Please enter an environmental question first.' });
  }

  const contents = safeMessages.map((message) => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: message.content }]
  }));

  try {
    const endpoint = `${AI_API_BASE}/${encodeURIComponent(AI_MODEL)}:generateContent`;
    const apiResponse = await fetch(endpoint, {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTIONS }] },
        contents,
        generationConfig: { maxOutputTokens: 1000, temperature: 0.7 }
      }),
      signal: AbortSignal.timeout(45_000)
    });
    const result = await apiResponse.json().catch(() => ({}));
    if (!apiResponse.ok) {
      console.error('Eco Norte AI assistant request failed.');
      return sendJson(res, 502, { error: mapAiError(apiResponse.status) });
    }
    const answer = extractAiText(result);
    if (!answer) {
      console.warn('AI service returned no answer for the submitted question.');
      return sendJson(res, 502, { error: 'Sorry, I can’t respond right now. Please try again later.' });
    }
    return sendJson(res, 200, { answer });
  } catch (error) {
    console.error('Eco Norte AI assistant could not connect.');
    return sendJson(res, 502, { error: 'Sorry, I can’t respond right now. Please try again later.' });
  }
}

function serveStatic(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return sendJson(res, 400, { error: 'Invalid URL.' }); }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const filePath = path.resolve(ROOT, relative);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, 'index.html')) return sendJson(res, 403, { error: 'Forbidden.' });
  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) return sendJson(res, 404, { error: 'File not found.' });
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': /\.(?:html|css|js)$/.test(ext) ? 'no-cache' : 'public, max-age=86400'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, configured: hasAiApiKey() });
  }
  if (req.method === 'GET' && url.pathname === '/api/auth/me') {
    const user = getAuthenticatedUser(req);
    return sendJson(res, 200, user
      ? { authenticated: true, user: publicUser(user), progress: normalizeProgress(user.progress) }
      : { authenticated: false });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/register') return handleRegister(req, res);
  if (req.method === 'POST' && url.pathname === '/api/auth/login') return handleLogin(req, res);
  if (req.method === 'POST' && url.pathname === '/api/auth/logout') return handleLogout(req, res);
  if (req.method === 'POST' && url.pathname === '/api/progress') return handleSaveProgress(req, res);
  if (req.method === 'POST' && url.pathname === '/api/chat') return handleChat(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed.' });
  if (url.pathname.startsWith('/.env') || url.pathname === '/server.js' || url.pathname === '/package.json'
      || url.pathname === '/.gitignore' || /^\/(?:data|\.git|node_modules)(?:\/|$)/i.test(url.pathname)) {
    return sendJson(res, 404, { error: 'Not found.' });
  }
  serveStatic(req, res, url.pathname);
});

initializeAuthDatabase().then(() => {
  server.listen(PORT, HOST, () => {
    console.log(`Eco Norte is running at http://${HOST}:${PORT}`);
    console.log('Eco Norte account service is ready.');
    console.log(hasAiApiKey()
      ? 'Eco Norte AI assistant is configured.'
      : 'Eco Norte AI assistant setup is incomplete.');
  });
}).catch(() => {
  console.error('Eco Norte could not open its account database. Check the DATA_DIR folder and permissions.');
  process.exitCode = 1;
});
