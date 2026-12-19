/**
 * Twitch Dual Stream & Merged Chat
 * Content Script (Manifest V3)
 */

(function () {
  'use strict';

  // State
  let state = {
    primaryChannel: '',
    secondaryChannel: '',
    isDualActive: false,
    chatFilter: 'all', // 'all' | 'stream1' | 'stream2'
    ws: null,
    autoScroll: true,
    isStream1Muted: false,
  };

  const RESERVED_PATHS = new Set([
    'directory', 'p', 'search', 'settings', 'subscriptions', 'inventory',
    'wallet', 'drops', 'messages', 'videos', 'clip', 'clips', 'downloads',
    'friends', 'moderator', 'turbo', 'prime', 'primegaming'
  ]);

  // Utility: Extract channel from current URL
  function detectPrimaryChannel() {
    const segments = window.location.pathname.split('/').filter(Boolean);
    if (segments.length > 0) {
      const candidate = segments[0].toLowerCase();
      if (!RESERVED_PATHS.has(candidate)) {
        return candidate;
      }
    }
    return '';
  }

  // Initialize Extension
  function init() {
    state.primaryChannel = detectPrimaryChannel();

    // Load saved secondary channel if exists
    if (chrome && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['tw_secondary_channel'], (res) => {
        if (res && res.tw_secondary_channel) {
          state.secondaryChannel = res.tw_secondary_channel;
        }
      });
    }

    createUI();
    observeNavigation();
  }

  // Monitor SPA URL changes
  function observeNavigation() {
    let lastUrl = location.href;
    const observer = new MutationObserver(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        const newPrimary = detectPrimaryChannel();
        if (newPrimary && newPrimary !== state.primaryChannel) {
          state.primaryChannel = newPrimary;
          updatePrimaryLabels();
          if (state.isDualActive) {
            reconnectChat();
          }
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Create UI Elements
  function createUI() {
    if (document.getElementById('tw-dual-launcher-btn')) return;

    // 1. Floating Launcher Button
    const launcherBtn = document.createElement('button');
    launcherBtn.id = 'tw-dual-launcher-btn';
    launcherBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="2" y="3" width="9" height="14" rx="2"></rect>
        <rect x="13" y="3" width="9" height="14" rx="2"></rect>
        <line x1="6" y1="21" x2="18" y2="21"></line>
      </svg>
      <span>Dual Stream</span>
    `;
    launcherBtn.addEventListener('click', toggleControlPanel);
    document.body.appendChild(launcherBtn);

    // 2. Control Panel
    const panel = document.createElement('div');
    panel.id = 'tw-dual-control-panel';
    panel.innerHTML = `
      <div class="tw-dual-panel-header">
        <h3>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9146ff" stroke-width="2">
            <rect x="2" y="3" width="9" height="14" rx="2"></rect>
            <rect x="13" y="3" width="9" height="14" rx="2"></rect>
          </svg>
          Dual Stream Setup
        </h3>
        <button class="tw-dual-close-btn" id="tw-dual-close-btn">&times;</button>
      </div>

      <div class="tw-dual-field">
        <label>Streamer 1 (Corrente):</label>
        <input type="text" class="tw-dual-input" id="tw-dual-stream1-input" value="${state.primaryChannel}" readonly style="opacity: 0.8;" />
      </div>

      <div class="tw-dual-field">
        <label>Streamer 2 (Da affiancare):</label>
        <input type="text" class="tw-dual-input" id="tw-dual-stream2-input" placeholder="es. blur, il_rosso, savyulte..." value="${state.secondaryChannel}" />
      </div>

      <div class="tw-dual-btn-group">
        <button class="tw-dual-btn tw-dual-btn-primary" id="tw-dual-start-btn">Attiva Dual Stream</button>
        <button class="tw-dual-btn tw-dual-btn-danger" id="tw-dual-stop-btn" style="display: none;">Disattiva</button>
      </div>

      <div class="tw-dual-quick-actions" id="tw-dual-actions-bar" style="display: none;">
        <button class="tw-dual-chip-btn" id="tw-dual-mute1-btn">🔇 Muto Stream 1</button>
        <button class="tw-dual-chip-btn" id="tw-dual-swap-btn">🔄 Inverti Stream</button>
        <button class="tw-dual-chip-btn" id="tw-dual-fs-btn">⛶ Schermo Intero</button>
      </div>
    `;

    document.body.appendChild(panel);

    // Attach Panel Events
    document.getElementById('tw-dual-close-btn').addEventListener('click', toggleControlPanel);
    document.getElementById('tw-dual-start-btn').addEventListener('click', startDualStream);
    document.getElementById('tw-dual-stop-btn').addEventListener('click', stopDualStream);
    document.getElementById('tw-dual-mute1-btn').addEventListener('click', toggleMuteStream1);
    document.getElementById('tw-dual-swap-btn').addEventListener('click', swapStreams);
    document.getElementById('tw-dual-fs-btn').addEventListener('click', toggleDualFullscreen);

    // Enter key inside input
    document.getElementById('tw-dual-stream2-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') startDualStream();
    });
  }

  function updatePrimaryLabels() {
    const input1 = document.getElementById('tw-dual-stream1-input');
    if (input1) input1.value = state.primaryChannel;
  }

  function toggleControlPanel() {
    const panel = document.getElementById('tw-dual-control-panel');
    if (panel) {
      panel.classList.toggle('show');
      if (panel.classList.contains('show')) {
        updatePrimaryLabels();
        const input2 = document.getElementById('tw-dual-stream2-input');
        if (input2 && !input2.value) input2.focus();
      }
    }
  }

  // Find native player element/container
  function getNativePlayerContainer() {
    return (
      document.querySelector('[data-a-target="player-container"]') ||
      document.querySelector('.video-player__container') ||
      document.querySelector('.persistent-player') ||
      document.querySelector('main [data-a-target="video-player"]')
    );
  }

  // Find native chat sidebar
  function getNativeChatContainer() {
    return (
      document.querySelector('.chat-shell') ||
      document.querySelector('section[data-a-target="chat-panel"]') ||
      document.querySelector('.chat-room') ||
      document.querySelector('.right-column')
    );
  }

  // ==========================================================================
  // Split Screen Activation / Deactivation
  // ==========================================================================

  function startDualStream() {
    const secInput = document.getElementById('tw-dual-stream2-input');
    const targetChannel = secInput ? secInput.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '') : '';

    if (!targetChannel) {
      alert('Inserisci il nome del secondo streamer!');
      return;
    }

    state.primaryChannel = detectPrimaryChannel();
    if (!state.primaryChannel) {
      alert('Non sei su un canale Twitch valido!');
      return;
    }

    if (targetChannel === state.primaryChannel.toLowerCase()) {
      alert('Il secondo streamer non può essere lo stesso del primo!');
      return;
    }

    state.secondaryChannel = targetChannel;

    // Save secondary channel to storage
    if (chrome && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ tw_secondary_channel: targetChannel });
    }

    const playerContainer = getNativePlayerContainer();
    if (!playerContainer) {
      alert('Impossibile trovare il player video di Twitch nella pagina.');
      return;
    }

    // 1. Style parent player container to flex row
    playerContainer.style.setProperty('display', 'flex', 'important');
    playerContainer.style.setProperty('flex-direction', 'row', 'important');
    playerContainer.style.setProperty('width', '100%', 'important');
    playerContainer.style.setProperty('height', '100%', 'important');

    // Make sure direct video wrapper takes 50%
    const nativePlayerInner = playerContainer.firstElementChild;
    if (nativePlayerInner) {
      nativePlayerInner.style.setProperty('flex', '1 1 50%', 'important');
      nativePlayerInner.style.setProperty('width', '50%', 'important');
      nativePlayerInner.style.setProperty('height', '100%', 'important');
      nativePlayerInner.style.setProperty('position', 'relative', 'important');

      // Add badge to primary stream if not present
      if (!nativePlayerInner.querySelector('.badge-stream1')) {
        const badge1 = document.createElement('div');
        badge1.className = 'tw-dual-pane-badge badge-stream1';
        badge1.innerText = state.primaryChannel;
        nativePlayerInner.appendChild(badge1);
      }
    }

    // 2. Remove old secondary pane if already exists
    const existingPane = document.getElementById('tw-dual-secondary-pane');
    if (existingPane) existingPane.remove();

    // 3. Create secondary player pane (iframe with parent=twitch.tv)
    const secPane = document.createElement('div');
    secPane.id = 'tw-dual-secondary-pane';
    secPane.className = 'tw-dual-player-pane';
    secPane.innerHTML = `
      <div class="tw-dual-pane-badge badge-stream2">${state.secondaryChannel}</div>
      <iframe
        src="https://player.twitch.tv/?channel=${state.secondaryChannel}&parent=twitch.tv&autoplay=true&muted=true"
        allowfullscreen="true"
        scrolling="no">
      </iframe>
    `;

    playerContainer.appendChild(secPane);

    // 4. Update UI Buttons
    state.isDualActive = true;
    document.getElementById('tw-dual-launcher-btn').classList.add('active');
    document.getElementById('tw-dual-start-btn').style.display = 'none';
    document.getElementById('tw-dual-stop-btn').style.display = 'block';
    document.getElementById('tw-dual-actions-bar').style.display = 'flex';

    // 5. Mount Merged Chat
    mountMergedChat();

    // Close panel
    const panel = document.getElementById('tw-dual-control-panel');
    if (panel) panel.classList.remove('show');
  }

  function stopDualStream() {
    state.isDualActive = false;

    // Remove secondary pane
    const secPane = document.getElementById('tw-dual-secondary-pane');
    if (secPane) secPane.remove();

    // Reset native player container
    const playerContainer = getNativePlayerContainer();
    if (playerContainer) {
      playerContainer.style.removeProperty('display');
      playerContainer.style.removeProperty('flex-direction');
      playerContainer.style.removeProperty('width');
      playerContainer.style.removeProperty('height');

      const nativePlayerInner = playerContainer.firstElementChild;
      if (nativePlayerInner) {
        nativePlayerInner.style.removeProperty('flex');
        nativePlayerInner.style.removeProperty('width');
        nativePlayerInner.style.removeProperty('height');
        nativePlayerInner.style.removeProperty('position');

        const badge1 = nativePlayerInner.querySelector('.badge-stream1');
        if (badge1) badge1.remove();
      }
    }

    // Unmount Merged Chat
    unmountMergedChat();

    // Reset UI
    document.getElementById('tw-dual-launcher-btn').classList.remove('active');
    document.getElementById('tw-dual-start-btn').style.display = 'block';
    document.getElementById('tw-dual-stop-btn').style.display = 'none';
    document.getElementById('tw-dual-actions-bar').style.display = 'none';
  }

  // ==========================================================================
  // Quick Actions (Mute / Swap / Fullscreen)
  // ==========================================================================

  function toggleMuteStream1() {
    const video = document.querySelector('video');
    const muteBtn = document.getElementById('tw-dual-mute1-btn');
    if (video) {
      video.muted = !video.muted;
      state.isStream1Muted = video.muted;
      if (muteBtn) {
        muteBtn.innerText = video.muted ? '🔊 Unmuto Stream 1' : '🔇 Muto Stream 1';
      }
    }
  }

  function swapStreams() {
    if (!state.isDualActive || !state.secondaryChannel) return;
    const oldPrimary = state.primaryChannel;
    const oldSecondary = state.secondaryChannel;

    // Navigate to secondary stream, with primary saved as secondary
    if (chrome && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ tw_secondary_channel: oldPrimary }, () => {
        window.location.href = `https://www.twitch.tv/${oldSecondary}`;
      });
    } else {
      window.location.href = `https://www.twitch.tv/${oldSecondary}`;
    }
  }

  function toggleDualFullscreen() {
    const playerContainer = getNativePlayerContainer();
    if (!playerContainer) return;

    if (!document.fullscreenElement) {
      playerContainer.requestFullscreen().catch((err) => {
        console.error('Errore durante fullscreen:', err);
      });
    } else {
      document.exitFullscreen();
    }
  }

  // ==========================================================================
  // Merged Chat (WebSocket IRC Client)
  // ==========================================================================

  function mountMergedChat() {
    const chatContainer = getNativeChatContainer();
    if (!chatContainer) {
      console.warn('Pannello chat di Twitch non trovato. Impossibile sovrapporre la chat unificata.');
      return;
    }

    // Remove if already exists
    unmountMergedChat();

    const mergedChat = document.createElement('div');
    mergedChat.id = 'tw-merged-chat-container';
    mergedChat.innerHTML = `
      <div class="tw-merged-chat-header">
        <div class="tw-merged-chat-title">
          <span>💬 Chat Unificata</span>
        </div>
        <div class="tw-merged-chat-tabs">
          <button class="tw-chat-tab-btn active" data-filter="all">Tutte</button>
          <button class="tw-chat-tab-btn" data-filter="stream1">${state.primaryChannel}</button>
          <button class="tw-chat-tab-btn" data-filter="stream2">${state.secondaryChannel}</button>
        </div>
      </div>

      <div class="tw-merged-chat-list" id="tw-merged-messages"></div>
      <div class="tw-chat-paused-notice" id="tw-chat-paused-notice">Chat in pausa per scroll. Clicca per andare in fondo.</div>

      <div class="tw-merged-chat-footer">
        <div class="tw-merged-chat-input-row">
          <select class="tw-chat-target-select" id="tw-chat-target-select">
            <option value="stream1">A: ${state.primaryChannel}</option>
            <option value="stream2" disabled>A: ${state.secondaryChannel} (Sola lettura)</option>
          </select>
          <input type="text" class="tw-merged-chat-input" id="tw-merged-input" placeholder="Invia un messaggio a ${state.primaryChannel}..." />
          <button class="tw-merged-chat-send-btn" id="tw-merged-send-btn">Invia</button>
        </div>
      </div>
    `;

    // Ensure relative positioning on chat container
    chatContainer.style.position = 'relative';
    chatContainer.appendChild(mergedChat);

    // Tab filter listeners
    mergedChat.querySelectorAll('.tw-chat-tab-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        mergedChat.querySelectorAll('.tw-chat-tab-btn').forEach((b) => b.classList.remove('active'));
        e.target.classList.add('active');
        state.chatFilter = e.target.dataset.filter;
        filterMessagesInDOM();
      });
    });

    // Scroll handling (pause auto-scroll when user scrolls up)
    const msgList = document.getElementById('tw-merged-messages');
    const pausedNotice = document.getElementById('tw-chat-paused-notice');

    msgList.addEventListener('scroll', () => {
      const isAtBottom = msgList.scrollHeight - msgList.scrollTop - msgList.clientHeight < 40;
      state.autoScroll = isAtBottom;
      pausedNotice.style.display = isAtBottom ? 'none' : 'block';
    });

    pausedNotice.addEventListener('click', () => {
      msgList.scrollTop = msgList.scrollHeight;
      state.autoScroll = true;
      pausedNotice.style.display = 'none';
    });

    // Input submission (forwards to native Twitch input)
    const inputField = document.getElementById('tw-merged-input');
    const sendBtn = document.getElementById('tw-merged-send-btn');

    const handleSend = () => {
      const text = inputField.value.trim();
      if (!text) return;
      sendMessageToNativeChat(text);
      inputField.value = '';
    };

    sendBtn.addEventListener('click', handleSend);
    inputField.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSend();
    });

    // Connect WebSocket
    connectIRC();
  }

  function unmountMergedChat() {
    if (state.ws) {
      try { state.ws.close(); } catch (_) {}
      state.ws = null;
    }
    const mergedChat = document.getElementById('tw-merged-chat-container');
    if (mergedChat) mergedChat.remove();
  }

  function reconnectChat() {
    unmountMergedChat();
    mountMergedChat();
  }

  // Connect to Twitch IRC WebSocket (Anonymous)
  function connectIRC() {
    if (state.ws) {
      try { state.ws.close(); } catch (_) {}
    }

    const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    state.ws = ws;

    ws.onopen = () => {
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands twitch.tv/membership\r\n');
      ws.send('PASS SCHMOOPIE\r\n');
      const nick = 'justinfan' + Math.floor(10000 + Math.random() * 89999);
      ws.send(`NICK ${nick}\r\n`);
      ws.send(`USER ${nick} 8 * :${nick}\r\n`);

      if (state.primaryChannel) {
        ws.send(`JOIN #${state.primaryChannel.toLowerCase()}\r\n`);
      }
      if (state.secondaryChannel) {
        ws.send(`JOIN #${state.secondaryChannel.toLowerCase()}\r\n`);
      }
    };

    ws.onmessage = (event) => {
      const lines = event.data.split('\r\n');
      for (const line of lines) {
        if (!line) continue;

        // PING -> PONG keepalive
        if (line.startsWith('PING')) {
          ws.send(line.replace('PING', 'PONG') + '\r\n');
          continue;
        }

        // Parse PRIVMSG
        if (line.includes('PRIVMSG')) {
          handleIncomingMessage(line);
        }
      }
    };

    ws.onerror = (err) => {
      console.error('Twitch IRC WebSocket Error:', err);
    };
  }

  // Parse raw Twitch IRC tags & line
  function handleIncomingMessage(rawLine) {
    try {
      let tags = {};
      let rest = rawLine;

      if (rawLine.startsWith('@')) {
        const spaceIdx = rawLine.indexOf(' ');
        const tagsPart = rawLine.slice(1, spaceIdx);
        rest = rawLine.slice(spaceIdx + 1);

        tagsPart.split(';').forEach((item) => {
          const [k, v] = item.split('=');
          tags[k] = v;
        });
      }

      // Match channel and message
      // Format: :nick!user@host PRIVMSG #channel :message
      const match = rest.match(/PRIVMSG\s+#([^\s]+)\s+:(.*)$/);
      if (!match) return;

      const channel = match[1].toLowerCase();
      const text = match[2];
      const displayName = tags['display-name'] || tags['user-id'] || 'User';
      const color = tags['color'] || '#00d6aa';

      const isPrimary = channel === state.primaryChannel.toLowerCase();
      const origin = isPrimary ? 'stream1' : 'stream2';

      appendMessageToChat({
        channel,
        origin,
        displayName,
        color,
        text,
      });
    } catch (e) {
      console.error('Errore parsing messaggio chat:', e);
    }
  }

  // Append message element to UI
  function appendMessageToChat(msg) {
    const list = document.getElementById('tw-merged-messages');
    if (!list) return;

    const row = document.createElement('div');
    row.className = 'tw-chat-msg';
    row.dataset.origin = msg.origin;

    // Apply current filter visibility
    if (state.chatFilter !== 'all' && state.chatFilter !== msg.origin) {
      row.style.display = 'none';
    }

    const tagClass = msg.origin === 'stream1' ? 'tag-stream1' : 'tag-stream2';
    const tagLabel = msg.channel;

    // Escape text to prevent XSS
    const safeText = escapeHtml(msg.text);
    const safeUser = escapeHtml(msg.displayName);

    row.innerHTML = `
      <span class="tw-channel-tag ${tagClass}">[${tagLabel}]</span>
      <span class="tw-chat-user" style="color: ${msg.color};">${safeUser}:</span>
      <span class="tw-chat-text">${safeText}</span>
    `;

    list.appendChild(row);

    // Maintain max 200 messages in DOM for smooth memory & performance
    while (list.children.length > 200) {
      list.removeChild(list.firstChild);
    }

    if (state.autoScroll) {
      list.scrollTop = list.scrollHeight;
    }
  }

  function filterMessagesInDOM() {
    const list = document.getElementById('tw-merged-messages');
    if (!list) return;

    Array.from(list.children).forEach((row) => {
      const origin = row.dataset.origin;
      if (state.chatFilter === 'all' || state.chatFilter === origin) {
        row.style.display = 'block';
      } else {
        row.style.display = 'none';
      }
    });

    if (state.autoScroll) {
      list.scrollTop = list.scrollHeight;
    }
  }

  // Inject user message into Twitch's native chat input
  function sendMessageToNativeChat(text) {
    const nativeInput = (
      document.querySelector('[data-a-target="chat-input"]') ||
      document.querySelector('div[data-slate-editor="true"]') ||
      document.querySelector('textarea[data-a-target="chat-input"]')
    );

    if (!nativeInput) {
      alert('Non è stato possibile interagire con l\'input della chat nativa di Twitch. Assicurati di aver effettuato il login.');
      return;
    }

    nativeInput.focus();

    // Support for Slate editor used by Twitch
    if (nativeInput.getAttribute('data-slate-editor') === 'true') {
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('text/plain', text);
      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dataTransfer,
      });
      nativeInput.dispatchEvent(pasteEvent);

      // Trigger enter key
      setTimeout(() => {
        nativeInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      }, 100);
    } else {
      nativeInput.value = text;
      nativeInput.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(() => {
        const sendBtn = document.querySelector('[data-a-target="chat-send-button"]');
        if (sendBtn) sendBtn.click();
      }, 100);
    }
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Initialize on idle
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
