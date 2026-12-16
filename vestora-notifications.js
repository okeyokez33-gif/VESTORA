/* VESTORA Notifications — Stable Authentication + Admin Announcements */
(() => {
  "use strict";

  if (window.__vestoraNotificationsLoaded) return;
  window.__vestoraNotificationsLoaded = true;

  const cfg = window.VESTORA_CONFIG;

  if (!cfg?.SUPABASE_URL || !cfg?.SUPABASE_ANON_KEY || !window.supabase?.createClient) {
    console.error("[VESTORA] Notification configuration missing.");
    return;
  }

  // Reuse the main VESTORA Supabase client.
  const client = window.VESTORA_SUPABASE ||
    window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      }
    );

  const state = {
    user: null,
    role: "customer",
    rows: [],
    open: false,
    busy: false,
    requestId: 0
  };

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));

  function timeAgo(value) {
    const date = new Date(value);
    const seconds = Math.max(
      0,
      Math.floor((Date.now() - date.getTime()) / 1000)
    );

    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

    return date.toLocaleDateString();
  }

  /* --------------------------------------------------
     ADMIN ANNOUNCEMENTS
  -------------------------------------------------- */

  function ensureAdminUI() {
    if (state.role !== "admin") return;

    const admin = $("#admin");
    const grid = $("#adminDashboardHome .admin-dashboard-grid");

    if (!admin || !grid) return;

    if (!$("#vnAdminCard")) {
      const card = document.createElement("button");

      card.type = "button";
      card.id = "vnAdminCard";
      card.className = "admin-dashboard-card";

      card.innerHTML = `
        <span class="admin-card-icon">
          <i class="vestora-icon" data-lucide="megaphone"></i>
        </span>

        <span class="admin-card-copy">
          <strong>Announcements</strong>
          <small>Send updates to all VESTORA users</small>
        </span>

        <span class="admin-card-arrow">
          <i class="vestora-icon" data-lucide="chevron-right"></i>
        </span>
      `;

      card.addEventListener("click", openAdminAnnouncements);
      grid.appendChild(card);

      if (window.lucide?.createIcons) {
        window.lucide.createIcons();
      }
    }

    if (!$("#vnAdminView")) {
      const view = document.createElement("section");

      view.id = "vnAdminView";
      view.className = "admin-subview hide";

      view.innerHTML = `
        <button
          type="button"
          class="admin-back-button"
          id="vnAdminBack"
        >
          <i class="vestora-icon" data-lucide="arrow-left"></i>
          Back to Admin Dashboard
        </button>

        <small>USER COMMUNICATION</small>
        <h1>Announcements</h1>

        <div class="panel vn-admin">
          <h3>Send an announcement</h3>

          <p class="fine">
            Send an update directly to VESTORA users.
          </p>

          <label>
            Title
            <input
              id="vnAdminTitle"
              maxlength="120"
              placeholder="Announcement title"
            >
          </label>

          <label>
            Message
            <textarea
              id="vnAdminMessage"
              maxlength="1000"
              rows="4"
              placeholder="Write your announcement"
            ></textarea>
          </label>

          <label>
            Announcement type
            <select id="vnAdminType">
              <option value="announcement">General announcement</option>
              <option value="system">System update</option>
              <option value="security">Security notice</option>
              <option value="market">Market update</option>
            </select>
          </label>

          <button
            id="vnAdminSend"
            type="button"
            class="primary"
          >
            Send to all users
          </button>

          <small id="vnAdminStatus" aria-live="polite"></small>
        </div>
      `;

      admin.appendChild(view);

      $("#vnAdminBack", view).addEventListener(
        "click",
        closeAdminAnnouncements
      );

      $("#vnAdminSend", view).addEventListener(
        "click",
        sendAnnouncement
      );

      if (window.lucide?.createIcons) {
        window.lucide.createIcons();
      }
    }
  }

  function openAdminAnnouncements() {
    if (state.role !== "admin") return;

    const home = $("#adminDashboardHome");

    if (home) home.classList.add("hide");

    document.querySelectorAll("#admin .admin-subview").forEach(view => {
      view.classList.add("hide");
    });

    $("#vnAdminView")?.classList.remove("hide");

    const title = $("#title");
    if (title) title.textContent = "Announcements";
  }

  function closeAdminAnnouncements() {
    $("#vnAdminView")?.classList.add("hide");
    $("#adminDashboardHome")?.classList.remove("hide");

    const title = $("#title");
    if (title) title.textContent = "Admin Dashboard";
  }

  /* --------------------------------------------------
     HOMEPAGE NOTIFICATION BELL
  -------------------------------------------------- */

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

    if (!$("#vestoraNotificationPanel")) {
      const panel = document.createElement("section");

      panel.id = "vestoraNotificationPanel";
      panel.className = "vn-panel";
      panel.hidden = true;

      panel.innerHTML = `
        <div class="vn-panel-head">
          <div>
            <small>VESTORA UPDATES</small>
            <h3>Notifications</h3>
          </div>

          <button
            type="button"
            class="vn-close"
            aria-label="Close"
          >×</button>
        </div>

        <div class="vn-tools">
          <span id="vnSummary">Your latest account updates</span>
          <button id="vnReadAll" type="button">Mark all read</button>
        </div>

        <div id="vnItems" class="vn-items">
          <div class="vn-empty">Loading notifications…</div>
        </div>
      `;

      document.body.appendChild(panel);

      $(".vn-close", panel).addEventListener("click", closePanel);
      $("#vnReadAll", panel).addEventListener("click", markAllRead);

      document.addEventListener("keydown", event => {
        if (event.key === "Escape") closePanel();
      });

      document.addEventListener("click", event => {
        if (!state.open) return;

        if (!event.target.closest(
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

    state.open = true;

    $("#vestoraNotificationPanel").hidden = false;
    $("#vestoraNotificationBell").classList.add("is-open");

    loadNotifications();
  }

  function closePanel() {
    state.open = false;

    const panel = $("#vestoraNotificationPanel");
    const bell = $("#vestoraNotificationBell");

    if (panel) panel.hidden = true;
    if (bell) bell.classList.remove("is-open");
  }

  /* --------------------------------------------------
     DISPLAY NOTIFICATIONS
  -------------------------------------------------- */

  function paint() {
    if (!ensureUI()) return;

    ensureAdminUI();

    const unread = state.rows.filter(row => !row.is_read).length;
    const count = $("#vnUnread");

    count.textContent = unread > 99 ? "99+" : String(unread);
    count.hidden = unread === 0;

    $("#vnSummary").textContent = unread
      ? `${unread} unread update${unread === 1 ? "" : "s"}`
      : "You're all caught up";

    $("#vnReadAll").disabled = unread === 0;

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

    list.innerHTML = state.rows.map(row => `
      <article class="vn-item ${row.is_read ? "" : "is-unread"}">
        <span class="vn-dot"></span>

        <div class="vn-item-copy">
          <div class="vn-item-top">
            <strong>${esc(row.title)}</strong>
            <time>${esc(timeAgo(row.created_at))}</time>
          </div>

          <p>${esc(row.message)}</p>

          <small>${esc(String(row.type).replace(/_/g, " "))}</small>
        </div>

        ${row.is_read ? "" : `
          <button
            class="vn-mark"
            type="button"
            data-mark="${esc(row.id)}"
          >Mark read</button>
        `}
      </article>
    `).join("");

    list.querySelectorAll("[data-mark]").forEach(button => {
      button.addEventListener("click", () => {
        markRead(button.dataset.mark);
      });
    });
  }

  async function loadNotifications() {
    if (!state.user || state.busy) return;

    const userId = state.user.id;
    const requestId = ++state.requestId;

    state.busy = true;

    try {
      const { data, error } = await client
        .from("notifications")
        .select("id,title,message,type,is_read,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(60);

      if (requestId !== state.requestId) return;
      if (state.user?.id !== userId) return;

      if (error) {
        console.error("[VESTORA Notifications]", error.message);

        $("#vnItems").innerHTML = `
          <div class="vn-error">
            Unable to load notifications. Please try again later.
          </div>
        `;
        return;
      }

      state.rows = data || [];
      paint();

    } catch (error) {
      console.error("[VESTORA Notifications]", error);
    } finally {
      if (requestId === state.requestId) {
        state.busy = false;
      }
    }
  }

  async function markRead(id) {
    if (!state.user) return;

    const userId = state.user.id;

    const { error } = await client
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("user_id", userId);

    if (error) {
      console.error("[VESTORA Notifications]", error.message);
      return;
    }

    if (state.user?.id !== userId) return;

    const row = state.rows.find(item => item.id === id);

    if (row) row.is_read = true;

    paint();
  }

  async function markAllRead() {
    if (!state.user) return;

    const userId = state.user.id;

    const { error } = await client
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);

    if (error) {
      console.error("[VESTORA Notifications]", error.message);
      return;
    }

    if (state.user?.id !== userId) return;

    state.rows.forEach(row => {
      row.is_read = true;
    });

    paint();
  }

  /* --------------------------------------------------
     SEND ANNOUNCEMENT
  -------------------------------------------------- */

  async function sendAnnouncement() {
    if (state.role !== "admin" || !state.user) return;

    const title = $("#vnAdminTitle")?.value.trim();
    const message = $("#vnAdminMessage")?.value.trim();
    const type = $("#vnAdminType")?.value;

    const status = $("#vnAdminStatus");
    const button = $("#vnAdminSend");

    if (!title || !message) {
      status.textContent = "Enter both a title and a message.";
      return;
    }

    button.disabled = true;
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

      if (error) {
        status.textContent = error.message;
        return;
      }

      $("#vnAdminTitle").value = "";
      $("#vnAdminMessage").value = "";

      status.textContent =
        `Announcement sent successfully to ${data} users.`;

    } catch (error) {
      status.textContent = "Unable to send announcement.";
      console.error("[VESTORA Notifications]", error);
    } finally {
      button.disabled = false;
    }
  }

  /* --------------------------------------------------
     AUTHENTICATION
     Keep Supabase auth callback synchronous.
  -------------------------------------------------- */

  async function refreshUserContext(session) {
    const userId = session?.user?.id || null;

    state.user = session?.user || null;
    state.role = "customer";
    state.rows = [];
    state.busy = false;
    state.requestId++;

    if (!userId) {
      paint();
      closePanel();
      $("#vnAdminView")?.classList.add("hide");
      return;
    }

    try {
      const { data: roleRow, error } = await client
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .maybeSingle();

      if (state.user?.id !== userId) return;

      if (error) {
        console.error("[VESTORA Notifications] Role lookup:", error.message);
      }

      state.role = roleRow?.role || "customer";

      paint();
      await loadNotifications();

    } catch (error) {
      console.error("[VESTORA Notifications] Session setup:", error);
    }
  }

  function start() {
    if (!ensureUI()) return;

    // Initial session check runs outside the auth callback.
    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("[VESTORA Notifications] Session:", error.message);
        return;
      }

      refreshUserContext(data?.session || null);
    });

    // Do not await or query Supabase inside this callback.
    client.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => {
        refreshUserContext(session || null);
      }, 0);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
