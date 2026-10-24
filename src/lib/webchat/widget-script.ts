/**
 * Framework-free widget served to customer websites. It is intentionally kept
 * inside a Shadow DOM so host-page CSS cannot break the chat experience.
 */
export const WEBCHAT_WIDGET_SCRIPT = String.raw`
(function () {
  "use strict";
  if (window.__orbitWebChatLoaded) return;
  window.__orbitWebChatLoaded = true;

  var script = document.currentScript ||
    document.querySelector('script[data-site-key]') ||
    document.querySelector('script[src*="/api/public/webchat/widget"]') ||
    document.querySelector('script[src*="webchat"]');
  var siteKey = script && (script.dataset.siteKey || script.getAttribute("data-site-key"));
  if (!siteKey && script && script.src) {
    try {
      var _u = new URL(script.src, window.location.href);
      siteKey = _u.searchParams.get("siteKey") || _u.searchParams.get("key");
    } catch (_) {}
  }
  if (!siteKey) {
    console.error("[Orbit Web Chat] Missing data-site-key.");
    return;
  }
  var scriptOrigin = "https://orbitchatbot.com";
  try {
    if (script && script.src) scriptOrigin = new URL(script.src, window.location.href).origin;
  } catch (_) {}
  var apiBase = scriptOrigin + "/api/public/webchat/" + encodeURIComponent(siteKey);
  var storageKey = "orbit_webchat_" + siteKey;
  var state = { config: null, visitorId: "", token: "", messages: [], chatAgents: [], agentListSignature: "", selectedChatAgentKey: "", selectedChatAgentName: "", conversationExists: false, conversationClosed: false, open: false, busy: false, refreshing: false, poll: null, sessionGeneration: 0, mutationRevision: 0 };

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
    state.selectedChatAgentKey = saved.selectedChatAgentKey || "";
  } catch (_) {
    state.visitorId = uuid();
  }

  function boot() {
    if (!document.body) {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
      } else {
        window.addEventListener("load", boot);
      }
      return;
    }
    if (document.getElementById("orbit-webchat-root")) return;

    var host = document.createElement("div");
    host.id = "orbit-webchat-root";
    host.style.setProperty("all", "initial", "important");
    host.style.setProperty("display", "block", "important");
    host.style.setProperty("position", "relative", "important");
    host.style.setProperty("z-index", "2147483647", "important");
    document.body.appendChild(host);
    var root = host.attachShadow({ mode: "open" });

    var style = document.createElement("style");
    style.textContent = [
      ":host{all:initial;display:block}",
      "*,*:before,*:after{box-sizing:border-box}",
      ".owc{--brand:#4f46e5;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;color:#111827;position:fixed;z-index:2147483647;bottom:20px;right:20px;display:block}",
      ".owc.left{left:20px;right:auto}",
      ".launcher{width:58px;height:58px;border:0;border-radius:999px;background:var(--brand);color:white;display:grid;place-items:center;cursor:pointer;box-shadow:0 14px 35px rgba(15,23,42,.25);transition:transform .2s ease,box-shadow .2s ease}",
      ".launcher:hover{transform:translateY(-2px);box-shadow:0 17px 42px rgba(15,23,42,.3)}",
      ".launcher:focus-visible,.close:focus-visible,.restart:focus-visible,.agent-card:focus-visible,.send:focus-visible,.attach-btn:focus-visible,input:focus-visible{outline:3px solid color-mix(in srgb,var(--brand),white 55%);outline-offset:2px}",
      ".launcher svg{width:27px;height:27px}",
      ".panel{position:absolute;right:0;bottom:72px;width:min(380px,calc(100vw - 32px));height:min(620px,calc(100vh - 112px));background:#fff;border:1px solid #e5e7eb;border-radius:18px;overflow:hidden;box-shadow:0 24px 70px rgba(15,23,42,.24);display:none;grid-template-rows:auto 1fr auto;transform-origin:bottom right}",
      ".left .panel{left:0;right:auto;transform-origin:bottom left}",
      ".open .panel{display:grid;animation:owc-in .18s ease-out}",
      ".open .launcher{display:none}",
      "@keyframes owc-in{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}",
      ".header{min-height:72px;background:var(--brand);color:#fff;display:flex;align-items:center;padding:14px 14px 14px 18px;gap:12px}",
      ".avatar{width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.18);display:grid;place-items:center;flex:0 0 auto;overflow:hidden}",
      ".avatar svg{width:22px;height:22px}",
      ".headcopy{min-width:0;flex:1}.title-row{display:flex;align-items:center;gap:6px;min-width:0}",
      ".title{min-width:0;font-size:15px;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".close,.restart{border:0;border-radius:10px;background:transparent;color:#fff;cursor:pointer;line-height:1;display:grid;place-items:center}",
      ".close{width:38px;height:38px;font-size:28px}.restart{display:none;width:28px;height:28px;flex:0 0 auto}.restart svg{width:16px;height:16px}.close:hover,.restart:hover{background:rgba(255,255,255,.12)}",
      ".messages{overflow-y:auto;background:#f8fafc;padding:18px 14px;overscroll-behavior:contain}",
      ".row.welcome{margin:0 0 9px}",
      ".agent-picker{display:none}.agent-picker.show{display:block}.agent-heading{font-size:15px;font-weight:700;color:#111827;text-align:center;margin:3px 0 5px}.agent-help{font-size:12px;line-height:1.45;color:#64748b;text-align:center;margin:0 auto 14px;max-width:290px}.agent-list{display:grid;gap:9px}.agent-card{width:100%;border:1px solid #e2e8f0;border-radius:13px;background:#fff;padding:12px;text-align:left;cursor:pointer;color:#111827;box-shadow:0 1px 2px rgba(15,23,42,.04)}.agent-card:hover{border-color:var(--brand);background:#f8fafc}.agent-name{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:700}.ai-badge{font-size:9px;line-height:1;border-radius:999px;background:color-mix(in srgb,var(--brand),white 88%);color:var(--brand);padding:4px 6px;letter-spacing:.04em}.agent-description{font-size:11px;line-height:1.45;color:#64748b;margin-top:5px}",
      ".row{display:flex;margin:9px 0}",
      ".row.outbound{justify-content:flex-start}",
      ".row.inbound{justify-content:flex-end}",
      ".bubble{max-width:82%;padding:10px 12px;border-radius:14px;font-size:14px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 1px 2px rgba(15,23,42,.06)}",
      ".bubble-img{margin-bottom:6px;border-radius:10px;max-width:100%;max-height:220px;display:block;cursor:pointer;object-fit:cover}",
      ".outbound .bubble{background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:5px}",
      ".inbound .bubble{background:var(--brand);color:#fff;border-bottom-right-radius:5px}",
      ".typing{display:none;align-items:center;gap:4px;width:58px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;border-bottom-left-radius:5px;padding:12px;margin-top:9px}",
      ".typing.show{display:flex}",
      ".typing i{width:6px;height:6px;border-radius:50%;background:#94a3b8;animation:owc-dot 1.2s infinite}",
      ".typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}",
      "@keyframes owc-dot{0%,70%,100%{transform:translateY(0);opacity:.45}35%{transform:translateY(-4px);opacity:1}}",
      ".att-bar{display:none;padding:6px 12px;background:#f1f5f9;border-top:1px solid #e2e8f0;align-items:center;gap:8px}",
      ".att-bar.show{display:flex}",
      ".att-thumb{position:relative;width:40px;height:40px;border-radius:8px;overflow:hidden;border:1px solid #cbd5e1;flex:0 0 auto;background:#fff}",
      ".att-thumb img{width:100%;height:100%;object-fit:cover;display:block}",
      ".att-remove{position:absolute;top:1px;right:1px;width:16px;height:16px;border-radius:999px;background:rgba(15,23,42,.75);color:#fff;border:0;cursor:pointer;display:grid;place-items:center;padding:0;font-size:11px;line-height:1}",
      ".att-name{font-size:11px;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}",
      ".composer{background:#fff;border-top:1px solid #e5e7eb;padding:11px 12px calc(11px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:6px}",
      ".composer.hidden{display:none}",
      ".composer input:not([type=file]){min-width:0;flex:1;height:42px;border:1px solid #dbe1e8;border-radius:12px;padding:0 12px;font:inherit;font-size:14px;color:#111827;background:#fff}",
      ".composer input::placeholder{color:#94a3b8}",
      ".attach-btn{width:38px;height:38px;border:0;border-radius:10px;background:transparent;color:#64748b;cursor:pointer;display:grid;place-items:center;flex:0 0 auto;transition:background .15s ease,color .15s ease}",
      ".attach-btn:hover{background:#f1f5f9;color:#1e293b}",
      ".attach-btn:disabled{cursor:not-allowed;opacity:.5}",
      ".attach-btn svg{width:20px;height:20px}",
      ".send{width:42px;height:42px;border:0;border-radius:12px;background:var(--brand);color:#fff;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}",
      ".send:disabled{cursor:not-allowed;opacity:.55}",
      ".send svg{width:18px;height:18px}",
      ".error{display:none;margin:0 12px 9px;padding:8px 10px;border-radius:8px;background:#fef2f2;color:#b91c1c;font-size:11px}",
      ".error.show{display:block}",
      ".ended{display:none;margin:12px 0;padding:14px;border:1px solid #e2e8f0;border-radius:13px;background:#fff;text-align:center}.ended.show{display:block}.ended-title{font-size:13px;font-weight:700}.ended-copy{margin-top:5px;font-size:11px;line-height:1.45;color:#64748b}.ended-start{margin-top:10px;border:0;border-radius:10px;background:var(--brand);color:#fff;padding:9px 12px;font:inherit;font-size:12px;font-weight:700;cursor:pointer}",
      "@media(max-width:639px){.owc{bottom:16px;right:16px}.owc.left{left:16px}.panel,.left .panel{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;border:0;border-radius:0}.header{padding-top:calc(14px + env(safe-area-inset-top));min-height:calc(72px + env(safe-area-inset-top))}.messages{padding-bottom:22px}}",
      "@media(prefers-reduced-motion:reduce){.launcher,.panel{transition:none;animation:none!important}}"
    ].join("");
    root.appendChild(style);

    var wrap = document.createElement("div");
    wrap.className = "owc";
    wrap.innerHTML = '<button class="launcher" type="button" aria-label="Open chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg></button>' +
      '<section class="panel" role="dialog" aria-label="Website chat" aria-modal="true">' +
        '<header class="header"><div class="avatar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg></div><div class="headcopy"><div class="title-row"><div class="title">Chat with us</div><button class="restart" type="button" aria-label="Change agent" title="Change agent"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 9 3-3 3 3"/><path d="M13 18H7a2 2 0 0 1-2-2V6"/><path d="m22 15-3 3-3-3"/><path d="M11 6h6a2 2 0 0 1 2 2v10"/></svg></button></div></div><button class="close" type="button" aria-label="Minimize chat">&times;</button></header>' +
        '<main class="messages" aria-live="polite"><div class="agent-picker"><div class="agent-heading">Choose a Chat Agent</div><div class="agent-help">Choose the type of help you need. Changing the Chat Agent starts a new conversation.</div><div class="agent-list"></div></div><div class="welcome row outbound"><div class="bubble welcome-bubble">Hi! How can we help you today?</div></div><div class="message-list"></div><div class="ended"><div class="ended-title">This chat has ended</div><div class="ended-copy">Start a new chat to choose a Chat Agent and continue.</div><button class="ended-start" type="button">Start new chat</button></div><div class="typing" aria-label="Replying"><i></i><i></i><i></i></div></main>' +
        '<div><div class="att-bar"><div class="att-thumb"><img src="" alt="preview"/><button type="button" class="att-remove" aria-label="Remove photo">&times;</button></div><div class="att-name"></div></div><div class="error" role="alert"></div><form class="composer"><input type="file" class="file-input" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none;" /><button class="attach-btn" type="button" aria-label="Attach photo" title="Attach photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg></button><input maxlength="2000" autocomplete="off" aria-label="Message" placeholder="Type your message..."/><button class="send" type="submit" aria-label="Send message"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg></button></form></div>' +
      '</section>';
    root.appendChild(wrap);

    var launcher = wrap.querySelector(".launcher");
    var closeButton = wrap.querySelector(".close");
    var restartButton = wrap.querySelector(".restart");
    var title = wrap.querySelector(".title");
    var avatarEl = wrap.querySelector(".avatar");
    var agentPicker = wrap.querySelector(".agent-picker");
    var agentList = wrap.querySelector(".agent-list");
    var welcome = wrap.querySelector(".welcome");
    var welcomeBubble = wrap.querySelector(".welcome-bubble");
    var messageList = wrap.querySelector(".message-list");
    var endedNotice = wrap.querySelector(".ended");
    var endedStartButton = wrap.querySelector(".ended-start");
    var messagesEl = wrap.querySelector(".messages");
    var form = wrap.querySelector(".composer");
    var input = wrap.querySelector(".composer input:not([type=file])");
    var attachBtn = wrap.querySelector(".attach-btn");
    var fileInput = wrap.querySelector(".file-input");
    var attBar = wrap.querySelector(".att-bar");
    var attThumbImg = wrap.querySelector(".att-thumb img");
    var attName = wrap.querySelector(".att-name");
    var attRemove = wrap.querySelector(".att-remove");
    var sendButton = wrap.querySelector(".send");
    var typing = wrap.querySelector(".typing");
    var errorBox = wrap.querySelector(".error");
    var pendingAttachment = null;

    function clearAttachment() {
      pendingAttachment = null;
      attBar.classList.remove("show");
      attThumbImg.src = "";
      attName.textContent = "";
      fileInput.value = "";
    }

    attachBtn.addEventListener("click", function () {
      if (state.busy) return;
      fileInput.click();
    });

    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) {
        showError("Image must be smaller than 8MB");
        fileInput.value = "";
        return;
      }
      clearError();
      var reader = new FileReader();
      reader.onload = function (e) {
        var dataUrl = e.target.result;
        pendingAttachment = {
          fileData: dataUrl,
          fileName: file.name,
          mime: file.type,
          previewUrl: dataUrl
        };
        attThumbImg.src = dataUrl;
        attName.textContent = file.name;
        attBar.classList.add("show");
        input.focus();
      };
      reader.readAsDataURL(file);
      fileInput.value = "";
    });

    attRemove.addEventListener("click", function () {
      clearAttachment();
    });

    function saveSession() {
      try { localStorage.setItem(storageKey, JSON.stringify({ visitorId: state.visitorId, token: state.token, selectedChatAgentKey: state.selectedChatAgentKey })); } catch (_) {}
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
      if (!config) return;
      state.config = config;
      wrap.style.setProperty("--brand", config.primaryColor || "#4f46e5");
      wrap.classList.toggle("left", config.position === "left");
      title.textContent = config.displayName || "Chat with us";
      welcomeBubble.textContent = config.welcomeMessage || "Hi! How can we help you today?";
      if (config.logoUrl && avatarEl) {
        avatarEl.innerHTML = '<img src="' + config.logoUrl + '" alt="Avatar" style="width:100%;height:100%;border-radius:12px;object-fit:cover;" />';
      }
    }

    function selectedChatAgent() {
      return state.chatAgents.find(function (agent) { return agent.key === state.selectedChatAgentKey; }) || null;
    }

    function selectChatAgent(agentKey) {
      var agent = state.chatAgents.find(function (item) { return item.key === agentKey; });
      if (!agent) return;
      state.selectedChatAgentKey = agent.key;
      state.selectedChatAgentName = agent.name || "Chat Agent";
      state.mutationRevision += 1;
      saveSession();
      syncAgentUi();
      input.focus();
    }

    function syncAgentUi() {
      if (state.chatAgents.length === 1 && !state.selectedChatAgentKey && !state.conversationClosed) {
        state.selectedChatAgentKey = state.chatAgents[0].key;
        state.selectedChatAgentName = state.chatAgents[0].name || "Chat Agent";
        saveSession();
      }
      var selected = selectedChatAgent();
      var needsSelection = !state.conversationClosed && state.chatAgents.length > 1 && !selected && state.messages.length === 0;
      agentPicker.classList.toggle("show", needsSelection);
      endedNotice.classList.toggle("show", state.conversationClosed);
      form.classList.toggle("hidden", needsSelection || state.conversationClosed);
      welcome.style.display = needsSelection || state.conversationClosed ? "none" : "flex";
      messageList.style.display = needsSelection ? "none" : "block";
      restartButton.style.display = selected || state.selectedChatAgentName ? "grid" : "none";
      title.textContent = selected
        ? selected.name
        : state.selectedChatAgentName || (state.config && state.config.displayName) || "Chat with us";
      var agentListSignature = JSON.stringify(state.chatAgents);
      if (agentListSignature === state.agentListSignature) return;
      state.agentListSignature = agentListSignature;
      var agentFragment = document.createDocumentFragment();
      state.chatAgents.forEach(function (agent) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "agent-card";
        button.addEventListener("click", function () { selectChatAgent(agent.key); });
        var name = document.createElement("div");
        name.className = "agent-name";
        var nameText = document.createElement("span");
        nameText.textContent = agent.name || "Chat Agent";
        var badge = document.createElement("span");
        badge.className = "ai-badge";
        badge.textContent = "AI";
        name.appendChild(nameText);
        name.appendChild(badge);
        button.appendChild(name);
        var descriptionText = agent.description || agent.role;
        if (descriptionText) {
          var description = document.createElement("div");
          description.className = "agent-description";
          description.textContent = descriptionText;
          button.appendChild(description);
        }
        agentFragment.appendChild(button);
      });
      agentList.replaceChildren(agentFragment);
    }

    function msgSig(message) {
      var atts = (message.attachments || []).map(function (a) { return a.url; }).join(",");
      return [message.id, message.direction, message.body, message.created_at, atts].join("|");
    }

    function renderMessages(messages, forceRender) {
      var incoming = Array.isArray(messages) ? messages : [];
      var previousSignature = state.messages.map(msgSig).join("\n");
      var byId = {};
      incoming.forEach(function (message) {
        if (message && message.id) byId[message.id] = message;
      });
      state.messages = Object.keys(byId).map(function (id) { return byId[id]; }).sort(function (a, b) {
        return String(a.created_at || "").localeCompare(String(b.created_at || ""));
      });
      var nextSignature = state.messages.map(msgSig).join("\n");
      if (!forceRender && previousSignature === nextSignature) {
        syncAgentUi();
        return;
      }
      var messageFragment = document.createDocumentFragment();
      state.messages.forEach(function (message) {
        var row = document.createElement("div");
        row.className = "row " + (message.direction === "inbound" ? "inbound" : "outbound");
        var bubble = document.createElement("div");
        bubble.className = "bubble";
        if (Array.isArray(message.attachments) && message.attachments.length > 0) {
          message.attachments.forEach(function (att) {
            if (att && att.url) {
              var img = document.createElement("img");
              img.className = "bubble-img";
              img.src = att.url;
              img.alt = att.name || "Photo";
              img.loading = "lazy";
              img.addEventListener("click", function () {
                window.open(att.url, "_blank", "noopener,noreferrer");
              });
              bubble.appendChild(img);
            }
          });
        }
        if (message.body && message.body !== "[Image]") {
          var textNode = document.createElement("div");
          textNode.textContent = message.body;
          bubble.appendChild(textNode);
        } else if (!message.attachments || message.attachments.length === 0) {
          var textNode = document.createElement("div");
          textNode.textContent = message.body || "";
          bubble.appendChild(textNode);
        }
        row.appendChild(bubble);
        messageFragment.appendChild(row);
      });
      messageList.replaceChildren(messageFragment);
      syncAgentUi();
      requestAnimationFrame(function () { messagesEl.scrollTop = messagesEl.scrollHeight; });
    }

    function applySessionData(data) {
      if (Array.isArray(data.chatAgents)) state.chatAgents = data.chatAgents;
      if (typeof data.conversationExists === "boolean") state.conversationExists = data.conversationExists;
      if (typeof data.conversationClosed === "boolean") state.conversationClosed = data.conversationClosed;
      if (data.conversationExists === true && Object.prototype.hasOwnProperty.call(data, "selectedChatAgentKey")) {
        state.selectedChatAgentKey = data.selectedChatAgentKey || "";
      }
      if (data.conversationExists === true && Object.prototype.hasOwnProperty.call(data, "selectedChatAgentName")) {
        state.selectedChatAgentName = data.selectedChatAgentName || "";
      }
      saveSession();
      if (Array.isArray(data.messages)) renderMessages(data.messages);
      else syncAgentUi();
    }

    async function request(url, options) {
      var opts = Object.assign({ mode: "cors" }, options || {});
      var response = await fetch(url, opts);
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
        state.sessionGeneration += 1;
        state.mutationRevision += 1;
        state.visitorId = uuid();
        state.token = "";
        state.selectedChatAgentKey = "";
        state.selectedChatAgentName = "";
        state.messages = [];
        state.conversationExists = false;
        state.conversationClosed = false;
        saveSession();
        renderMessages([], true);
      }
      var generation = state.sessionGeneration;
      var data = await request(apiBase, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "start", visitorId: state.visitorId, pageUrl: window.location.href })
      });
      if (generation !== state.sessionGeneration) return;
      state.token = data.token;
      applyConfig(data.config);
      applySessionData(data);
    }

    async function loadConfig() {
      var generation = state.sessionGeneration;
      var data = await request(apiBase, { method: "GET", cache: "no-store" });
      if (generation !== state.sessionGeneration) return;
      applyConfig(data.config);
      applySessionData(data);
    }

    async function refresh() {
      if (!state.open || !state.token || state.busy || state.refreshing || document.visibilityState === "hidden") return;
      var generation = state.sessionGeneration;
      var revision = state.mutationRevision;
      state.refreshing = true;
      try {
        var query = "?visitorId=" + encodeURIComponent(state.visitorId) + "&token=" + encodeURIComponent(state.token);
        var data = await request(apiBase + query, { method: "GET", cache: "no-store" });
        if (generation !== state.sessionGeneration || revision !== state.mutationRevision || state.busy) return;
        applySessionData(data);
      } catch (error) {
        if (error.status === 401 && generation === state.sessionGeneration && revision === state.mutationRevision) {
          await startSession(true).catch(function () {});
        }
      } finally {
        state.refreshing = false;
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
    restartButton.addEventListener("click", async function () {
      if (state.busy) return;
      if ((state.conversationExists || selectedChatAgent()) && !window.confirm("Changing the Chat Agent will end this conversation and start a new one. Your current chat will remain available to the support team. Continue?")) return;
      state.busy = true;
      restartButton.disabled = true;
      state.sessionGeneration += 1;
      state.mutationRevision += 1;
      clearError();
      try {
        if (state.conversationExists && !state.conversationClosed) {
          await request(apiBase, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "end", visitorId: state.visitorId, token: state.token })
          });
        }
        await startSession(true);
        input.focus();
      } catch (error) {
        showError(error.message);
      } finally {
        state.busy = false;
        restartButton.disabled = false;
      }
    });
    endedStartButton.addEventListener("click", async function () {
      if (state.busy) return;
      state.busy = true;
      clearError();
      try {
        await startSession(true);
        input.focus();
      } catch (error) {
        showError(error.message);
      } finally {
        state.busy = false;
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && state.open) closeChat();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && state.open) refresh();
    });
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var text = input.value.trim();
      if (!text && !pendingAttachment) return;
      if (state.busy) return;
      if (!state.token) {
        showError("Connecting to chat, please try again in a moment...");
        startSession(false).catch(function (error) {
          showError(error.message || "Chat is temporarily unavailable.");
        });
        return;
      }
      state.busy = true;
      state.mutationRevision += 1;
      var generation = state.sessionGeneration;
      var revision = state.mutationRevision;
      var clientMessageId = uuid();
      var selectedChatAgentKey = state.selectedChatAgentKey;
      sendButton.disabled = true;
      attachBtn.disabled = true;
      input.disabled = true;
      clearError();

      var outgoingAttachment = pendingAttachment;
      clearAttachment();

      var optimisticAttachments = outgoingAttachment ? [{
        type: "image",
        url: outgoingAttachment.previewUrl,
        name: outgoingAttachment.fileName,
        mime: outgoingAttachment.mime
      }] : undefined;

      var optimistic = state.messages.concat([{
        id: "pending:" + clientMessageId,
        clientMessageId: clientMessageId,
        direction: "inbound",
        body: text || (outgoingAttachment ? "[Image]" : ""),
        attachments: optimisticAttachments,
        created_at: new Date().toISOString(),
        is_ai: false
      }]);
      renderMessages(optimistic);
      input.value = "";
      typing.classList.add("show");
      messagesEl.scrollTop = messagesEl.scrollHeight;
      var refreshAfterFailure = false;

      try {
        var serverAttachments = undefined;
        if (outgoingAttachment) {
          var upRes = await request(apiBase, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              action: "upload",
              visitorId: state.visitorId,
              token: state.token,
              fileData: outgoingAttachment.fileData,
              fileName: outgoingAttachment.fileName
            })
          });
          if (upRes && upRes.attachment) {
            serverAttachments = [upRes.attachment];
          }
        }

        var data = await request(apiBase, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "message",
            visitorId: state.visitorId,
            token: state.token,
            clientMessageId: clientMessageId,
            selectedChatAgentKey: selectedChatAgentKey || null,
            message: text,
            attachments: serverAttachments,
            pageUrl: window.location.href
          })
        });
        if (generation !== state.sessionGeneration || revision !== state.mutationRevision) return;
        if (data.selectedChatAgentKey) state.selectedChatAgentKey = data.selectedChatAgentKey;
        if (data.selectedChatAgentName) state.selectedChatAgentName = data.selectedChatAgentName;
        state.conversationExists = data.conversationExists === true;
        state.conversationClosed = data.conversationClosed === true;
        saveSession();
        var finalMessages = state.messages.filter(function (message) { return message.id !== "pending:" + clientMessageId; });
        finalMessages.push(data.message);
        if (data.reply) finalMessages.push(data.reply);
        renderMessages(finalMessages);
      } catch (error) {
        showError(error.message);
        renderMessages(state.messages.filter(function (message) { return message.id !== "pending:" + clientMessageId; }));
        if (!input.value) input.value = text;
        refreshAfterFailure = true;
      } finally {
        state.busy = false;
        sendButton.disabled = false;
        attachBtn.disabled = false;
        input.disabled = false;
        typing.classList.remove("show");
        input.focus();
      }
      if (refreshAfterFailure) await refresh();
    });

    loadConfig().catch(function (error) {
      console.error("[Orbit Web Chat]", error.message);
    });
  }

  boot();
})();
`;
