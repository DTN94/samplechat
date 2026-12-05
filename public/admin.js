(() => {
  const TOKEN_KEY = 'samplechat_admin_token';
  let token = localStorage.getItem(TOKEN_KEY) || '';
  let agent = null;
  let socket = null;

  let conversations = [];
  let activeConvId = null;
  let activeMessages = [];
  let currentFilter = 'all';
  let searchQuery = '';
  let typingTimeout = null;

  // DOM
  const loginScreen = document.getElementById('loginScreen');
  const appShell = document.getElementById('appShell');
  const loginForm = document.getElementById('loginForm');
  const loginUser = document.getElementById('loginUser');
  const loginPass = document.getElementById('loginPass');
  const loginError = document.getElementById('loginError');
  const logoutBtn = document.getElementById('logoutBtn');
  const agentDisplay = document.getElementById('agentDisplay');

  const navBtns = document.querySelectorAll('.nav-btn[data-tab]');
  const tabInbox = document.getElementById('tabInbox');
  const tabSettings = document.getElementById('tabSettings');
  const totalUnreadBadge = document.getElementById('totalUnreadBadge');

  const searchInput = document.getElementById('searchInput');
  const filterBtns = document.querySelectorAll('.filter-btn');
  const convListEl = document.getElementById('convList');

  const chatEmpty = document.getElementById('chatEmpty');
  const chatActive = document.getElementById('chatActive');
  const visitorPanel = document.getElementById('visitorPanel');

  const activeAvatar = document.getElementById('activeAvatar');
  const activeVisitorName = document.getElementById('activeVisitorName');
  const activeOnlineTag = document.getElementById('activeOnlineTag');
  const activePageUrl = document.getElementById('activePageUrl');
  const toggleStatusBtn = document.getElementById('toggleStatusBtn');
  const deleteConvBtn = document.getElementById('deleteConvBtn');
  const messageListEl = document.getElementById('messageList');
  const visitorTypingBar = document.getElementById('visitorTypingBar');
  const replyInput = document.getElementById('replyInput');
  const sendReplyBtn = document.getElementById('sendReplyBtn');
  const mobileBackBtn = document.getElementById('mobileBackBtn');
  const mobileInfoBtn = document.getElementById('mobileInfoBtn');
  const notifyToggleBtn = document.getElementById('notifyToggleBtn');
  const notifyIcon = document.getElementById('notifyIcon');
  const notifyLabel = document.getElementById('notifyLabel');
  const toastBanner = document.getElementById('toastBanner');
  const toastTitle = document.getElementById('toastTitle');
  const toastMsg = document.getElementById('toastMsg');

  let toastTimer = null;
  let toastConvId = null;
  const baseTitle = document.title;

  const infoName = document.getElementById('infoName');
  const infoEmail = document.getElementById('infoEmail');
  const saveVisitorInfoBtn = document.getElementById('saveVisitorInfoBtn');
  const infoVisitorId = document.getElementById('infoVisitorId');
  const infoStatus = document.getElementById('infoStatus');
  const infoCreated = document.getElementById('infoCreated');

  const embedCodeText = document.getElementById('embedCodeText');
  const copyEmbedBtn = document.getElementById('copyEmbedBtn');
  const settingsForm = document.getElementById('settingsForm');
  const setWidgetTitle = document.getElementById('setWidgetTitle');
  const setWelcomeMsg = document.getElementById('setWelcomeMsg');
  const setPrimaryColor = document.getElementById('setPrimaryColor');
  const setPrimaryColorHex = document.getElementById('setPrimaryColorHex');
  const setQuickReplies = document.getElementById('setQuickReplies');
  const settingsSavedMsg = document.getElementById('settingsSavedMsg');

  async function api(url, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, { ...opts, headers });
    if (res.status === 401) {
      logout();
      throw new Error('Unauthorized');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  function showApp() {
    loginScreen.style.display = 'none';
    appShell.style.display = 'flex';
    agentDisplay.textContent = agent.display_name || agent.username;
    embedCodeText.textContent = `<script src="${window.location.origin}/widget.js"><\/script>`;
    connectSocket();
    loadConversations();
    loadSettings();
  }

  function logout() {
    token = '';
    agent = null;
    localStorage.removeItem(TOKEN_KEY);
    if (socket) {
      socket.disconnect();
      socket = null;
    }
    appShell.style.display = 'none';
    loginScreen.style.display = 'flex';
  }

  // Check existing session
  (async () => {
    if (!token) return;
    try {
      const data = await api('/api/auth/me');
      agent = data.agent;
      showApp();
    } catch (_) {
      logout();
    }
  })();

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.style.display = 'none';
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: loginUser.value.trim(),
          password: loginPass.value
        })
      });
      token = data.token;
      agent = data.agent;
      localStorage.setItem(TOKEN_KEY, token);
      showApp();
    } catch (err) {
      loginError.textContent = err.message;
      loginError.style.display = 'block';
    }
  });

  logoutBtn.onclick = logout;

  // Navigation tabs
  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      navBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      tabInbox.style.display = tab === 'inbox' ? 'flex' : 'none';
      tabSettings.style.display = tab === 'settings' ? 'block' : 'none';
    });
  });

  // Socket.IO
  function connectSocket() {
    if (socket) socket.disconnect();
    socket = io('/agent', {
      auth: { token }
    });

    socket.on('agent:conversation_updated', (conv) => {
      upsertConversation(conv);
    });

    socket.on('agent:conversation_deleted', ({ id }) => {
      conversations = conversations.filter(c => c.id !== id);
      if (activeConvId === id) {
        activeConvId = null;
        renderActiveChat();
      }
      renderConvList();
    });

    socket.on('agent:new_message', ({ conversation, message }) => {
      upsertConversation(conversation);
      if (activeConvId === conversation.id) {
        if (!activeMessages.some(m => m.id === message.id)) {
          activeMessages.push(message);
          renderMessages();
        }
        if (message.sender_type === 'visitor') {
          socket.emit('agent:mark_read', { conversationId: conversation.id });
        }
      }
      if (message.sender_type === 'visitor') {
        playNotifySound();
        if (activeConvId !== conversation.id || !appShell.classList.contains('mobile-chat-open')) {
          showToast(conversation, message);
        }
        if (document.hidden) {
          showBrowserNotification(conversation, message);
        }
      }
    });

    socket.on('agent:visitor_typing', ({ conversationId, isTyping }) => {
      if (activeConvId === conversationId) {
        visitorTypingBar.style.display = isTyping ? 'block' : 'none';
      }
    });
  }

  function upsertConversation(conv) {
    const idx = conversations.findIndex(c => c.id === conv.id);
    if (idx >= 0) {
      conversations[idx] = conv;
    } else {
      conversations.unshift(conv);
    }
    conversations.sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at));
    renderConvList();
    if (activeConvId === conv.id) {
      updateActiveHeader(conv);
    }
  }

  async function loadConversations() {
    const params = new URLSearchParams();
    if (currentFilter !== 'all') params.set('status', currentFilter);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    conversations = await api(`/api/conversations?${params.toString()}`);
    renderConvList();
  }

  function formatShortTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { day: '2-digit', month: '2-digit' });
  }

  function renderConvList() {
    const totalUnread = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);
    totalUnreadBadge.textContent = totalUnread > 99 ? '99+' : String(totalUnread);
    totalUnreadBadge.style.display = totalUnread > 0 ? 'flex' : 'none';
    document.title = totalUnread > 0 ? `(${totalUnread}) Tin nhắn mới - SampleChat` : baseTitle;

    const filtered = conversations.filter(c => {
      if (currentFilter !== 'all' && c.status !== currentFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          (c.visitor_name || '').toLowerCase().includes(q) ||
          (c.visitor_email || '').toLowerCase().includes(q) ||
          (c.last_message || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (filtered.length === 0) {
      convListEl.innerHTML = '<div style="padding:24px;text-align:center;color:#9ca3af;font-size:13px;">Chưa có cuộc trò chuyện nào</div>';
      return;
    }

    convListEl.innerHTML = '';
    filtered.forEach(conv => {
      const item = document.createElement('div');
      item.className = `conv-item ${conv.id === activeConvId ? 'active' : ''}`;
      item.onclick = () => selectConversation(conv.id);

      const initial = (conv.visitor_name || 'K').charAt(0).toUpperCase();
      item.innerHTML = `
        <div class="conv-avatar">
          ${escapeHtml(initial)}
          <span class="online-dot ${conv.online ? 'on' : ''}"></span>
        </div>
        <div class="conv-body">
          <div class="conv-top">
            <span class="conv-name">${escapeHtml(conv.visitor_name)}</span>
            <span class="conv-time">${formatShortTime(conv.last_message_at)}</span>
          </div>
          <div class="conv-bottom">
            <span class="conv-preview">${escapeHtml(conv.last_message || 'Bắt đầu cuộc trò chuyện...')}</span>
            ${conv.unread_count > 0 ? `<span class="conv-unread">${conv.unread_count}</span>` : ''}
          </div>
        </div>
      `;
      convListEl.appendChild(item);
    });
  }

  async function selectConversation(id) {
    activeConvId = id;
    visitorTypingBar.style.display = 'none';
    appShell.classList.add('mobile-chat-open');
    visitorPanel.classList.remove('mobile-show');
    renderConvList();

    const data = await api(`/api/conversations/${id}/messages`);
    activeMessages = data.messages || [];
    upsertConversation(data.conversation);
    renderActiveChat(data.conversation);

    if (data.conversation.unread_count > 0 && socket) {
      socket.emit('agent:mark_read', { conversationId: id });
    }
  }

  function updateActiveHeader(conv) {
    if (!conv) return;
    activeAvatar.textContent = (conv.visitor_name || 'K').charAt(0).toUpperCase();
    activeVisitorName.textContent = conv.visitor_name;
    activeOnlineTag.textContent = conv.online ? 'Online' : 'Offline';
    activeOnlineTag.className = `status-tag ${conv.online ? 'online' : 'offline'}`;
    activePageUrl.textContent = conv.page_url || 'Không rõ trang';
    toggleStatusBtn.textContent = conv.status === 'open' ? 'Đóng chat' : 'Mở lại chat';

    infoName.value = conv.visitor_name || '';
    infoEmail.value = conv.visitor_email || '';
    infoVisitorId.textContent = conv.visitor_id;
    infoStatus.textContent = conv.status === 'open' ? 'Đang mở' : 'Đã đóng';
    infoCreated.textContent = new Date(conv.created_at).toLocaleString();
  }

  function renderActiveChat(conv) {
    if (!activeConvId) {
      chatEmpty.style.display = 'flex';
      chatActive.style.display = 'none';
      visitorPanel.style.display = 'none';
      return;
    }
    chatEmpty.style.display = 'none';
    chatActive.style.display = 'flex';
    visitorPanel.style.display = 'block';

    const target = conv || conversations.find(c => c.id === activeConvId);
    updateActiveHeader(target);
    renderMessages();
  }

  function renderMessages() {
    messageListEl.innerHTML = '';
    activeMessages.forEach(m => {
      const div = document.createElement('div');
      div.className = `msg-item ${m.sender_type === 'visitor' ? 'visitor' : 'agent'}`;
      const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      div.innerHTML = `
        <div class="msg-meta">${escapeHtml(m.sender_name)} • ${time}</div>
        <div class="msg-bubble">${escapeHtml(m.content)}</div>
      `;
      messageListEl.appendChild(div);
    });
    messageListEl.scrollTop = messageListEl.scrollHeight;
  }

  function sendReply() {
    if (!activeConvId || !socket) return;
    const text = replyInput.value.trim();
    if (!text) return;
    replyInput.value = '';
    socket.emit('agent:typing', { conversationId: activeConvId, isTyping: false });
    socket.emit('agent:message', { conversationId: activeConvId, content: text });
  }

  sendReplyBtn.onclick = sendReply;
  replyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendReply();
    }
  });
  replyInput.addEventListener('input', () => {
    if (!activeConvId || !socket) return;
    socket.emit('agent:typing', { conversationId: activeConvId, isTyping: true });
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      socket.emit('agent:typing', { conversationId: activeConvId, isTyping: false });
    }, 1500);
  });

  document.querySelectorAll('.canned-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      replyInput.value = chip.dataset.text;
      replyInput.focus();
    });
  });

  toggleStatusBtn.onclick = async () => {
    const conv = conversations.find(c => c.id === activeConvId);
    if (!conv) return;
    const nextStatus = conv.status === 'open' ? 'closed' : 'open';
    await api(`/api/conversations/${activeConvId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus })
    });
  };

  deleteConvBtn.onclick = async () => {
    if (!activeConvId) return;
    if (!confirm('Bạn có chắc muốn xoá cuộc trò chuyện này?')) return;
    await api(`/api/conversations/${activeConvId}`, { method: 'DELETE' });
  };

  saveVisitorInfoBtn.onclick = async () => {
    if (!activeConvId) return;
    await api(`/api/conversations/${activeConvId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        visitor_name: infoName.value.trim(),
        visitor_email: infoEmail.value.trim()
      })
    });
  };

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.status;
      renderConvList();
    });
  });

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    renderConvList();
  });

  // Settings
  async function loadSettings() {
    const cfg = await api('/api/widget/config');
    setWidgetTitle.value = cfg.widget_title || '';
    setWelcomeMsg.value = cfg.welcome_message || '';
    setPrimaryColor.value = cfg.primary_color || '#03a84e';
    setPrimaryColorHex.value = cfg.primary_color || '#03a84e';
    setQuickReplies.value = Array.isArray(cfg.quick_replies) ? cfg.quick_replies.join('\n') : '';
  }

  setPrimaryColor.addEventListener('input', () => {
    setPrimaryColorHex.value = setPrimaryColor.value;
  });
  setPrimaryColorHex.addEventListener('input', () => {
    if (/^#[0-9a-fA-F]{6}$/.test(setPrimaryColorHex.value)) {
      setPrimaryColor.value = setPrimaryColorHex.value;
    }
  });

  settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const quick_replies = setQuickReplies.value.split('\n').map(s => s.trim()).filter(Boolean);
    await api('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({
        widget_title: setWidgetTitle.value.trim(),
        welcome_message: setWelcomeMsg.value.trim(),
        primary_color: setPrimaryColorHex.value.trim(),
        quick_replies
      })
    });
    settingsSavedMsg.style.display = 'inline';
    setTimeout(() => { settingsSavedMsg.style.display = 'none'; }, 3000);
  });

  copyEmbedBtn.onclick = async () => {
    await navigator.clipboard.writeText(embedCodeText.textContent);
    copyEmbedBtn.textContent = 'Đã chép!';
    setTimeout(() => { copyEmbedBtn.textContent = 'Sao chép'; }, 2000);
  };

  // Mobile & Notification controls
  mobileBackBtn.onclick = () => {
    appShell.classList.remove('mobile-chat-open');
    visitorPanel.classList.remove('mobile-show');
  };

  mobileInfoBtn.onclick = () => {
    visitorPanel.classList.toggle('mobile-show');
  };

  function updateNotifyBtnUI() {
    if (!('Notification' in window)) {
      notifyToggleBtn.style.display = 'none';
      return;
    }
    if (Notification.permission === 'granted') {
      notifyIcon.textContent = '🔔';
      notifyLabel.textContent = 'Đã bật';
    } else if (Notification.permission === 'denied') {
      notifyIcon.textContent = '🔕';
      notifyLabel.textContent = 'Bị chặn';
    } else {
      notifyIcon.textContent = '🔔';
      notifyLabel.textContent = 'Thông báo';
    }
  }
  updateNotifyBtnUI();

  notifyToggleBtn.onclick = async () => {
    if (!('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    updateNotifyBtnUI();
    if (perm === 'granted') {
      playNotifySound();
      new Notification('SampleChat Admin', {
        body: 'Đã bật thông báo tin nhắn mới!',
        icon: '/icon.svg'
      });
    }
  };

  function playNotifySound() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch (_) {}
  }

  function showToast(conv, msg) {
    toastConvId = conv.id;
    toastTitle.textContent = `Tin nhắn mới từ ${conv.visitor_name}`;
    toastMsg.textContent = msg.content;
    toastBanner.style.display = 'flex';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.style.display = 'none';
    }, 5000);
  }

  toastBanner.onclick = () => {
    toastBanner.style.display = 'none';
    if (toastConvId) {
      document.querySelector('.nav-btn[data-tab="inbox"]').click();
      selectConversation(toastConvId);
    }
  };

  function showBrowserNotification(conv, msg) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const n = new Notification(`💬 ${conv.visitor_name}`, {
      body: msg.content,
      icon: '/icon.svg',
      tag: `conv-${conv.id}`
    });
    n.onclick = () => {
      window.focus();
      document.querySelector('.nav-btn[data-tab="inbox"]').click();
      selectConversation(conv.id);
      n.close();
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
})();
