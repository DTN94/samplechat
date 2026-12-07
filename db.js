const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new DatabaseSync(path.join(DATA_DIR, 'chat.db'));

// Initialize schema
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS agents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'agent',
    permissions TEXT NOT NULL DEFAULT '{}',
    avatar_url TEXT NOT NULL DEFAULT '',
    last_seen_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visitor_id TEXT UNIQUE NOT NULL,
    visitor_name TEXT NOT NULL DEFAULT 'Khách truy cập',
    visitor_email TEXT NOT NULL DEFAULT '',
    page_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    unread_count INTEGER NOT NULL DEFAULT 0,
    last_message TEXT NOT NULL DEFAULT '',
    last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    sender_type TEXT NOT NULL CHECK(sender_type IN ('visitor', 'agent', 'bot')),
    sender_name TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS internal_rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK(type IN ('direct', 'group')),
    name TEXT NOT NULL DEFAULT '',
    direct_key TEXT UNIQUE,
    created_by INTEGER,
    last_message TEXT NOT NULL DEFAULT '',
    last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS internal_room_members (
    room_id INTEGER NOT NULL,
    agent_id INTEGER NOT NULL,
    last_read_message_id INTEGER NOT NULL DEFAULT 0,
    joined_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (room_id, agent_id),
    FOREIGN KEY (room_id) REFERENCES internal_rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS internal_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    sender_name TEXT NOT NULL,
    content TEXT NOT NULL,
    msg_type TEXT NOT NULL DEFAULT 'text',
    file_url TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL DEFAULT '',
    file_size INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (room_id) REFERENCES internal_rooms(id) ON DELETE CASCADE
  );
`);

// Safe migration for existing internal_messages table
const internalMsgCols = db.prepare('PRAGMA table_info(internal_messages)').all().map(c => c.name);
if (!internalMsgCols.includes('msg_type')) {
  db.exec(`ALTER TABLE internal_messages ADD COLUMN msg_type TEXT NOT NULL DEFAULT 'text'`);
}
if (!internalMsgCols.includes('file_url')) {
  db.exec(`ALTER TABLE internal_messages ADD COLUMN file_url TEXT NOT NULL DEFAULT ''`);
}
if (!internalMsgCols.includes('file_name')) {
  db.exec(`ALTER TABLE internal_messages ADD COLUMN file_name TEXT NOT NULL DEFAULT ''`);
}
if (!internalMsgCols.includes('file_size')) {
  db.exec(`ALTER TABLE internal_messages ADD COLUMN file_size INTEGER NOT NULL DEFAULT 0`);
}
if (!internalMsgCols.includes('is_recalled')) {
  db.exec(`ALTER TABLE internal_messages ADD COLUMN is_recalled INTEGER NOT NULL DEFAULT 0`);
}

// Safe migration for agents.permissions & avatar_url
const agentCols = db.prepare('PRAGMA table_info(agents)').all().map(c => c.name);
if (!agentCols.includes('permissions')) {
  db.exec(`ALTER TABLE agents ADD COLUMN permissions TEXT NOT NULL DEFAULT '{}'`);
}
if (!agentCols.includes('avatar_url')) {
  db.exec(`ALTER TABLE agents ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''`);
}
if (!agentCols.includes('phone')) {
  db.exec(`ALTER TABLE agents ADD COLUMN phone TEXT NOT NULL DEFAULT ''`);
}
if (!agentCols.includes('last_seen_at')) {
  db.exec(`ALTER TABLE agents ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT ''`);
}

// Safe migration for internal_rooms.avatar_url
const roomCols = db.prepare('PRAGMA table_info(internal_rooms)').all().map(c => c.name);
if (!roomCols.includes('avatar_url')) {
  db.exec(`ALTER TABLE internal_rooms ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''`);
}

const DEFAULT_ADMIN_PERMS = {
  manage_inbox: true,
  delete_conversation: true,
  delete_message: true,
  manage_team: true,
  manage_widget: true,
  manage_accounts: true
};

const DEFAULT_AGENT_PERMS = {
  manage_inbox: true,
  delete_conversation: false,
  delete_message: false,
  manage_team: true,
  manage_widget: false,
  manage_accounts: false
};

function parseAgentPermissions(role, rawPermissions) {
  if (role === 'admin') {
    return { ...DEFAULT_ADMIN_PERMS };
  }
  let parsed = {};
  if (typeof rawPermissions === 'string') {
    try { parsed = JSON.parse(rawPermissions); } catch { parsed = {}; }
  } else if (rawPermissions && typeof rawPermissions === 'object') {
    parsed = rawPermissions;
  }
  const result = { ...DEFAULT_AGENT_PERMS };
  for (const key of Object.keys(DEFAULT_AGENT_PERMS)) {
    if (typeof parsed[key] === 'boolean') {
      result[key] = parsed[key];
    }
  }
  return result;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

// Seed default admin if none exists
const agentCount = db.prepare('SELECT COUNT(*) AS cnt FROM agents').get().cnt;
if (agentCount === 0) {
  db.prepare(
    'INSERT INTO agents (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)'
  ).run('admin', hashPassword('admin123'), 'Admin Support', 'admin');
}

// Seed default widget settings
const defaultSettings = {
  widget_title: 'Apollo Support',
  welcome_message: '👋 Xin chào! Tôi là trợ lý hỗ trợ trực tuyến. Bạn cần giúp gì hôm nay?',
  primary_color: '#03a84e',
  quick_replies: JSON.stringify([
    'Sản phẩm này giá bao nhiêu?',
    'Tôi cần hỗ trợ kỹ thuật',
    'Thời gian làm việc của shop?',
    'Tôi muốn gặp nhân viên tư vấn'
  ])
};

const insertSetting = db.prepare(
  'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
);
for (const [k, v] of Object.entries(defaultSettings)) {
  insertSetting.run(k, v);
}

// Token signing (HMAC-SHA256)
const TOKEN_SECRET = process.env.CHAT_SECRET || crypto.createHash('sha256').update(__dirname + '-samplechat-secret').digest('hex');

function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const result = {};
  for (const row of rows) {
    if (row.key === 'quick_replies') {
      try {
        result[row.key] = JSON.parse(row.value);
      } catch {
        result[row.key] = [];
      }
    } else {
      result[row.key] = row.value;
    }
  }
  return result;
}

module.exports = {
  db,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  getSettings,
  DEFAULT_ADMIN_PERMS,
  DEFAULT_AGENT_PERMS,
  parseAgentPermissions
};
