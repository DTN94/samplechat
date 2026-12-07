const fs = require('node:fs');
const crypto = require('node:crypto');
const http = require('node:http');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const {
  db,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  getSettings,
  parseAgentPermissions
} = require('./db');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']
  }
});

const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function formatAgentRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    phone: row.phone || '',
    role: row.role,
    avatar_url: row.avatar_url || '',
    last_seen_at: row.last_seen_at || '',
    permissions: parseAgentPermissions(row.role, row.permissions),
    created_at: row.created_at
  };
}

function hasPermission(agent, permKey) {
  if (!agent) return false;
  if (agent.role === 'admin') return true;
  return Boolean(agent.permissions && agent.permissions[permKey]);
}

function requirePermission(permKey) {
  return (req, res, next) => {
    if (!hasPermission(req.agent, permKey)) {
      return res.status(403).json({ error: 'Tài khoản của bạn không có quyền thực hiện thao tác này.' });
    }
    next();
  };
}

// Auth middleware for REST APIs
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const agent = db.prepare('SELECT id, username, display_name, phone, role, permissions, avatar_url, last_seen_at, created_at FROM agents WHERE id = ?').get(payload.id);
  if (!agent) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  req.agent = formatAgentRow(agent);
  next();
}

// Track online visitors: Map<conversationId, Set<socketId>>
const onlineVisitors = new Map();
// Track online agents/admins: Map<agentId, Set<socketId>>
const onlineAgents = new Map();

function isVisitorOnline(conversationId) {
  const set = onlineVisitors.get(Number(conversationId));
  return Boolean(set && set.size > 0);
}

function isAgentOnline(agentId) {
  const set = onlineAgents.get(Number(agentId));
  return Boolean(set && set.size > 0);
}

function getOnlineAgentIds() {
  return Array.from(onlineAgents.keys());
}

function getLastSeenMap() {
  const rows = db.prepare('SELECT id, last_seen_at FROM agents').all();
  const map = {};
  for (const r of rows) {
    if (r.last_seen_at) map[r.id] = r.last_seen_at;
  }
  return map;
}

function getRoomMemberIds(roomId) {
  return db.prepare('SELECT agent_id FROM internal_room_members WHERE room_id = ?')
    .all(Number(roomId))
    .map(r => r.agent_id);
}

function formatInternalRoom(room, forAgentId) {
  if (!room) return null;
  const members = db.prepare(`
    SELECT a.id, a.username, a.display_name, a.role, a.avatar_url, a.last_seen_at, m.last_read_message_id
    FROM internal_room_members m
    JOIN agents a ON a.id = m.agent_id
    WHERE m.room_id = ?
    ORDER BY a.id ASC
  `).all(room.id).map(m => ({
    id: m.id,
    username: m.username,
    display_name: m.display_name,
    role: m.role,
    avatar_url: m.avatar_url || '',
    last_seen_at: m.last_seen_at || '',
    online: isAgentOnline(m.id)
  }));

  let unreadCount = 0;
  if (forAgentId) {
    const memberRow = db.prepare(
      'SELECT last_read_message_id FROM internal_room_members WHERE room_id = ? AND agent_id = ?'
    ).get(room.id, forAgentId);
    const lastReadId = memberRow ? memberRow.last_read_message_id : 0;
    unreadCount = db.prepare(
      'SELECT COUNT(*) AS cnt FROM internal_messages WHERE room_id = ? AND id > ? AND sender_id != ?'
    ).get(room.id, lastReadId, forAgentId).cnt;
  }

  return {
    ...room,
    members,
    unread_count: unreadCount
  };
}

function emitRoomToMembers(roomId, eventName = 'internal:room_updated') {
  const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(Number(roomId));
  if (!room) return;
  const memberIds = getRoomMemberIds(roomId);
  for (const memberId of memberIds) {
    agentNs.to(`agent:${memberId}`).emit(eventName, formatInternalRoom(room, memberId));
  }
}

function formatConversation(row) {
  if (!row) return null;
  return {
    ...row,
    online: isVisitorOnline(row.id)
  };
}

// ---------------- REST API ----------------

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập tài khoản và mật khẩu.' });
  }
  const agent = db.prepare('SELECT * FROM agents WHERE username = ?').get(username.trim());
  if (!agent || !verifyPassword(password, agent.password_hash)) {
    return res.status(401).json({ error: 'Sai tài khoản hoặc mật khẩu.' });
  }
  const token = signToken({ id: agent.id, username: agent.username, role: agent.role });
  res.json({
    token,
    agent: formatAgentRow(agent)
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ agent: req.agent });
});

app.patch('/api/auth/me', requireAuth, (req, res) => {
  const { display_name, phone, avatar_url } = req.body || {};
  const cleanName = typeof display_name === 'string' ? display_name.trim() : '';
  if (!cleanName) {
    return res.status(400).json({ error: 'Vui lòng nhập tên hiển thị.' });
  }
  if (typeof avatar_url === 'string' && typeof phone === 'string') {
    db.prepare('UPDATE agents SET display_name = ?, phone = ?, avatar_url = ? WHERE id = ?').run(cleanName, phone.trim(), avatar_url.trim(), req.agent.id);
  } else if (typeof avatar_url === 'string') {
    db.prepare('UPDATE agents SET display_name = ?, avatar_url = ? WHERE id = ?').run(cleanName, avatar_url.trim(), req.agent.id);
  } else if (typeof phone === 'string') {
    db.prepare('UPDATE agents SET display_name = ?, phone = ? WHERE id = ?').run(cleanName, phone.trim(), req.agent.id);
  } else {
    db.prepare('UPDATE agents SET display_name = ? WHERE id = ?').run(cleanName, req.agent.id);
  }
  const updated = db.prepare('SELECT id, username, display_name, phone, role, permissions, avatar_url, last_seen_at, created_at FROM agents WHERE id = ?').get(req.agent.id);
  const formatted = formatAgentRow(updated);
  agentNs.emit('agent:accounts_changed');
  agentNs.to(`agent:${req.agent.id}`).emit('agent:self_updated', formatted);
  res.json({ agent: formatted });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
  }
  const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get(req.agent.id);
  if (!verifyPassword(currentPassword, agent.password_hash)) {
    return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
  }
  db.prepare('UPDATE agents SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.agent.id);
  res.json({ ok: true });
});

app.get('/api/widget/config', (req, res) => {
  res.json(getSettings());
});

app.put('/api/settings', requireAuth, requirePermission('manage_widget'), (req, res) => {
  const { widget_title, welcome_message, primary_color, quick_replies } = req.body || {};
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');

  if (typeof widget_title === 'string' && widget_title.trim()) {
    upsert.run('widget_title', widget_title.trim());
  }
  if (typeof welcome_message === 'string' && welcome_message.trim()) {
    upsert.run('welcome_message', welcome_message.trim());
  }
  if (typeof primary_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(primary_color.trim())) {
    upsert.run('primary_color', primary_color.trim());
  }
  if (Array.isArray(quick_replies)) {
    const cleaned = quick_replies.map(s => String(s).trim()).filter(Boolean).slice(0, 6);
    upsert.run('quick_replies', JSON.stringify(cleaned));
  }

  const updated = getSettings();
  io.of('/visitor').emit('widget:config_updated', updated);
  res.json(updated);
});

app.get('/api/conversations', requireAuth, requirePermission('manage_inbox'), (req, res) => {
  const { status, q } = req.query;
  let sql = 'SELECT * FROM conversations WHERE 1=1';
  const params = [];

  if (status === 'open' || status === 'closed') {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (q && String(q).trim()) {
    const term = `%${String(q).trim()}%`;
    sql += ' AND (visitor_name LIKE ? OR visitor_email LIKE ? OR last_message LIKE ? OR page_url LIKE ?)';
    params.push(term, term, term, term);
  }
  sql += ' ORDER BY datetime(last_message_at) DESC, id DESC';

  const rows = db.prepare(sql).all(...params);
  res.json(rows.map(formatConversation));
});

app.get('/api/conversations/:id/messages', requireAuth, requirePermission('manage_inbox'), (req, res) => {
  const id = Number(req.params.id);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv) return res.status(404).json({ error: 'Not found' });

  const messages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC').all(id);
  res.json({ conversation: formatConversation(conv), messages });
});

app.patch('/api/conversations/:id', requireAuth, requirePermission('manage_inbox'), (req, res) => {
  const id = Number(req.params.id);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv) return res.status(404).json({ error: 'Not found' });

  const { status, markRead, visitor_name, visitor_email } = req.body || {};
  if (status === 'open' || status === 'closed') {
    db.prepare('UPDATE conversations SET status = ? WHERE id = ?').run(status, id);
  }
  if (markRead) {
    db.prepare('UPDATE conversations SET unread_count = 0 WHERE id = ?').run(id);
  }
  if (typeof visitor_name === 'string' && visitor_name.trim()) {
    db.prepare('UPDATE conversations SET visitor_name = ? WHERE id = ?').run(visitor_name.trim(), id);
  }
  if (typeof visitor_email === 'string') {
    db.prepare('UPDATE conversations SET visitor_email = ? WHERE id = ?').run(visitor_email.trim(), id);
  }

  const updated = formatConversation(db.prepare('SELECT * FROM conversations WHERE id = ?').get(id));
  io.of('/agent').emit('agent:conversation_updated', updated);
  res.json(updated);
});

app.delete('/api/conversations/:id', requireAuth, requirePermission('delete_conversation'), (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
  io.of('/agent').emit('agent:conversation_deleted', { id });
  res.json({ ok: true });
});

// ---------------- AGENT / ADMIN MANAGEMENT API ----------------

app.get('/api/agents', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT id, username, display_name, phone, role, permissions, avatar_url, last_seen_at, created_at FROM agents ORDER BY id ASC').all();
  res.json(rows.map(a => ({ ...formatAgentRow(a), online: isAgentOnline(a.id) })));
});

app.post('/api/agents', requireAuth, requirePermission('manage_accounts'), (req, res) => {
  const { username, password, display_name, phone, role, permissions } = req.body || {};
  const cleanUser = typeof username === 'string' ? username.trim() : '';
  const cleanName = typeof display_name === 'string' ? display_name.trim() : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const cleanRole = role === 'agent' ? 'agent' : 'admin';

  if (!cleanUser || cleanUser.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
    return res.status(400).json({ error: 'Tên đăng nhập tối thiểu 3 ký tự (chữ, số, _, ., -).' });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
  }

  const existing = db.prepare('SELECT id FROM agents WHERE username = ?').get(cleanUser);
  if (existing) {
    return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại.' });
  }

  const cleanPerms = parseAgentPermissions(cleanRole, permissions);
  const info = db.prepare(
    'INSERT INTO agents (username, password_hash, display_name, phone, role, permissions) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(cleanUser, hashPassword(String(password)), cleanName || cleanUser, cleanPhone, cleanRole, JSON.stringify(cleanPerms));

  const created = db.prepare('SELECT id, username, display_name, phone, role, permissions, avatar_url, last_seen_at, created_at FROM agents WHERE id = ?').get(info.lastInsertRowid);
  const formatted = { ...formatAgentRow(created), online: false };
  agentNs.emit('agent:accounts_changed');
  res.status(201).json(formatted);
});

app.patch('/api/agents/:id', requireAuth, requirePermission('manage_accounts'), (req, res) => {
  const id = Number(req.params.id);
  const target = db.prepare('SELECT * FROM agents WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });

  const { username, display_name, phone, role, password, permissions, avatar_url } = req.body || {};
  if (typeof username === 'string' && username.trim() && username.trim() !== target.username) {
    const cleanUser = username.trim();
    if (cleanUser.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      return res.status(400).json({ error: 'Tên đăng nhập tối thiểu 3 ký tự (chữ, số, _, ., -).' });
    }
    const dup = db.prepare('SELECT id FROM agents WHERE username = ? AND id != ?').get(cleanUser, id);
    if (dup) {
      return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại.' });
    }
    db.prepare('UPDATE agents SET username = ? WHERE id = ?').run(cleanUser, id);
  }
  if (typeof display_name === 'string' && display_name.trim()) {
    db.prepare('UPDATE agents SET display_name = ? WHERE id = ?').run(display_name.trim(), id);
  }
  let nextRole = target.role;
  if (role === 'admin' || role === 'agent') {
    if (id === req.agent.id && role !== 'admin') {
      return res.status(400).json({ error: 'Không thể tự hạ quyền của chính mình.' });
    }
    nextRole = role;
    db.prepare('UPDATE agents SET role = ? WHERE id = ?').run(role, id);
  }
  if (permissions && typeof permissions === 'object') {
    const cleanPerms = parseAgentPermissions(nextRole, permissions);
    db.prepare('UPDATE agents SET permissions = ? WHERE id = ?').run(JSON.stringify(cleanPerms), id);
  }
  if (typeof password === 'string' && password.length > 0) {
    if (password.length < 6) {
      return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
    }
    db.prepare('UPDATE agents SET password_hash = ? WHERE id = ?').run(hashPassword(password), id);
  }

  if (typeof phone === 'string') {
    db.prepare('UPDATE agents SET phone = ? WHERE id = ?').run(phone.trim(), id);
  }
  if (typeof avatar_url === 'string') {
    db.prepare('UPDATE agents SET avatar_url = ? WHERE id = ?').run(avatar_url.trim(), id);
  }
  const updated = db.prepare('SELECT id, username, display_name, phone, role, permissions, avatar_url, last_seen_at, created_at FROM agents WHERE id = ?').get(id);
  const formatted = { ...formatAgentRow(updated), online: isAgentOnline(updated.id) };
  agentNs.emit('agent:accounts_changed');
  agentNs.to(`agent:${id}`).emit('agent:self_updated', formatted);
  res.json(formatted);
});

app.delete('/api/agents/:id', requireAuth, requirePermission('manage_accounts'), (req, res) => {
  const id = Number(req.params.id);
  if (id === req.agent.id) {
    return res.status(400).json({ error: 'Không thể tự xoá tài khoản đang đăng nhập.' });
  }
  db.prepare('DELETE FROM agents WHERE id = ?').run(id);
  agentNs.emit('agent:accounts_changed');
  res.json({ ok: true });
});

// ---------------- INTERNAL ADMIN CHAT API ----------------

app.get('/api/internal/rooms', requireAuth, (req, res) => {
  const rooms = db.prepare(`
    SELECT r.*
    FROM internal_rooms r
    JOIN internal_room_members m ON m.room_id = r.id
    WHERE m.agent_id = ?
    ORDER BY datetime(r.last_message_at) DESC, r.id DESC
  `).all(req.agent.id);

  res.json(rooms.map(r => formatInternalRoom(r, req.agent.id)));
});

app.post('/api/internal/rooms/direct', requireAuth, (req, res) => {
  const targetId = Number((req.body || {}).targetAgentId);
  if (!targetId || targetId === req.agent.id) {
    return res.status(400).json({ error: 'Tài khoản nhận không hợp lệ.' });
  }
  const target = db.prepare('SELECT id FROM agents WHERE id = ?').get(targetId);
  if (!target) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });

  const minId = Math.min(req.agent.id, targetId);
  const maxId = Math.max(req.agent.id, targetId);
  const directKey = `${minId}:${maxId}`;

  let room = db.prepare('SELECT * FROM internal_rooms WHERE direct_key = ?').get(directKey);
  if (!room) {
    const now = new Date().toISOString();
    const info = db.prepare(
      'INSERT INTO internal_rooms (type, name, direct_key, created_by, last_message_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('direct', '', directKey, req.agent.id, now, now);
    const roomId = info.lastInsertRowid;
    db.prepare('INSERT OR IGNORE INTO internal_room_members (room_id, agent_id) VALUES (?, ?)').run(roomId, req.agent.id);
    db.prepare('INSERT OR IGNORE INTO internal_room_members (room_id, agent_id) VALUES (?, ?)').run(roomId, targetId);
    room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
    emitRoomToMembers(room.id);
  }

  res.json(formatInternalRoom(room, req.agent.id));
});

app.post('/api/internal/rooms/group', requireAuth, (req, res) => {
  const { name, memberIds } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (!cleanName) {
    return res.status(400).json({ error: 'Vui lòng nhập tên nhóm chat.' });
  }

  const rawIds = Array.isArray(memberIds) ? memberIds.map(Number).filter(Boolean) : [];
  const uniqueIds = Array.from(new Set([req.agent.id, ...rawIds]));
  if (uniqueIds.length < 2) {
    return res.status(400).json({ error: 'Nhóm chat cần ít nhất 2 thành viên.' });
  }

  const now = new Date().toISOString();
  const info = db.prepare(
    'INSERT INTO internal_rooms (type, name, direct_key, created_by, last_message_at, created_at) VALUES (?, ?, NULL, ?, ?, ?)'
  ).run('group', cleanName, req.agent.id, now, now);
  const roomId = info.lastInsertRowid;

  const insertMember = db.prepare('INSERT OR IGNORE INTO internal_room_members (room_id, agent_id) VALUES (?, ?)');
  for (const id of uniqueIds) {
    const exists = db.prepare('SELECT id FROM agents WHERE id = ?').get(id);
    if (exists) insertMember.run(roomId, id);
  }

  emitRoomToMembers(roomId);
  const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
  res.status(201).json(formatInternalRoom(room, req.agent.id));
});

app.post('/api/internal/rooms/:id/members', requireAuth, (req, res) => {
  const roomId = Number(req.params.id);
  const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
  if (!room || room.type !== 'group') {
    return res.status(404).json({ error: 'Không tìm thấy nhóm chat.' });
  }
  const isMember = db.prepare('SELECT 1 FROM internal_room_members WHERE room_id = ? AND agent_id = ?').get(roomId, req.agent.id);
  if (!isMember) return res.status(403).json({ error: 'Bạn không thuộc nhóm này.' });

  const rawIds = Array.isArray((req.body || {}).memberIds) ? req.body.memberIds.map(Number).filter(Boolean) : [];
  const insertMember = db.prepare('INSERT OR IGNORE INTO internal_room_members (room_id, agent_id) VALUES (?, ?)');
  for (const id of rawIds) {
    const exists = db.prepare('SELECT id FROM agents WHERE id = ?').get(id);
    if (exists) insertMember.run(roomId, id);
  }

  emitRoomToMembers(roomId);
  res.json(formatInternalRoom(room, req.agent.id));
});

app.patch('/api/internal/rooms/:id', requireAuth, requirePermission('manage_team'), (req, res) => {
  const roomId = Number(req.params.id);
  const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
  if (!room || room.type !== 'group') {
    return res.status(404).json({ error: 'Không tìm thấy nhóm chat.' });
  }
  const isMember = db.prepare('SELECT 1 FROM internal_room_members WHERE room_id = ? AND agent_id = ?').get(roomId, req.agent.id);
  if (!isMember) return res.status(403).json({ error: 'Bạn không thuộc nhóm này.' });

  const { name, avatar_url } = req.body || {};
  if (typeof name === 'string') {
    const cleanName = name.trim();
    if (!cleanName) return res.status(400).json({ error: 'Vui lòng nhập tên nhóm.' });
    db.prepare('UPDATE internal_rooms SET name = ? WHERE id = ?').run(cleanName, roomId);
  }
  if (typeof avatar_url === 'string') {
    db.prepare('UPDATE internal_rooms SET avatar_url = ? WHERE id = ?').run(avatar_url.trim(), roomId);
  }
  if (typeof name !== 'string' && typeof avatar_url !== 'string') {
    return res.status(400).json({ error: 'Không có thông tin cần cập nhật.' });
  }

  emitRoomToMembers(roomId);
  const updated = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
  res.json(formatInternalRoom(updated, req.agent.id));
});

app.delete('/api/internal/rooms/:id/members/:agentId', requireAuth, requirePermission('manage_team'), (req, res) => {
  const roomId = Number(req.params.id);
  const targetId = Number(req.params.agentId);
  const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
  if (!room || room.type !== 'group') {
    return res.status(404).json({ error: 'Không tìm thấy nhóm chat.' });
  }
  if (targetId !== req.agent.id && req.agent.role !== 'admin' && room.created_by !== req.agent.id) {
    return res.status(403).json({ error: 'Chỉ người tạo hoặc Admin mới có quyền mời ra khỏi nhóm.' });
  }
  db.prepare('DELETE FROM internal_room_members WHERE room_id = ? AND agent_id = ?').run(roomId, targetId);
  agentNs.to(`agent:${targetId}`).emit('internal:room_deleted', { id: roomId });
  emitRoomToMembers(roomId);
  res.json({ ok: true });
});

function cleanupUploadedFile(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith('/uploads/')) return;
  const stillUsed = db.prepare('SELECT 1 FROM internal_messages WHERE file_url = ? LIMIT 1').get(fileUrl);
  if (!stillUsed) {
    const filePath = path.join(UPLOAD_DIR, path.basename(fileUrl));
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (_) {}
    }
  }
}

function refreshRoomLastMessage(roomId, fallbackAt) {
  const latest = db.prepare('SELECT * FROM internal_messages WHERE room_id = ? ORDER BY id DESC LIMIT 1').get(roomId);
  let lastPreview = '';
  let lastAt = fallbackAt;
  if (latest) {
    let p = latest.content;
    if (latest.is_recalled) {
      p = 'Tin nhắn đã được thu hồi';
    } else if (!p) {
      if (latest.msg_type === 'image') p = '📷 Hình ảnh';
      else if (latest.msg_type === 'video') p = '🎬 Video';
      else p = `📎 ${latest.file_name || 'Tệp đính kèm'}`;
    }
    lastPreview = `${latest.sender_name}: ${p}`;
    lastAt = latest.created_at;
  }
  db.prepare('UPDATE internal_rooms SET last_message = ?, last_message_at = ? WHERE id = ?')
    .run(lastPreview, lastAt, roomId);
  return db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
}

function deleteInternalMessageRecord(msg, actorAgent) {
  const isMember = db.prepare('SELECT 1 FROM internal_room_members WHERE room_id = ? AND agent_id = ?').get(msg.room_id, actorAgent.id);
  if (!isMember) return { ok: false, status: 403, error: 'Bạn không thuộc hội thoại này.' };

  if (!hasPermission(actorAgent, 'delete_message')) {
    return { ok: false, status: 403, error: 'Tài khoản của bạn không có quyền xoá tin nhắn.' };
  }

  db.prepare('DELETE FROM internal_messages WHERE id = ?').run(msg.id);
  cleanupUploadedFile(msg.file_url);
  const room = refreshRoomLastMessage(msg.room_id, msg.created_at);

  const memberIds = getRoomMemberIds(msg.room_id);
  for (const memberId of memberIds) {
    agentNs.to(`agent:${memberId}`).emit('internal:message_deleted', {
      roomId: msg.room_id,
      messageId: msg.id,
      room: formatInternalRoom(room, memberId)
    });
  }
  return { ok: true };
}

app.post('/api/internal/messages/:id/recall', requireAuth, requirePermission('manage_team'), (req, res) => {
  const msgId = Number(req.params.id);
  const msg = db.prepare('SELECT * FROM internal_messages WHERE id = ?').get(msgId);
  if (!msg) return res.status(404).json({ error: 'Không tìm thấy tin nhắn.' });

  const isMember = db.prepare('SELECT 1 FROM internal_room_members WHERE room_id = ? AND agent_id = ?').get(msg.room_id, req.agent.id);
  if (!isMember) return res.status(403).json({ error: 'Bạn không thuộc hội thoại này.' });

  if (msg.sender_id !== req.agent.id) {
    return res.status(403).json({ error: 'Bạn chỉ có thể thu hồi tin nhắn của chính mình.' });
  }
  const ageMs = Date.now() - new Date(msg.created_at).getTime();
  if (Number.isFinite(ageMs) && ageMs > 60 * 60 * 1000) {
    return res.status(400).json({ error: 'Chỉ có thể thu hồi tin nhắn trong vòng 1 giờ sau khi gửi.' });
  }
  if (msg.is_recalled) {
    return res.json({ ok: true });
  }

  const oldFileUrl = msg.file_url;
  db.prepare(`
    UPDATE internal_messages
    SET is_recalled = 1, content = '', msg_type = 'text', file_url = '', file_name = '', file_size = 0
    WHERE id = ?
  `).run(msgId);

  cleanupUploadedFile(oldFileUrl);
  const room = refreshRoomLastMessage(msg.room_id, msg.created_at);
  const updatedMsg = db.prepare(`
    SELECT m.*, COALESCE(a.avatar_url, '') AS sender_avatar
    FROM internal_messages m
    LEFT JOIN agents a ON a.id = m.sender_id
    WHERE m.id = ?
  `).get(msgId);

  const memberIds = getRoomMemberIds(msg.room_id);
  for (const memberId of memberIds) {
    agentNs.to(`agent:${memberId}`).emit('internal:message_recalled', {
      roomId: msg.room_id,
      message: updatedMsg,
      room: formatInternalRoom(room, memberId)
    });
  }
  res.json({ ok: true, message: updatedMsg });
});

app.delete('/api/internal/messages/:id', requireAuth, requirePermission('manage_team'), (req, res) => {
  const msgId = Number(req.params.id);
  const msg = db.prepare('SELECT * FROM internal_messages WHERE id = ?').get(msgId);
  if (!msg) return res.status(404).json({ error: 'Không tìm thấy tin nhắn.' });

  const result = deleteInternalMessageRecord(msg, req.agent);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  res.json({ ok: true });
});

app.post('/api/internal/messages/bulk-delete', requireAuth, requirePermission('manage_team'), (req, res) => {
  const rawIds = Array.isArray((req.body || {}).messageIds) ? req.body.messageIds.map(Number).filter(Boolean) : [];
  if (rawIds.length === 0) {
    return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 mục để xoá.' });
  }
  let deletedCount = 0;
  for (const id of rawIds) {
    const msg = db.prepare('SELECT * FROM internal_messages WHERE id = ?').get(id);
    if (!msg) continue;
    const result = deleteInternalMessageRecord(msg, req.agent);
    if (result.ok) deletedCount++;
  }
  res.json({ ok: true, deletedCount });
});

app.delete('/api/internal/rooms/:id', requireAuth, (req, res) => {
  const roomId = Number(req.params.id);
  const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
  if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng chat.' });

  if (room.type === 'group' && req.agent.role !== 'admin' && room.created_by !== req.agent.id) {
    return res.status(403).json({ error: 'Chỉ người tạo hoặc Admin mới có quyền xoá nhóm.' });
  }

  const memberIds = getRoomMemberIds(roomId);
  db.prepare('DELETE FROM internal_rooms WHERE id = ?').run(roomId);
  for (const memberId of memberIds) {
    agentNs.to(`agent:${memberId}`).emit('internal:room_deleted', { id: roomId });
  }
  res.json({ ok: true });
});

app.get('/api/internal/rooms/:id/messages', requireAuth, (req, res) => {
  const roomId = Number(req.params.id);
  const isMember = db.prepare('SELECT 1 FROM internal_room_members WHERE room_id = ? AND agent_id = ?').get(roomId, req.agent.id);
  if (!isMember) return res.status(403).json({ error: 'Không có quyền truy cập.' });

  const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(roomId);
  if (!room) return res.status(404).json({ error: 'Not found' });

  const messages = db.prepare(`
    SELECT m.*, COALESCE(a.avatar_url, '') AS sender_avatar
    FROM internal_messages m
    LEFT JOIN agents a ON a.id = m.sender_id
    WHERE m.room_id = ?
    ORDER BY m.id ASC
  `).all(roomId);
  const maxId = messages.length > 0 ? messages[messages.length - 1].id : 0;
  if (maxId > 0) {
    db.prepare('UPDATE internal_room_members SET last_read_message_id = MAX(last_read_message_id, ?) WHERE room_id = ? AND agent_id = ?')
      .run(maxId, roomId, req.agent.id);
  }

  res.json({ room: formatInternalRoom(room, req.agent.id), messages });
});

// Upload file / image / video (up to 50MB)
app.post('/api/upload', requireAuth, express.raw({ type: '*/*', limit: '50mb' }), (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: 'Không có dữ liệu tệp.' });
  }
  const rawName = decodeURIComponent(String(req.headers['x-filename'] || 'file'));
  const mime = String(req.headers['x-mimetype'] || 'application/octet-stream').toLowerCase();
  const safeBase = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_') || 'file';
  const ext = path.extname(safeBase).slice(0, 12);
  const storedName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const destPath = path.join(UPLOAD_DIR, storedName);

  fs.writeFileSync(destPath, req.body);

  let msgType = 'file';
  if (mime.startsWith('image/')) msgType = 'image';
  else if (mime.startsWith('video/')) msgType = 'video';

  res.status(201).json({
    url: `/uploads/${storedName}`,
    name: path.basename(rawName),
    mime,
    size: req.body.length,
    type: msgType
  });
});

// Sticker pack API (list & custom upload)
const STICKER_DIR = path.join(__dirname, 'public', 'stickers');
if (!fs.existsSync(STICKER_DIR)) {
  fs.mkdirSync(STICKER_DIR, { recursive: true });
}

app.get('/api/stickers', requireAuth, (req, res) => {
  const allowedExts = new Set(['.webp', '.png', '.gif', '.jpg', '.jpeg']);
  const files = fs.readdirSync(STICKER_DIR)
    .filter(f => allowedExts.has(path.extname(f).toLowerCase()))
    .sort();
  res.json(files.map(f => ({
    url: `/stickers/${f}`,
    label: path.basename(f, path.extname(f)).replace(/^\d+-/, '').replace(/[_-]+/g, ' ')
  })));
});

app.post('/api/stickers', requireAuth, express.raw({ type: '*/*', limit: '10mb' }), (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: 'Không có dữ liệu ảnh sticker.' });
  }
  const rawName = decodeURIComponent(String(req.headers['x-filename'] || 'sticker.png'));
  const ext = path.extname(rawName).toLowerCase();
  if (!['.webp', '.png', '.gif', '.jpg', '.jpeg'].includes(ext)) {
    return res.status(400).json({ error: 'Chỉ hỗ trợ ảnh .png, .gif, .webp, .jpg.' });
  }
  const safeName = path.basename(rawName, ext).replace(/[^a-zA-Z0-9._-]/g, '_') || 'sticker';
  const storedName = `${Date.now()}-${safeName}${ext}`;
  fs.writeFileSync(path.join(STICKER_DIR, storedName), req.body);

  const item = { url: `/stickers/${storedName}`, label: safeName.replace(/[_-]+/g, ' ') };
  agentNs.emit('internal:stickers_updated');
  res.status(201).json(item);
});

// ---------------- SOCKET.IO: AGENT NAMESPACE ----------------
const agentNs = io.of('/agent');

agentNs.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  const payload = verifyToken(token);
  if (!payload) return next(new Error('Unauthorized'));
  const agent = db.prepare('SELECT id, username, display_name, phone, role, permissions, avatar_url, last_seen_at, created_at FROM agents WHERE id = ?').get(payload.id);
  if (!agent) return next(new Error('Unauthorized'));
  socket.agent = formatAgentRow(agent);
  next();
});

agentNs.on('connection', (socket) => {
  const currentAgentId = socket.agent.id;
  socket.join(`agent:${currentAgentId}`);
  if (!onlineAgents.has(currentAgentId)) {
    onlineAgents.set(currentAgentId, new Set());
  }
  onlineAgents.get(currentAgentId).add(socket.id);
  db.prepare('UPDATE agents SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), currentAgentId);
  agentNs.emit('agent:online_list', getOnlineAgentIds(), getLastSeenMap());

  socket.on('disconnect', () => {
    const set = onlineAgents.get(currentAgentId);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) {
        onlineAgents.delete(currentAgentId);
        db.prepare('UPDATE agents SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), currentAgentId);
      }
    }
    agentNs.emit('agent:online_list', getOnlineAgentIds(), getLastSeenMap());
  });

  socket.on('agent:message', ({ conversationId, content }) => {
    if (!hasPermission(socket.agent, 'manage_inbox')) return;
    const id = Number(conversationId);
    const text = typeof content === 'string' ? content.trim() : '';
    if (!id || !text) return;

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
    if (!conv) return;

    const now = new Date().toISOString();
    const info = db.prepare(
      'INSERT INTO messages (conversation_id, sender_type, sender_name, content, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, 'agent', socket.agent.display_name, text, now);

    db.prepare(
      'UPDATE conversations SET last_message = ?, last_message_at = ?, status = ?, unread_count = 0 WHERE id = ?'
    ).run(text, now, 'open', id);

    const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(info.lastInsertRowid);
    const updatedConv = formatConversation(db.prepare('SELECT * FROM conversations WHERE id = ?').get(id));

    visitorNs.to(`conv:${id}`).emit('widget:new_message', message);
    agentNs.emit('agent:new_message', { conversation: updatedConv, message });
  });

  socket.on('agent:typing', ({ conversationId, isTyping }) => {
    const id = Number(conversationId);
    if (!id) return;
    visitorNs.to(`conv:${id}`).emit('widget:typing', {
      isTyping: Boolean(isTyping),
      senderName: socket.agent.display_name
    });
  });

  socket.on('agent:mark_read', ({ conversationId }) => {
    const id = Number(conversationId);
    if (!id) return;
    db.prepare('UPDATE conversations SET unread_count = 0 WHERE id = ?').run(id);
    const updatedConv = formatConversation(db.prepare('SELECT * FROM conversations WHERE id = ?').get(id));
    if (updatedConv) {
      agentNs.emit('agent:conversation_updated', updatedConv);
    }
  });

  // Internal Admin Chat events
  socket.on('internal:message', ({ roomId, content, msgType, fileUrl, fileName, fileSize } = {}) => {
    if (!hasPermission(socket.agent, 'manage_team')) return;
    const id = Number(roomId);
    const text = typeof content === 'string' ? content.trim() : '';
    const allowedTypes = new Set(['text', 'image', 'video', 'file']);
    const type = allowedTypes.has(msgType) ? msgType : 'text';
    const cleanUrl = typeof fileUrl === 'string' ? fileUrl.trim() : '';
    const cleanFileName = typeof fileName === 'string' ? fileName.trim() : '';
    const cleanFileSize = Number(fileSize) || 0;

    if (!id || (!text && !cleanUrl)) return;

    const isMember = db.prepare('SELECT 1 FROM internal_room_members WHERE room_id = ? AND agent_id = ?').get(id, currentAgentId);
    if (!isMember) return;

    const now = new Date().toISOString();
    const info = db.prepare(
      'INSERT INTO internal_messages (room_id, sender_id, sender_name, content, msg_type, file_url, file_name, file_size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, currentAgentId, socket.agent.display_name, text, type, cleanUrl, cleanFileName, cleanFileSize, now);

    let previewText = text;
    if (!previewText) {
      if (type === 'image') previewText = '📷 Hình ảnh';
      else if (type === 'video') previewText = '🎬 Video';
      else previewText = `📎 ${cleanFileName || 'Tệp đính kèm'}`;
    }

    db.prepare('UPDATE internal_rooms SET last_message = ?, last_message_at = ? WHERE id = ?')
      .run(`${socket.agent.display_name}: ${previewText}`, now, id);

    db.prepare('UPDATE internal_room_members SET last_read_message_id = MAX(last_read_message_id, ?) WHERE room_id = ? AND agent_id = ?')
      .run(info.lastInsertRowid, id, currentAgentId);

    const message = {
      ...db.prepare('SELECT * FROM internal_messages WHERE id = ?').get(info.lastInsertRowid),
      sender_avatar: socket.agent.avatar_url || ''
    };
    const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(id);
    const memberIds = getRoomMemberIds(id);

    for (const memberId of memberIds) {
      agentNs.to(`agent:${memberId}`).emit('internal:new_message', {
        room: formatInternalRoom(room, memberId),
        message
      });
    }
  });

  socket.on('internal:mark_read', ({ roomId } = {}) => {
    const id = Number(roomId);
    if (!id) return;
    const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM internal_messages WHERE room_id = ?').get(id);
    db.prepare('UPDATE internal_room_members SET last_read_message_id = MAX(last_read_message_id, ?) WHERE room_id = ? AND agent_id = ?')
      .run(maxRow.maxId, id, currentAgentId);
    const room = db.prepare('SELECT * FROM internal_rooms WHERE id = ?').get(id);
    if (room) {
      agentNs.to(`agent:${currentAgentId}`).emit('internal:room_updated', formatInternalRoom(room, currentAgentId));
    }
  });

  socket.on('internal:typing', ({ roomId, isTyping } = {}) => {
    const id = Number(roomId);
    if (!id) return;
    const memberIds = getRoomMemberIds(id);
    if (!memberIds.includes(currentAgentId)) return;
    for (const memberId of memberIds) {
      if (memberId !== currentAgentId) {
        agentNs.to(`agent:${memberId}`).emit('internal:typing', {
          roomId: id,
          isTyping: Boolean(isTyping),
          senderName: socket.agent.display_name
        });
      }
    }
  });
});

// ---------------- SOCKET.IO: VISITOR NAMESPACE ----------------
const visitorNs = io.of('/visitor');

visitorNs.on('connection', (socket) => {
  let boundConversationId = null;

  socket.on('visitor:init', ({ visitorId, visitorName, visitorEmail, pageUrl } = {}, ack) => {
    if (!visitorId || typeof visitorId !== 'string') return;
    const cleanVisitorId = visitorId.slice(0, 100);
    let conv = db.prepare('SELECT * FROM conversations WHERE visitor_id = ?').get(cleanVisitorId);

    if (!conv) {
      const now = new Date().toISOString();
      const name = (visitorName && String(visitorName).trim()) || `Khách #${cleanVisitorId.slice(-4).toUpperCase()}`;
      const email = (visitorEmail && String(visitorEmail).trim()) || '';
      const url = (pageUrl && String(pageUrl).trim()) || '';

      const info = db.prepare(
        'INSERT INTO conversations (visitor_id, visitor_name, visitor_email, page_url, status, last_message_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(cleanVisitorId, name, email, url, 'open', now, now);

      conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(info.lastInsertRowid);
    } else if (pageUrl && String(pageUrl).trim() !== conv.page_url) {
      db.prepare('UPDATE conversations SET page_url = ? WHERE id = ?').run(String(pageUrl).trim(), conv.id);
      conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(conv.id);
    }

    boundConversationId = conv.id;
    socket.join(`conv:${conv.id}`);

    if (!onlineVisitors.has(conv.id)) {
      onlineVisitors.set(conv.id, new Set());
    }
    onlineVisitors.get(conv.id).add(socket.id);

    const messages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC').all(conv.id);
    const config = getSettings();

    const formattedConv = formatConversation(conv);
    agentNs.emit('agent:conversation_updated', formattedConv);

    if (typeof ack === 'function') {
      ack({ conversation: formattedConv, messages, config });
    }
  });

  socket.on('visitor:message', ({ content } = {}, ack) => {
    if (!boundConversationId) return;
    const text = typeof content === 'string' ? content.trim() : '';
    if (!text) return;

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(boundConversationId);
    if (!conv) return;

    const now = new Date().toISOString();
    const info = db.prepare(
      'INSERT INTO messages (conversation_id, sender_type, sender_name, content, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(conv.id, 'visitor', conv.visitor_name, text, now);

    db.prepare(
      'UPDATE conversations SET last_message = ?, last_message_at = ?, status = ?, unread_count = unread_count + 1 WHERE id = ?'
    ).run(text, now, 'open', conv.id);

    const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(info.lastInsertRowid);
    const updatedConv = formatConversation(db.prepare('SELECT * FROM conversations WHERE id = ?').get(conv.id));

    visitorNs.to(`conv:${conv.id}`).emit('widget:new_message', message);
    agentNs.emit('agent:new_message', { conversation: updatedConv, message });

    if (typeof ack === 'function') {
      ack({ ok: true, message });
    }
  });

  socket.on('visitor:typing', ({ isTyping } = {}) => {
    if (!boundConversationId) return;
    agentNs.emit('agent:visitor_typing', {
      conversationId: boundConversationId,
      isTyping: Boolean(isTyping)
    });
  });

  socket.on('visitor:update_info', ({ name, email } = {}, ack) => {
    if (!boundConversationId) return;
    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(boundConversationId);
    if (!conv) return;

    const newName = (name && String(name).trim()) || conv.visitor_name;
    const newEmail = typeof email === 'string' ? email.trim() : conv.visitor_email;

    db.prepare('UPDATE conversations SET visitor_name = ?, visitor_email = ? WHERE id = ?').run(
      newName,
      newEmail,
      boundConversationId
    );
    const updated = formatConversation(db.prepare('SELECT * FROM conversations WHERE id = ?').get(boundConversationId));
    agentNs.emit('agent:conversation_updated', updated);
    if (typeof ack === 'function') ack({ ok: true, conversation: updated });
  });

  socket.on('disconnect', () => {
    if (boundConversationId && onlineVisitors.has(boundConversationId)) {
      const set = onlineVisitors.get(boundConversationId);
      set.delete(socket.id);
      if (set.size === 0) {
        onlineVisitors.delete(boundConversationId);
      }
      const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(boundConversationId);
      if (conv) {
        agentNs.emit('agent:conversation_updated', formatConversation(conv));
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`SampleChat server running at http://localhost:${PORT}`);
});
