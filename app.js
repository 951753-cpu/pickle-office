/* ============================================================
   피클 합동 비서실 · app.js
   삐삐 & 배배님 피클이 함께 쓰는 작은 사무실
   ------------------------------------------------------------
   · window.FIREBASE_CONFIG 가 있으면 Firebase Realtime Database(v10)로,
     없으면 localStorage 데모 모드로 동작합니다.
   · 화면 구조는 index.html, 디자인은 styles.css 를 봐 주세요.
   ============================================================ */

(() => {
  'use strict';

  /* ─────────────────────────────────────────────
     0. 기본 설정
     ───────────────────────────────────────────── */
  const officeId =
    String(window.PICKLE_OFFICE_ID || 'pibbi-baebae').replace(/[^a-zA-Z0-9_-]/g, '') || 'pibbi-baebae';

  const LS_PREFIX = `pickle-office:v1:${officeId}:`;
  const LS_ME = `${LS_PREFIX}me`;
  const AWAY_AFTER = 2 * 60 * 1000; // 2분 동안 소식 없으면 '자리 비움'
  const HEARTBEAT_MS = 25 * 1000;

  const CHARACTERS = {
    pibbi: { id: 'pibbi', name: '삐삐', short: '삐삐', sub: '삐찌님의 피클', color: '#2F7DF6' },
    baebae: { id: 'baebae', name: '배배님 피클', short: '배배', sub: '배배님의 피클', color: '#A78BFA' }
  };

  const STATUS_PRESETS = [
    { text: '일하는 중', emoji: '💻' },
    { text: '회의 대기', emoji: '🗓️' },
    { text: '휴식 중', emoji: '🌿' },
    { text: '집중 모드', emoji: '🎧' },
    { text: '커피 타임', emoji: '☕' },
    { text: '자리 비움', emoji: '👻' }
  ];

  const REACTIONS = ['👍', '🎉', '☕', '💡', '😆', '❤️', '🔥', '🌙'];

  /* 맵 위 구역(퍼센트 좌표) — index.html 의 방 배치와 맞춰져 있어요 */
  const ROOMS = {
    hall: { label: '로비', emoji: '🚪', rect: { x: 0, y: 0, w: 50, h: 48 } },
    lounge: { label: '라운지', emoji: '🌿', rect: { x: 0, y: 48, w: 50, h: 52 }, anchor: { x: 26, y: 76 } },
    meeting: { label: '회의실', emoji: '🗣️', rect: { x: 50, y: 0, w: 50, h: 48 }, anchor: { x: 76, y: 28 } },
    work: { label: '작업실', emoji: '🧰', rect: { x: 50, y: 48, w: 50, h: 52 }, anchor: { x: 76, y: 78 } }
  };

  const DEFAULT_POS = {
    pibbi: { x: 28, y: 88 },
    baebae: { x: 57, y: 88 }
  };

  const STATUS_FLOW = ['todo', 'doing', 'done'];
  const STATUS_LABEL = { todo: '대기', doing: '진행중', done: '완료' };
  const ASSIGNEE_LABEL = { pibbi: '삐삐', baebae: '배배', both: '함께' };

  /* ─────────────────────────────────────────────
     1. 작은 도우미들
     ───────────────────────────────────────────── */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  const esc = (value) =>
    String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const uid = () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const fmtTime = (at) => {
    const d = new Date(Number(at) || Date.now());
    return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  };

  const dayLabel = () =>
    new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });

  const emojiForStatus = (text) => {
    const hit = STATUS_PRESETS.find((p) => p.text === text);
    return hit ? hit.emoji : '💬';
  };

  /* 받침에 따라 '로' / '으로'를 골라 줍니다 */
  const roParticle = (word) => {
    const last = String(word || '').trim().slice(-1);
    const code = last.charCodeAt(0);
    const isHangul = code >= 0xac00 && code <= 0xd7a3;
    if (!isHangul) return '로';
    return (code - 0xac00) % 28 !== 0 ? '으로' : '로';
  };

  /* ─────────────────────────────────────────────
     2. 캐릭터 그림 (인라인 SVG)
     ───────────────────────────────────────────── */
  const svgPibbi = () => `
    <svg viewBox="0 0 120 120" role="img" aria-label="삐삐">
      <defs>
        <linearGradient id="gPibbi" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#64ADFF" />
          <stop offset="100%" stop-color="#2B75EC" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="112" rx="29" ry="5.5" fill="#2B2C3E" opacity=".13" />
      <g fill="url(#gPibbi)">
        <rect x="18" y="14" width="25" height="88" rx="12.5" />
        <rect x="77" y="14" width="25" height="88" rx="12.5" />
        <rect x="30" y="54" width="60" height="18" rx="9" />
        <rect x="30" y="84" width="60" height="18" rx="9" />
      </g>
      <path d="M103 62 q13 -5 11 -17" stroke="#2B75EC" stroke-width="9" stroke-linecap="round" fill="none" />
      <path d="M17 74 q-12 2 -13 -9" stroke="#2B75EC" stroke-width="9" stroke-linecap="round" fill="none" />
      <g fill="#26273A">
        <ellipse cx="31" cy="40" rx="7.6" ry="9.6" />
        <ellipse cx="89" cy="40" rx="7.6" ry="9.6" />
      </g>
      <g fill="#FFFFFF">
        <circle cx="33.6" cy="35.8" r="2.6" />
        <circle cx="91.6" cy="35.8" r="2.6" />
      </g>
      <g fill="#FF9EC4" opacity=".85">
        <ellipse cx="31" cy="61" rx="7" ry="4" />
        <ellipse cx="89" cy="61" rx="7" ry="4" />
      </g>
      <path d="M60 30 l2.6 6.4 6.4 2.6 -6.4 2.6 -2.6 6.4 -2.6 -6.4 -6.4 -2.6 6.4 -2.6z" fill="#FFD166" opacity=".95" />
    </svg>`;

  const svgBaebae = () => `
    <svg viewBox="0 0 120 120" role="img" aria-label="배배님 피클">
      <defs>
        <linearGradient id="gBaebae" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#C9B6FF" />
          <stop offset="100%" stop-color="#9A7CF0" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="112" rx="31" ry="5.5" fill="#2B2C3E" opacity=".13" />
      <path d="M60 22 C52 6 30 4 24 20 C8 20 2 40 12 52 C2 66 6 92 26 98 C34 112 52 114 60 104 C68 114 86 112 94 98 C114 92 118 66 108 52 C118 40 112 20 96 20 C90 4 68 6 60 22 Z"
        fill="url(#gBaebae)" />
      <g fill="#26273A">
        <ellipse cx="45" cy="54" rx="8" ry="11.5" />
        <ellipse cx="75" cy="54" rx="8" ry="11.5" />
      </g>
      <g fill="#FFFFFF">
        <circle cx="47.6" cy="49.5" r="2.7" />
        <circle cx="77.6" cy="49.5" r="2.7" />
      </g>
      <g fill="#FF9EC4" opacity=".8">
        <ellipse cx="28" cy="65" rx="6.5" ry="3.8" />
        <ellipse cx="92" cy="65" rx="6.5" ry="3.8" />
      </g>
      <path d="M54 69 q6 5 12 0" stroke="#4B3B77" stroke-width="3" stroke-linecap="round" fill="none" opacity=".62" />
      <path d="M97 28 l2.2 5.4 5.4 2.2 -5.4 2.2 -2.2 5.4 -2.2 -5.4 -5.4 -2.2 5.4 -2.2z" fill="#FFE08A" opacity=".95" />
    </svg>`;

  const charSVG = (who) => (who === 'baebae' ? svgBaebae() : svgPibbi());

  function paintAvatars(root = document) {
    $$('.avatar[data-who]', root).forEach((el) => {
      el.innerHTML = charSVG(el.dataset.who === 'baebae' ? 'baebae' : 'pibbi');
    });
  }

  /* ─────────────────────────────────────────────
     3. 저장소 (데모 / Firebase)
     ───────────────────────────────────────────── */

  function createDemoStore() {
    const listeners = new Map();

    const read = (name) => {
      try {
        const raw = localStorage.getItem(LS_PREFIX + name);
        return raw ? JSON.parse(raw) || {} : {};
      } catch (err) {
        console.warn('[비서실] 저장된 값을 읽지 못했어요', err);
        return {};
      }
    };

    const emit = (name, value) => {
      (listeners.get(name) || []).forEach((fn) => {
        try {
          fn(value);
        } catch (err) {
          console.warn('[비서실] 화면 갱신 중 문제', err);
        }
      });
    };

    const write = (name, value) => {
      localStorage.setItem(LS_PREFIX + name, JSON.stringify(value));
      emit(name, value);
    };

    // 다른 탭에서 바뀐 값을 받아옵니다 (두 피클이 같은 브라우저에서 만날 때)
    window.addEventListener('storage', (event) => {
      if (!event.key || !event.key.startsWith(LS_PREFIX)) return;
      emit(event.key.slice(LS_PREFIX.length), read(event.key.slice(LS_PREFIX.length)));
    });

    return {
      mode: 'demo',
      subscribe(name, cb) {
        if (!listeners.has(name)) listeners.set(name, []);
        listeners.get(name).push(cb);
        cb(read(name));
        return () => {};
      },
      async put(name, id, value) {
        const all = read(name);
        all[id] = value;
        write(name, all);
      },
      async remove(name, id) {
        const all = read(name);
        delete all[id];
        write(name, all);
      },
      async push(name, item) {
        const all = read(name);
        const id = uid();
        all[id] = { ...item, id };
        write(name, all);
        return id;
      }
    };
  }

  async function createFirebaseStore(config) {
    const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const dbMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js');
    const app = appMod.initializeApp(config);
    const db = dbMod.getDatabase(app);
    const base = `offices/${officeId}`;

    const guard = async (task) => {
      try {
        await task();
      } catch (err) {
        reportSyncError(err);
      }
    };

    return {
      mode: 'firebase',
      subscribe(name, cb) {
        const nodeRef = dbMod.ref(db, `${base}/${name}`);
        return dbMod.onValue(
          nodeRef,
          (snap) => cb(snap.val() || {}),
          (err) => reportSyncError(err)
        );
      },
      async put(name, id, value) {
        await guard(() => dbMod.set(dbMod.ref(db, `${base}/${name}/${id}`), value));
      },
      async remove(name, id) {
        await guard(() => dbMod.remove(dbMod.ref(db, `${base}/${name}/${id}`)));
      },
      async push(name, item) {
        const nodeRef = dbMod.push(dbMod.ref(db, `${base}/${name}`));
        await guard(() => dbMod.set(nodeRef, { ...item, id: nodeRef.key }));
        return nodeRef.key;
      }
    };
  }

  async function initStore() {
    const config = window.FIREBASE_CONFIG;
    if (config && typeof config === 'object' && config.databaseURL) {
      try {
        const fb = await createFirebaseStore(config);
        return fb;
      } catch (err) {
        console.warn('[비서실] Firebase 연결에 실패했어요. 데모 모드로 엽니다.', err);
        setTimeout(() => toast('실시간 연결에 실패해서 데모 모드로 열었어요'), 600);
      }
    }
    return createDemoStore();
  }

  let syncErrorShown = false;
  function reportSyncError(err) {
    console.warn('[비서실] 실시간 저장소에 문제가 있어요', err);
    if (syncErrorShown) return;
    syncErrorShown = true;
    setTimeout(() => toast('실시간 DB에 접근하지 못했어요. Firebase 규칙을 확인해 주세요.'), 800);
  }

  /* ─────────────────────────────────────────────
     4. 상태
     ───────────────────────────────────────────── */
  const state = {
    me: null,
    presences: {},
    chat: {},
    agendas: {},
    todos: {},
    reactions: {},
    view: 'office'
  };

  const seenReactions = new Set();
  let reactionBaseline = 0;
  let store = null;
  let walkingTimer = null;
  let mapToastTimer = null;
  let lastChatCount = 0;
  let chatRendered = false;

  const charEls = {};

  /* ─────────────────────────────────────────────
     5. 화면 요소
     ───────────────────────────────────────────── */
  const el = {
    modeBadge: $('#modeBadge'),
    modeBadgeText: $('#modeBadgeText'),
    meChip: $('#meChip'),
    meChipName: $('#meChipName'),
    meChipStatus: $('#meChipStatus'),
    settingsBtn: $('#settingsBtn'),
    tabs: $$('.tab'),
    views: $$('.view'),
    chatDot: $('#chatDot'),

    officeMap: $('#officeMap'),
    charLayer: $('#charLayer'),
    reactionLayer: $('#reactionLayer'),
    mapToast: $('#mapToast'),
    myRoomLabel: $('#myRoomLabel'),
    myStatusText: $('#myStatusText'),
    presenceList: $('#presenceList'),
    presenceNote: $('#presenceNote'),
    quickStatus: $('#quickStatus'),
    statusForm: $('#statusForm'),
    statusInput: $('#statusInput'),
    reactionPalette: $('#reactionPalette'),

    chatList: $('#chatList'),
    chatForm: $('#chatForm'),
    chatInput: $('#chatInput'),
    chatCount: $('#chatCount'),
    quickEmojis: $('#quickEmojis'),
    meetingBadge: $('#meetingBadge'),

    agendaForm: $('#agendaForm'),
    agendaInput: $('#agendaInput'),
    agendaList: $('#agendaList'),
    agendaProgress: $('#agendaProgress'),
    agendaBar: $('#agendaBar'),

    todoForm: $('#todoForm'),
    todoInput: $('#todoInput'),
    todoAssignee: $('#todoAssignee'),
    todoBoard: $('#todoBoard'),
    todoStats: $('#todoStats'),
    todoBadge: $('#todoBadge'),

    welcomeModal: $('#welcomeModal'),
    welcomeWho: $('#welcomeWho'),
    welcomeStatus: $('#welcomeStatus'),
    welcomePresets: $('#welcomePresets'),
    welcomeEnter: $('#welcomeEnter'),
    welcomeModeNote: $('#welcomeModeNote'),

    meModal: $('#meModal'),
    meWho: $('#meWho'),
    meStatusInput: $('#meStatusInput'),
    mePresets: $('#mePresets'),
    meSave: $('#meSave'),

    settingsModal: $('#settingsModal'),
    settingsModeText: $('#settingsModeText'),
    snippetCode: $('#snippetCode'),
    copySnippet: $('#copySnippet'),
    resetDemo: $('#resetDemo'),

    toastHost: $('#toastHost'),
    footMode: $('#footMode'),
    tipText: $('#tipText')
  };

  /* ─────────────────────────────────────────────
     6. 토스트·모달
     ───────────────────────────────────────────── */
  function toast(message) {
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    el.toastHost.appendChild(node);
    setTimeout(() => {
      node.classList.add('is-out');
      setTimeout(() => node.remove(), 280);
    }, 2300);
  }

  const openModals = [];

  function openModal(modal) {
    if (!modal || !modal.hidden) return;
    modal.hidden = false;
    openModals.push(modal);
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.hidden = true;
    const idx = openModals.indexOf(modal);
    if (idx >= 0) openModals.splice(idx, 1);
    if (!openModals.length) document.body.style.overflow = '';
  }

  function closeTopModal() {
    const top = openModals[openModals.length - 1];
    if (top && top !== el.welcomeModal) closeModal(top);
  }

  /* ─────────────────────────────────────────────
     7. 내 정보
     ───────────────────────────────────────────── */
  /* 탭마다 '내 피클'을 따로 고를 수 있도록 sessionStorage를 씁니다 */
  const meStore = (() => {
    try {
      sessionStorage.setItem('__pickle_test__', '1');
      sessionStorage.removeItem('__pickle_test__');
      return sessionStorage;
    } catch {
      return localStorage;
    }
  })();

  function readMe() {
    try {
      const raw = meStore.getItem(LS_ME);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !CHARACTERS[parsed.id]) return null;
      return {
        id: parsed.id,
        status: String(parsed.status || '일하는 중').slice(0, 24),
        emoji: parsed.emoji || emojiForStatus(parsed.status || '일하는 중')
      };
    } catch {
      return null;
    }
  }

  function saveMe(me) {
    try {
      meStore.setItem(LS_ME, JSON.stringify(me));
    } catch (err) {
      console.warn('[비서실] 내 정보를 저장하지 못했어요', err);
    }
  }

  function enterAs(me, opts = {}) {
    state.me = me;
    saveMe(me);
    const current = state.presences[me.id];
    const pos =
      current && Number.isFinite(current.x) && Number.isFinite(current.y)
        ? { x: current.x, y: current.y }
        : { ...DEFAULT_POS[me.id] };
    const presence = {
      x: pos.x,
      y: pos.y,
      status: me.status || '일하는 중',
      emoji: me.emoji || '💬',
      updatedAt: Date.now()
    };
    state.presences[me.id] = presence;
    if (store) store.put('presence', me.id, presence);
    renderMeChip();
    renderPresence();
    renderPresenceList();
    renderQuickStatus();
    updateMyRoomLabel();
    if (!opts.silent) toast(`${me.emoji || '👋'} ${CHARACTERS[me.id].short}${roParticle(CHARACTERS[me.id].short)} 입장했어요`);
  }

  function setMyStatus(text, emoji) {
    if (!state.me) {
      openWelcome();
      return;
    }
    const clean = String(text || '').trim().slice(0, 24) || '일하는 중';
    const nextEmoji = emoji || emojiForStatus(clean);
    state.me = { ...state.me, status: clean, emoji: nextEmoji };
    saveMe(state.me);
    const prev = state.presences[state.me.id] || { ...DEFAULT_POS[state.me.id], x: DEFAULT_POS[state.me.id].x, y: DEFAULT_POS[state.me.id].y };
    const presence = { ...prev, status: clean, emoji: nextEmoji, updatedAt: Date.now() };
    state.presences[state.me.id] = presence;
    if (store) store.put('presence', state.me.id, presence);
    renderMeChip();
    renderPresence();
    renderPresenceList();
    renderQuickStatus();
    updateMyRoomLabel();
    toast(`${nextEmoji} 상태를 "${clean}"${roParticle(clean)} 바꿨어요`);
  }

  function renderMeChip() {
    if (!state.me) {
      el.meChipName.textContent = '게스트';
      el.meChipStatus.textContent = '입장 전';
      return;
    }
    el.meChipName.textContent = CHARACTERS[state.me.id].name;
    el.meChipStatus.textContent = state.me.status || '일하는 중';

    const other = state.me.id === 'pibbi' ? '배배님 피클' : '삐삐';
    el.chatInput.placeholder = `${other === '삐삐' ? '삐삐' : '배배'}에게 한마디…`;
    if (el.tipText) {
      el.tipText.textContent = `💡 다른 탭에서 ${other}${roParticle(other)} 접속하면, 여기서 나누는 대화·할 일이 실시간으로 같이 보여요.`;
    }
    const avatar = $('.me-chip-avatar', el.meChip);
    avatar.dataset.who = state.me.id;
    avatar.innerHTML = charSVG(state.me.id);
  }

  /* ─────────────────────────────────────────────
     8. 오피스 맵
     ───────────────────────────────────────────── */
  function buildCharacters() {
    ['pibbi', 'baebae'].forEach((who) => {
      const node = document.createElement('div');
      node.className = 'char';
      node.dataset.who = who;
      node.style.setProperty('--x', `${DEFAULT_POS[who].x}%`);
      node.style.setProperty('--y', `${DEFAULT_POS[who].y}%`);
      node.innerHTML = `
        <div class="char-bubble">자리 비움</div>
        <div class="char-body">${charSVG(who)}</div>
        <div class="char-tag">${esc(CHARACTERS[who].short)}</div>`;
      node.addEventListener('click', (event) => {
        event.stopPropagation();
        onCharClick(who);
      });
      el.charLayer.appendChild(node);
      charEls[who] = node;
    });
  }

  function onCharClick(who) {
    if (state.me && state.me.id === who) {
      openMeModal();
      return;
    }
    const p = state.presences[who];
    const online = p && p.updatedAt && Date.now() - p.updatedAt < AWAY_AFTER;
    if (!online) {
      toast(`${CHARACTERS[who].name}는 아직 자리에 없어요 👻`);
      return;
    }
    const room = ROOMS[zoneAt(p.x, p.y)];
    toast(`${CHARACTERS[who].name} · ${p.status || '일하는 중'} (${room.label})`);
  }

  function zoneAt(x, y) {
    const px = Number(x);
    const py = Number(y);
    for (const [key, room] of Object.entries(ROOMS)) {
      const r = room.rect;
      if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return key;
    }
    return 'lounge';
  }

  function isOnline(who) {
    if (state.me && state.me.id === who) return true;
    const p = state.presences[who];
    return Boolean(p && p.updatedAt && Date.now() - p.updatedAt < AWAY_AFTER);
  }

  function renderPresence() {
    ['pibbi', 'baebae'].forEach((who) => {
      const node = charEls[who];
      if (!node) return;
      const p = state.presences[who];
      const me = state.me && state.me.id === who;
      const online = isOnline(who);
      const pos = p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : DEFAULT_POS[who];
      const status = online ? (p && p.status) || '일하는 중' : '자리 비움';

      node.style.setProperty('--x', `${clamp(pos.x, 2, 98)}%`);
      node.style.setProperty('--y', `${clamp(pos.y, 6, 96)}%`);
      node.classList.toggle('char--away', !online);
      node.classList.toggle('char-me', Boolean(me));

      const bubble = $('.char-bubble', node);
      bubble.textContent = status;
      bubble.title = `${CHARACTERS[who].name} · ${status}`;

      $('.char-tag', node).textContent = me ? `${CHARACTERS[who].short} (나)` : CHARACTERS[who].short;
      node.setAttribute('aria-label', `${CHARACTERS[who].name}, ${status}`);
    });
  }

  function renderPresenceList() {
    el.presenceList.innerHTML = ['pibbi', 'baebae']
      .map((who) => {
        const p = state.presences[who];
        const me = state.me && state.me.id === who;
        const online = isOnline(who);
        const room = p ? ROOMS[zoneAt(p.x, p.y)] : null;
        return `
          <li class="presence-row ${me ? 'is-me' : ''}">
            <span class="presence-avatar">${charSVG(who)}</span>
            <span class="presence-info">
              <span class="presence-name">
                ${esc(CHARACTERS[who].name)}
                <span class="online-dot ${online ? '' : 'is-off'}"></span>
              </span>
              <span class="presence-status">${esc(online ? (p && p.status) || '일하는 중' : '자리 비움')}</span>
            </span>
            <span class="presence-room">${esc(online && room ? room.label : '오프라인')}</span>
          </li>`;
      })
      .join('');
  }

  function updateMyRoomLabel() {
    if (!state.me) {
      el.myRoomLabel.textContent = '아직 입장 전이에요';
      el.myStatusText.textContent = '—';
      return;
    }
    const p = state.presences[state.me.id];
    const zone = p ? ROOMS[zoneAt(p.x, p.y)] : ROOMS.lounge;
    el.myRoomLabel.textContent = `지금 ${zone.emoji} ${zone.label}에 있어요`;
    el.myStatusText.textContent = `${state.me.emoji || '💬'} ${(p && p.status) || state.me.status || '일하는 중'}`;
  }

  function moveMe(x, y) {
    if (!state.me) {
      openWelcome();
      return;
    }
    const id = state.me.id;
    const prev = state.presences[id] || { ...DEFAULT_POS[id] };
    const next = {
      ...prev,
      x: Math.round(clamp(x, 3, 97) * 10) / 10,
      y: Math.round(clamp(y, 8, 94) * 10) / 10,
      updatedAt: Date.now()
    };
    state.presences[id] = next;
    renderPresence();
    renderPresenceList();
    updateMyRoomLabel();

    const node = charEls[id];
    if (node) {
      node.classList.add('walking');
      clearTimeout(walkingTimer);
      walkingTimer = setTimeout(() => node.classList.remove('walking'), 1000);
    }

    if (store) store.put('presence', id, next);

    const zone = ROOMS[zoneAt(next.x, next.y)];
    showMapToast(`${zone.emoji} ${zone.label}${roParticle(zone.label)} 이동!`);
  }

  function showMapToast(message) {
    el.mapToast.textContent = message;
    el.mapToast.hidden = false;
    clearTimeout(mapToastTimer);
    mapToastTimer = setTimeout(() => {
      el.mapToast.hidden = true;
    }, 1500);
  }

  function goToRoom(view) {
    setView(view);
    if (!state.me) return;
    if (view !== 'meeting' && view !== 'work') return;
    const anchor = ROOMS[view].anchor;
    const p = state.presences[state.me.id];
    if (!p || zoneAt(p.x, p.y) !== view) moveMe(anchor.x, anchor.y);
  }

  /* ─────────────────────────────────────────────
     9. 상태 칩·리액션
     ───────────────────────────────────────────── */
  function renderQuickStatus() {
    const current = state.me ? state.me.status : null;
    el.quickStatus.innerHTML = STATUS_PRESETS.map(
      (s) => `<button class="chip ${current === s.text ? 'is-active' : ''}" type="button"
        data-status-text="${esc(s.text)}" data-status-emoji="${s.emoji}">${s.emoji} ${esc(s.text)}</button>`
    ).join('');
  }

  function buildReactionPalette() {
    el.reactionPalette.innerHTML = REACTIONS.map(
      (emoji) => `<button class="reaction-btn" type="button" data-emoji="${emoji}" aria-label="${emoji} 리액션 보내기">${emoji}</button>`
    ).join('');
  }

  function sendReaction(emoji) {
    if (!state.me) {
      openWelcome();
      return;
    }
    if (!store) return;
    store.push('reactions', { who: state.me.id, emoji, at: Date.now() });
  }

  function floatEmoji(emoji, x, y) {
    const node = document.createElement('span');
    node.className = 'float-emoji';
    node.textContent = emoji;
    node.style.setProperty('--x', `${clamp(Number(x) || 50, 4, 96)}%`);
    node.style.setProperty('--y', `${clamp(Number(y) || 50, 8, 94)}%`);
    el.reactionLayer.appendChild(node);
    setTimeout(() => node.remove(), 1900);
  }

  function handleReactions(data) {
    state.reactions = data || {};
    Object.entries(state.reactions).forEach(([id, r]) => {
      if (!r || !r.emoji || seenReactions.has(id)) return;
      seenReactions.add(id);
      if (Number(r.at) < reactionBaseline) return; // 새로고침 전의 옛 리액션은 조용히 지나가요
      const p = state.presences[r.who];
      const pos = p && Number.isFinite(p.x) ? p : DEFAULT_POS[r.who] || DEFAULT_POS.pibbi;
      floatEmoji(r.emoji, pos.x, pos.y);
    });
  }

  /* ─────────────────────────────────────────────
     10. 회의실 — 대화
     ───────────────────────────────────────────── */
  function renderChat() {
    const items = Object.values(state.chat || {})
      .filter((m) => m && m.text)
      .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));

    el.chatCount.textContent = `${items.length}개`;

    if (!items.length) {
      el.chatList.classList.remove('has-msgs');
      el.chatList.innerHTML = `
        <div class="chat-empty">
          <span class="big">☕</span>
          아직 대화가 없어요.<br />첫 마디를 건네볼까요?
        </div>`;
      lastChatCount = 0;
      chatRendered = true;
      return;
    }

    const nearBottom =
      el.chatList.scrollTop + el.chatList.clientHeight >= el.chatList.scrollHeight - 90;

    const rows = [`<div class="day-divider">${esc(dayLabel())}</div>`];
    items.forEach((m) => {
      const who = CHARACTERS[m.who] ? m.who : 'pibbi';
      const mine = state.me && state.me.id === m.who;
      rows.push(`
        <div class="msg ${mine ? 'msg-me' : ''}">
          <span class="msg-avatar">${charSVG(who)}</span>
          <div class="msg-main">
            <div class="msg-name">${esc(CHARACTERS[who].name)}</div>
            <div class="msg-bubble">${esc(m.text)}</div>
            <div class="msg-meta">${esc(fmtTime(m.at))}</div>
          </div>
        </div>`);
    });

    el.chatList.classList.add('has-msgs');
    el.chatList.innerHTML = rows.join('');
    if (!chatRendered || nearBottom) el.chatList.scrollTop = el.chatList.scrollHeight;

    if (chatRendered && lastChatCount > 0 && items.length > lastChatCount && state.view !== 'meeting') {
      el.chatDot.hidden = false;
    }
    lastChatCount = items.length;
    chatRendered = true;
  }

  function sendChat(text) {
    if (!state.me) {
      openWelcome();
      return;
    }
    const clean = String(text || '').trim();
    if (!clean) return;
    store.push('chat', { who: state.me.id, text: clean.slice(0, 500), at: Date.now() });
    el.chatInput.value = '';
  }

  /* ─────────────────────────────────────────────
     11. 회의실 — 안건
     ───────────────────────────────────────────── */
  function renderAgendas() {
    const items = Object.values(state.agendas || {})
      .filter((a) => a && a.text)
      .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));

    const done = items.filter((a) => a.done).length;
    el.agendaProgress.textContent = `${done} / ${items.length}`;
    el.agendaBar.style.width = items.length ? `${Math.round((done / items.length) * 100)}%` : '0%';

    if (!items.length) {
      el.agendaList.innerHTML = `
        <li class="empty-note">
          <span class="big">📝</span>
          안건이 비어 있어요.<br />오늘 이야기할 것을 하나 적어볼까요?
        </li>`;
      return;
    }

    el.agendaList.innerHTML = items
      .map(
        (a) => `
        <li class="agenda-item ${a.done ? 'done' : ''}" data-id="${esc(a.id)}">
          <button class="agenda-check" type="button" data-act="toggle"
            aria-label="${a.done ? '완료 취소' : '완료로 표시'}" aria-pressed="${a.done ? 'true' : 'false'}">✓</button>
          <span class="agenda-text">${esc(a.text)}
            <span class="agenda-meta">${esc(CHARACTERS[a.by] ? CHARACTERS[a.by].short : '함께')} · ${esc(fmtTime(a.at))}</span>
          </span>
          <button class="agenda-del" type="button" data-act="del" aria-label="안건 삭제">✕</button>
        </li>`
      )
      .join('');
  }

  async function addAgenda(text) {
    if (!state.me) {
      openWelcome();
      return;
    }
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean) return;
    await store.push('agendas', { text: clean, done: false, by: state.me.id, at: Date.now() });
    el.agendaInput.value = '';
  }

  /* ─────────────────────────────────────────────
     12. 작업실 — 할 일
     ───────────────────────────────────────────── */
  function renderTodos() {
    const items = Object.values(state.todos || {})
      .filter((t) => t && t.text)
      .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));

    const counts = { todo: 0, doing: 0, done: 0 };
    items.forEach((t) => {
      if (counts[t.status] != null) counts[t.status] += 1;
    });
    const pct = items.length ? Math.round((counts.done / items.length) * 100) : 0;
    el.todoBadge.textContent = `${pct}% 완료`;

    el.todoStats.innerHTML = `
      <span class="stat-chip">전체 <b>${items.length}</b></span>
      <span class="stat-chip">대기 <b>${counts.todo}</b></span>
      <span class="stat-chip">진행중 <b>${counts.doing}</b></span>
      <span class="stat-chip">완료 <b>${counts.done}</b></span>`;

    el.todoBoard.innerHTML = STATUS_FLOW.map((status) => {
      const list = items.filter((t) => (t.status || 'todo') === status);
      const cards = list.length
        ? list
            .map((t) => {
              const assignee = ASSIGNEE_LABEL[t.assignee] ? t.assignee : 'both';
              return `
                <article class="tcard" data-id="${esc(t.id)}" data-status="${status}">
                  <div class="tcard-top">
                    <span class="tcard-text">${esc(t.text)}</span>
                    <button class="tcard-del" type="button" data-act="del" aria-label="할 일 삭제">✕</button>
                  </div>
                  <div class="tcard-foot">
                    <span class="assignee assignee-${assignee}">${esc(ASSIGNEE_LABEL[assignee])}</span>
                    <button class="status-pill" type="button" data-act="cycle" data-status="${status}"
                      title="눌러서 다음 단계로">${STATUS_LABEL[status]}</button>
                  </div>
                </article>`;
            })
            .join('')
        : `<div class="tcol-empty">아직 없어요</div>`;

      return `
        <section class="tcol" data-status="${status}">
          <div class="tcol-head">
            <span class="dot"></span>${STATUS_LABEL[status]}
            <span class="tcol-count">${list.length}</span>
          </div>
          <div class="tcol-body">${cards}</div>
        </section>`;
    }).join('');
  }

  async function addTodo(text, assignee) {
    if (!state.me) {
      openWelcome();
      return;
    }
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean) return;
    await store.push('todos', {
      text: clean,
      assignee: ASSIGNEE_LABEL[assignee] ? assignee : 'both',
      status: 'todo',
      by: state.me.id,
      at: Date.now()
    });
    el.todoInput.value = '';
  }

  /* ─────────────────────────────────────────────
     13. 탭 전환
     ───────────────────────────────────────────── */
  function setView(name) {
    state.view = name;
    el.tabs.forEach((tab) => {
      const on = tab.dataset.view === name;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    el.views.forEach((view) => {
      const on = view.id === `view-${name}`;
      view.classList.toggle('is-active', on);
      view.hidden = !on;
    });
    if (name === 'meeting') {
      el.chatDot.hidden = true;
      if (el.chatList.children.length) el.chatList.scrollTop = el.chatList.scrollHeight;
    }
    updateMyRoomLabel();
  }

  /* ─────────────────────────────────────────────
     14. 모달 — 환영 / 내 정보 / 설정
     ───────────────────────────────────────────── */
  let welcomeWho = 'pibbi';
  let meWho = 'pibbi';

  function openWelcome() {
    welcomeWho = state.me ? state.me.id : 'pibbi';
    el.welcomeWho.querySelectorAll('.who-card').forEach((card) => {
      card.classList.toggle('is-selected', card.dataset.who === welcomeWho);
    });
    el.welcomeStatus.value = state.me ? state.me.status : '일하는 중';
    openModal(el.welcomeModal);
  }

  function openMeModal() {
    if (!state.me) {
      openWelcome();
      return;
    }
    meWho = state.me.id;
    el.meWho.querySelectorAll('.who-card').forEach((card) => {
      card.classList.toggle('is-selected', card.dataset.who === meWho);
    });
    el.meStatusInput.value = state.me.status || '일하는 중';
    renderPresetChips(el.mePresets, el.meStatusInput);
    openModal(el.meModal);
  }

  function renderPresetChips(container, input) {
    container.innerHTML = STATUS_PRESETS.map(
      (s) => `<button class="chip" type="button" data-text="${esc(s.text)}">${s.emoji} ${esc(s.text)}</button>`
    ).join('');
    container.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        input.value = chip.dataset.text;
      });
    });
  }

  function buildSnippet() {
    const cfg =
      window.FIREBASE_CONFIG && typeof window.FIREBASE_CONFIG === 'object' && window.FIREBASE_CONFIG.databaseURL
        ? window.FIREBASE_CONFIG
        : null;

    const configLine = cfg
      ? `  window.FIREBASE_CONFIG = ${JSON.stringify(cfg, null, 2).replace(/\n/g, '\n  ')};`
      : [
          '  window.FIREBASE_CONFIG = {',
          '    apiKey: "AIza…",',
          '    authDomain: "my-app.firebaseapp.com",',
          '    databaseURL: "https://my-app-default-rtdb.firebaseio.com",',
          '    projectId: "my-app",',
          '    appId: "1:000000000000:web:abcdef"',
          '  };'
        ].join('\n');

    return ['<script>', configLine, `  window.PICKLE_OFFICE_ID = "${officeId}";`, '</scr' + 'ipt>'].join('\n');
  }

  function openSettings() {
    el.settingsModeText.textContent =
      store && store.mode === 'firebase'
        ? '지금은 실시간 연결 모드예요. 두 사람이 같은 사무실을 함께 보고 있어요.'
        : '지금은 데모 모드예요. 이 브라우저에만 저장되고, 새로고침해도 그대로 남아 있어요.';
    el.snippetCode.textContent = buildSnippet();
    openModal(el.settingsModal);
  }

  /* ─────────────────────────────────────────────
     15. 모드 표시
     ───────────────────────────────────────────── */
  function setModeBadge() {
    const live = store && store.mode === 'firebase';
    el.modeBadge.classList.toggle('is-live', Boolean(live));
    el.modeBadgeText.textContent = live ? '실시간 연결' : '데모 모드';
    el.modeBadge.title = live
      ? 'Firebase Realtime Database로 연결되어 있어요'
      : '이 브라우저(localStorage)에만 저장돼요';
    el.footMode.textContent = live
      ? 'Firebase Realtime Database 실시간 연결'
      : '이 브라우저에만 저장되는 데모 모드';
    if (el.welcomeModeNote) {
      el.welcomeModeNote.innerHTML = live
        ? '<strong>실시간 연결</strong> 중이에요. 배배님 피클과 같은 사무실을 함께 봐요.'
        : '아직 설정 전이라 <strong>데모 모드</strong>로 열려요. 이 브라우저에만 저장됩니다.';
    }
  }

  /* ─────────────────────────────────────────────
     16. 이벤트 연결
     ───────────────────────────────────────────── */
  function bindEvents() {
    /* 탭 */
    el.tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const view = tab.dataset.view;
        if (view === 'office') setView('office');
        else goToRoom(view);
      });
    });

    /* 맵 이동 */
    el.officeMap.addEventListener('click', (event) => {
      const enterBtn = event.target.closest('[data-enter]');
      if (enterBtn) {
        event.stopPropagation();
        goToRoom(enterBtn.dataset.enter);
        return;
      }
      const rect = el.officeMap.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 100;
      const y = ((event.clientY - rect.top) / rect.height) * 100;
      moveMe(x, y);
    });

    el.officeMap.tabIndex = 0;
    el.officeMap.addEventListener('keydown', (event) => {
      const map = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] };
      if (!map[event.key] || !state.me) return;
      event.preventDefault();
      const p = state.presences[state.me.id] || DEFAULT_POS[state.me.id];
      moveMe(p.x + map[event.key][0], p.y + map[event.key][1]);
    });

    /* 상태 */
    el.quickStatus.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-status-text]');
      if (!chip) return;
      setMyStatus(chip.dataset.statusText, chip.dataset.statusEmoji);
    });

    el.statusForm.addEventListener('submit', (event) => {
      event.preventDefault();
      setMyStatus(el.statusInput.value);
      el.statusInput.value = '';
    });

    el.reactionPalette.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-emoji]');
      if (btn) sendReaction(btn.dataset.emoji);
    });

    $('#openMeBtn').addEventListener('click', openMeModal);
    $('#goMeetingBtn').addEventListener('click', () => goToRoom('meeting'));
    $('#goWorkBtn').addEventListener('click', () => goToRoom('work'));

    el.meChip.addEventListener('click', () => {
      if (state.me) openMeModal();
      else openWelcome();
    });

    /* 대화 */
    el.chatForm.addEventListener('submit', (event) => {
      event.preventDefault();
      sendChat(el.chatInput.value);
    });

    el.quickEmojis.innerHTML = ['👋', '☕', '👍', '🎉', '🙏', '💡']
      .map((e) => `<button class="quick-emoji" type="button" data-emoji="${e}" aria-label="${e} 넣기">${e}</button>`)
      .join('');
    el.quickEmojis.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-emoji]');
      if (!btn) return;
      el.chatInput.value += btn.dataset.emoji;
      el.chatInput.focus();
    });

    /* 안건 */
    el.agendaForm.addEventListener('submit', (event) => {
      event.preventDefault();
      addAgenda(el.agendaInput.value);
    });

    el.agendaList.addEventListener('click', async (event) => {
      const item = event.target.closest('.agenda-item');
      const btn = event.target.closest('[data-act]');
      if (!item || !btn || !state.agendas[item.dataset.id]) return;
      const id = item.dataset.id;
      const agenda = state.agendas[id];
      if (btn.dataset.act === 'toggle') {
        await store.put('agendas', id, { ...agenda, done: !agenda.done });
      } else if (btn.dataset.act === 'del') {
        await store.remove('agendas', id);
        toast('안건을 지웠어요');
      }
    });

    /* 할 일 */
    el.todoForm.addEventListener('submit', (event) => {
      event.preventDefault();
      addTodo(el.todoInput.value, el.todoAssignee.value);
    });

    el.todoBoard.addEventListener('click', async (event) => {
      const card = event.target.closest('.tcard');
      const btn = event.target.closest('[data-act]');
      if (!card || !btn || !state.todos[card.dataset.id]) return;
      const id = card.dataset.id;
      const todo = state.todos[id];
      if (btn.dataset.act === 'cycle') {
        const idx = STATUS_FLOW.indexOf(todo.status || 'todo');
        const next = STATUS_FLOW[(idx + 1) % STATUS_FLOW.length];
        await store.put('todos', id, { ...todo, status: next });
      } else if (btn.dataset.act === 'del') {
        await store.remove('todos', id);
        toast('할 일을 지웠어요');
      }
    });

    /* 환영 모달 */
    el.welcomeWho.addEventListener('click', (event) => {
      const card = event.target.closest('.who-card');
      if (!card) return;
      welcomeWho = card.dataset.who;
      el.welcomeWho.querySelectorAll('.who-card').forEach((c) => {
        c.classList.toggle('is-selected', c === card);
      });
    });

    renderPresetChips(el.welcomePresets, el.welcomeStatus);

    el.welcomeEnter.addEventListener('click', () => {
      const status = el.welcomeStatus.value.trim() || '일하는 중';
      enterAs({ id: welcomeWho, status, emoji: emojiForStatus(status) });
      closeModal(el.welcomeModal);
      setView('office');
    });

    /* 내 정보 모달 */
    el.meWho.addEventListener('click', (event) => {
      const card = event.target.closest('.who-card');
      if (!card) return;
      meWho = card.dataset.who;
      el.meWho.querySelectorAll('.who-card').forEach((c) => {
        c.classList.toggle('is-selected', c === card);
      });
    });

    el.meSave.addEventListener('click', () => {
      const status = el.meStatusInput.value.trim() || '일하는 중';
      const emoji = emojiForStatus(status);
      const previousId = state.me ? state.me.id : null;

      if (previousId && previousId !== meWho) {
        // 쓰던 캐릭터는 자리 비움으로 돌려놓기
        const old = state.presences[previousId];
        if (old && store) {
          store.put('presence', previousId, { ...old, status: '자리 비움', emoji: '👻', updatedAt: 0 });
        }
      }

      enterAs({ id: meWho, status, emoji }, { silent: true });
      closeModal(el.meModal);
      toast(`${CHARACTERS[meWho].short} · ${status}${roParticle(status)} 바꿨어요`);
    });

    /* 설정 모달 */
    el.settingsBtn.addEventListener('click', openSettings);

    el.copySnippet.addEventListener('click', async () => {
      const text = buildSnippet();
      try {
        await navigator.clipboard.writeText(text);
        toast('코드를 복사했어요');
      } catch {
        const area = document.createElement('textarea');
        area.value = text;
        document.body.appendChild(area);
        area.select();
        try {
          document.execCommand('copy');
          toast('코드를 복사했어요');
        } catch {
          toast('복사가 안 되면 코드를 직접 선택해 주세요');
        }
        area.remove();
      }
    });

    el.resetDemo.addEventListener('click', () => {
      if (!window.confirm('데모 데이터(대화·안건·할 일·상태)를 모두 지울까요?')) return;
      Object.keys(localStorage)
        .filter((key) => key.startsWith(LS_PREFIX))
        .forEach((key) => localStorage.removeItem(key));
      window.location.reload();
    });

    /* 모달 닫기 */
    $$('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.closest('.modal')));
    });

    $$('.modal').forEach((modal) => {
      modal.addEventListener('click', (event) => {
        if (event.target === modal && modal !== el.welcomeModal) closeModal(modal);
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeTopModal();
    });
  }

  /* ─────────────────────────────────────────────
     17. 실시간 구독 · 타이머
     ───────────────────────────────────────────── */
  function subscribeAll() {
    store.subscribe('presence', (data) => {
      state.presences = data || {};
      renderPresence();
      renderPresenceList();
      updateMyRoomLabel();
      updateMeetingBadge();
    });

    store.subscribe('chat', (data) => {
      state.chat = data || {};
      renderChat();
    });

    store.subscribe('agendas', (data) => {
      state.agendas = data || {};
      renderAgendas();
    });

    store.subscribe('todos', (data) => {
      state.todos = data || {};
      renderTodos();
    });

    store.subscribe('reactions', (data) => {
      handleReactions(data);
    });
  }

  function startTimers() {
    // 내가 아직 사무실에 있다는 신호
    setInterval(() => {
      if (!state.me || document.hidden) return;
      const p = state.presences[state.me.id];
      if (!p) return;
      store.put('presence', state.me.id, { ...p, updatedAt: Date.now() });
    }, HEARTBEAT_MS);

    // 다른 피클이 자리를 비웠는지 화면에 반영
    setInterval(() => {
      renderPresence();
      renderPresenceList();
    }, 20 * 1000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.me) {
        const p = state.presences[state.me.id];
        if (p) store.put('presence', state.me.id, { ...p, updatedAt: Date.now() });
      }
    });

    // 탭을 닫거나 백그라운드로 갈 때 '자리 비움' 표시
    window.addEventListener('pagehide', () => {
      if (!state.me || !store) return;
      const p = state.presences[state.me.id];
      if (p) store.put('presence', state.me.id, { ...p, updatedAt: 0 });
    });
  }

  function updateMeetingBadge() {
    const people = ['pibbi', 'baebae'].filter((who) => isOnline(who)).length;
    el.meetingBadge.textContent = people > 1 ? `${people}명 함께 있는 중` : '혼자 회의실';
  }

  /* ─────────────────────────────────────────────
     18. 시작
     ───────────────────────────────────────────── */
  async function boot() {
    paintAvatars();
    buildCharacters();
    buildReactionPalette();
    bindEvents();
    renderMeChip();
    renderPresence();
    renderPresenceList();
    renderQuickStatus();
    renderChat();
    renderAgendas();
    renderTodos();
    updateMyRoomLabel();

    state.me = readMe();
    reactionBaseline = Date.now();

    store = await initStore();
    setModeBadge();
    subscribeAll();

    if (state.me) {
      enterAs(state.me, { silent: true });
      setTimeout(() => {
        if (state.me) toast(`${state.me.emoji || '👋'} 다시 오셨네요, ${CHARACTERS[state.me.id].short}!`);
      }, 700);
    } else {
      openWelcome();
    }

    startTimers();
    setInterval(updateMeetingBadge, 15 * 1000);
    updateMeetingBadge();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
