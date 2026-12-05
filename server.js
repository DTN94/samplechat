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
  getSettings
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

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Auth middleware for REST APIs
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const agent = db.prepare('SELECT id, username, display_name, role FROM agents WHERE id = ?').get(payload.id);
  if (!agent) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  req.agent = agent;
  next();
}

// Track online visitors: Map<conversationId, Set<socketId>>
const onlineVisitors = new Map();

function isVisitorOnline(conversationId) {
  const set = onlineVisitors.get(Number(conversationId));
  return Boolean(set && set.size > 0);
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
    agent: {
      id: agent.id,
      username: agent.username,
      display_name: agent.display_name,
      role: agent.role
    }
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ agent: req.agent });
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

app.put('/api/settings', requireAuth, (req, res) => {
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

app.get('/api/conversations', requireAuth, (req, res) => {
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

app.get('/api/conversations/:id/messages', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv) return res.status(404).json({ error: 'Not found' });

  const messages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC').all(id);
  res.json({ conversation: formatConversation(conv), messages });
});

app.patch('/api/conversations/:id', requireAuth, (req, res) => {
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

app.delete('/api/conversations/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
  io.of('/agent').emit('agent:conversation_deleted', { id });
  res.json({ ok: true });
});

// ---------------- SOCKET.IO: AGENT NAMESPACE ----------------
const agentNs = io.of('/agent');

agentNs.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  const payload = verifyToken(token);
  if (!payload) return next(new Error('Unauthorized'));
  const agent = db.prepare('SELECT id, username, display_name, role FROM agents WHERE id = ?').get(payload.id);
  if (!agent) return next(new Error('Unauthorized'));
  socket.agent = agent;
  next();
});

agentNs.on('connection', (socket) => {
  socket.on('agent:message', ({ conversationId, content }) => {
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
