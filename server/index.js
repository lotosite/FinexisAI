/**
 * Finexis account server (reference implementation).
 *
 * Dependency-free Node HTTP server that gives the app cross-device accounts:
 * create an account on one phone and sign in with the same email/password on
 * another. Passwords are hashed with scrypt, sessions are opaque bearer tokens.
 *
 * Run it:
 *     node server/index.js
 *     PORT=4000 DATA_FILE=./server/data.json node server/index.js
 *
 * Then point the app at it with EXPO_PUBLIC_FINEXIS_API_URL, e.g.
 *     EXPO_PUBLIC_FINEXIS_API_URL=http://192.168.1.20:4000
 *
 * Endpoints
 *     GET    /health
 *     POST   /auth/signup   { name, email, password } -> { user, token }
 *     POST   /auth/signin   { email, password }       -> { user, token }
 *     GET    /auth/me       Authorization: Bearer ... -> { user }
 *     PATCH  /auth/me       { onboarded }             -> { user }
 *     POST   /auth/signout  Authorization: Bearer ... -> { ok: true }
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 4000);
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

function loadStore() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      tokens: parsed.tokens && typeof parsed.tokens === 'object' ? parsed.tokens : {},
    };
  } catch {
    return { users: [], tokens: {} };
  }
}

const store = loadStore();

function saveStore() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    onboarded: Boolean(user.onboarded),
  };
}

function issueToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  store.tokens[token] = userId;
  saveStore();
  return token;
}

function userForToken(token) {
  const userId = store.tokens[token];
  if (!userId) return null;
  return store.users.find((user) => user.id === userId) || null;
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) reject(new Error('BODY_TOO_LARGE'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function bearer(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

async function handle(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, {});

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const route = `${req.method} ${url.pathname}`;

  if (route === 'GET /health') {
    return send(res, 200, { ok: true, users: store.users.length });
  }

  if (route === 'POST /auth/signup') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (name.length < 2) return send(res, 400, { error: 'NAME_REQUIRED' });
    if (!EMAIL_RE.test(email)) return send(res, 400, { error: 'EMAIL_INVALID' });
    if (password.length < 6) return send(res, 400, { error: 'PASSWORD_TOO_SHORT' });
    if (store.users.some((user) => user.email === email)) {
      return send(res, 409, { error: 'EMAIL_TAKEN' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: `user_${crypto.randomUUID()}`,
      name,
      email,
      salt,
      passwordHash: hashPassword(password, salt),
      onboarded: false,
      createdAt: new Date().toISOString(),
    };

    store.users.push(user);
    saveStore();
    return send(res, 201, { user: publicUser(user), token: issueToken(user.id) });
  }

  if (route === 'POST /auth/signin') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!EMAIL_RE.test(email)) return send(res, 400, { error: 'EMAIL_INVALID' });

    const user = store.users.find((candidate) => candidate.email === email);
    if (!user) return send(res, 404, { error: 'NO_ACCOUNT' });

    const expected = Buffer.from(user.passwordHash, 'hex');
    const actual = Buffer.from(hashPassword(password, user.salt), 'hex');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return send(res, 401, { error: 'WRONG_PASSWORD' });
    }

    return send(res, 200, { user: publicUser(user), token: issueToken(user.id) });
  }

  if (route === 'GET /auth/me') {
    const user = userForToken(bearer(req));
    if (!user) return send(res, 401, { error: 'UNAUTHORIZED' });
    return send(res, 200, { user: publicUser(user) });
  }

  if (route === 'PATCH /auth/me') {
    const user = userForToken(bearer(req));
    if (!user) return send(res, 401, { error: 'UNAUTHORIZED' });

    const body = await readBody(req);
    if (typeof body.onboarded === 'boolean') user.onboarded = body.onboarded;
    if (typeof body.name === 'string' && body.name.trim().length >= 2) {
      user.name = body.name.trim();
    }
    saveStore();
    return send(res, 200, { user: publicUser(user) });
  }

  if (route === 'POST /auth/signout') {
    const token = bearer(req);
    if (token && store.tokens[token]) {
      delete store.tokens[token];
      saveStore();
    }
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'NOT_FOUND' });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    const status = error.message === 'INVALID_JSON' ? 400 : 500;
    send(res, status, { error: error.message || 'SERVER_ERROR' });
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Finexis account server listening on http://0.0.0.0:${PORT}`);
  console.log(`Data file: ${DATA_FILE}`);
});
