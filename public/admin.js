(() => {
  const TOKEN_KEY = 'samplechat_admin_token';
  const NAV_STATE_KEY = 'samplechat_admin_nav_state';
  let token = localStorage.getItem(TOKEN_KEY) || '';
  let agent = null;
  let socket = null;
  let currentTab = 'inbox';
  let pendingRestoreConvId = null;
  let pendingRestoreTeamRoomId = null;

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
  const navBrandAvatar = document.getElementById('navBrandAvatar');

  const navBtns = document.querySelectorAll('.nav-btn[data-tab]');
  const tabInbox = document.getElementById('tabInbox');
  const tabTeam = document.getElementById('tabTeam');
  const tabAccounts = document.getElementById('tabAccounts');
  const tabSettings = document.getElementById('tabSettings');
  const totalUnreadBadge = document.getElementById('totalUnreadBadge');
  const teamUnreadBadge = document.getElementById('teamUnreadBadge');

  // Team Chat DOM
  let agentsList = [];
  let teamRooms = [];
  let activeTeamRoomId = null;
  let activeTeamMessages = [];
  let teamSearchQuery = '';
  let teamTypingTimeout = null;
  let groupModalMode = 'create'; // 'create' | 'add'

  const openGroupModalBtn = document.getElementById('openGroupModalBtn');
  const teamSidebarTabs = document.getElementById('teamSidebarTabs');
  const teamContactsCount = document.getElementById('teamContactsCount');
  const teamMembersList = document.getElementById('teamMembersList');
  const teamSearchInput = document.getElementById('teamSearchInput');
  const teamRoomList = document.getElementById('teamRoomList');
  let teamSidebarView = 'rooms'; // 'rooms' | 'contacts'
  const teamChatEmpty = document.getElementById('teamChatEmpty');
  const teamChatActive = document.getElementById('teamChatActive');
  const teamMobileBackBtn = document.getElementById('teamMobileBackBtn');
  const teamActiveAvatar = document.getElementById('teamActiveAvatar');
  const teamActiveName = document.getElementById('teamActiveName');
  const teamActiveTag = document.getElementById('teamActiveTag');
  const teamActiveSub = document.getElementById('teamActiveSub');
  const addGroupMemberBtn = document.getElementById('addGroupMemberBtn');
  const deleteTeamRoomBtn = document.getElementById('deleteTeamRoomBtn');
  const teamMessageList = document.getElementById('teamMessageList');
  const teamTypingBar = document.getElementById('teamTypingBar');
  const teamReplyInput = document.getElementById('teamReplyInput');
  const teamSendBtn = document.getElementById('teamSendBtn');
  const teamMentionPopup = document.getElementById('teamMentionPopup');
  const teamEmojiPopup = document.getElementById('teamEmojiPopup');
  const teamEmojiBtn = document.getElementById('teamEmojiBtn');
  const teamEmojiBtn2 = document.getElementById('teamEmojiBtn2');
  const teamLikeBtn = document.getElementById('teamLikeBtn');
  const teamMediaBtn = document.getElementById('teamMediaBtn');
  const teamFileBtn = document.getElementById('teamFileBtn');
  const teamMediaInput = document.getElementById('teamMediaInput');
  const teamFileInput = document.getElementById('teamFileInput');
  const teamMentionBtn = document.getElementById('teamMentionBtn');
  const teamUploadStatus = document.getElementById('teamUploadStatus');
  const teamPendingAttachments = document.getElementById('teamPendingAttachments');
  let pendingTeamFiles = [];
  const toggleTeamInfoBtn = document.getElementById('toggleTeamInfoBtn');
  const teamInfoPanel = document.getElementById('teamInfoPanel');
  const closeTeamInfoBtn = document.getElementById('closeTeamInfoBtn');
  const tipTitle = document.getElementById('tipTitle');
  const tipAvatarWrap = document.getElementById('tipAvatarWrap');
  const tipAvatarEditBtn = document.getElementById('tipAvatarEditBtn');
  const tipGroupAvatarInput = document.getElementById('tipGroupAvatarInput');
  const tipRoomName = document.getElementById('tipRoomName');
  const tipRenameBtn = document.getElementById('tipRenameBtn');
  const tipMuteBtn = document.getElementById('tipMuteBtn');
  const tipMuteIcon = document.getElementById('tipMuteIcon');
  const tipMuteLabel = document.getElementById('tipMuteLabel');
  const tipPinBtn = document.getElementById('tipPinBtn');
  const tipPinLabel = document.getElementById('tipPinLabel');
  const tipAddMemberBtn = document.getElementById('tipAddMemberBtn');
  const tipDeleteGroupBtn = document.getElementById('tipDeleteGroupBtn');
  const tipMembersSection = document.getElementById('tipMembersSection');
  const tipMembersSummary = document.getElementById('tipMembersSummary');
  const tipMembersList = document.getElementById('tipMembersList');
  const tipMediaCount = document.getElementById('tipMediaCount');
  const tipMediaToolbar = document.getElementById('tipMediaToolbar');
  const tipMediaSelectBtn = document.getElementById('tipMediaSelectBtn');
  const tipMediaBulkActions = document.getElementById('tipMediaBulkActions');
  const tipMediaSelectAllBtn = document.getElementById('tipMediaSelectAllBtn');
  const tipMediaDeleteSelBtn = document.getElementById('tipMediaDeleteSelBtn');
  const tipMediaSelCount = document.getElementById('tipMediaSelCount');
  const tipMediaCancelSelBtn = document.getElementById('tipMediaCancelSelBtn');
  const tipMediaGrid = document.getElementById('tipMediaGrid');
  const tipMediaShowAllBtn = document.getElementById('tipMediaShowAllBtn');
  let mediaSelectMode = false;
  let showAllRoomMedia = false;
  let selectedMediaIds = new Set();
  const tipFilesCount = document.getElementById('tipFilesCount');
  const tipFilesList = document.getElementById('tipFilesList');
  const tipLinksCount = document.getElementById('tipLinksCount');
  const tipLinksList = document.getElementById('tipLinksList');

  // Lightbox DOM
  const mediaLightboxModal = document.getElementById('mediaLightboxModal');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const lightboxSub = document.getElementById('lightboxSub');
  const lightboxDownloadBtn = document.getElementById('lightboxDownloadBtn');
  const lightboxDeleteBtn = document.getElementById('lightboxDeleteBtn');
  const lightboxCloseBtn = document.getElementById('lightboxCloseBtn');
  const lightboxStage = document.getElementById('lightboxStage');
  const lightboxPrevBtn = document.getElementById('lightboxPrevBtn');
  const lightboxNextBtn = document.getElementById('lightboxNextBtn');
  const lightboxContent = document.getElementById('lightboxContent');
  let lightboxItems = [];
  let lightboxIndex = 0;

  let teamInfoOpen = window.innerWidth > 1024;
  let pinnedRoomIds = new Set(JSON.parse(localStorage.getItem('samplechat_pinned_rooms') || '[]'));
  let mutedRoomIds = new Set(JSON.parse(localStorage.getItem('samplechat_muted_rooms') || '[]'));

  let mentionMatches = [];
  let mentionActiveIdx = 0;
  let mentionStartPos = -1;

  // Accounts DOM
  const createAccountCard = document.getElementById('createAccountCard');
  const createAccountForm = document.getElementById('createAccountForm');
  const newAccUsername = document.getElementById('newAccUsername');
  const newAccDisplayName = document.getElementById('newAccDisplayName');
  const newAccPassword = document.getElementById('newAccPassword');
  const newAccPhone = document.getElementById('newAccPhone');
  const newAccRole = document.getElementById('newAccRole');
  const newAccRoleCards = document.getElementById('newAccRoleCards');
  const newAccPermSummary = document.getElementById('newAccPermSummary');
  const newAccPermGrid = document.getElementById('newAccPermGrid');
  const createAccountError = document.getElementById('createAccountError');
  const createAccountOk = document.getElementById('createAccountOk');
  const accountsCount = document.getElementById('accountsCount');
  const accountsSearchInput = document.getElementById('accountsSearchInput');
  const accountsRoleFilter = document.getElementById('accountsRoleFilter');
  const accountsList = document.getElementById('accountsList');

  // Permission Modal DOM
  const permModal = document.getElementById('permModal');
  const permModalTitle = document.getElementById('permModalTitle');
  const closePermModalBtn = document.getElementById('closePermModalBtn');
  const cancelPermModalBtn = document.getElementById('cancelPermModalBtn');
  const permModalForm = document.getElementById('permModalForm');
  const permModalRole = document.getElementById('permModalRole');
  const permModalRoleCards = document.getElementById('permModalRoleCards');
  const permModalSummary = document.getElementById('permModalSummary');
  const permModalGrid = document.getElementById('permModalGrid');
  const permModalError = document.getElementById('permModalError');
  let editingPermAgentId = null;

  // Edit Account Info Modal DOM
  const editAccountModal = document.getElementById('editAccountModal');
  const editAccountTitle = document.getElementById('editAccountTitle');
  const closeEditAccountBtn = document.getElementById('closeEditAccountBtn');
  const cancelEditAccountBtn = document.getElementById('cancelEditAccountBtn');
  const editAccountForm = document.getElementById('editAccountForm');
  const editAccUsername = document.getElementById('editAccUsername');
  const editAccDisplayName = document.getElementById('editAccDisplayName');
  const editAccPhone = document.getElementById('editAccPhone');
  const editAccPassword = document.getElementById('editAccPassword');
  const editAccAvatarPreview = document.getElementById('editAccAvatarPreview');
  const editAccAvatarBtn = document.getElementById('editAccAvatarBtn');
  const editAccAvatarClearBtn = document.getElementById('editAccAvatarClearBtn');
  const editAccAvatarInput = document.getElementById('editAccAvatarInput');
  const editAccountError = document.getElementById('editAccountError');
  let editingInfoAgentId = null;
  let editingAccAvatarUrl = '';

  // My Profile Modal DOM
  const openProfileBtn = document.getElementById('openProfileBtn');
  const profileModal = document.getElementById('profileModal');
  const closeProfileModalBtn = document.getElementById('closeProfileModalBtn');
  const cancelProfileModalBtn = document.getElementById('cancelProfileModalBtn');
  const profileModalForm = document.getElementById('profileModalForm');
  const profileUsername = document.getElementById('profileUsername');
  const profileDisplayName = document.getElementById('profileDisplayName');
  const profilePhone = document.getElementById('profilePhone');
  const profileCurrentPass = document.getElementById('profileCurrentPass');
  const profileNewPass = document.getElementById('profileNewPass');
  const profileAvatarPreview = document.getElementById('profileAvatarPreview');
  const profileAvatarBtn = document.getElementById('profileAvatarBtn');
  const profileAvatarClearBtn = document.getElementById('profileAvatarClearBtn');
  const profileAvatarInput = document.getElementById('profileAvatarInput');
  const profileModalError = document.getElementById('profileModalError');
  let editingProfileAvatarUrl = '';

  // Group Modal DOM
  const groupModal = document.getElementById('groupModal');
  const groupModalTitle = document.getElementById('groupModalTitle');
  const closeGroupModalBtn = document.getElementById('closeGroupModalBtn');
  const cancelGroupModalBtn = document.getElementById('cancelGroupModalBtn');
  const groupModalForm = document.getElementById('groupModalForm');
  const groupNameWrap = document.getElementById('groupNameWrap');
  const groupNameInput = document.getElementById('groupNameInput');
  const groupMemberSearch = document.getElementById('groupMemberSearch');
  const groupSelectedCount = document.getElementById('groupSelectedCount');
  const groupMembersCheckList = document.getElementById('groupMembersCheckList');
  const groupModalError = document.getElementById('groupModalError');
  const submitGroupModalBtn = document.getElementById('submitGroupModalBtn');
  let selectedGroupMemberIds = new Set();

  // Edit Group Info Modal DOM
  const editGroupModal = document.getElementById('editGroupModal');
  const closeEditGroupBtn = document.getElementById('closeEditGroupBtn');
  const cancelEditGroupBtn = document.getElementById('cancelEditGroupBtn');
  const editGroupForm = document.getElementById('editGroupForm');
  const editGroupAvatarPreview = document.getElementById('editGroupAvatarPreview');
  const editGroupAvatarBtn = document.getElementById('editGroupAvatarBtn');
  const editGroupAvatarClearBtn = document.getElementById('editGroupAvatarClearBtn');
  const editGroupAvatarInput = document.getElementById('editGroupAvatarInput');
  const editGroupNameInput = document.getElementById('editGroupNameInput');
  const editGroupError = document.getElementById('editGroupError');
  let editingGroupAvatarUrl = '';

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

  const PERM_LABELS = {
    manage_inbox: 'Hộp thư',
    delete_conversation: 'Xoá chat',
    delete_message: 'Xoá tin nhắn',
    manage_team: 'Nội bộ',
    manage_widget: 'Widget',
    manage_accounts: 'Tài khoản'
  };

  function hasPerm(key) {
    if (!agent) return false;
    if (agent.role === 'admin') return true;
    return Boolean(agent.permissions && agent.permissions[key]);
  }

  function applyPermissionsUI() {
    const tabMap = {
      inbox: hasPerm('manage_inbox'),
      team: hasPerm('manage_team'),
      accounts: hasPerm('manage_accounts'),
      settings: hasPerm('manage_widget')
    };

    let firstVisibleBtn = null;
    let activeStillVisible = false;
    navBtns.forEach(btn => {
      const allowed = Boolean(tabMap[btn.dataset.tab]);
      btn.style.display = allowed ? 'flex' : 'none';
      if (allowed && !firstVisibleBtn) firstVisibleBtn = btn;
      if (allowed && btn.classList.contains('active')) activeStillVisible = true;
    });

    if (!activeStillVisible && firstVisibleBtn) {
      firstVisibleBtn.click();
    }

    deleteConvBtn.style.display = hasPerm('delete_conversation') ? 'inline-block' : 'none';
    createAccountCard.style.display = hasPerm('manage_accounts') ? 'block' : 'none';
  }

  function saveNavState() {
    if (!agent) return;
    const state = {
      tab: currentTab,
      activeConvId,
      activeTeamRoomId,
      teamSidebarView,
      currentFilter,
      teamInfoOpen
    };
    localStorage.setItem(NAV_STATE_KEY, JSON.stringify(state));
  }

  function loadSavedNavState() {
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    try {
      return JSON.parse(localStorage.getItem(NAV_STATE_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function updateNavBrandAvatar() {
    if (!navBrandAvatar || !agent) return;
    const name = agent.display_name || agent.username || 'A';
    navBrandAvatar.innerHTML = avatarContent(agent.avatar_url, name.charAt(0).toUpperCase());
    navBrandAvatar.title = `${name} (@${agent.username}) — Bấm để sửa hồ sơ`;
  }

  function showApp() {
    loginScreen.style.display = 'none';
    appShell.style.display = 'flex';
    agentDisplay.textContent = agent.display_name || agent.username;
    updateNavBrandAvatar();

    const saved = loadSavedNavState();
    if (typeof saved.teamInfoOpen === 'boolean') {
      teamInfoOpen = saved.teamInfoOpen;
    }
    if (saved.currentFilter && ['all', 'unread', 'open', 'closed'].includes(saved.currentFilter)) {
      currentFilter = saved.currentFilter;
      document.querySelectorAll('.filter-btn[data-status]').forEach(b => {
        b.classList.toggle('active', b.dataset.status === currentFilter);
      });
    }
    if (saved.teamSidebarView && ['rooms', 'contacts'].includes(saved.teamSidebarView)) {
      setTeamSidebarView(saved.teamSidebarView, false);
    }
    pendingRestoreConvId = saved.activeConvId ? Number(saved.activeConvId) : null;
    pendingRestoreTeamRoomId = saved.activeTeamRoomId ? Number(saved.activeTeamRoomId) : null;

    if (saved.tab) {
      const targetBtn = document.querySelector(`.nav-btn[data-tab="${saved.tab}"]`);
      if (targetBtn) targetBtn.click();
    }

    applyPermissionsUI();
    connectSocket();
    if (hasPerm('manage_inbox')) loadConversations();
    if (hasPerm('manage_widget')) loadSettings();
    loadAgents();
    if (hasPerm('manage_team')) loadTeamRooms();
    loadStickers();
  }

  function logout() {
    token = '';
    agent = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(NAV_STATE_KEY);
    history.replaceState(null, '', window.location.pathname);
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
      currentTab = tab;
      tabInbox.style.display = tab === 'inbox' ? 'flex' : 'none';
      tabTeam.style.display = tab === 'team' ? 'flex' : 'none';
      tabAccounts.style.display = tab === 'accounts' ? 'block' : 'none';
      tabSettings.style.display = tab === 'settings' ? 'block' : 'none';
      saveNavState();
      if (tab === 'inbox' && activeConvId && socket) {
        socket.emit('agent:mark_read', { conversationId: activeConvId });
      } else if (tab === 'team') {
        loadAgents();
        loadTeamRooms();
        if (activeTeamRoomId && socket) {
          socket.emit('internal:mark_read', { roomId: activeTeamRoomId });
        }
      } else if (tab === 'accounts') {
        loadAgents();
      }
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
      const isMobile = window.innerWidth <= 768;
      const isFocused = document.hasFocus() && !document.hidden;
      const isViewingInbox = isFocused && currentTab === 'inbox' && activeConvId === conversation.id && (!isMobile || appShell.classList.contains('mobile-chat-open'));

      if (activeConvId === conversation.id) {
        if (!activeMessages.some(m => m.id === message.id)) {
          activeMessages.push(message);
          renderMessages();
        }
        if (message.sender_type === 'visitor' && isViewingInbox) {
          socket.emit('agent:mark_read', { conversationId: conversation.id });
        }
      }
      if (message.sender_type === 'visitor') {
        playNotifySound();
        if (!isViewingInbox) {
          showToast(conversation, message);
        }
        if (!isFocused) {
          showBrowserNotification(conversation, message);
        }
      }
    });

    socket.on('agent:visitor_typing', ({ conversationId, isTyping }) => {
      if (activeConvId === conversationId) {
        visitorTypingBar.style.display = isTyping ? 'block' : 'none';
      }
    });

    // Online agents & internal chat events
    socket.on('agent:online_list', (onlineIds, lastSeenMap) => {
      const set = new Set(onlineIds || []);
      const seenMap = lastSeenMap && typeof lastSeenMap === 'object' ? lastSeenMap : null;
      agentsList = agentsList.map(a => ({
        ...a,
        online: set.has(a.id),
        last_seen_at: (seenMap && seenMap[a.id]) ? seenMap[a.id] : (a.last_seen_at || '')
      }));
      teamRooms = teamRooms.map(r => ({
        ...r,
        members: (r.members || []).map(m => ({
          ...m,
          online: set.has(m.id),
          last_seen_at: (seenMap && seenMap[m.id]) ? seenMap[m.id] : (m.last_seen_at || '')
        }))
      }));
      renderTeamMembers();
      renderTeamRooms();
      renderAccounts();
      if (activeTeamRoomId) {
        const current = teamRooms.find(r => r.id === activeTeamRoomId);
        if (current) updateTeamActiveHeader(current);
      }
    });

    socket.on('agent:accounts_changed', () => {
      loadAgents();
      loadTeamRooms();
    });

    socket.on('internal:stickers_updated', () => {
      loadStickers();
    });

    socket.on('agent:self_updated', (updatedSelf) => {
      if (updatedSelf && agent && updatedSelf.id === agent.id) {
        agent = updatedSelf;
        agentDisplay.textContent = agent.display_name || agent.username;
        updateNavBrandAvatar();
        applyPermissionsUI();
      }
    });

    socket.on('internal:room_updated', (room) => {
      upsertTeamRoom(room);
    });

    socket.on('internal:room_deleted', ({ id }) => {
      teamRooms = teamRooms.filter(r => r.id !== id);
      if (activeTeamRoomId === id) {
        activeTeamRoomId = null;
        renderTeamActiveChat();
      }
      renderTeamRooms();
    });

    socket.on('internal:message_deleted', ({ roomId, messageId, room }) => {
      if (room) upsertTeamRoom(room);
      if (activeTeamRoomId === roomId) {
        activeTeamMessages = activeTeamMessages.filter(m => m.id !== messageId);
        renderTeamMessages();
        if (mediaLightboxModal.style.display !== 'none') {
          lightboxItems = getRoomMediaItems();
          if (lightboxItems.length === 0) {
            closeMediaLightbox();
          } else {
            lightboxIndex = Math.min(lightboxIndex, lightboxItems.length - 1);
            renderLightbox();
          }
        }
      }
    });

    socket.on('internal:message_recalled', ({ roomId, message, room }) => {
      if (room) upsertTeamRoom(room);
      if (activeTeamRoomId === roomId && message) {
        const idx = activeTeamMessages.findIndex(m => m.id === message.id);
        if (idx >= 0) {
          activeTeamMessages[idx] = message;
          renderTeamMessages();
        }
      }
    });

    socket.on('internal:new_message', ({ room, message }) => {
      upsertTeamRoom(room);
      const isMobile = window.innerWidth <= 768;
      const isFocused = document.hasFocus() && !document.hidden;
      const isViewingTeam = isFocused && currentTab === 'team' && activeTeamRoomId === room.id && (!isMobile || appShell.classList.contains('mobile-team-open'));

      if (activeTeamRoomId === room.id) {
        if (!activeTeamMessages.some(m => m.id === message.id)) {
          activeTeamMessages.push(message);
          renderTeamMessages();
        }
        if (message.sender_id !== agent.id && isViewingTeam) {
          socket.emit('internal:mark_read', { roomId: room.id });
        }
      }
      if (message.sender_id !== agent.id && !mutedRoomIds.has(room.id)) {
        playNotifySound();
        if (!isViewingTeam) {
          showTeamToast(room, message);
        }
        if (!isFocused && 'Notification' in window && Notification.permission === 'granted') {
          const info = getRoomDisplayInfo(room);
          const n = new Notification(`👥 ${room.type === 'group' ? info.name : message.sender_name}`, {
            body: message.content || 'Đã gửi tệp đính kèm',
            icon: '/icon-192.png',
            tag: `team-${room.id}`
          });
          n.onclick = () => {
            window.focus();
            document.querySelector('.nav-btn[data-tab="team"]').click();
            selectTeamRoom(room.id);
            n.close();
          };
        }
      }
    });

    socket.on('internal:typing', ({ roomId, isTyping, senderName }) => {
      if (activeTeamRoomId === roomId) {
        teamTypingBar.textContent = `${senderName} đang nhập tin nhắn...`;
        teamTypingBar.style.display = isTyping ? 'block' : 'none';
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
    if (currentFilter === 'open' || currentFilter === 'closed') params.set('status', currentFilter);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    conversations = await api(`/api/conversations?${params.toString()}`);
    renderConvList();
    if (pendingRestoreConvId) {
      const targetId = pendingRestoreConvId;
      pendingRestoreConvId = null;
      if (conversations.some(c => c.id === targetId)) {
        selectConversation(targetId);
      }
    }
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

  function updateDocumentTitle() {
    const inboxUnread = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);
    const teamUnread = teamRooms.reduce((sum, r) => sum + (r.unread_count || 0), 0);
    const total = inboxUnread + teamUnread;
    document.title = total > 0 ? `(${total}) Tin nhắn mới - Chat` : baseTitle;
  }

  function renderConvList() {
    const totalUnread = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);
    totalUnreadBadge.textContent = totalUnread > 99 ? '99+' : String(totalUnread);
    totalUnreadBadge.style.display = totalUnread > 0 ? 'flex' : 'none';
    const unreadFilterCount = document.getElementById('unreadFilterCount');
    if (unreadFilterCount) {
      unreadFilterCount.textContent = totalUnread > 0 ? ` (${totalUnread > 99 ? '99+' : totalUnread})` : '';
    }
    updateDocumentTitle();

    const filtered = conversations.filter(c => {
      if (currentFilter === 'unread' && !(c.unread_count > 0)) return false;
      if ((currentFilter === 'open' || currentFilter === 'closed') && c.status !== currentFilter) return false;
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
      const hasUnread = (conv.unread_count || 0) > 0;
      item.className = `conv-item ${conv.id === activeConvId ? 'active' : ''} ${hasUnread ? 'has-unread' : ''}`;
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
    saveNavState();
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
      if (!btn.dataset.status) return;
      document.querySelectorAll('.filter-btn[data-status]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.status;
      saveNavState();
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

  // Mobile & Notification controls
  mobileBackBtn.onclick = () => {
    appShell.classList.remove('mobile-chat-open');
    visitorPanel.classList.remove('mobile-show');
  };

  mobileInfoBtn.onclick = () => {
    visitorPanel.classList.toggle('mobile-show');
  };

  const BELL_ON_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
  const BELL_OFF_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  function updateNotifyBtnUI() {
    if (!('Notification' in window)) {
      notifyToggleBtn.style.display = 'none';
      return;
    }
    if (Notification.permission === 'granted') {
      notifyIcon.innerHTML = BELL_ON_SVG;
      notifyLabel.textContent = 'Đã bật';
    } else if (Notification.permission === 'denied') {
      notifyIcon.innerHTML = BELL_OFF_SVG;
      notifyLabel.textContent = 'Bị chặn';
    } else {
      notifyIcon.innerHTML = BELL_ON_SVG;
      notifyLabel.textContent = 'Thông báo';
    }
  }
  updateNotifyBtnUI();

  const markActiveInboxRead = () => {
    if (!socket || !agent || currentTab !== 'inbox' || !activeConvId) return;
    const conv = conversations.find(c => c.id === activeConvId);
    if (conv && conv.unread_count > 0) {
      socket.emit('agent:mark_read', { conversationId: activeConvId });
    }
  };
  const markActiveTeamRead = () => {
    if (!socket || !agent || currentTab !== 'team' || !activeTeamRoomId) return;
    const room = teamRooms.find(r => r.id === activeTeamRoomId);
    if (room && room.unread_count > 0) {
      socket.emit('internal:mark_read', { roomId: activeTeamRoomId });
    }
  };
  replyInput.addEventListener('focus', markActiveInboxRead);
  messageListEl.addEventListener('click', markActiveInboxRead);
  teamReplyInput.addEventListener('focus', markActiveTeamRead);
  teamMessageList.addEventListener('click', markActiveTeamRead);

  notifyToggleBtn.onclick = async () => {
    if (!('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    updateNotifyBtnUI();
    if (perm === 'granted') {
      playNotifySound();
      new Notification('Chat Admin', {
        body: 'Đã bật thông báo tin nhắn mới!',
        icon: '/icon-192.png'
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
    } catch (_) { }
  }

  function showToast(conv, msg) {
    toastConvId = conv.id;
    toastTitle.textContent = `Tin nhắn mới từ ${conv.visitor_name}`;
    toastMsg.textContent = msg.content;
    toastBanner.style.display = 'flex';
    toastBanner.onclick = () => {
      toastBanner.style.display = 'none';
      if (toastConvId) {
        document.querySelector('.nav-btn[data-tab="inbox"]').click();
        selectConversation(toastConvId);
      }
    };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.style.display = 'none';
    }, 5000);
  }

  function showBrowserNotification(conv, msg) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const n = new Notification(`💬 ${conv.visitor_name}`, {
      body: msg.content,
      icon: '/icon-192.png',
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

  // ---------------- TEAM CHAT & ADMIN ACCOUNTS ----------------

  async function loadAgents() {
    try {
      agentsList = await api('/api/agents');
      renderTeamMembers();
      renderAccounts();
    } catch (_) { }
  }

  async function loadTeamRooms() {
    try {
      teamRooms = await api('/api/internal/rooms');
      renderTeamRooms();
      if (pendingRestoreTeamRoomId) {
        const targetId = pendingRestoreTeamRoomId;
        pendingRestoreTeamRoomId = null;
        if (teamRooms.some(r => r.id === targetId)) {
          selectTeamRoom(targetId);
        }
      }
    } catch (_) { }
  }

  function avatarContent(avatarUrl, fallback) {
    if (avatarUrl) {
      return `<img class="avatar-img" src="${escapeHtml(avatarUrl)}" alt="Avatar" />`;
    }
    return escapeHtml(fallback || 'A');
  }

  async function uploadImageFile(file) {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': file.type || 'image/png',
        'x-filename': encodeURIComponent(file.name || 'avatar.png'),
        'x-mimetype': file.type || 'image/png'
      },
      body: file
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Tải ảnh thất bại');
    return data.url;
  }

  function formatOfflineDuration(lastSeenAt) {
    if (!lastSeenAt) return 'Offline';
    const ts = new Date(lastSeenAt).getTime();
    if (Number.isNaN(ts)) return 'Offline';
    const diffMs = Math.max(0, Date.now() - ts);
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Vừa xong';
    if (mins < 60) return `${mins} phút trước`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} giờ trước`;
    const days = Math.floor(hours / 24);
    return `${days} ngày trước`;
  }

  function getRoomDisplayInfo(room) {
    if (!room) return { name: '', initial: 'A', avatarUrl: '', online: false, lastSeenAt: '', sub: '' };
    if (room.type === 'group') {
      const names = (room.members || []).map(m => m.display_name).join(', ');
      return {
        name: room.name || 'Nhóm chat',
        initial: '👥',
        avatarUrl: room.avatar_url || '',
        online: (room.members || []).some(m => m.id !== agent.id && m.online),
        lastSeenAt: '',
        sub: `${(room.members || []).length} thành viên: ${names}`
      };
    }
    const other = (room.members || []).find(m => m.id !== agent.id) || (room.members || [])[0];
    const name = other ? other.display_name : 'Admin';
    return {
      name,
      initial: name.charAt(0).toUpperCase(),
      avatarUrl: (other && other.avatar_url) || '',
      online: Boolean(other && other.online),
      lastSeenAt: (other && other.last_seen_at) || '',
      sub: other ? `@${other.username} • ${other.role === 'admin' ? 'Admin' : 'Nhân viên'}` : ''
    };
  }

  function upsertTeamRoom(room) {
    if (!room) return;
    const idx = teamRooms.findIndex(r => r.id === room.id);
    if (idx >= 0) {
      teamRooms[idx] = room;
    } else {
      teamRooms.unshift(room);
    }
    teamRooms.sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at));
    renderTeamRooms();
    if (activeTeamRoomId === room.id) {
      updateTeamActiveHeader(room);
    }
  }

  function setTeamSidebarView(view, shouldSave = true) {
    teamSidebarView = view;
    if (teamSidebarTabs) {
      teamSidebarTabs.querySelectorAll('.filter-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.teamView === view);
      });
    }
    teamRoomList.style.display = view === 'rooms' ? 'block' : 'none';
    teamMembersList.style.display = view === 'contacts' ? 'block' : 'none';
    if (shouldSave) saveNavState();
  }

  if (teamSidebarTabs) {
    teamSidebarTabs.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => setTeamSidebarView(btn.dataset.teamView));
    });
  }

  function renderTeamMembers() {
    const others = agentsList
      .filter(a => a.id !== agent.id)
      .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)) || (a.display_name || '').localeCompare(b.display_name || ''));

    if (teamContactsCount) teamContactsCount.textContent = String(others.length);

    const q = teamSearchQuery.trim().toLowerCase();
    const filtered = others.filter(a =>
      !q || (a.display_name || '').toLowerCase().includes(q) || (a.username || '').toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      teamMembersList.innerHTML = `<div style="padding:24px;text-align:center;color:#9ca3af;font-size:13px;">${others.length === 0 ? 'Chưa có thành viên nào khác' : 'Không tìm thấy thành viên phù hợp'}</div>`;
      return;
    }

    teamMembersList.innerHTML = '';
    filtered.forEach(a => {
      const item = document.createElement('div');
      item.className = 'conv-item';
      item.onclick = () => openDirectChat(a.id);
      const roleLabel = a.role === 'admin' ? 'Admin' : 'Nhân viên';
      item.innerHTML = `
        <div class="conv-avatar">
          ${avatarContent(a.avatar_url, (a.display_name || a.username).charAt(0).toUpperCase())}
          <span class="online-dot ${a.online ? 'on' : ''}"></span>
        </div>
        <div class="conv-body">
          <div class="conv-top">
            <span class="conv-name">${escapeHtml(a.display_name)}</span>
            <span class="role-badge ${a.role === 'admin' ? 'admin' : 'agent'}">${roleLabel}</span>
          </div>
          <div class="conv-bottom">
            <span class="conv-preview">@${escapeHtml(a.username)} • ${a.online ? 'Đang online' : formatOfflineDuration(a.last_seen_at)}</span>
          </div>
        </div>
      `;
      teamMembersList.appendChild(item);
    });
  }

  function renderTeamRooms() {
    const totalTeamUnread = teamRooms.reduce((sum, r) => sum + (r.unread_count || 0), 0);
    teamUnreadBadge.textContent = totalTeamUnread > 99 ? '99+' : String(totalTeamUnread);
    teamUnreadBadge.style.display = totalTeamUnread > 0 ? 'flex' : 'none';
    updateDocumentTitle();

    const q = teamSearchQuery.trim().toLowerCase();
    const filtered = teamRooms.filter(r => {
      if (r.type === 'direct' && !(r.last_message && r.last_message.trim())) return false;
      if (!q) return true;
      const info = getRoomDisplayInfo(r);
      return info.name.toLowerCase().includes(q) || (r.last_message || '').toLowerCase().includes(q);
    }).sort((a, b) => {
      const pa = pinnedRoomIds.has(a.id) ? 1 : 0;
      const pb = pinnedRoomIds.has(b.id) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return new Date(b.last_message_at) - new Date(a.last_message_at);
    });

    if (filtered.length === 0) {
      teamRoomList.innerHTML = '<div style="padding:24px;text-align:center;color:#9ca3af;font-size:13px;">Chưa có cuộc trò chuyện nội bộ nào</div>';
      return;
    }

    teamRoomList.innerHTML = '';
    filtered.forEach(room => {
      const info = getRoomDisplayInfo(room);
      const isPinned = pinnedRoomIds.has(room.id);
      const isMuted = mutedRoomIds.has(room.id);
      const hasUnread = (room.unread_count || 0) > 0;
      const item = document.createElement('div');
      item.className = `conv-item ${room.id === activeTeamRoomId ? 'active' : ''} ${hasUnread ? 'has-unread' : ''}`;
      item.onclick = () => selectTeamRoom(room.id);
      item.innerHTML = `
        <div class="conv-avatar">
          ${avatarContent(info.avatarUrl, info.initial)}
          <span class="online-dot ${info.online ? 'on' : ''}"></span>
        </div>
        <div class="conv-body">
          <div class="conv-top">
            <span class="conv-name">${isPinned ? '📌 ' : ''}${escapeHtml(info.name)}${isMuted ? ' 🔕' : ''}</span>
            <span class="conv-time">${formatShortTime(room.last_message_at)}</span>
          </div>
          <div class="conv-bottom">
            <span class="conv-preview">${escapeHtml(room.last_message || (room.type === 'group' ? 'Nhóm chat mới' : 'Bắt đầu trò chuyện...'))}</span>
            ${room.unread_count > 0 ? `<span class="conv-unread">${room.unread_count}</span>` : ''}
          </div>
        </div>
      `;
      teamRoomList.appendChild(item);
    });
  }

  async function openDirectChat(targetAgentId) {
    const room = await api('/api/internal/rooms/direct', {
      method: 'POST',
      body: JSON.stringify({ targetAgentId })
    });
    upsertTeamRoom(room);
    document.querySelector('.nav-btn[data-tab="team"]').click();
    setTeamSidebarView('rooms');
    await selectTeamRoom(room.id);
  }

  async function selectTeamRoom(roomId) {
    activeTeamRoomId = roomId;
    mediaSelectMode = false;
    showAllRoomMedia = false;
    selectedMediaIds.clear();
    clearPendingTeamFiles();
    saveNavState();
    teamTypingBar.style.display = 'none';
    appShell.classList.add('mobile-team-open');
    renderTeamRooms();

    const data = await api(`/api/internal/rooms/${roomId}/messages`);
    activeTeamMessages = data.messages || [];
    upsertTeamRoom(data.room);
    renderTeamActiveChat(data.room);
  }

  function updateTeamActiveHeader(room) {
    if (!room) return;
    const info = getRoomDisplayInfo(room);
    teamActiveAvatar.innerHTML = avatarContent(info.avatarUrl, info.initial);
    teamActiveName.textContent = info.name;
    teamActiveTag.textContent = room.type === 'group' ? 'Nhóm' : (info.online ? 'Online' : formatOfflineDuration(info.lastSeenAt));
    teamActiveTag.className = `status-tag ${room.type === 'group' || info.online ? 'online' : 'offline'}`;
    teamActiveSub.textContent = info.sub;
    teamReplyInput.placeholder = `Nhập @, tin nhắn tới ${info.name}`;

    const isGroup = room.type === 'group';
    addGroupMemberBtn.style.display = isGroup ? 'flex' : 'none';
    deleteTeamRoomBtn.style.display = isGroup && (agent.role === 'admin' || room.created_by === agent.id) ? 'inline-block' : 'none';
    renderTeamInfoPanel(room);
  }

  function renderTeamActiveChat(room) {
    if (!activeTeamRoomId) {
      teamChatEmpty.style.display = 'flex';
      teamChatActive.style.display = 'none';
      teamInfoPanel.style.display = 'none';
      return;
    }
    teamChatEmpty.style.display = 'none';
    teamChatActive.style.display = 'flex';
    const target = room || teamRooms.find(r => r.id === activeTeamRoomId);
    updateTeamActiveHeader(target);
    renderTeamMessages();
    renderTeamInfoPanel(target);
  }

  function saveRoomPrefs() {
    localStorage.setItem('samplechat_pinned_rooms', JSON.stringify(Array.from(pinnedRoomIds)));
    localStorage.setItem('samplechat_muted_rooms', JSON.stringify(Array.from(mutedRoomIds)));
  }

  function renderTeamInfoPanel(room) {
    if (!activeTeamRoomId || !room || !teamInfoOpen) {
      teamInfoPanel.style.display = 'none';
      toggleTeamInfoBtn.classList.remove('active');
      return;
    }
    teamInfoPanel.style.display = 'flex';
    toggleTeamInfoBtn.classList.add('active');

    const isGroup = room.type === 'group';
    const info = getRoomDisplayInfo(room);
    tipTitle.textContent = isGroup ? 'Thông tin nhóm' : 'Thông tin hội thoại';
    tipRoomName.textContent = info.name;
    tipRenameBtn.style.display = isGroup ? 'inline-flex' : 'none';
    tipAddMemberBtn.style.display = isGroup ? 'flex' : 'none';
    tipDeleteGroupBtn.style.display = isGroup && (agent.role === 'admin' || room.created_by === agent.id) ? 'flex' : 'none';
    tipMembersSection.style.display = isGroup ? 'block' : 'none';

    // Avatar collage for groups (or custom group avatar), single avatar for 1-1
    tipAvatarEditBtn.style.display = isGroup ? 'flex' : 'none';
    if (isGroup && room.avatar_url) {
      tipAvatarWrap.innerHTML = `<div class="tip-single-avatar">${avatarContent(room.avatar_url, '👥')}</div>`;
    } else if (isGroup) {
      const members = (room.members || []).slice(0, 4);
      tipAvatarWrap.innerHTML = `<div class="tip-collage">${members.map(m =>
        `<div class="tip-collage-item">${avatarContent(m.avatar_url, (m.display_name || m.username).charAt(0).toUpperCase())}</div>`
      ).join('')}</div>`;
    } else {
      tipAvatarWrap.innerHTML = `<div class="tip-single-avatar">${avatarContent(info.avatarUrl, info.initial)}</div>`;
    }

    // Mute & Pin state
    const isMuted = mutedRoomIds.has(room.id);
    tipMuteBtn.classList.toggle('active', isMuted);
    tipMuteIcon.innerHTML = isMuted
      ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
      : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
    tipMuteLabel.textContent = isMuted ? 'Bật thông báo' : 'Tắt thông báo';

    const isPinned = pinnedRoomIds.has(room.id);
    tipPinBtn.classList.toggle('active', isPinned);
    tipPinLabel.textContent = isPinned ? 'Bỏ ghim' : 'Ghim hội thoại';

    // Members list
    if (isGroup) {
      const members = room.members || [];
      tipMembersSummary.innerHTML = `👥 <span>${members.length} thành viên</span>`;
      tipMembersList.innerHTML = '';
      const canKick = agent.role === 'admin' || room.created_by === agent.id;
      members.forEach(m => {
        const mRow = document.createElement('div');
        mRow.className = 'tip-member-row';
        const isMe = m.id === agent.id;
        mRow.innerHTML = `
          <div class="tip-member-left">
            <div class="conv-avatar" style="width:28px;height:28px;font-size:11.5px;">
              ${avatarContent(m.avatar_url, (m.display_name || m.username).charAt(0).toUpperCase())}
              <span class="online-dot ${m.online ? 'on' : ''}"></span>
            </div>
            <div style="min-width:0;">
              <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(m.display_name)}${isMe ? ' (Bạn)' : ''}</div>
              <div style="font-size:11px;color:#6b7280;">@${escapeHtml(m.username)}</div>
            </div>
          </div>
          ${canKick && !isMe ? `<button type="button" class="tip-member-kick" title="Mời khỏi nhóm">✕</button>` : ''}
        `;
        const kickBtn = mRow.querySelector('.tip-member-kick');
        if (kickBtn) {
          kickBtn.onclick = async () => {
            if (!confirm(`Xoá ${m.display_name} khỏi nhóm?`)) return;
            await api(`/api/internal/rooms/${room.id}/members/${m.id}`, { method: 'DELETE' });
          };
        }
        tipMembersList.appendChild(mRow);
      });
    }

    // Extract Media (images & videos excluding stickers), Files, and Links from activeTeamMessages
    const mediaMsgs = getRoomMediaItems();
    const deletableMsgs = hasPerm('delete_message') ? mediaMsgs : [];
    tipMediaCount.textContent = mediaMsgs.length ? `(${mediaMsgs.length})` : '';

    if (deletableMsgs.length > 0) {
      tipMediaToolbar.style.display = 'flex';
      tipMediaSelectBtn.style.display = mediaSelectMode ? 'none' : 'inline-block';
      tipMediaBulkActions.style.display = mediaSelectMode ? 'flex' : 'none';
      tipMediaSelCount.textContent = String(selectedMediaIds.size);
    } else {
      mediaSelectMode = false;
      selectedMediaIds.clear();
      tipMediaToolbar.style.display = 'none';
    }

    if (mediaMsgs.length === 0) {
      tipMediaGrid.style.display = 'block';
      tipMediaGrid.innerHTML = '<div class="tip-empty-note">Chưa có Ảnh/Video nào trong hội thoại</div>';
      if (tipMediaShowAllBtn) tipMediaShowAllBtn.style.display = 'none';
    } else {
      tipMediaGrid.style.display = 'grid';
      tipMediaGrid.innerHTML = '';
      const visibleMedia = showAllRoomMedia ? mediaMsgs : mediaMsgs.slice(0, 12);
      const formatMediaDateGroup = (dateStr) => {
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return 'Khác';
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const itemStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const diffDays = Math.round((todayStart - itemStart) / 86400000);
        if (diffDays === 0) return 'Hôm nay';
        if (diffDays === 1) return 'Hôm qua';
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        return `${dd}/${mm}/${d.getFullYear()}`;
      };
      let lastDateLabel = '';
      visibleMedia.forEach(m => {
        const dateLabel = formatMediaDateGroup(m.created_at);
        if (dateLabel !== lastDateLabel) {
          lastDateLabel = dateLabel;
          const dateEl = document.createElement('div');
          dateEl.className = 'tip-media-date-label';
          dateEl.textContent = dateLabel;
          tipMediaGrid.appendChild(dateEl);
        }
        const canDelete = hasPerm('delete_message');
        const isSelected = selectedMediaIds.has(m.id);
        const wrap = document.createElement('div');
        wrap.className = `tip-media-item${mediaSelectMode && canDelete ? ' selecting' : ''}${isSelected ? ' selected' : ''}`;

        const handleMediaClick = () => {
          if (mediaSelectMode) {
            if (!canDelete) return;
            if (selectedMediaIds.has(m.id)) selectedMediaIds.delete(m.id);
            else selectedMediaIds.add(m.id);
            renderTeamInfoPanel(room);
          } else {
            openMediaLightbox(m.id);
          }
        };

        if (m.msg_type === 'image') {
          const img = document.createElement('img');
          img.className = 'tip-media-thumb';
          img.src = m.file_url;
          img.alt = m.file_name || 'Ảnh';
          img.onclick = handleMediaClick;
          wrap.appendChild(img);
        } else {
          const vid = document.createElement('video');
          vid.className = 'tip-media-thumb';
          vid.src = m.file_url;
          vid.onclick = handleMediaClick;
          wrap.appendChild(vid);
        }

        if (mediaSelectMode && canDelete) {
          const checkBadge = document.createElement('span');
          checkBadge.className = 'tip-media-check';
          checkBadge.textContent = isSelected ? '✓' : '';
          wrap.appendChild(checkBadge);
        } else if (canDelete) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'tip-media-del';
          delBtn.title = 'Xoá';
          delBtn.textContent = '✕';
          delBtn.onclick = (e) => {
            e.stopPropagation();
            deleteInternalMessage(m.id);
          };
          wrap.appendChild(delBtn);
        }
        tipMediaGrid.appendChild(wrap);
      });
      if (tipMediaShowAllBtn) {
        if (mediaMsgs.length > 12) {
          tipMediaShowAllBtn.style.display = 'flex';
          tipMediaShowAllBtn.textContent = showAllRoomMedia ? 'Thu gọn' : `Xem tất cả (${mediaMsgs.length})`;
        } else {
          tipMediaShowAllBtn.style.display = 'none';
        }
      }
    }

    const fileMsgs = activeTeamMessages.filter(m => m.msg_type === 'file' && m.file_url).reverse();
    tipFilesCount.textContent = fileMsgs.length ? `(${fileMsgs.length})` : '';
    if (fileMsgs.length === 0) {
      tipFilesList.innerHTML = '<div class="tip-empty-note">Chưa có File nào được gửi</div>';
    } else {
      tipFilesList.innerHTML = '';
      fileMsgs.slice(0, 10).forEach(m => {
        const a = document.createElement('a');
        a.className = 'tip-link-item';
        a.href = m.file_url;
        a.download = m.file_name || 'file';
        a.target = '_blank';
        a.innerHTML = `<span>📄</span><span class="tip-link-text">${escapeHtml(m.file_name || 'Tệp đính kèm')}</span><small style="color:#6b7280;">${formatFileSize(m.file_size)}</small>`;
        tipFilesList.appendChild(a);
      });
    }

    const extractedLinks = [];
    const urlRegex = /https?:\/\/[^\s<>"']+/gi;
    [...activeTeamMessages].reverse().forEach(m => {
      const matches = (m.content || '').match(urlRegex);
      if (matches) matches.forEach(u => extractedLinks.push(u));
    });
    tipLinksCount.textContent = extractedLinks.length ? `(${extractedLinks.length})` : '';
    if (extractedLinks.length === 0) {
      tipLinksList.innerHTML = '<div class="tip-empty-note">Chưa có Link nào được chia sẻ</div>';
    } else {
      tipLinksList.innerHTML = '';
      extractedLinks.slice(0, 10).forEach(url => {
        const a = document.createElement('a');
        a.className = 'tip-link-item';
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.innerHTML = `<span>🔗</span><span class="tip-link-text">${escapeHtml(url)}</span>`;
        tipLinksList.appendChild(a);
      });
    }
  }

  toggleTeamInfoBtn.onclick = () => {
    teamInfoOpen = !teamInfoOpen;
    saveNavState();
    const room = teamRooms.find(r => r.id === activeTeamRoomId);
    renderTeamInfoPanel(room);
  };
  closeTeamInfoBtn.onclick = () => {
    teamInfoOpen = false;
    saveNavState();
    renderTeamInfoPanel(null);
  };

  tipMuteBtn.onclick = () => {
    if (!activeTeamRoomId) return;
    if (mutedRoomIds.has(activeTeamRoomId)) mutedRoomIds.delete(activeTeamRoomId);
    else mutedRoomIds.add(activeTeamRoomId);
    saveRoomPrefs();
    renderTeamRooms();
    renderTeamInfoPanel(teamRooms.find(r => r.id === activeTeamRoomId));
  };

  tipPinBtn.onclick = () => {
    if (!activeTeamRoomId) return;
    if (pinnedRoomIds.has(activeTeamRoomId)) pinnedRoomIds.delete(activeTeamRoomId);
    else pinnedRoomIds.add(activeTeamRoomId);
    saveRoomPrefs();
    renderTeamRooms();
    renderTeamInfoPanel(teamRooms.find(r => r.id === activeTeamRoomId));
  };

  tipAddMemberBtn.onclick = () => openGroupModal('add');
  tipDeleteGroupBtn.onclick = () => deleteTeamRoomBtn.click();

  function openEditGroupModal() {
    const room = teamRooms.find(r => r.id === activeTeamRoomId);
    if (!room || room.type !== 'group') return;
    editGroupNameInput.value = room.name || '';
    editingGroupAvatarUrl = room.avatar_url || '';
    renderAvatarPreview(editGroupAvatarPreview, editGroupAvatarClearBtn, editingGroupAvatarUrl, '👥');
    editGroupError.style.display = 'none';
    editGroupModal.style.display = 'flex';
    setTimeout(() => editGroupNameInput.focus(), 50);
  }

  tipRenameBtn.onclick = openEditGroupModal;
  teamActiveAvatar.style.cursor = 'pointer';
  teamActiveAvatar.onclick = () => {
    const room = teamRooms.find(r => r.id === activeTeamRoomId);
    if (room && room.type === 'group') openEditGroupModal();
  };
  teamActiveName.style.cursor = 'pointer';
  teamActiveName.onclick = () => {
    const room = teamRooms.find(r => r.id === activeTeamRoomId);
    if (room && room.type === 'group') openEditGroupModal();
  };

  closeEditGroupBtn.onclick = () => { editGroupModal.style.display = 'none'; };
  cancelEditGroupBtn.onclick = () => { editGroupModal.style.display = 'none'; };
  editGroupAvatarBtn.onclick = () => editGroupAvatarInput.click();
  editGroupAvatarClearBtn.onclick = () => {
    editingGroupAvatarUrl = '';
    renderAvatarPreview(editGroupAvatarPreview, editGroupAvatarClearBtn, '', '👥');
  };
  editGroupAvatarInput.onchange = async () => {
    const file = editGroupAvatarInput.files && editGroupAvatarInput.files[0];
    editGroupAvatarInput.value = '';
    if (!file) return;
    try {
      editingGroupAvatarUrl = await uploadImageFile(file);
      renderAvatarPreview(editGroupAvatarPreview, editGroupAvatarClearBtn, editingGroupAvatarUrl, '👥');
    } catch (err) {
      editGroupError.textContent = err.message;
      editGroupError.style.display = 'block';
    }
  };
  editGroupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeTeamRoomId) return;
    editGroupError.style.display = 'none';
    const cleanName = editGroupNameInput.value.trim();
    if (!cleanName) {
      editGroupError.textContent = 'Vui lòng nhập tên nhóm.';
      editGroupError.style.display = 'block';
      return;
    }
    try {
      const updated = await api(`/api/internal/rooms/${activeTeamRoomId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: cleanName, avatar_url: editingGroupAvatarUrl })
      });
      editGroupModal.style.display = 'none';
      upsertTeamRoom(updated);
      renderTeamInfoPanel(updated);
    } catch (err) {
      editGroupError.textContent = err.message;
      editGroupError.style.display = 'block';
    }
  });

  tipAvatarEditBtn.onclick = () => {
    const room = teamRooms.find(r => r.id === activeTeamRoomId);
    if (!room || room.type !== 'group') return;
    tipGroupAvatarInput.click();
  };

  tipGroupAvatarInput.onchange = async () => {
    const file = tipGroupAvatarInput.files && tipGroupAvatarInput.files[0];
    tipGroupAvatarInput.value = '';
    if (!file || !activeTeamRoomId) return;
    try {
      const url = await uploadImageFile(file);
      const updated = await api(`/api/internal/rooms/${activeTeamRoomId}`, {
        method: 'PATCH',
        body: JSON.stringify({ avatar_url: url })
      });
      upsertTeamRoom(updated);
      renderTeamInfoPanel(updated);
    } catch (err) {
      alert(err.message);
    }
  };

  document.querySelectorAll('.tip-section-header').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.closest('.tip-section').classList.toggle('collapsed');
    });
  });

  tipMediaSelectBtn.onclick = () => {
    mediaSelectMode = true;
    selectedMediaIds.clear();
    renderTeamInfoPanel(teamRooms.find(r => r.id === activeTeamRoomId));
  };
  tipMediaCancelSelBtn.onclick = () => {
    mediaSelectMode = false;
    selectedMediaIds.clear();
    renderTeamInfoPanel(teamRooms.find(r => r.id === activeTeamRoomId));
  };
  if (tipMediaShowAllBtn) {
    tipMediaShowAllBtn.onclick = () => {
      showAllRoomMedia = !showAllRoomMedia;
      renderTeamInfoPanel(teamRooms.find(r => r.id === activeTeamRoomId));
    };
  }
  tipMediaSelectAllBtn.onclick = () => {
    const items = getRoomMediaItems();
    const deletable = hasPerm('delete_message') ? (showAllRoomMedia ? items : items.slice(0, 12)) : [];
    if (selectedMediaIds.size === deletable.length) {
      selectedMediaIds.clear();
    } else {
      deletable.forEach(m => selectedMediaIds.add(m.id));
    }
    renderTeamInfoPanel(teamRooms.find(r => r.id === activeTeamRoomId));
  };
  tipMediaDeleteSelBtn.onclick = async () => {
    const ids = Array.from(selectedMediaIds);
    if (ids.length === 0) {
      alert('Vui lòng chọn ít nhất 1 ảnh/video để xoá.');
      return;
    }
    if (!confirm(`Bạn có chắc muốn xoá ${ids.length} ảnh/video đã chọn?`)) return;
    try {
      await api('/api/internal/messages/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ messageIds: ids })
      });
      mediaSelectMode = false;
      selectedMediaIds.clear();
      renderTeamInfoPanel(teamRooms.find(r => r.id === activeTeamRoomId));
    } catch (err) {
      alert(err.message);
    }
  };

  // Media Lightbox & Delete
  function getRoomMediaItems() {
    return activeTeamMessages.filter(m =>
      (m.msg_type === 'image' || m.msg_type === 'video') && m.file_url && !m.file_url.startsWith('/stickers/')
    ).reverse();
  }

  function openMediaLightbox(msgId) {
    lightboxItems = getRoomMediaItems();
    if (lightboxItems.length === 0) return;
    const idx = lightboxItems.findIndex(m => m.id === msgId);
    lightboxIndex = idx >= 0 ? idx : 0;
    renderLightbox();
    mediaLightboxModal.style.display = 'flex';
  }

  function closeMediaLightbox() {
    mediaLightboxModal.style.display = 'none';
    lightboxContent.innerHTML = '';
  }

  function renderLightbox() {
    const item = lightboxItems[lightboxIndex];
    if (!item) return;
    lightboxTitle.textContent = item.file_name || (item.msg_type === 'video' ? 'Video' : 'Hình ảnh');
    lightboxSub.textContent = `${item.sender_name} • ${new Date(item.created_at).toLocaleString()} (${lightboxIndex + 1}/${lightboxItems.length})`;
    lightboxDownloadBtn.href = item.file_url;
    lightboxDownloadBtn.download = item.file_name || 'media';

    const canDelete = hasPerm('delete_message');
    lightboxDeleteBtn.style.display = canDelete ? 'inline-flex' : 'none';
    lightboxPrevBtn.style.display = lightboxItems.length > 1 ? 'flex' : 'none';
    lightboxNextBtn.style.display = lightboxItems.length > 1 ? 'flex' : 'none';

    if (item.msg_type === 'video') {
      lightboxContent.innerHTML = `<video src="${escapeHtml(item.file_url)}" controls autoplay playsinline></video>`;
    } else {
      lightboxContent.innerHTML = `<img src="${escapeHtml(item.file_url)}" alt="${escapeHtml(item.file_name || 'Hình ảnh')}" />`;
    }
  }

  async function deleteInternalMessage(msgId) {
    if (!confirm('Bạn có chắc muốn xoá hình ảnh/video này?')) return;
    try {
      await api(`/api/internal/messages/${msgId}`, { method: 'DELETE' });
    } catch (err) {
      alert(err.message);
    }
  }

  lightboxCloseBtn.onclick = closeMediaLightbox;
  lightboxStage.onclick = (e) => {
    if (e.target === lightboxStage) closeMediaLightbox();
  };
  lightboxPrevBtn.onclick = (e) => {
    e.stopPropagation();
    if (lightboxItems.length < 2) return;
    lightboxIndex = (lightboxIndex - 1 + lightboxItems.length) % lightboxItems.length;
    renderLightbox();
  };
  lightboxNextBtn.onclick = (e) => {
    e.stopPropagation();
    if (lightboxItems.length < 2) return;
    lightboxIndex = (lightboxIndex + 1) % lightboxItems.length;
    renderLightbox();
  };
  lightboxDeleteBtn.onclick = () => {
    const item = lightboxItems[lightboxIndex];
    if (item) deleteInternalMessage(item.id);
  };
  document.addEventListener('keydown', (e) => {
    if (mediaLightboxModal.style.display === 'none') return;
    if (e.key === 'Escape') closeMediaLightbox();
    else if (e.key === 'ArrowLeft') lightboxPrevBtn.click();
    else if (e.key === 'ArrowRight') lightboxNextBtn.click();
  });

  function formatFileSize(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatTeamMessageText(text) {
    const escaped = escapeHtml(text || '');
    return escaped.replace(/@([^\s@<>"']+)/g, '<span class="mention-tag">@$1</span>');
  }

  async function recallInternalMessage(msgId) {
    if (!confirm('Thu hồi tin nhắn này với mọi người?')) return;
    try {
      await api(`/api/internal/messages/${msgId}/recall`, { method: 'POST' });
    } catch (err) {
      alert(err.message);
    }
  }

  function renderTeamMessages() {
    teamMessageList.innerHTML = '';
    activeTeamMessages.forEach(m => {
      const isMine = m.sender_id === agent.id;
      const div = document.createElement('div');
      const isRecalled = Boolean(m.is_recalled);
      const isSticker = !isRecalled && m.msg_type === 'image' && m.file_url && m.file_url.startsWith('/stickers/');
      div.className = `msg-item ${isMine ? 'agent' : 'visitor'}${isSticker ? ' is-sticker' : ''}`;
      const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      let bodyHtml = '';
      if (isRecalled) {
        bodyHtml = '<div class="msg-recalled-text">Tin nhắn đã được thu hồi</div>';
      } else {
        if (isSticker) {
          bodyHtml += `<img class="msg-sticker-img" src="${escapeHtml(m.file_url)}" alt="${escapeHtml(m.file_name || 'Sticker')}" />`;
        } else if (m.msg_type === 'image' && m.file_url) {
          bodyHtml += `<img class="msg-media-img" data-media-id="${m.id}" src="${escapeHtml(m.file_url)}" alt="${escapeHtml(m.file_name || 'Ảnh')}" />`;
        } else if (m.msg_type === 'video' && m.file_url) {
          bodyHtml += `<video class="msg-media-video" src="${escapeHtml(m.file_url)}" controls playsinline></video>`;
        } else if (m.msg_type === 'file' && m.file_url) {
          bodyHtml += `
            <a class="msg-file-card" href="${escapeHtml(m.file_url)}" download="${escapeHtml(m.file_name || 'file')}" target="_blank">
              <span class="msg-file-icon">📄</span>
              <div class="msg-file-info">
                <div class="msg-file-name">${escapeHtml(m.file_name || 'Tệp đính kèm')}</div>
                <div class="msg-file-size">${formatFileSize(m.file_size)}</div>
              </div>
            </a>
          `;
        }
        if (m.content) {
          const trimmed = m.content.trim();
          const isEmojiOnly = /^(?:[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]+)$/u.test(trimmed) && [...trimmed].length <= 4;
          bodyHtml += `<div class="zalo-msg-text${isEmojiOnly ? ' emoji-only' : ''}">${formatTeamMessageText(m.content)}</div>`;
        }
      }

      const msgAgeMs = Date.now() - new Date(m.created_at).getTime();
      const canRecall = !isRecalled && isMine && (!Number.isFinite(msgAgeMs) || msgAgeMs <= 60 * 60 * 1000);
      const recallBtnHtml = canRecall
        ? `<button type="button" class="msg-recall-btn" title="Thu hồi tin nhắn">↺ Thu hồi</button>`
        : '';

      const avatarHtml = !isMine
        ? `<div class="zalo-msg-avatar">${avatarContent(m.sender_avatar, (m.sender_name || 'A').charAt(0).toUpperCase())}</div>`
        : '';
      const senderLabelHtml = !isMine
        ? `<div class="msg-sender-label">${escapeHtml(m.sender_name)}</div>`
        : '';

      div.innerHTML = `${avatarHtml}<div class="zalo-msg-col">${senderLabelHtml}<div class="zalo-msg-bubble-row"><div class="msg-bubble">${bodyHtml}<div class="zalo-msg-time">${time}</div></div>${recallBtnHtml}</div></div>`;
      const mediaImg = div.querySelector('.msg-media-img');
      if (mediaImg) {
        mediaImg.onclick = () => openMediaLightbox(m.id);
      }
      const recallBtn = div.querySelector('.msg-recall-btn');
      if (recallBtn) {
        recallBtn.onclick = () => recallInternalMessage(m.id);
      }
      teamMessageList.appendChild(div);
    });
    teamMessageList.scrollTop = teamMessageList.scrollHeight;
    const currentRoom = teamRooms.find(r => r.id === activeTeamRoomId);
    if (currentRoom) renderTeamInfoPanel(currentRoom);
  }

  async function sendTeamMessage() {
    if (!activeTeamRoomId || !socket) return;
    const text = teamReplyInput.value.trim();
    const filesToSend = pendingTeamFiles.slice();
    if (!text && filesToSend.length === 0) return;

    teamReplyInput.value = '';
    clearPendingTeamFiles();
    hideMentionPopup();
    updateTeamComposerUI();
    socket.emit('internal:typing', { roomId: activeTeamRoomId, isTyping: false });

    if (filesToSend.length > 0) {
      await uploadAndSendTeamFiles(filesToSend, text);
    } else if (text) {
      socket.emit('internal:message', { roomId: activeTeamRoomId, content: text, msgType: 'text' });
    }
  }

  // @Mention autocomplete
  function hideMentionPopup() {
    teamMentionPopup.style.display = 'none';
    mentionMatches = [];
    mentionStartPos = -1;
  }

  function getMentionCandidates() {
    const room = teamRooms.find(r => r.id === activeTeamRoomId);
    const members = (room && room.members && room.members.length > 0) ? room.members : agentsList;
    const list = members.filter(m => m.id !== agent.id).map(m => ({
      id: m.id,
      name: m.display_name || m.username,
      sub: `@${m.username}`,
      online: Boolean(m.online)
    }));
    if (room && room.type === 'group') {
      list.unshift({ id: 'all', name: 'All', sub: 'Thông báo cả nhóm', online: true });
    }
    return list;
  }

  function insertMention(item) {
    if (mentionStartPos < 0) return;
    const val = teamReplyInput.value;
    const cursor = teamReplyInput.selectionStart;
    const tagText = `@${item.name.replace(/\s+/g, '_')} `;
    const nextVal = val.slice(0, mentionStartPos) + tagText + val.slice(cursor);
    teamReplyInput.value = nextVal;
    const nextCursor = mentionStartPos + tagText.length;
    teamReplyInput.focus();
    teamReplyInput.setSelectionRange(nextCursor, nextCursor);
    hideMentionPopup();
    updateTeamComposerUI();
  }

  function renderMentionPopup() {
    if (mentionMatches.length === 0) {
      hideMentionPopup();
      return;
    }
    teamMentionPopup.innerHTML = '<div class="mention-popup-header">Nhắc tên thành viên</div>';
    mentionMatches.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = `mention-item ${idx === mentionActiveIdx ? 'active' : ''}`;
      row.innerHTML = `
        <div class="conv-avatar" style="width:28px;height:28px;font-size:12px;">
          ${escapeHtml(item.name.charAt(0).toUpperCase())}
          <span class="online-dot ${item.online ? 'on' : ''}"></span>
        </div>
        <div>
          <div style="font-weight:600;">${escapeHtml(item.name)}</div>
          <small>${escapeHtml(item.sub)}</small>
        </div>
      `;
      row.onmousedown = (e) => {
        e.preventDefault();
        insertMention(item);
      };
      teamMentionPopup.appendChild(row);
    });
    teamMentionPopup.style.display = 'block';
  }

  function checkMentionTrigger() {
    const cursor = teamReplyInput.selectionStart;
    const textBefore = teamReplyInput.value.slice(0, cursor);
    const match = textBefore.match(/(?:^|\s)@([^\s@]*)$/);
    if (!match) {
      hideMentionPopup();
      return;
    }
    const query = match[1].toLowerCase();
    mentionStartPos = textBefore.lastIndexOf('@');
    mentionMatches = getMentionCandidates().filter(c =>
      c.name.toLowerCase().includes(query) || c.sub.toLowerCase().includes(query)
    );
    mentionActiveIdx = 0;
    renderMentionPopup();
  }

  // Zalo-style STICKER | EMOJI picker
  const EMOJI_CATS = [
    {
      id: 'feel',
      icon: '😀',
      title: 'Cảm xúc',
      items: [
        '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
        '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩',
        '😘', '😗', '😚', '😋', '😛', '😜', '🤪', '😝',
        '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐',
        '😑', '😶', '😏', '😒', '🙄', '😬', '😔', '😪',
        '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🥵', '🥶',
        '😵', '🤯', '🤠', '🥳', '😎', '🤓', '🧐', '😕',
        '😟', '🙁', '😮', '😯', '😲', '😳', '🥺', '😭',
        '😤', '😠', '😡', '🤬', '😈', '💀', '💩', '🤡'
      ]
    },
    {
      id: 'hand',
      icon: '👍',
      title: 'Bàn tay & Cử chỉ',
      items: [
        '👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '🤙',
        '👈', '👉', '👆', '👇', '☝️', '👋', '🤚', '🖐️',
        '✋', '🖖', '👏', '🙌', '👐', '🤲', '🤝', '🙏'
      ]
    },
    {
      id: 'heart',
      icon: '❤️',
      title: 'Trái tim & Biểu tượng',
      items: [
        '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
        '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘',
        '🔥', '✨', '⭐', '🌟', '💯', '✅', '❌', '⚠️'
      ]
    },
    {
      id: 'work',
      icon: '💼',
      title: 'Công việc & Khác',
      items: [
        '💬', '📞', '📱', '💻', '📎', '📄', '📌', '📅',
        '⏰', '🔔', '🚀', '🎉', '🎊', '🏆', '☕', '🍺'
      ]
    }
  ];

  let stickersList = [
    { url: '/stickers/ok.webp', label: 'ok' },
    { url: '/stickers/like.webp', label: 'like' },
    { url: '/stickers/haha.webp', label: 'haha' },
    { url: '/stickers/love.webp', label: 'love' },
    { url: '/stickers/cry.webp', label: 'cry' },
    { url: '/stickers/angry.webp', label: 'angry' },
    { url: '/stickers/mindblown.webp', label: 'mindblown' },
    { url: '/stickers/party.webp', label: 'party' },
    { url: '/stickers/clap.webp', label: 'clap' },
    { url: '/stickers/pray.webp', label: 'pray' },
    { url: '/stickers/fire.webp', label: 'fire' },
    { url: '/stickers/heart.webp', label: 'heart' }
  ];

  async function loadStickers() {
    try {
      const list = await api('/api/stickers');
      if (Array.isArray(list) && list.length > 0) {
        stickersList = list;
        if (pickerActiveTab === 'sticker') buildZaloPicker();
      }
    } catch (_) { }
  }

  let pickerActiveTab = 'emoji';
  let stickerActivePack = 'all';
  let stickerSearchQuery = '';
  let recentStickers = JSON.parse(localStorage.getItem('samplechat_recent_stickers') || '[]');

  const STICKER_PACKS = [
    { id: 'recent', icon: '🕒', title: 'Gần đây' },
    { id: 'meo', icon: '🐱', title: 'Mèo Béo Công Sở', keys: ['meo_hello', 'meo_ok', 'meo_haha', 'meo_huhu', 'meo_yeu', 'meo_hoi_cham', 'meo_co_len', 'meo_nghi_xiu', 'meo_cam_on'] },
    { id: 'shiba', icon: '🐶', title: 'Cún Shiba Vui Nhộn', keys: ['shiba_duyet', 'shiba_chot_don', 'shiba_gian', 'shiba_troi_oi', 'shiba_buon_ngu', 'shiba_qua_dinh', 'shiba_xong_roi', 'shiba_vo_tay', 'shiba_hong'] },
    { id: 'nu', icon: '👩', title: 'Cô Nàng Lầy Lội', keys: ['nu_ua_alo', 'nu_het_cuu', 'nu_xiu_ngang', 'nu_chot_le', 'nu_qua_met', 'nu_dinh_noc', 'nu_xin_loi', 'nu_hong_hot', 'nu_ngai_ghe'] },
    { id: 'all', icon: '✨', title: 'Tất cả Sticker' },
    {
      id: 'feel',
      icon: '😀',
      title: 'Cảm xúc & Biểu cảm',
      keys: ['angry', 'cry', 'haha', 'love', 'mindblown', 'rofl', 'cool', 'think', 'pleading', 'scream', 'star_eyes', 'sleepy', 'yawn', 'zany', 'hug', 'wink', 'kiss', 'shush', 'salute', 'melt', 'peek', 'grin', 'sweat_smile', 'smirk', 'unamused', 'relieved', 'sunglasses_cool', 'nerd', 'monocle', 'partying', 'dizzy', 'nauseated', 'sneezing', 'hot', 'cold', 'devil', 'ghost', 'alien', 'robot', 'poop', 'blush', 'yum', 'halo', 'money_face', 'zipper', 'rolling_eyes', 'grimace', 'pensive', 'astonished', 'flushed', 'woozy', 'cowboy', 'clown', 'smile_eyes', 'joy_tears', 'innocent', 'upside_down', 'heart_face', 'zany_face', 'tongue', 'wink_tongue', 'squint_tongue', 'hand_mouth', 'gasp', 'hushed', 'confounded', 'persevere', 'disappointed', 'worried', 'triumph', 'rage', 'cursing', 'exploding', 'skull', 'imp', 'ogre', 'alien_monster', 'jack_o_lantern', 'santa']
    },
    {
      id: 'animals',
      icon: '🐾',
      title: 'Thú cưng & Thiên nhiên',
      keys: ['cat_love', 'cat_joy', 'joy_cat', 'dog', 'panda', 'frog', 'rabbit', 'monkey', 'unicorn', 'lion', 'tiger', 'pig', 'chicken', 'penguin', 'bee', 'butterfly', 'fox', 'koala', 'bear', 'hamster', 'owl', 'dolphin', 'whale', 'turtle', 'octopus', 'cat_kiss', 'cat_weary', 'cat_cry', 'cat_pout', 'hear_no_evil', 'speak_no_evil', 'cow', 'mouse', 'hamster_face', 'wolf', 'horse', 'zebra', 'deer', 'duck', 'eagle', 'bat', 'shark', 'crab', 'lobster', 'shrimp', 'snail', 'ladybug', 'scorpion', 'spider', 'rose', 'tulip', 'cherry_blossom', 'hibiscus', 'sunflower', 'four_leaf', 'maple_leaf', 'palm_tree', 'cactus', 'sun', 'rainbow', 'moon', 'cloud_rain', 'snowflake', 'snowman', 'ocean', 'volcano', 'earth']
    },
    {
      id: 'hand_heart',
      icon: '👍',
      title: 'Cử chỉ & Trái tim',
      keys: ['ok', 'like', 'clap', 'pray', 'fire', 'heart', '100', 'sparkles', 'muscle', 'wave', 'peace', 'handshake', 'raise_hands', 'sparkles_heart', 'two_hearts', 'broken_heart', 'heart_fire', '100_points', 'fingers_crossed', 'love_you_hand', 'call_me', 'thumbs_down', 'punch', 'raised_fist', 'pointing_up', 'writing_hand', 'eyes', 'brain', '100_red', 'boom', 'sweat_drops', 'zzz', 'speech_balloon']
    },
    {
      id: 'food_fun',
      icon: '🍕',
      title: 'Đồ ăn & Giải trí',
      keys: ['party', 'coffee', 'beer', 'cake', 'gift', 'pizza', 'burger', 'boba', 'watermelon', 'strawberry', 'confetti', 'balloon', 'donut', 'icecream', 'popcorn', 'soccer', 'music', 'medal', 'apple', 'banana', 'grapes', 'peach', 'cherries', 'avocado', 'fries', 'hotdog', 'taco', 'ramen', 'sushi', 'cookie', 'chocolate', 'candy', 'lollipop', 'wine', 'cocktail', 'tropical_drink', 'champagne', 'basketball', 'football', 'tennis', 'bowling', 'dart', 'video_game', 'guitar', 'mic', 'headphones']
    },
    {
      id: 'other',
      icon: '🚀',
      title: 'Công việc & Tự tải'
    }
  ];

  function getStickerPackId(st) {
    const fileKey = (st.url || '').split('/').pop().replace(/\.[^.]+$/, '').toLowerCase();
    for (const p of STICKER_PACKS) {
      if (p.keys && p.keys.includes(fileKey)) return p.id;
    }
    return 'other';
  }

  function insertEmojiAtCursor(em) {
    const start = teamReplyInput.selectionStart ?? teamReplyInput.value.length;
    const end = teamReplyInput.selectionEnd ?? teamReplyInput.value.length;
    const val = teamReplyInput.value;
    teamReplyInput.value = val.slice(0, start) + em + val.slice(end);
    const pos = start + em.length;
    teamReplyInput.focus();
    teamReplyInput.setSelectionRange(pos, pos);
    updateTeamComposerUI();
  }

  function buildZaloPicker() {
    teamEmojiPopup.innerHTML = `
      <div class="zalo-picker-tabs">
        <button type="button" class="zalo-picker-tab ${pickerActiveTab === 'sticker' ? 'active' : ''}" data-ptab="sticker">STICKER</button>
        <button type="button" class="zalo-picker-tab ${pickerActiveTab === 'emoji' ? 'active' : ''}" data-ptab="emoji">EMOJI</button>
      </div>
      <div class="zalo-picker-body" id="zaloPickerBody"></div>
      <div class="zalo-picker-footer" id="zaloPickerFooter"></div>
    `;

    const bodyEl = teamEmojiPopup.querySelector('#zaloPickerBody');
    const footerEl = teamEmojiPopup.querySelector('#zaloPickerFooter');

    teamEmojiPopup.querySelectorAll('.zalo-picker-tab').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        pickerActiveTab = btn.dataset.ptab;
        buildZaloPicker();
      };
    });

    if (pickerActiveTab === 'emoji') {
      footerEl.style.display = 'flex';
      EMOJI_CATS.forEach(cat => {
        const title = document.createElement('div');
        title.className = 'zalo-emoji-cat-title';
        title.id = `ecat-${cat.id}`;
        title.textContent = cat.title;
        bodyEl.appendChild(title);

        const grid = document.createElement('div');
        grid.className = 'zalo-emoji-grid';
        cat.items.forEach(em => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'emoji-btn';
          b.textContent = em;
          b.onclick = (e) => {
            e.stopPropagation();
            insertEmojiAtCursor(em);
          };
          grid.appendChild(b);
        });
        bodyEl.appendChild(grid);

        const jump = document.createElement('button');
        jump.type = 'button';
        jump.className = 'zalo-cat-jump';
        jump.textContent = cat.icon;
        jump.title = cat.title;
        jump.onclick = (e) => {
          e.stopPropagation();
          title.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
        footerEl.appendChild(jump);
      });
    } else {
      footerEl.style.display = 'flex';
      footerEl.style.justifyContent = 'space-between';
      footerEl.style.gap = '6px';

      const packStrip = document.createElement('div');
      packStrip.className = 'zalo-pack-strip';
      footerEl.appendChild(packStrip);

      const addStickerInput = document.createElement('input');
      addStickerInput.type = 'file';
      addStickerInput.accept = 'image/png,image/gif,image/webp,image/jpeg';
      addStickerInput.multiple = true;
      addStickerInput.style.display = 'none';
      addStickerInput.onchange = async () => {
        for (const file of Array.from(addStickerInput.files || [])) {
          try {
            const res = await fetch('/api/stickers', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': file.type || 'image/png',
                'x-filename': encodeURIComponent(file.name || 'sticker.png')
              },
              body: file
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || 'Tải sticker thất bại');
            }
          } catch (err) {
            alert(err.message);
          }
        }
        addStickerInput.value = '';
        stickerActivePack = 'other';
        await loadStickers();
      };
      footerEl.appendChild(addStickerInput);

      const makeBtn = document.createElement('button');
      makeBtn.type = 'button';
      makeBtn.className = 'zalo-cat-jump';
      makeBtn.style.flexShrink = '0';
      makeBtn.textContent = '🎨';
      makeBtn.title = 'Tạo Sticker mới từ ảnh + chữ';
      makeBtn.onclick = (e) => {
        e.stopPropagation();
        teamEmojiPopup.style.display = 'none';
        openStickerMakerModal();
      };
      footerEl.appendChild(makeBtn);

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'zalo-cat-jump';
      addBtn.style.fontWeight = '700';
      addBtn.style.fontSize = '16px';
      addBtn.style.color = '#0068ff';
      addBtn.style.flexShrink = '0';
      addBtn.textContent = '+';
      addBtn.title = 'Tải lên sticker của bạn (.png / .gif / .webp)';
      addBtn.onclick = (e) => {
        e.stopPropagation();
        addStickerInput.click();
      };
      footerEl.appendChild(addBtn);

      const searchWrap = document.createElement('div');
      searchWrap.className = 'zalo-sticker-search';
      const searchInp = document.createElement('input');
      searchInp.type = 'text';
      searchInp.placeholder = '🔍 Tìm kiếm sticker';
      searchInp.value = stickerSearchQuery;
      searchWrap.appendChild(searchInp);
      bodyEl.appendChild(searchWrap);

      const catTitle = document.createElement('div');
      catTitle.className = 'zalo-emoji-cat-title';
      catTitle.style.marginTop = '8px';
      bodyEl.appendChild(catTitle);

      const sGrid = document.createElement('div');
      sGrid.className = 'zalo-sticker-grid';
      bodyEl.appendChild(sGrid);

      const renderStickers = () => {
        const q = stickerSearchQuery.trim().toLowerCase();
        let baseList = stickersList;
        const activePackObj = STICKER_PACKS.find(p => p.id === stickerActivePack) || STICKER_PACKS[1];

        if (!q) {
          if (stickerActivePack === 'recent') {
            baseList = recentStickers.filter(r => stickersList.some(s => s.url === r.url));
          } else if (stickerActivePack !== 'all') {
            baseList = stickersList.filter(st => getStickerPackId(st) === stickerActivePack);
          }
        }

        const filtered = baseList.filter(st => !q || st.label.toLowerCase().includes(q));
        catTitle.textContent = q
          ? `Kết quả (${filtered.length})`
          : `${activePackObj.title} (${filtered.length})`;

        sGrid.innerHTML = '';
        if (filtered.length === 0) {
          sGrid.style.display = 'block';
          sGrid.innerHTML = '<div style="padding:20px;text-align:center;color:#9ca3af;font-size:12.5px;">Chưa có sticker nào trong mục này</div>';
          return;
        }
        sGrid.style.display = 'grid';
        filtered.forEach(st => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'zalo-sticker-btn';
          b.title = st.label;
          b.innerHTML = `<img class="zalo-sticker-img" src="${escapeHtml(st.url)}" alt="${escapeHtml(st.label)}" loading="lazy" />`;
          b.onclick = (e) => {
            e.stopPropagation();
            recentStickers = [st, ...recentStickers.filter(r => r.url !== st.url)].slice(0, 16);
            localStorage.setItem('samplechat_recent_stickers', JSON.stringify(recentStickers));
            if (activeTeamRoomId && socket) {
              socket.emit('internal:message', {
                roomId: activeTeamRoomId,
                content: '',
                msgType: 'image',
                fileUrl: st.url,
                fileName: st.label,
                fileSize: 0
              });
            }
            teamEmojiPopup.style.display = 'none';
          };
          sGrid.appendChild(b);
        });
      };

      STICKER_PACKS.forEach(p => {
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.className = `zalo-cat-jump ${p.id === stickerActivePack ? 'active' : ''}`;
        pb.textContent = p.icon;
        pb.title = p.title;
        pb.onclick = (e) => {
          e.stopPropagation();
          stickerActivePack = p.id;
          packStrip.querySelectorAll('.zalo-cat-jump').forEach(x => x.classList.remove('active'));
          pb.classList.add('active');
          renderStickers();
        };
        packStrip.appendChild(pb);
      });

      renderStickers();
      searchInp.oninput = () => {
        stickerSearchQuery = searchInp.value;
        renderStickers();
      };
    }
  }
  buildZaloPicker();

  function updateTeamComposerUI() {
    const canSend = Boolean(teamReplyInput.value.trim()) || pendingTeamFiles.length > 0;
    teamLikeBtn.style.display = canSend ? 'none' : 'flex';
    teamSendBtn.style.display = canSend ? 'flex' : 'none';
    teamReplyInput.style.height = 'auto';
    teamReplyInput.style.height = Math.min(teamReplyInput.scrollHeight, 120) + 'px';
  }

  function openPicker(tab, align) {
    hideMentionPopup();
    const isOpen = teamEmojiPopup.style.display !== 'none';
    const sameMode = pickerActiveTab === tab && teamEmojiPopup.classList.contains(align);
    if (isOpen && sameMode) {
      teamEmojiPopup.style.display = 'none';
      return;
    }
    pickerActiveTab = tab;
    teamEmojiPopup.classList.remove('align-left', 'align-right');
    teamEmojiPopup.classList.add(align);
    buildZaloPicker();
    teamEmojiPopup.style.display = 'flex';
  }
  // Custom Sticker Maker Modal
  const stickerMakerModal = document.getElementById('stickerMakerModal');
  const closeStickerMakerBtn = document.getElementById('closeStickerMakerBtn');
  const cancelStickerMakerBtn = document.getElementById('cancelStickerMakerBtn');
  const stickerMakerForm = document.getElementById('stickerMakerForm');
  const stickerMakerCanvas = document.getElementById('stickerMakerCanvas');
  const smImageInput = document.getElementById('smImageInput');
  const smTextInput = document.getElementById('smTextInput');
  const smTextColor = document.getElementById('smTextColor');
  const smTextPos = document.getElementById('smTextPos');
  const smShapeSelect = document.getElementById('smShapeSelect');
  const smError = document.getElementById('smError');
  let smLoadedImg = null;

  function drawStickerMakerCanvas() {
    if (!stickerMakerCanvas) return;
    const ctx = stickerMakerCanvas.getContext('2d');
    const size = 256;
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    const shape = smShapeSelect.value;
    if (shape === 'circle') {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
      ctx.clip();
    } else if (shape === 'rounded') {
      const r = 36;
      ctx.beginPath();
      ctx.roundRect(4, 4, size - 8, size - 8, r);
      ctx.clip();
    }

    if (smLoadedImg) {
      const scale = Math.max(size / smLoadedImg.width, size / smLoadedImg.height);
      const dw = smLoadedImg.width * scale;
      const dh = smLoadedImg.height * scale;
      ctx.drawImage(smLoadedImg, (size - dw) / 2, (size - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#e5efff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#0068ff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Chọn ảnh ở dưới', size / 2, size / 2);
    }
    ctx.restore();

    const text = (smTextInput.value || '').trim().toUpperCase();
    if (text) {
      ctx.save();
      const fontSize = text.length > 14 ? 24 : 30;
      ctx.font = `900 ${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#111827';
      ctx.fillStyle = smTextColor.value || '#ffffff';

      let y = size - 24;
      if (smTextPos.value === 'top') y = 38;
      else if (smTextPos.value === 'center') y = size / 2 + fontSize / 3;

      ctx.strokeText(text, size / 2, y, size - 20);
      ctx.fillText(text, size / 2, y, size - 20);
      ctx.restore();
    }
  }

  function openStickerMakerModal() {
    smLoadedImg = null;
    smImageInput.value = '';
    smTextInput.value = '';
    smError.style.display = 'none';
    drawStickerMakerCanvas();
    stickerMakerModal.style.display = 'flex';
  }

  if (closeStickerMakerBtn) closeStickerMakerBtn.onclick = () => { stickerMakerModal.style.display = 'none'; };
  if (cancelStickerMakerBtn) cancelStickerMakerBtn.onclick = () => { stickerMakerModal.style.display = 'none'; };
  if (smImageInput) {
    smImageInput.onchange = () => {
      const file = smImageInput.files && smImageInput.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        smLoadedImg = img;
        drawStickerMakerCanvas();
        URL.revokeObjectURL(url);
      };
      img.src = url;
    };
  }
  [smTextInput, smTextColor, smTextPos, smShapeSelect].forEach(el => {
    if (el) el.addEventListener('input', drawStickerMakerCanvas);
  });

  if (stickerMakerForm) {
    stickerMakerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      smError.style.display = 'none';
      if (!smLoadedImg) {
        smError.textContent = 'Vui lòng chọn một ảnh từ máy tính.';
        smError.style.display = 'block';
        return;
      }
      stickerMakerCanvas.toBlob(async (blob) => {
        if (!blob) return;
        try {
          const slug = (smTextInput.value || 'custom').trim().replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 20) || 'custom';
          const res = await fetch('/api/stickers', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'image/png',
              'x-filename': encodeURIComponent(`${slug}.png`)
            },
            body: blob
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Lưu sticker thất bại');
          }
          stickerMakerModal.style.display = 'none';
          stickerActivePack = 'other';
          await loadStickers();
          openPicker('sticker', 'align-left');
        } catch (err) {
          smError.textContent = err.message;
          smError.style.display = 'block';
        }
      }, 'image/png');
    });
  }

  teamEmojiBtn.onclick = (e) => { e.stopPropagation(); openPicker('sticker', 'align-left'); };
  teamEmojiBtn2.onclick = (e) => { e.stopPropagation(); openPicker('emoji', 'align-right'); };

  teamLikeBtn.onclick = () => {
    if (!activeTeamRoomId || !socket) return;
    socket.emit('internal:message', { roomId: activeTeamRoomId, content: '👍', msgType: 'text' });
  };
  teamMentionBtn.onclick = (e) => {
    e.stopPropagation();
    teamEmojiPopup.style.display = 'none';
    const start = teamReplyInput.selectionStart ?? teamReplyInput.value.length;
    const val = teamReplyInput.value;
    const needSpace = start > 0 && !/\s/.test(val[start - 1]);
    const insertText = needSpace ? ' @' : '@';
    teamReplyInput.value = val.slice(0, start) + insertText + val.slice(start);
    const pos = start + insertText.length;
    teamReplyInput.focus();
    teamReplyInput.setSelectionRange(pos, pos);
    checkMentionTrigger();
  };
  document.addEventListener('click', (e) => {
    if (!teamEmojiPopup.contains(e.target) && !teamEmojiBtn.contains(e.target) && !teamEmojiBtn2.contains(e.target)) {
      teamEmojiPopup.style.display = 'none';
    }
    if (!teamMentionPopup.contains(e.target) && e.target !== teamReplyInput && !teamMentionBtn.contains(e.target)) {
      hideMentionPopup();
    }
  });

  function clearPendingTeamFiles() {
    pendingTeamFiles.forEach(item => {
      if (item.previewUrl) {
        try { URL.revokeObjectURL(item.previewUrl); } catch (_) { }
      }
    });
    pendingTeamFiles = [];
    renderPendingTeamFiles();
  }

  function renderPendingTeamFiles() {
    if (!teamPendingAttachments) return;
    if (pendingTeamFiles.length === 0) {
      teamPendingAttachments.style.display = 'none';
      teamPendingAttachments.innerHTML = '';
      updateTeamComposerUI();
      return;
    }
    teamPendingAttachments.style.display = 'flex';
    teamPendingAttachments.innerHTML = '';

    pendingTeamFiles.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'pending-att-item';
      const mime = (item.file.type || '').toLowerCase();
      if (mime.startsWith('image/')) {
        card.innerHTML = `<img class="pending-att-thumb" src="${item.previewUrl}" alt="${escapeHtml(item.file.name)}" />`;
      } else if (mime.startsWith('video/')) {
        card.innerHTML = `<video class="pending-att-thumb" src="${item.previewUrl}" muted></video><span class="pending-att-video-badge">🎬</span>`;
      } else {
        card.innerHTML = `
          <div class="pending-att-file">
            <span style="font-size:22px;">📄</span>
            <div style="min-width:0;flex:1;">
              <div class="pending-att-file-name">${escapeHtml(item.file.name || 'Tệp')}</div>
              <div class="pending-att-file-size">${formatFileSize(item.file.size)}</div>
            </div>
          </div>
        `;
      }

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'pending-att-remove';
      rmBtn.title = 'Bỏ chọn';
      rmBtn.textContent = '✕';
      rmBtn.onclick = () => {
        if (item.previewUrl) {
          try { URL.revokeObjectURL(item.previewUrl); } catch (_) { }
        }
        pendingTeamFiles.splice(idx, 1);
        renderPendingTeamFiles();
      };
      card.appendChild(rmBtn);
      teamPendingAttachments.appendChild(card);
    });

    const addMoreBtn = document.createElement('button');
    addMoreBtn.type = 'button';
    addMoreBtn.className = 'pending-att-add';
    addMoreBtn.title = 'Thêm ảnh/tệp khác';
    addMoreBtn.textContent = '+';
    addMoreBtn.onclick = () => teamFileInput.click();
    teamPendingAttachments.appendChild(addMoreBtn);

    updateTeamComposerUI();
  }

  function queuePendingTeamFiles(fileList) {
    if (!activeTeamRoomId || !fileList || fileList.length === 0) return;
    Array.from(fileList).forEach(file => {
      const mime = (file.type || '').toLowerCase();
      const previewUrl = (mime.startsWith('image/') || mime.startsWith('video/')) ? URL.createObjectURL(file) : '';
      pendingTeamFiles.push({ file, previewUrl });
    });
    renderPendingTeamFiles();
    teamReplyInput.focus();
  }

  // Upload images, videos, files when user clicks Send
  async function uploadAndSendTeamFiles(items, captionText = '') {
    if (!activeTeamRoomId || !socket || !items || items.length === 0) return;
    teamUploadStatus.style.display = 'inline';
    try {
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        const file = entry.file || entry;
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': file.type || 'application/octet-stream',
            'x-filename': encodeURIComponent(file.name || 'file'),
            'x-mimetype': file.type || 'application/octet-stream'
          },
          body: file
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Upload thất bại');

        if (entry.previewUrl) {
          try { URL.revokeObjectURL(entry.previewUrl); } catch (_) { }
        }

        socket.emit('internal:message', {
          roomId: activeTeamRoomId,
          content: i === 0 ? captionText : '',
          msgType: data.type,
          fileUrl: data.url,
          fileName: data.name,
          fileSize: data.size
        });
      }
    } catch (err) {
      alert(err.message || 'Không thể tải tệp lên.');
    } finally {
      teamUploadStatus.style.display = 'none';
    }
  }

  teamMediaBtn.onclick = () => teamMediaInput.click();
  teamFileBtn.onclick = () => teamFileInput.click();
  teamMediaInput.onchange = () => {
    queuePendingTeamFiles(teamMediaInput.files);
    teamMediaInput.value = '';
  };
  teamFileInput.onchange = () => {
    queuePendingTeamFiles(teamFileInput.files);
    teamFileInput.value = '';
  };

  // Support Ctrl+V pasting screenshots/images directly into composer queue
  teamReplyInput.addEventListener('paste', (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      queuePendingTeamFiles(files);
    }
  });

  teamSendBtn.onclick = () => {
    sendTeamMessage();
    updateTeamComposerUI();
  };
  teamReplyInput.addEventListener('keydown', (e) => {
    if (teamMentionPopup.style.display !== 'none' && mentionMatches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        mentionActiveIdx = (mentionActiveIdx + 1) % mentionMatches.length;
        renderMentionPopup();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        mentionActiveIdx = (mentionActiveIdx - 1 + mentionMatches.length) % mentionMatches.length;
        renderMentionPopup();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(mentionMatches[mentionActiveIdx]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        hideMentionPopup();
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendTeamMessage();
    }
  });
  teamReplyInput.addEventListener('input', () => {
    updateTeamComposerUI();
    checkMentionTrigger();
    if (!activeTeamRoomId || !socket) return;
    socket.emit('internal:typing', { roomId: activeTeamRoomId, isTyping: true });
    clearTimeout(teamTypingTimeout);
    teamTypingTimeout = setTimeout(() => {
      socket.emit('internal:typing', { roomId: activeTeamRoomId, isTyping: false });
    }, 1500);
  });

  teamSearchInput.addEventListener('input', () => {
    teamSearchQuery = teamSearchInput.value;
    renderTeamRooms();
    renderTeamMembers();
  });

  teamMobileBackBtn.onclick = () => {
    appShell.classList.remove('mobile-team-open');
  };

  deleteTeamRoomBtn.onclick = async () => {
    if (!activeTeamRoomId) return;
    if (!confirm('Bạn có chắc muốn xoá nhóm chat này?')) return;
    await api(`/api/internal/rooms/${activeTeamRoomId}`, { method: 'DELETE' });
  };

  function renderGroupModalMembers() {
    const currentRoom = groupModalMode === 'add' ? teamRooms.find(r => r.id === activeTeamRoomId) : null;
    const existingIds = new Set((currentRoom ? currentRoom.members : []).map(m => m.id));
    const q = (groupMemberSearch.value || '').trim().toLowerCase();

    const candidates = agentsList.filter(a => {
      if (a.id === agent.id || existingIds.has(a.id)) return false;
      if (!q) return true;
      return (a.display_name || '').toLowerCase().includes(q) || (a.username || '').toLowerCase().includes(q);
    });

    groupSelectedCount.textContent = `Đã chọn: ${selectedGroupMemberIds.size}`;

    if (candidates.length === 0) {
      groupMembersCheckList.innerHTML = '<div style="padding:18px;text-align:center;color:#9ca3af;font-size:13px;">Không tìm thấy thành viên phù hợp.</div>';
      return;
    }

    groupMembersCheckList.innerHTML = '';
    candidates.forEach(a => {
      const checked = selectedGroupMemberIds.has(a.id);
      const label = document.createElement('label');
      label.className = `zalo-member-row ${checked ? 'selected' : ''}`;
      label.innerHTML = `
        <input type="checkbox" value="${a.id}" ${checked ? 'checked' : ''} />
        <div class="conv-avatar" style="width:36px;height:36px;font-size:14px;">
          ${escapeHtml((a.display_name || a.username).charAt(0).toUpperCase())}
          <span class="online-dot ${a.online ? 'on' : ''}"></span>
        </div>
        <div class="zalo-member-info">
          <div class="zalo-member-name">${escapeHtml(a.display_name)}</div>
          <div class="zalo-member-sub">@${escapeHtml(a.username)} • ${a.role === 'admin' ? 'Admin' : 'Nhân viên'}</div>
        </div>
      `;
      const cb = label.querySelector('input[type="checkbox"]');
      cb.addEventListener('change', () => {
        if (cb.checked) {
          selectedGroupMemberIds.add(a.id);
          label.classList.add('selected');
        } else {
          selectedGroupMemberIds.delete(a.id);
          label.classList.remove('selected');
        }
        groupSelectedCount.textContent = `Đã chọn: ${selectedGroupMemberIds.size}`;
      });
      groupMembersCheckList.appendChild(label);
    });
  }

  function openGroupModal(mode) {
    groupModalMode = mode;
    groupModalError.style.display = 'none';
    selectedGroupMemberIds = new Set();
    groupMemberSearch.value = '';

    if (mode === 'create') {
      groupModalTitle.textContent = 'Tạo nhóm';
      groupNameWrap.style.display = 'flex';
      groupNameInput.value = '';
      submitGroupModalBtn.textContent = 'Tạo nhóm';
    } else {
      groupModalTitle.textContent = 'Thêm thành viên';
      groupNameWrap.style.display = 'none';
      submitGroupModalBtn.textContent = 'Thêm thành viên';
    }

    renderGroupModalMembers();
    groupModal.style.display = 'flex';
  }

  groupMemberSearch.addEventListener('input', renderGroupModalMembers);

  openGroupModalBtn.onclick = () => openGroupModal('create');
  addGroupMemberBtn.onclick = () => openGroupModal('add');
  closeGroupModalBtn.onclick = () => { groupModal.style.display = 'none'; };
  cancelGroupModalBtn.onclick = () => { groupModal.style.display = 'none'; };

  groupModalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    groupModalError.style.display = 'none';
    const selectedIds = Array.from(selectedGroupMemberIds);

    try {
      if (groupModalMode === 'create') {
        const name = groupNameInput.value.trim();
        if (!name) throw new Error('Vui lòng nhập tên nhóm.');
        if (selectedIds.length === 0) throw new Error('Vui lòng chọn ít nhất 1 thành viên.');
        const room = await api('/api/internal/rooms/group', {
          method: 'POST',
          body: JSON.stringify({ name, memberIds: selectedIds })
        });
        groupModal.style.display = 'none';
        upsertTeamRoom(room);
        await selectTeamRoom(room.id);
      } else if (activeTeamRoomId) {
        if (selectedIds.length === 0) throw new Error('Vui lòng chọn ít nhất 1 thành viên.');
        const room = await api(`/api/internal/rooms/${activeTeamRoomId}/members`, {
          method: 'POST',
          body: JSON.stringify({ memberIds: selectedIds })
        });
        groupModal.style.display = 'none';
        upsertTeamRoom(room);
      }
    } catch (err) {
      groupModalError.textContent = err.message;
      groupModalError.style.display = 'block';
    }
  });

  function showTeamToast(room, msg) {
    const info = getRoomDisplayInfo(room);
    toastConvId = null;
    toastTitle.textContent = room.type === 'group' ? `Nhóm ${info.name}` : `Tin nhắn từ ${msg.sender_name}`;
    toastMsg.textContent = `${msg.sender_name}: ${msg.content}`;
    toastBanner.style.display = 'flex';
    toastBanner.onclick = () => {
      toastBanner.style.display = 'none';
      document.querySelector('.nav-btn[data-tab="team"]').click();
      selectTeamRoom(room.id);
    };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.style.display = 'none';
    }, 5000);
  }

  // Accounts Management
  function updatePermSummary(gridEl, summaryEl) {
    if (!summaryEl) return;
    const boxes = Array.from(gridEl.querySelectorAll('input[type="checkbox"]'));
    const checkedCount = boxes.filter(b => b.checked).length;
    summaryEl.textContent = `${checkedCount} / ${boxes.length} quyền`;
  }

  function setRoleCardsUI(cardsEl, roleVal, locked = false) {
    if (!cardsEl) return;
    cardsEl.querySelectorAll('.role-card').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.role === roleVal);
      btn.disabled = locked;
    });
  }

  function syncPermGridByRole(roleVal, gridEl, customPerms, summaryEl) {
    const isAdmin = roleVal === 'admin';
    const defaults = isAdmin
      ? { manage_inbox: true, delete_conversation: true, delete_message: true, manage_team: true, manage_widget: true, manage_accounts: true }
      : { manage_inbox: true, delete_conversation: false, delete_message: false, manage_team: true, manage_widget: false, manage_accounts: false };
    const perms = customPerms || defaults;
    gridEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.checked = isAdmin ? true : Boolean(perms[cb.value]);
      cb.disabled = isAdmin;
    });
    updatePermSummary(gridEl, summaryEl);
  }

  function readPermGrid(gridEl) {
    const obj = {};
    gridEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      obj[cb.value] = Boolean(cb.checked);
    });
    return obj;
  }

  newAccRoleCards.querySelectorAll('.role-card').forEach(btn => {
    btn.onclick = () => {
      newAccRole.value = btn.dataset.role;
      setRoleCardsUI(newAccRoleCards, newAccRole.value);
      syncPermGridByRole(newAccRole.value, newAccPermGrid, null, newAccPermSummary);
    };
  });
  newAccPermGrid.addEventListener('change', () => updatePermSummary(newAccPermGrid, newAccPermSummary));
  setRoleCardsUI(newAccRoleCards, newAccRole.value);
  syncPermGridByRole(newAccRole.value, newAccPermGrid, null, newAccPermSummary);

  permModalRoleCards.querySelectorAll('.role-card').forEach(btn => {
    btn.onclick = () => {
      if (btn.disabled) return;
      permModalRole.value = btn.dataset.role;
      setRoleCardsUI(permModalRoleCards, permModalRole.value);
      syncPermGridByRole(permModalRole.value, permModalGrid, null, permModalSummary);
    };
  });
  permModalGrid.addEventListener('change', () => updatePermSummary(permModalGrid, permModalSummary));

  function openPermModal(targetAgent) {
    editingPermAgentId = targetAgent.id;
    permModalTitle.textContent = `Phân quyền: ${targetAgent.display_name} (@${targetAgent.username})`;
    permModalError.style.display = 'none';
    permModalRole.value = targetAgent.role === 'admin' ? 'admin' : 'agent';
    const isSelf = Boolean(agent && targetAgent.id === agent.id);
    setRoleCardsUI(permModalRoleCards, permModalRole.value, isSelf);
    syncPermGridByRole(permModalRole.value, permModalGrid, targetAgent.permissions, permModalSummary);
    permModal.style.display = 'flex';
  }

  closePermModalBtn.onclick = () => { permModal.style.display = 'none'; };
  cancelPermModalBtn.onclick = () => { permModal.style.display = 'none'; };

  permModalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editingPermAgentId) return;
    permModalError.style.display = 'none';
    try {
      await api(`/api/agents/${editingPermAgentId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role: permModalRole.value,
          permissions: readPermGrid(permModalGrid)
        })
      });
      permModal.style.display = 'none';
      await loadAgents();
    } catch (err) {
      permModalError.textContent = err.message;
      permModalError.style.display = 'block';
    }
  });

  if (accountsSearchInput) accountsSearchInput.addEventListener('input', renderAccounts);
  if (accountsRoleFilter) accountsRoleFilter.addEventListener('change', renderAccounts);

  function renderAccounts() {
    const q = (accountsSearchInput ? accountsSearchInput.value : '').trim().toLowerCase();
    const roleFilter = accountsRoleFilter ? accountsRoleFilter.value : 'all';

    const filtered = agentsList.filter(a => {
      if (roleFilter !== 'all' && a.role !== roleFilter) return false;
      if (q) {
        return (a.display_name || '').toLowerCase().includes(q)
          || (a.username || '').toLowerCase().includes(q)
          || (a.phone || '').toLowerCase().includes(q);
      }
      return true;
    });

    accountsCount.textContent = filtered.length === agentsList.length
      ? String(agentsList.length)
      : `${filtered.length}/${agentsList.length}`;
    accountsList.innerHTML = '';

    if (filtered.length === 0) {
      accountsList.innerHTML = '<div style="padding:20px;text-align:center;color:#9ca3af;font-size:13px;">Không tìm thấy tài khoản nào phù hợp.</div>';
      return;
    }

    filtered.forEach(a => {
      const row = document.createElement('div');
      row.className = 'account-row';
      const isMe = agent && a.id === agent.id;
      const roleLabel = a.role === 'admin' ? 'Admin' : 'Nhân viên';
      const perms = a.permissions || {};
      const permBadgesHtml = Object.keys(PERM_LABELS).map(k => {
        const on = a.role === 'admin' || Boolean(perms[k]);
        return `<span class="perm-tag ${on ? '' : 'off'}">${PERM_LABELS[k]}</span>`;
      }).join('');

      row.innerHTML = `
        <div class="account-info">
          <div class="conv-avatar">
            ${avatarContent(a.avatar_url, (a.display_name || a.username).charAt(0).toUpperCase())}
            <span class="online-dot ${a.online ? 'on' : ''}"></span>
          </div>
          <div>
            <div>
              <strong>${escapeHtml(a.display_name)}</strong>
              ${isMe ? '<small style="color:#03a84e;font-weight:600;"> (Bạn)</small>' : ''}
              <span class="role-badge ${a.role === 'admin' ? 'admin' : 'agent'}">${roleLabel}</span>
            </div>
            <div class="account-meta">@${escapeHtml(a.username)}${a.phone ? ` • 📞 ${escapeHtml(a.phone)}` : ''} • ${a.online ? 'Đang online' : formatOfflineDuration(a.last_seen_at)}</div>
            <div class="perm-badges">${permBadgesHtml}</div>
          </div>
        </div>
        <div class="account-actions"></div>
      `;

      const actionsEl = row.querySelector('.account-actions');
      if (!isMe && hasPerm('manage_team')) {
        const chatBtn = document.createElement('button');
        chatBtn.className = 'btn-primary btn-xs';
        chatBtn.textContent = '💬 Nhắn tin';
        chatBtn.onclick = () => openDirectChat(a.id);
        actionsEl.appendChild(chatBtn);
      }

      if (hasPerm('manage_accounts')) {
        const editBtn = document.createElement('button');
        editBtn.className = 'btn-outline btn-xs';
        editBtn.textContent = '✏️ Sửa';
        editBtn.onclick = () => openEditAccountModal(a);
        actionsEl.appendChild(editBtn);

        const permBtn = document.createElement('button');
        permBtn.className = 'btn-outline btn-xs';
        permBtn.textContent = '🔑 Phân quyền';
        permBtn.onclick = () => openPermModal(a);
        actionsEl.appendChild(permBtn);

        if (!isMe) {
          const delBtn = document.createElement('button');
          delBtn.className = 'btn-danger-outline btn-xs';
          delBtn.textContent = 'Xoá';
          delBtn.onclick = async () => {
            if (!confirm(`Bạn có chắc muốn xoá tài khoản @${a.username}?`)) return;
            try {
              await api(`/api/agents/${a.id}`, { method: 'DELETE' });
              await loadAgents();
            } catch (err) {
              alert(err.message);
            }
          };
          actionsEl.appendChild(delBtn);
        }
      }

      accountsList.appendChild(row);
    });
  }

  function renderAvatarPreview(el, clearBtn, url, fallbackName) {
    const initial = (fallbackName || 'A').charAt(0).toUpperCase();
    el.innerHTML = avatarContent(url, initial);
    if (clearBtn) clearBtn.style.display = url ? 'inline-block' : 'none';
  }

  function openEditAccountModal(targetAgent) {
    editingInfoAgentId = targetAgent.id;
    editAccountTitle.textContent = `Sửa tài khoản: @${targetAgent.username}`;
    editAccUsername.value = targetAgent.username || '';
    editAccDisplayName.value = targetAgent.display_name || '';
    editAccPhone.value = targetAgent.phone || '';
    editAccPassword.value = '';
    editingAccAvatarUrl = targetAgent.avatar_url || '';
    renderAvatarPreview(editAccAvatarPreview, editAccAvatarClearBtn, editingAccAvatarUrl, targetAgent.display_name || targetAgent.username);
    editAccountError.style.display = 'none';
    editAccountModal.style.display = 'flex';
  }
  editAccAvatarBtn.onclick = () => editAccAvatarInput.click();
  editAccAvatarClearBtn.onclick = () => {
    editingAccAvatarUrl = '';
    renderAvatarPreview(editAccAvatarPreview, editAccAvatarClearBtn, '', editAccDisplayName.value || editAccUsername.value);
  };
  editAccAvatarInput.onchange = async () => {
    const file = editAccAvatarInput.files && editAccAvatarInput.files[0];
    editAccAvatarInput.value = '';
    if (!file) return;
    try {
      editingAccAvatarUrl = await uploadImageFile(file);
      renderAvatarPreview(editAccAvatarPreview, editAccAvatarClearBtn, editingAccAvatarUrl, editAccDisplayName.value || editAccUsername.value);
    } catch (err) {
      editAccountError.textContent = err.message;
      editAccountError.style.display = 'block';
    }
  };
  closeEditAccountBtn.onclick = () => { editAccountModal.style.display = 'none'; };
  cancelEditAccountBtn.onclick = () => { editAccountModal.style.display = 'none'; };

  editAccountForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editingInfoAgentId) return;
    editAccountError.style.display = 'none';
    try {
      const body = {
        username: editAccUsername.value.trim(),
        display_name: editAccDisplayName.value.trim(),
        phone: editAccPhone.value.trim(),
        avatar_url: editingAccAvatarUrl
      };
      if (editAccPassword.value) {
        body.password = editAccPassword.value;
      }
      await api(`/api/agents/${editingInfoAgentId}`, {
        method: 'PATCH',
        body: JSON.stringify(body)
      });
      editAccountModal.style.display = 'none';
      await loadAgents();
      if (hasPerm('manage_team')) await loadTeamRooms();
    } catch (err) {
      editAccountError.textContent = err.message;
      editAccountError.style.display = 'block';
    }
  });

  // My Profile & Change Password
  const openMyProfile = () => {
    if (!agent) return;
    profileUsername.value = agent.username || '';
    profileDisplayName.value = agent.display_name || '';
    profilePhone.value = agent.phone || '';
    profileCurrentPass.value = '';
    profileNewPass.value = '';
    editingProfileAvatarUrl = agent.avatar_url || '';
    renderAvatarPreview(profileAvatarPreview, profileAvatarClearBtn, editingProfileAvatarUrl, agent.display_name || agent.username);
    profileModalError.style.display = 'none';
    profileModal.style.display = 'flex';
  };
  openProfileBtn.onclick = openMyProfile;
  if (navBrandAvatar) navBrandAvatar.onclick = openMyProfile;
  profileAvatarBtn.onclick = () => profileAvatarInput.click();
  profileAvatarClearBtn.onclick = () => {
    editingProfileAvatarUrl = '';
    renderAvatarPreview(profileAvatarPreview, profileAvatarClearBtn, '', profileDisplayName.value || profileUsername.value);
  };
  profileAvatarInput.onchange = async () => {
    const file = profileAvatarInput.files && profileAvatarInput.files[0];
    profileAvatarInput.value = '';
    if (!file) return;
    try {
      editingProfileAvatarUrl = await uploadImageFile(file);
      renderAvatarPreview(profileAvatarPreview, profileAvatarClearBtn, editingProfileAvatarUrl, profileDisplayName.value || profileUsername.value);
    } catch (err) {
      profileModalError.textContent = err.message;
      profileModalError.style.display = 'block';
    }
  };
  closeProfileModalBtn.onclick = () => { profileModal.style.display = 'none'; };
  cancelProfileModalBtn.onclick = () => { profileModal.style.display = 'none'; };

  profileModalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    profileModalError.style.display = 'none';
    try {
      const updated = await api('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          display_name: profileDisplayName.value.trim(),
          phone: profilePhone.value.trim(),
          avatar_url: editingProfileAvatarUrl
        })
      });
      if (updated && updated.agent) {
        agent = updated.agent;
        agentDisplay.textContent = agent.display_name || agent.username;
        updateNavBrandAvatar();
      }
      if (profileCurrentPass.value || profileNewPass.value) {
        await api('/api/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({
            currentPassword: profileCurrentPass.value,
            newPassword: profileNewPass.value
          })
        });
      }
      profileModal.style.display = 'none';
      await loadAgents();
      if (hasPerm('manage_team')) await loadTeamRooms();
    } catch (err) {
      profileModalError.textContent = err.message;
      profileModalError.style.display = 'block';
    }
  });

  createAccountForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    createAccountError.style.display = 'none';
    createAccountOk.style.display = 'none';
    try {
      await api('/api/agents', {
        method: 'POST',
        body: JSON.stringify({
          username: newAccUsername.value.trim(),
          display_name: newAccDisplayName.value.trim(),
          phone: newAccPhone ? newAccPhone.value.trim() : '',
          password: newAccPassword.value,
          role: newAccRole.value,
          permissions: readPermGrid(newAccPermGrid)
        })
      });
      newAccUsername.value = '';
      newAccDisplayName.value = '';
      if (newAccPhone) newAccPhone.value = '';
      newAccPassword.value = '';
      syncPermGridByRole(newAccRole.value, newAccPermGrid);
      createAccountOk.style.display = 'inline';
      setTimeout(() => { createAccountOk.style.display = 'none'; }, 3000);
      await loadAgents();
    } catch (err) {
      createAccountError.textContent = err.message;
      createAccountError.style.display = 'block';
    }
  });
})();
