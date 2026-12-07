(function () {
  if (window.__SAMPLECHAT_LOADED__) return;
  window.__SAMPLECHAT_LOADED__ = true;

  // Detect server origin from script src
  const currentScript = document.currentScript || Array.from(document.scripts).find(s => s.src && s.src.includes('widget.js'));
  let serverUrl = window.location.origin;
  if (currentScript) {
    if (currentScript.dataset.server) {
      serverUrl = currentScript.dataset.server.replace(/\/+$/, '');
    } else if (currentScript.src) {
      try {
        serverUrl = new URL(currentScript.src).origin;
      } catch (_) {}
    }
  }

  function loadSocketIO(cb) {
    if (window.io) return cb();
    const s = document.createElement('script');
    s.src = serverUrl + '/socket.io/socket.io.js';
    s.onload = cb;
    s.onerror = () => console.error('[SampleChat] Failed to load socket.io client.');
    document.head.appendChild(s);
  }

  function getOrCreateVisitorId() {
    const key = 'samplechat_visitor_id';
    let id = null;
    try {
      id = localStorage.getItem(key);
      if (!id) {
        id = 'v_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        localStorage.setItem(key, id);
      }
    } catch (_) {
      id = 'v_' + Math.random().toString(36).slice(2, 10);
    }
    return id;
  }

  function playBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch (_) {}
  }

  function initWidget() {
    const host = document.createElement('div');
    host.id = 'samplechat-widget-root';
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        --sc-primary: #03a84e;
        --sc-primary-dark: #028f42;
        --sc-bg: #ffffff;
        --sc-gray: #f0f2f5;
        --sc-text: #1f2937;
        --sc-muted: #6b7280;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 2147483000;
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }

      .sc-launcher-wrap {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
      }

      .sc-launcher-btn {
        width: 58px;
        height: 58px;
        border-radius: 50%;
        border: none;
        background: var(--sc-primary);
        color: #fff;
        cursor: pointer;
        box-shadow: 0 6px 20px rgba(3, 168, 78, 0.35);
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        transition: transform 0.2s ease, background 0.2s ease;
      }
      .sc-launcher-btn:hover { transform: scale(1.06); background: var(--sc-primary-dark); }
      .sc-launcher-btn svg { width: 26px; height: 26px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }

      .sc-badge {
        position: absolute;
        top: -2px;
        right: -2px;
        background: #ef4444;
        color: #fff;
        font-size: 11px;
        font-weight: 700;
        min-width: 20px;
        height: 20px;
        border-radius: 999px;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 0 5px;
        border: 2px solid #fff;
      }
      .sc-badge.show { display: flex; }

      .sc-window {
        position: absolute;
        bottom: 74px;
        right: 0;
        width: 370px;
        max-width: calc(100vw - 24px);
        height: 540px;
        max-height: calc(100vh - 110px);
        background: var(--sc-bg);
        border-radius: 14px;
        box-shadow: 0 12px 40px rgba(0, 0, 0, 0.18);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        opacity: 0;
        transform: translateY(16px) scale(0.97);
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.2s ease;
      }
      .sc-window.open {
        opacity: 1;
        transform: translateY(0) scale(1);
        pointer-events: auto;
      }

      .sc-header {
        background: var(--sc-primary);
        color: #fff;
        padding: 14px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
      }
      .sc-header-left {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .sc-header-title {
        font-size: 16px;
        font-weight: 600;
      }
      .sc-header-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .sc-icon-btn {
        background: transparent;
        border: none;
        color: #fff;
        cursor: pointer;
        width: 30px;
        height: 30px;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s;
      }
      .sc-icon-btn:hover { background: rgba(255,255,255,0.18); }
      .sc-icon-btn svg { width: 18px; height: 18px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

      .sc-info-drawer {
        background: #f9fafb;
        border-bottom: 1px solid #e5e7eb;
        padding: 12px 16px;
        display: none;
        flex-direction: column;
        gap: 8px;
      }
      .sc-info-drawer.show { display: flex; }
      .sc-info-drawer label { font-size: 12px; color: var(--sc-muted); font-weight: 600; }
      .sc-info-drawer input {
        width: 100%;
        padding: 7px 10px;
        border: 1px solid #d1d5db;
        border-radius: 6px;
        font-size: 13px;
        outline: none;
      }
      .sc-info-drawer input:focus { border-color: var(--sc-primary); }
      .sc-info-save {
        align-self: flex-end;
        background: var(--sc-primary);
        color: #fff;
        border: none;
        border-radius: 6px;
        padding: 6px 14px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }

      .sc-messages {
        flex: 1;
        overflow-y: auto;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        background: #fff;
      }

      .sc-msg-row {
        display: flex;
        gap: 8px;
        align-items: flex-end;
      }
      .sc-msg-row.visitor {
        justify-content: flex-end;
      }

      .sc-avatar {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: var(--sc-primary);
        color: #fff;
        font-size: 13px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .sc-msg-col {
        display: flex;
        flex-direction: column;
        max-width: 78%;
      }
      .sc-msg-row.visitor .sc-msg-col { align-items: flex-end; }

      .sc-sender-name {
        font-size: 11px;
        color: var(--sc-muted);
        margin-bottom: 3px;
        padding-left: 2px;
      }

      .sc-bubble {
        padding: 10px 13px;
        border-radius: 14px;
        font-size: 13.5px;
        line-height: 1.45;
        word-break: break-word;
        white-space: pre-wrap;
      }
      .sc-msg-row.agent .sc-bubble,
      .sc-msg-row.bot .sc-bubble {
        background: var(--sc-gray);
        color: var(--sc-text);
        border-bottom-left-radius: 4px;
      }
      .sc-msg-row.visitor .sc-bubble {
        background: var(--sc-primary);
        color: #fff;
        border-bottom-right-radius: 4px;
      }

      .sc-time {
        font-size: 10px;
        color: #9ca3af;
        margin-top: 3px;
      }

      .sc-quick-replies {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 7px;
        margin-top: 4px;
      }
      .sc-quick-btn {
        background: #fff;
        color: var(--sc-primary);
        border: 1.5px solid var(--sc-primary);
        border-radius: 20px;
        padding: 7px 14px;
        font-size: 13px;
        cursor: pointer;
        transition: all 0.15s ease;
        text-align: right;
      }
      .sc-quick-btn:hover {
        background: var(--sc-primary);
        color: #fff;
      }

      .sc-typing {
        font-size: 12px;
        color: var(--sc-muted);
        padding: 0 16px 6px;
        display: none;
        align-items: center;
        gap: 6px;
      }
      .sc-typing.show { display: flex; }

      .sc-input-bar {
        border-top: 1px solid #e5e7eb;
        padding: 10px 12px;
        display: flex;
        align-items: center;
        gap: 8px;
        background: #fff;
        position: relative;
      }
      .sc-input {
        flex: 1;
        border: none;
        outline: none;
        font-size: 13.5px;
        color: var(--sc-text);
        background: transparent;
        font-family: inherit;
      }
      .sc-input::placeholder { color: #9ca3af; }

      .sc-bar-btn {
        background: transparent;
        border: none;
        color: #6b7280;
        cursor: pointer;
        width: 30px;
        height: 30px;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .sc-bar-btn:hover { color: var(--sc-primary); background: #f3f4f6; }
      .sc-bar-btn svg { width: 18px; height: 18px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

      .sc-emoji-pop {
        position: absolute;
        bottom: 52px;
        right: 12px;
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 10px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.12);
        padding: 8px;
        display: none;
        grid-template-columns: repeat(6, 1fr);
        gap: 4px;
      }
      .sc-emoji-pop.show { display: grid; }
      .sc-emoji-item {
        background: transparent;
        border: none;
        font-size: 18px;
        cursor: pointer;
        padding: 4px;
        border-radius: 6px;
      }
      .sc-emoji-item:hover { background: #f3f4f6; }
    `;

    const container = document.createElement('div');
    container.innerHTML = `
      <div class="sc-window" id="scWindow">
        <div class="sc-header">
          <div class="sc-header-left">
            <button class="sc-icon-btn" id="scBackBtn" title="Thu gọn">
              <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"></polyline></svg>
            </button>
            <span class="sc-header-title" id="scTitle">Hỗ trợ trực tuyến</span>
          </div>
          <div class="sc-header-actions">
            <button class="sc-icon-btn" id="scMenuBtn" title="Thông tin của bạn">
              <svg viewBox="0 0 24 24"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
            </button>
            <button class="sc-icon-btn" id="scCloseBtn" title="Đóng">
              <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
        </div>

        <div class="sc-info-drawer" id="scInfoDrawer">
          <label>Tên của bạn</label>
          <input type="text" id="scVisitorName" placeholder="Nhập tên..." />
          <label>Số điện thoại (tuỳ chọn)</label>
          <input type="tel" id="scVisitorEmail" placeholder="Nhập số điện thoại..." />
          <button class="sc-info-save" id="scSaveInfoBtn">Lưu thông tin</button>
        </div>

        <div class="sc-messages" id="scMessages"></div>
        <div class="sc-typing" id="scTyping">Nhân viên đang nhập...</div>

        <div class="sc-input-bar">
          <input type="text" class="sc-input" id="scInput" placeholder="Nhập tin nhắn và nhấn [Enter]..." />
          <button class="sc-bar-btn" id="scEmojiBtn" title="Emoji">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><path d="M8 14s1.5 2 4 2 4-2 4-2"></path><line x1="9" y1="9" x2="9.01" y2="9"></line><line x1="15" y1="9" x2="15.01" y2="9"></line></svg>
          </button>
          <button class="sc-bar-btn" id="scSendBtn" title="Gửi">
            <svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
          </button>
          <div class="sc-emoji-pop" id="scEmojiPop">
            ${['👋','😊','👍','❤️','🙏','🎉','🔥','✅','❓','😢','🤝','💬'].map(e => `<button class="sc-emoji-item" data-e="${e}">${e}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="sc-launcher-wrap">
        <button class="sc-launcher-btn" id="scLauncher" aria-label="Mở chat hỗ trợ">
          <svg id="scIconChat" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
          <svg id="scIconDown" style="display:none" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
          <span class="sc-badge" id="scBadge">0</span>
        </button>
      </div>
    `;

    shadow.appendChild(style);
    shadow.appendChild(container);

    // Elements
    const scWindow = shadow.getElementById('scWindow');
    const scLauncher = shadow.getElementById('scLauncher');
    const scIconChat = shadow.getElementById('scIconChat');
    const scIconDown = shadow.getElementById('scIconDown');
    const scBadge = shadow.getElementById('scBadge');
    const scBackBtn = shadow.getElementById('scBackBtn');
    const scCloseBtn = shadow.getElementById('scCloseBtn');
    const scMenuBtn = shadow.getElementById('scMenuBtn');
    const scInfoDrawer = shadow.getElementById('scInfoDrawer');
    const scVisitorName = shadow.getElementById('scVisitorName');
    const scVisitorEmail = shadow.getElementById('scVisitorEmail');
    const scSaveInfoBtn = shadow.getElementById('scSaveInfoBtn');
    const scMessages = shadow.getElementById('scMessages');
    const scTyping = shadow.getElementById('scTyping');
    const scInput = shadow.getElementById('scInput');
    const scSendBtn = shadow.getElementById('scSendBtn');
    const scEmojiBtn = shadow.getElementById('scEmojiBtn');
    const scEmojiPop = shadow.getElementById('scEmojiPop');
    const scTitle = shadow.getElementById('scTitle');

    let isOpen = false;
    let unread = 0;
    let config = {
      widget_title: 'Apollo Support',
      welcome_message: '👋 Xin chào! Tôi có thể giúp gì cho bạn?',
      primary_color: '#03a84e',
      quick_replies: []
    };
    let messagesList = [];
    let typingTimeout = null;

    function applyConfig(cfg) {
      if (!cfg) return;
      config = { ...config, ...cfg };
      scTitle.textContent = config.widget_title || 'Support';
      if (config.primary_color) {
        host.style.setProperty('--sc-primary', config.primary_color);
        host.style.setProperty('--sc-primary-dark', config.primary_color);
      }
      renderMessages();
    }

    function toggleWindow(force) {
      isOpen = typeof force === 'boolean' ? force : !isOpen;
      scWindow.classList.toggle('open', isOpen);
      scIconChat.style.display = isOpen ? 'none' : 'block';
      scIconDown.style.display = isOpen ? 'block' : 'none';
      if (isOpen) {
        unread = 0;
        updateBadge();
        scMessages.scrollTop = scMessages.scrollHeight;
        setTimeout(() => scInput.focus(), 150);
      }
    }

    function updateBadge() {
      scBadge.textContent = unread > 9 ? '9+' : String(unread);
      scBadge.classList.toggle('show', unread > 0 && !isOpen);
    }

    function formatTime(iso) {
      try {
        const d = new Date(iso);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch {
        return '';
      }
    }

    function createBubbleRow(senderType, senderName, content, createdAt) {
      const row = document.createElement('div');
      row.className = `sc-msg-row ${senderType}`;

      if (senderType !== 'visitor') {
        const avatar = document.createElement('div');
        avatar.className = 'sc-avatar';
        avatar.textContent = (senderName || 'A').charAt(0).toUpperCase();
        row.appendChild(avatar);
      }

      const col = document.createElement('div');
      col.className = 'sc-msg-col';

      if (senderType !== 'visitor') {
        const nameEl = document.createElement('div');
        nameEl.className = 'sc-sender-name';
        nameEl.textContent = senderName || config.widget_title;
        col.appendChild(nameEl);
      }

      const bubble = document.createElement('div');
      bubble.className = 'sc-bubble';
      bubble.textContent = content;
      col.appendChild(bubble);

      if (createdAt) {
        const timeEl = document.createElement('div');
        timeEl.className = 'sc-time';
        timeEl.textContent = formatTime(createdAt);
        col.appendChild(timeEl);
      }

      row.appendChild(col);
      return row;
    }

    function renderMessages() {
      scMessages.innerHTML = '';

      // Always show welcome greeting at top
      scMessages.appendChild(
        createBubbleRow('bot', config.widget_title || 'Support', config.welcome_message, null)
      );

      if (messagesList.length === 0 && Array.isArray(config.quick_replies) && config.quick_replies.length > 0) {
        const qrWrap = document.createElement('div');
        qrWrap.className = 'sc-quick-replies';
        config.quick_replies.forEach(text => {
          const btn = document.createElement('button');
          btn.className = 'sc-quick-btn';
          btn.textContent = text;
          btn.onclick = () => sendMessage(text);
          qrWrap.appendChild(btn);
        });
        scMessages.appendChild(qrWrap);
      }

      messagesList.forEach(m => {
        scMessages.appendChild(createBubbleRow(m.sender_type, m.sender_name, m.content, m.created_at));
      });

      scMessages.scrollTop = scMessages.scrollHeight;
    }

    // Socket connection
    const visitorId = getOrCreateVisitorId();
    const socket = window.io(serverUrl + '/visitor', {
      transports: ['websocket', 'polling']
    });

    socket.on('connect', () => {
      socket.emit('visitor:init', {
        visitorId,
        pageUrl: window.location.href
      }, (res) => {
        if (!res) return;
        messagesList = res.messages || [];
        if (res.conversation) {
          scVisitorName.value = res.conversation.visitor_name || '';
          scVisitorEmail.value = res.conversation.visitor_email || '';
        }
        applyConfig(res.config);
      });
    });

    socket.on('widget:config_updated', (newCfg) => {
      applyConfig(newCfg);
    });

    socket.on('widget:new_message', (msg) => {
      // Avoid duplicates if already pushed
      if (messagesList.some(m => m.id === msg.id)) return;
      messagesList.push(msg);
      renderMessages();
      if (msg.sender_type !== 'visitor' && !isOpen) {
        unread += 1;
        updateBadge();
        playBeep();
      }
    });

    socket.on('widget:typing', ({ isTyping, senderName }) => {
      scTyping.textContent = `${senderName || 'Nhân viên'} đang nhập...`;
      scTyping.classList.toggle('show', Boolean(isTyping));
    });

    function sendMessage(customText) {
      const text = (typeof customText === 'string' ? customText : scInput.value).trim();
      if (!text) return;
      if (typeof customText !== 'string') {
        scInput.value = '';
      }
      socket.emit('visitor:typing', { isTyping: false });
      socket.emit('visitor:message', { content: text });
    }

    scLauncher.onclick = () => toggleWindow();
    scBackBtn.onclick = () => toggleWindow(false);
    scCloseBtn.onclick = () => toggleWindow(false);
    scMenuBtn.onclick = () => scInfoDrawer.classList.toggle('show');

    scSaveInfoBtn.onclick = () => {
      socket.emit('visitor:update_info', {
        name: scVisitorName.value.trim(),
        email: scVisitorEmail.value.trim()
      }, () => {
        scInfoDrawer.classList.remove('show');
      });
    };

    scSendBtn.onclick = () => sendMessage();
    scInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    scInput.addEventListener('input', () => {
      socket.emit('visitor:typing', { isTyping: true });
      clearTimeout(typingTimeout);
      typingTimeout = setTimeout(() => {
        socket.emit('visitor:typing', { isTyping: false });
      }, 1500);
    });

    scEmojiBtn.onclick = (e) => {
      e.stopPropagation();
      scEmojiPop.classList.toggle('show');
    };
    scEmojiPop.addEventListener('click', (e) => {
      const btn = e.target.closest('.sc-emoji-item');
      if (!btn) return;
      scInput.value += btn.dataset.e;
      scEmojiPop.classList.remove('show');
      scInput.focus();
    });
    shadow.addEventListener('click', (e) => {
      if (!e.target.closest('#scEmojiPop') && !e.target.closest('#scEmojiBtn')) {
        scEmojiPop.classList.remove('show');
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => loadSocketIO(initWidget));
  } else {
    loadSocketIO(initWidget);
  }
})();
