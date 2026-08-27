/**
 * Framework-free widget served to customer websites. It is intentionally kept
 * inside a Shadow DOM so host-page CSS cannot break the chat experience.
 */
export const WEBCHAT_WIDGET_SCRIPT = String.raw`
(function () {
  "use strict";
  if (window.__orbitWebChatLoaded) return;
  window.__orbitWebChatLoaded = true;

  var script = document.currentScript;
  var siteKey = script && (script.dataset.siteKey || script.getAttribute("data-site-key"));
  if (!siteKey) {
    console.error("[Orbit Web Chat] Missing data-site-key.");
    return;
  }
  var apiBase = new URL(script.src, window.location.href).origin + "/api/public/webchat/" + encodeURIComponent(siteKey);
  var storageKey = "orbit_webchat_" + siteKey;
  var state = { config: null, visitorId: "", token: "", messages: [], open: false, busy: false, poll: null };

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === "x" ? r : (r & 3 | 8)).toString(16);
    });
  }

  try {
    var saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    state.visitorId = saved.visitorId || uuid();
    state.token = saved.token || "";
  } catch (_) {
    state.visitorId = uuid();
  }

  var host = document.createElement("div");
  host.id = "orbit-webchat-root";
  document.body.appendChild(host);
  var root = host.attachShadow({ mode: "open" });

  var style = document.createElement("style");
  style.textContent = [
    ":host{all:initial}",
    "*,*:before,*:after{box-sizing:border-box}",
    ".owc{--brand:#4f46e5;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;color:#111827;position:fixed;z-index:2147483000;bottom:20px;right:20px}",
    ".owc.left{left:20px;right:auto}",
    ".launcher{width:58px;height:58px;border:0;border-radius:999px;background:var(--brand);color:white;display:grid;place-items:center;cursor:pointer;box-shadow:0 14px 35px rgba(15,23,42,.25);transition:transform .2s ease,box-shadow .2s ease}",
    ".launcher:hover{transform:translateY(-2px);box-shadow:0 17px 42px rgba(15,23,42,.3)}",
    ".launcher:focus-visible,.close:focus-visible,.send:focus-visible,input:focus-visible{outline:3px solid color-mix(in srgb,var(--brand),white 55%);outline-offset:2px}",
    ".launcher svg{width:27px;height:27px}",
    ".panel{position:absolute;right:0;bottom:72px;width:min(380px,calc(100vw - 32px));height:min(620px,calc(100vh - 112px));background:#fff;border:1px solid #e5e7eb;border-radius:18px;overflow:hidden;box-shadow:0 24px 70px rgba(15,23,42,.24);display:none;grid-template-rows:auto 1fr auto;transform-origin:bottom right}",
    ".left .panel{left:0;right:auto;transform-origin:bottom left}",
    ".open .panel{display:grid;animation:owc-in .18s ease-out}",
    ".open .launcher{display:none}",
    "@keyframes owc-in{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}",
    ".header{min-height:72px;background:var(--brand);color:#fff;display:flex;align-items:center;padding:14px 14px 14px 18px;gap:12px}",
    ".avatar{width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.18);display:grid;place-items:center;flex:0 0 auto}",
    ".avatar svg{width:22px;height:22px}",
    ".headcopy{min-width:0;flex:1}",
    ".title{font-size:15px;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".status{font-size:12px;opacity:.85;margin-top:3px;display:flex;align-items:center;gap:6px}",
    ".dot{width:7px;height:7px;background:#86efac;border-radius:50%;box-shadow:0 0 0 2px rgba(255,255,255,.14)}",
    ".close{width:38px;height:38px;border:0;border-radius:10px;background:transparent;color:#fff;cursor:pointer;font-size:28px;line-height:1;display:grid;place-items:center}",
    ".close:hover{background:rgba(255,255,255,.12)}",
    ".messages{overflow-y:auto;background:#f8fafc;padding:18px 14px;overscroll-behavior:contain}",
    ".welcome{font-size:12px;color:#64748b;text-align:center;margin:2px auto 18px;max-width:280px;line-height:1.5}",
    ".row{display:flex;margin:9px 0}",
    ".row.outbound{justify-content:flex-start}",
    ".row.inbound{justify-content:flex-end}",
    ".bubble{max-width:82%;padding:10px 12px;border-radius:14px;font-size:14px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 1px 2px rgba(15,23,42,.06)}",
    ".outbound .bubble{background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:5px}",
    ".inbound .bubble{background:var(--brand);color:#fff;border-bottom-right-radius:5px}",
    ".typing{display:none;align-items:center;gap:4px;width:58px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;border-bottom-left-radius:5px;padding:12px;margin-top:9px}",
    ".typing.show{display:flex}",
    ".typing i{width:6px;height:6px;border-radius:50%;background:#94a3b8;animation:owc-dot 1.2s infinite}",
    ".typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}",
    "@keyframes owc-dot{0%,70%,100%{transform:translateY(0);opacity:.45}35%{transform:translateY(-4px);opacity:1}}",
    ".composer{background:#fff;border-top:1px solid #e5e7eb;padding:11px 12px calc(11px + env(safe-area-inset-bottom));display:flex;align-items:flex-end;gap:8px}",
    ".composer input{min-width:0;flex:1;height:42px;border:1px solid #dbe1e8;border-radius:12px;padding:0 12px;font:inherit;font-size:14px;color:#111827;background:#fff}",
    ".composer input::placeholder{color:#94a3b8}",
    ".send{width:42px;height:42px;border:0;border-radius:12px;background:var(--brand);color:#fff;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}",
    ".send:disabled{cursor:not-allowed;opacity:.55}",
    ".send svg{width:18px;height:18px}",
    ".error{display:none;margin:0 12px 9px;padding:8px 10px;border-radius:8px;background:#fef2f2;color:#b91c1c;font-size:11px}",
    ".error.show{display:block}",
    "@media(max-width:639px){.owc{bottom:16px;right:16px}.owc.left{left:16px}.panel,.left .panel{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;border:0;border-radius:0}.header{padding-top:calc(14px + env(safe-area-inset-top));min-height:calc(72px + env(safe-area-inset-top))}.messages{padding-bottom:22px}}",
    "@media(prefers-reduced-motion:reduce){.launcher,.panel{transition:none;animation:none!important}}"
  ].join("");
  root.appendChild(style);

  var wrap = document.createElement("div");
  wrap.className = "owc";
  wrap.innerHTML = '<button class="launcher" type="button" aria-label="Open chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg></button>' +
    '<section class="panel" role="dialog" aria-label="Website chat" aria-modal="true">' +
      '<header class="header"><div class="avatar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg></div><div class="headcopy"><div class="title">Chat with us</div><div class="status"><span class="dot"></span>Usually replies instantly</div></div><button class="close" type="button" aria-label="Close chat">&times;</button></header>' +
      '<main class="messages" aria-live="polite"><div class="welcome"></div><div class="message-list"></div><div class="typing" aria-label="Replying"><i></i><i></i><i></i></div></main>' +
      '<div><div class="error" role="alert"></div><form class="composer"><input maxlength="2000" autocomplete="off" aria-label="Message" placeholder="Type your message..."/><button class="send" type="submit" aria-label="Send message"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg></button></form></div>' +
    '</section>';
  root.appendChild(wrap);

  var launcher = wrap.querySelector(".launcher");
  var closeButton = wrap.querySelector(".close");
  var title = wrap.querySelector(".title");
  var welcome = wrap.querySelector(".welcome");
  var messageList = wrap.querySelector(".message-list");
  var messagesEl = wrap.querySelector(".messages");
  var form = wrap.querySelector(".composer");
  var input = wrap.querySelector("input");
  var sendButton = wrap.querySelector(".send");
  var typing = wrap.querySelector(".typing");
  var errorBox = wrap.querySelector(".error");

  function saveSession() {
    try { localStorage.setItem(storageKey, JSON.stringify({ visitorId: state.visitorId, token: state.token })); } catch (_) {}
  }

  function showError(message) {
    errorBox.textContent = message || "Chat is temporarily unavailable.";
    errorBox.classList.add("show");
  }

  function clearError() {
    errorBox.classList.remove("show");
    errorBox.textContent = "";
  }

  function applyConfig(config) {
    state.config = config;
    wrap.style.setProperty("--brand", config.primaryColor || "#4f46e5");
    wrap.classList.toggle("left", config.position === "left");
    title.textContent = config.displayName || "Chat with us";
    welcome.textContent = config.welcomeMessage || "Hi! How can we help you today?";
  }

  function renderMessages(messages) {
    state.messages = Array.isArray(messages) ? messages : [];
    messageList.textContent = "";
    state.messages.forEach(function (message) {
      var row = document.createElement("div");
      row.className = "row " + (message.direction === "inbound" ? "inbound" : "outbound");
      var bubble = document.createElement("div");
      bubble.className = "bubble";
      bubble.textContent = message.body || "";
      row.appendChild(bubble);
      messageList.appendChild(row);
    });
    requestAnimationFrame(function () { messagesEl.scrollTop = messagesEl.scrollHeight; });
  }

  async function request(url, options) {
    var response = await fetch(url, options);
    var body = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      var error = new Error(body.error || "Chat request failed");
      error.status = response.status;
      throw error;
    }
    return body;
  }

  async function startSession(force) {
    if (force) {
      state.visitorId = uuid();
      state.token = "";
      saveSession();
    }
    var data = await request(apiBase, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "start", visitorId: state.visitorId, pageUrl: window.location.href })
    });
    state.token = data.token;
    saveSession();
    applyConfig(data.config);
    renderMessages(data.messages);
  }

  async function loadConfig() {
    var data = await request(apiBase, { method: "GET" });
    applyConfig(data.config);
  }

  async function refresh() {
    if (!state.open || !state.token || state.busy) return;
    try {
      var query = "?visitorId=" + encodeURIComponent(state.visitorId) + "&token=" + encodeURIComponent(state.token);
      var data = await request(apiBase + query, { method: "GET" });
      renderMessages(data.messages);
    } catch (error) {
      if (error.status === 401) await startSession(true).catch(function () {});
    }
  }

  async function openChat() {
    state.open = true;
    wrap.classList.add("open");
    clearError();
    try {
      await startSession(false);
      input.focus();
      if (!state.poll) state.poll = window.setInterval(refresh, 3500);
    } catch (error) {
      showError(error.message);
    }
  }

  function closeChat() {
    state.open = false;
    wrap.classList.remove("open");
    launcher.focus();
    if (state.poll) {
      window.clearInterval(state.poll);
      state.poll = null;
    }
  }

  launcher.addEventListener("click", openChat);
  closeButton.addEventListener("click", closeChat);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && state.open) closeChat();
  });
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text || state.busy || !state.token) return;
    state.busy = true;
    sendButton.disabled = true;
    input.disabled = true;
    clearError();
    var optimistic = state.messages.concat([{ id: "pending", direction: "inbound", body: text, created_at: new Date().toISOString(), is_ai: false }]);
    renderMessages(optimistic);
    input.value = "";
    typing.classList.add("show");
    messagesEl.scrollTop = messagesEl.scrollHeight;
    try {
      var data = await request(apiBase, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "message", visitorId: state.visitorId, token: state.token, message: text, pageUrl: window.location.href })
      });
      var finalMessages = state.messages.filter(function (message) { return message.id !== "pending"; });
      finalMessages.push(data.message);
      if (data.reply) finalMessages.push(data.reply);
      renderMessages(finalMessages);
    } catch (error) {
      showError(error.message);
      await refresh();
    } finally {
      state.busy = false;
      sendButton.disabled = false;
      input.disabled = false;
      typing.classList.remove("show");
      input.focus();
    }
  });

  loadConfig().catch(function (error) {
    console.error("[Orbit Web Chat]", error.message);
    launcher.style.display = "none";
  });
})();
`;
