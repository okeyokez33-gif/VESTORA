/* VESTORA Notifications v2 — Premium bottom sheet */
(() => {
  "use strict";

  if (window.__vestoraNotificationsLoaded) return;
  window.__vestoraNotificationsLoaded = true;

  const cfg = window.VESTORA_CONFIG;

  if (!cfg?.SUPABASE_URL || !cfg?.SUPABASE_ANON_KEY || !window.supabase?.createClient) {
    console.warn("[VESTORA Notifications] Supabase config not found.");
    return;
  }

  const client = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    }
  );

  const state = {
    user: null,
    role: "customer",
    rows: [],
    open: false,
    busy: false
  };

  const $ = (s, root = document) => root.querySelector(s);

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const timeAgo = (value) => {
    const d = new Date(value);
    const seconds = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));

    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

    return d.toLocaleDateString();
  };

  function ensureUI() {

    if (!$("#vestoraNotificationBell")) {
      const header = $("header");
      if (!header) return false;

      const bell = document.createElement("button");

      bell.id = "vestoraNotificationBell";
      bell.className = "vn-bell";
      bell.type = "button";
      bell.setAttribute("aria-label", "Open notifications");

      bell.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>
        </svg>
        <span id="vnUnread" class="vn-count" hidden>0</span>
      `;

      const logout = $("#logout", header);
      header.insertBefore(bell, logout || null);

      bell.addEventListener("click", togglePanel);
    }

    if (!$("#vestoraNotificationBackdrop")) {
      const backdrop = document.createElement("button");

      backdrop.id = "vestoraNotificationBackdrop";
      backdrop.className = "vn-backdrop";
      backdrop.type = "button";
      backdrop.setAttribute("aria-label", "Close notifications");
      backdrop.hidden = true;

      document.body.appendChild(backdrop);
      backdrop.addEventListener("click", closePanel);
    }

    if (!$("#vestoraNotificationPanel")) {
      const panel = document.createElement("section");

      panel.id = "vestoraNotificationPanel";
      panel.className = "vn-panel";
      panel.hidden = true;

      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      panel.setAttribute("aria-labelledby", "vnPanelTitle");

      panel.innerHTML = `
        <div class="vn-panel-head">
          <div>
            <small>VESTORA UPDATES</small>
            <h3 id="vnPanelTitle">Notifications</h3>
          </div>

          <button type="button" class="vn-close" aria-label="Close">
            ×
          </button>
        </div>

        <div class="vn-tools">
          <span id="vnSummary">Your latest account updates</span>
          <button id="vnReadAll" type="button">Mark all read</button>
        </div>

        <div id="vnItems" class="vn-items">
          <div class="vn-empty">Loading notifications…</div>
        </div>

        <div id="vnAdmin" class="vn-admin" hidden>
          <div class="vn-admin-title">Admin announcement</div>

          <input
            id="vnTitle"
            maxlength="120"
            placeholder="Announcement title"
          >

          <textarea
            id="vnMessage"
            maxlength="1000"
            rows="3"
            placeholder="Write an update for all users"
          ></textarea>

          <select id="vnType">
            <option value="announcement">General announcement</option>
            <option value="system">System update</option>
            <option value="security">Security notice</option>
            <option value="market">Market update</option>
          </select>

          <button id="vnSend" type="button">
            Send to all users
          </button>

          <small id="vnAdminStatus" aria-live="polite"></small>
        </div>
      `;

      document.body.appendChild(panel);

      $(".vn-close", panel).addEventListener("click", closePanel);
      $("#vnReadAll", panel).addEventListener("click", markAllRead);
      $("#vnSend", panel).addEventListener("click", sendAnnouncement);

      document.addEventListener("keydown", e => {
        if (e.key === "Escape") closePanel();
      });

      document.addEventListener("click", e => {
        if (!state.open) return;

        if (!e.target.closest(
          "#vestoraNotificationPanel,#vestoraNotificationBell"
        )) {
          closePanel();
        }
      });
    }

    return true;
  }

  function togglePanel() {
    state.open ? closePanel() : openPanel();
  }

  function openPanel() {
    if (!ensureUI()) return;

    const panel = $("#vestoraNotificationPanel");
    const backdrop = $("#vestoraNotificationBackdrop");

    state.open = true;

    backdrop.hidden = false;
    panel.hidden = false;

    document.body.classList.add("vn-notifications-open");

    $("#vestoraNotificationBell").classList.add("is-open");

    requestAnimationFrame(() => {
      backdrop.classList.add("is-visible");
      panel.classList.add("is-visible");
    });

    loadNotifications();
  }

  function closePanel() {
    if (!state.open) return;

    state.open = false;

    const panel = $("#vestoraNotificationPanel");
    const backdrop = $("#vestoraNotificationBackdrop");
    const bell = $("#vestoraNotificationBell");

    if (panel) panel.classList.remove("is-visible");
    if (backdrop) backdrop.classList.remove("is-visible");
    if (bell) bell.classList.remove("is-open");

    document.body.classList.remove("vn-notifications-open");

    window.setTimeout(() => {
      if (!state.open) {
        if (panel) panel.hidden = true;
        if (backdrop) backdrop.hidden = true;
      }
    }, 300);
  }

  function paint() {
    if (!ensureUI()) return;

    const unread = state.rows.filter(n => !n.is_read).length;
    const count = $("#vnUnread");

    count.textContent = unread > 99 ? "99+" : String(unread);
    count.hidden = unread === 0;

    $("#vnSummary").textContent = unread
      ? `${unread} unread update${unread === 1 ? "" : "s"}`
      : "You're all caught up";

    $("#vnReadAll").disabled = unread === 0;
    $("#vnAdmin").hidden = state.role !== "admin";

    const list = $("#vnItems");

    if (!state.rows.length) {
      list.innerHTML = `
        <div class="vn-empty">
          <span>✦</span>
          <strong>You're all caught up</strong>
          <small>New account updates will appear here.</small>
        </div>
      `;
      return;
    }

    list.innerHTML = state.rows.map(n => `
      <article class="vn-item ${n.is_read ? "" : "is-unread"}"
        data-id="${esc(n.id)}">

        <span class="vn-dot"></span>

        <div class="vn-item-copy">
          <div class="vn-item-top">
            <strong>${esc(n.title)}</strong>
            <time>${esc(timeAgo(n.created_at))}</time>
          </div>

          <p>${esc(n.message)}</p>

          <small>${esc(String(n.type).replace(/_/g, " "))}</small>
        </div>

        ${n.is_read ? "" : `
          <button class="vn-mark" type="button"
            data-mark="${esc(n.id)}">
            Mark read
          </button>
        `}
      </article>
    `).join("");

    list.querySelectorAll("[data-mark]").forEach(btn => {
      btn.addEventListener("click", () => markRead(btn.dataset.mark));
    });
  }

  async function loadNotifications() {
    if (!state.user || state.busy) return;

    state.busy = true;

    const { data, error } = await client
      .from("notifications")
      .select("id,title,message,type,is_read,created_at")
      .eq("user_id", state.user.id)
      .order("created_at", { ascending: false })
      .limit(60);

    state.busy = false;

    if (error) {
      $("#vnItems").innerHTML = `
        <div class="vn-error">
          Notifications are not ready yet. Run the Supabase SQL setup,
          then reload this page.
        </div>
      `;

      console.error("[VESTORA Notifications]", error.message);
      return;
    }

    state.rows = data || [];
    paint();
  }

  async function markRead(id) {
    if (!state.user) return;

    const { error } = await client
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (error) {
      console.error(error.message);
      return;
    }

    const row = state.rows.find(n => n.id === id);
    if (row) row.is_read = true;

    paint();
  }

  async function markAllRead() {
    if (!state.user) return;

    const unread = state.rows.filter(n => !n.is_read);

    if (!unread.length) return;

    const { error } = await client
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", state.user.id)
      .eq("is_read", false);

    if (error) {
      console.error(error.message);
      return;
    }

    state.rows.forEach(n => n.is_read = true);
    paint();
  }

  async function sendAnnouncement() {
    const title = $("#vnTitle").value.trim();
    const message = $("#vnMessage").value.trim();
    const type = $("#vnType").value;

    const status = $("#vnAdminStatus");
    const btn = $("#vnSend");

    if (!title || !message) {
      status.textContent = "Enter both a title and a message.";
      return;
    }

    btn.disabled = true;
    status.textContent = "Sending…";

    try {
      const { data, error } = await client.rpc(
        "vestora_send_announcement",
        {
          p_title: title,
          p_message: message,
          p_type: type
        }
      );

      if (error) throw error;

      $("#vnTitle").value = "";
      $("#vnMessage").value = "";

      status.textContent =
        `Sent to ${data} user${data === 1 ? "" : "s"}.`;

      await loadNotifications();

    } catch (error) {
      status.textContent = error.message || "Announcement could not be sent.";
      console.error("[VESTORA Announcement]", error);

    } finally {
      btn.disabled = false;
    }
  }

  async function start() {
    if (!ensureUI()) return;

    const {
      data: { session }
    } = await client.auth.getSession();

    state.user = session?.user || null;

    if (state.user) {
      const { data: roleRow } = await client
        .from("user_roles")
        .select("role")
        .eq("user_id", state.user.id)
        .maybeSingle();

      state.role = roleRow?.role || "customer";

      paint();
      await loadNotifications();
    }

    client.auth.onAuthStateChange(async (_event, sessionNow) => {
      state.user = sessionNow?.user || null;
      state.role = "customer";
      state.rows = [];

      if (state.user) {
        const { data: roleRow } = await client
          .from("user_roles")
          .select("role")
          .eq("user_id", state.user.id)
          .maybeSingle();

        state.role = roleRow?.role || "customer";

        paint();
        loadNotifications();

      } else {
        paint();
        closePanel();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }

})();
