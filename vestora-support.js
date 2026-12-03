(()=>{
  "use strict";

  const cfg = window.VESTORA_CONFIG;
  if (!cfg || !window.supabase) return;

  const sb = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

  const $ = id => document.getElementById(id);

  let currentUser = null;
  let activeFeedback = null;
  let feedbackItems = [];
  let profiles = {};

  const style = document.createElement("style");
  style.textContent = `
    #adminViewSupport{margin-top:10px}
    .vs-support-layout{
      display:grid;
      grid-template-columns:minmax(250px, .85fr) minmax(300px, 1.4fr);
      gap:18px;
      margin-top:20px
    }
    .vs-support-panel{
      min-width:0;
      padding:18px;
      border:1px solid #ffffff16;
      border-radius:16px;
      background:linear-gradient(145deg,#111927,#0c1421);
    }
    .vs-support-panel h3{margin:0 0 15px;color:#f4f5f8}
    .vs-support-list{display:grid;gap:9px}
    .vs-support-item{
      width:100%;
      padding:13px;
      text-align:left;
      border:1px solid #ffffff12;
      border-radius:12px;
      background:#ffffff06;
      color:#f5f6fa;
      cursor:pointer
    }
    .vs-support-item.active{
      border-color:#d6b15c;
      background:#d6b15c12
    }
    .vs-support-item strong{display:block;font-size:13px}
    .vs-support-item small{
      display:block;
      margin-top:5px;
      color:#929db1;
      font-size:11px
    }
    .vs-support-meta{
      display:flex;
      flex-wrap:wrap;
      gap:7px;
      margin-top:9px
    }
    .vs-support-tag{
      display:inline-block;
      padding:5px 8px;
      border-radius:20px;
      background:#d6b15c16;
      color:#e4c779;
      font-size:9px;
      font-weight:700;
      text-transform:uppercase
    }
    .vs-support-tag.resolved{background:#27c99518;color:#27c995}
    .vs-support-tag.reviewed{background:#5c9eea18;color:#82baff}
    .vs-support-detail{
      min-height:250px;
      color:#c1c8d5;
      font-size:13px;
      line-height:1.7
    }
    .vs-support-detail h3{margin-bottom:7px}
    .vs-support-message{
      white-space:pre-wrap;
      overflow-wrap:anywhere;
      padding:15px;
      margin:14px 0;
      border-radius:12px;
      background:#ffffff08;
      border:1px solid #ffffff12
    }
    .vs-support-reply{
      padding:12px;
      margin:10px 0;
      border-radius:11px;
      background:#d6b15c0c;
      border:1px solid #d6b15c22
    }
    .vs-support-reply.admin{border-color:#d6b15c55}
    .vs-support-reply small{color:#d6b15c}
    .vs-support-controls{
      display:flex;
      flex-wrap:wrap;
      gap:9px;
      margin:15px 0
    }
    .vs-support-controls select,
    .vs-support-reply-form textarea{
      width:100%;
      padding:11px;
      border:1px solid #ffffff20;
      border-radius:9px;
      background:#101a29;
      color:#fff
    }
    .vs-support-reply-form textarea{
      min-height:105px;
      resize:vertical;
      margin:8px 0
    }
    .vs-support-button{
      border:1px solid #d6b15c;
      border-radius:9px;
      padding:10px 14px;
      background:linear-gradient(100deg,#b88a35,#e2c477);
      color:#171321;
      font-weight:700;
      cursor:pointer
    }
    .vs-support-button:disabled{opacity:.5;cursor:not-allowed}
    .vs-support-empty{
      padding:22px 10px;
      text-align:center;
      color:#8994ac;
      font-size:12px
    }
    .vs-support-toolbar{
      display:flex;
      flex-wrap:wrap;
      gap:9px;
      margin:15px 0
    }
    .vs-support-toolbar input,
    .vs-support-toolbar select{
      min-width:0;
      flex:1;
      padding:10px;
      border:1px solid #ffffff20;
      border-radius:9px;
      background:#101a29;
      color:#fff
    }
    @media(max-width:760px){
      .vs-support-layout{grid-template-columns:1fr}
      .vs-support-panel{padding:14px}
    }
  `;
  document.head.appendChild(style);

  function toast(message){
    let box = $("toast");

    if(!box){
      box = document.createElement("div");
      box.id = "toast";
      document.body.appendChild(box);
    }

    box.textContent = message;
    box.classList.add("show");
    setTimeout(()=>box.classList.remove("show"),3500);
  }

  function escapeHTML(value){
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&":"&amp;",
      "<":"&lt;",
      ">":"&gt;",
      '"':"&quot;",
      "'":"&#39;"
    })[char]);
  }

  function formatDate(value){
    if(!value) return "Date unavailable";

    const date = new Date(value);

    if(Number.isNaN(date.getTime())) return "Date unavailable";

    return date.toLocaleString();
  }

  function statusClass(status){
    return ["pending","reviewed","resolved"].includes(status)
      ? status
      : "pending";
  }

  function getProfileName(userId){
    const profile = profiles[userId];

    if(!profile) return "Customer";

    return profile.full_name ||
      profile.username ||
      "Customer";
  }

  function addSupportCard(){
    const grid = document.querySelector(
      "#adminDashboardHome .admin-dashboard-grid"
    );

    if(!grid || $("supportInboxCard")) return;

    const card = document.createElement("button");
    card.type = "button";
    card.id = "supportInboxCard";
    card.className = "admin-dashboard-card";
    card.dataset.adminView = "support";

    card.innerHTML = `
      <span class="admin-card-icon">
        <i class="vestora-icon" data-lucide="messages-square"></i>
      </span>
      <span class="admin-card-copy">
        <strong>Support Inbox</strong>
        <small>Read customer messages and manage support replies</small>
      </span>
      <span class="admin-card-arrow">
        <i class="vestora-icon" data-lucide="chevron-right"></i>
      </span>
    `;

    grid.appendChild(card);

    if(window.lucide) window.lucide.createIcons();

    card.addEventListener("click", openSupport);
  }

  function addSupportView(){
    const admin = $("admin");
    if(!admin || $("adminViewSupport")) return;

    const view = document.createElement("section");
    view.id = "adminViewSupport";
    view.className = "admin-subview hide";

    view.innerHTML = `
      <button type="button" class="admin-back-button" id="vsSupportBack">
        <i class="vestora-icon" data-lucide="arrow-left"></i>
        Back to Admin Dashboard
      </button>

      <small>VESTORA CUSTOMER CARE</small>
      <h1>Support Inbox</h1>
      <p style="color:#929db1;font-size:12px">
        Review customer messages, reply and update their status.
      </p>

      <div class="vs-support-toolbar">
        <input id="vsSupportSearch" type="search"
          placeholder="Search customer or message">
        <select id="vsSupportFilter">
          <option value="all">All messages</option>
          <option value="pending">Pending</option>
          <option value="reviewed">Reviewed</option>
          <option value="resolved">Resolved</option>
        </select>
        <button type="button" class="vs-support-button" id="vsSupportRefresh">
          Refresh
        </button>
      </div>

      <div class="vs-support-layout">
        <div class="vs-support-panel">
          <h3>Customer messages</h3>
          <div id="vsSupportList" class="vs-support-list">
            <div class="vs-support-empty">Loading messages...</div>
          </div>
        </div>

        <div class="vs-support-panel">
          <div id="vsSupportDetail" class="vs-support-detail">
            <div class="vs-support-empty">
              Select a customer message to view the conversation.
            </div>
          </div>
        </div>
      </div>
    `;

    admin.appendChild(view);

    $("vsSupportBack").addEventListener("click", backToAdmin);
    $("vsSupportRefresh").addEventListener("click", loadFeedback);
    $("vsSupportSearch").addEventListener("input", renderList);
    $("vsSupportFilter").addEventListener("change", renderList);

    if(window.lucide) window.lucide.createIcons();
  }

  function backToAdmin(){
    const dashboard = $("adminDashboardHome");

    if(dashboard) dashboard.classList.remove("hide");

    document.querySelectorAll("#admin .admin-subview").forEach(view=>{
      view.classList.add("hide");
    });

    if($("adminViewSupport")) $("adminViewSupport").classList.add("hide");
  }

  async function openSupport(){
    const dashboard = $("adminDashboardHome");
    const view = $("adminViewSupport");

    if(!dashboard || !view) return;

    dashboard.classList.add("hide");

    document.querySelectorAll("#admin .admin-subview").forEach(item=>{
      item.classList.add("hide");
    });

    view.classList.remove("hide");

    await loadFeedback();
  }

  async function checkAdmin(){
    const {data:{session}, error:sessionError} = await sb.auth.getSession();

    if(sessionError || !session?.user) return false;

    currentUser = session.user;

    const {data, error} = await sb
      .from("user_roles")
      .select("role")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if(error){
      console.error("VESTORA support admin check:", error);
      return false;
    }

    return data?.role === "admin";
  }

  async function loadProfiles(userIds){
    profiles = {};

    const uniqueIds = [...new Set(userIds.filter(Boolean))];

    if(!uniqueIds.length) return;

    const {data, error} = await sb
      .from("profiles")
      .select("id,full_name,username")
      .in("id", uniqueIds);

    if(error){
      console.warn("Could not load support customer profiles:", error);
      return;
    }

    (data || []).forEach(profile=>{
      profiles[profile.id] = profile;
    });
  }

  async function loadFeedback(){
    const list = $("vsSupportList");
    if(!list) return;

    list.innerHTML =
      `<div class="vs-support-empty">Loading customer messages...</div>`;

    const {data, error} = await sb
      .from("user_feedback")
      .select("*")
      .order("created_at", {ascending:false});

    if(error){
      console.error(error);
      list.innerHTML = `
        <div class="vs-support-empty">
          Could not load messages.<br>
          ${escapeHTML(error.message)}
        </div>`;
      return;
    }

    feedbackItems = data || [];

    await loadProfiles(feedbackItems.map(item=>item.user_id));

    renderList();

    if(activeFeedback){
      const stillExists = feedbackItems.some(
        item=>item.id === activeFeedback
      );

      if(stillExists) await showConversation(activeFeedback);
      else activeFeedback = null;
    }
  }

  function renderList(){
    const list = $("vsSupportList");
    if(!list) return;

    const search = ($("vsSupportSearch")?.value || "")
      .trim().toLowerCase();

    const filter = $("vsSupportFilter")?.value || "all";

    const items = feedbackItems.filter(item=>{
      const name = getProfileName(item.user_id);
      const status = statusClass(item.status);

      const matchesSearch =
        !search ||
        name.toLowerCase().includes(search) ||
        String(item.message || "").toLowerCase().includes(search) ||
        String(item.category || "").toLowerCase().includes(search);

      const matchesFilter = filter === "all" || status === filter;

      return matchesSearch && matchesFilter;
    });

    if(!items.length){
      list.innerHTML =
        `<div class="vs-support-empty">No messages found.</div>`;
      return;
    }

    list.innerHTML = items.map(item=>{
      const status = statusClass(item.status);
      const active = item.id === activeFeedback ? "active" : "";

      return `
        <button type="button"
          class="vs-support-item ${active}"
          data-feedback-id="${escapeHTML(item.id)}">
          <strong>${escapeHTML(getProfileName(item.user_id))}</strong>
          <small>${escapeHTML(item.category || "General")} ·
            ${escapeHTML(formatDate(item.created_at))}</small>
          <small>${escapeHTML(
            String(item.message || "").slice(0,95)
          )}${String(item.message || "").length > 95 ? "…" : ""}</small>
          <span class="vs-support-meta">
            <span class="vs-support-tag ${status}">${status}</span>
          </span>
        </button>
      `;
    }).join("");

    list.querySelectorAll("[data-feedback-id]").forEach(button=>{
      button.addEventListener("click",()=>{
        showConversation(button.dataset.feedbackId);
      });
    });
  }

  async function showConversation(feedbackId){
    activeFeedback = feedbackId;
    renderList();

    const detail = $("vsSupportDetail");
    if(!detail) return;

    const item = feedbackItems.find(row=>row.id === feedbackId);
    if(!item) return;

    detail.innerHTML =
      `<div class="vs-support-empty">Loading conversation...</div>`;

    const {data:replies, error} = await sb
      .from("user_feedback_replies")
      .select("*")
      .eq("feedback_id", feedbackId)
      .order("created_at", {ascending:true});

    if(error){
      console.error(error);
      detail.innerHTML = `
        <div class="vs-support-empty">
          Could not load replies.<br>
          ${escapeHTML(error.message)}
        </div>`;
      return;
    }

    const status = statusClass(item.status);

    const replyHTML = (replies || []).map(reply=>{
      const isAdmin = reply.author_role === "admin";

      return `
        <div class="vs-support-reply ${isAdmin ? "admin" : ""}">
          <small>${isAdmin ? "VESTORA SUPPORT" : "CUSTOMER"} ·
            ${escapeHTML(formatDate(reply.created_at))}</small>
          <div>${escapeHTML(reply.message)}</div>
        </div>
      `;
    }).join("");

    detail.innerHTML = `
      <h3>${escapeHTML(getProfileName(item.user_id))}</h3>
      <div class="vs-support-meta">
        <span class="vs-support-tag">${escapeHTML(item.category || "General")}</span>
        <span class="vs-support-tag ${status}">${status}</span>
      </div>

      <p><strong>Submitted:</strong>
        ${escapeHTML(formatDate(item.created_at))}</p>

      <p><strong>Customer message</strong></p>
      <div class="vs-support-message">${escapeHTML(item.message)}</div>

      <h3>Conversation</h3>
      <div id="vsSupportReplies">
        ${replyHTML || `<div class="vs-support-empty">No replies yet.</div>`}
      </div>

      <div class="vs-support-controls">
        <select id="vsSupportStatus">
          <option value="pending" ${status==="pending"?"selected":""}>Pending</option>
          <option value="reviewed" ${status==="reviewed"?"selected":""}>Reviewed</option>
          <option value="resolved" ${status==="resolved"?"selected":""}>Resolved</option>
        </select>
        <button type="button" class="vs-support-button" id="vsSaveStatus">
          Save status
        </button>
      </div>

      <form class="vs-support-reply-form" id="vsReplyForm">
        <label><strong>Reply to customer</strong></label>
        <textarea id="vsReplyMessage" maxlength="5000"
          required placeholder="Write your response to this customer..."></textarea>
        <button type="submit" class="vs-support-button" id="vsSendReply">
          Send reply
        </button>
      </form>
    `;

    $("vsSaveStatus").addEventListener("click", saveStatus);
    $("vsReplyForm").addEventListener("submit", sendReply);
  }

  async function saveStatus(){
    const status = $("vsSupportStatus")?.value;

    if(!activeFeedback || !status) return;

    const button = $("vsSaveStatus");
    button.disabled = true;

    const {error} = await sb
      .from("user_feedback")
      .update({
        status,
        updated_at:new Date().toISOString()
      })
      .eq("id", activeFeedback);

    button.disabled = false;

    if(error){
      console.error(error);
      return toast(error.message || "Could not update message status.");
    }

    const item = feedbackItems.find(row=>row.id === activeFeedback);
    if(item) item.status = status;

    renderList();
    toast("Message status updated.");
    await showConversation(activeFeedback);
  }

  async function sendReply(event){
    event.preventDefault();

    if(!activeFeedback || !currentUser) return;

    const message = $("vsReplyMessage").value.trim();

    if(message.length < 2){
      return toast("Please enter a reply.");
    }

    const button = $("vsSendReply");
    button.disabled = true;

    const {error} = await sb
      .from("user_feedback_replies")
      .insert({
        feedback_id:activeFeedback,
        user_id:currentUser.id,
        message,
        author_role:"admin"
      });

    button.disabled = false;

    if(error){
      console.error(error);
      return toast(error.message || "Could not send reply.");
    }

    toast("Your reply has been saved.");
    await showConversation(activeFeedback);
  }

  async function start(){
    const isAdmin = await checkAdmin();

    if(!isAdmin) return;

    addSupportCard();
    addSupportView();

    const admin = $("admin");
    if(!admin) return;

    const observer = new MutationObserver(()=>{
      if(!admin.classList.contains("hide")){
        addSupportCard();
      }
    });

    observer.observe(admin,{
      attributes:true,
      attributeFilter:["class"]
    });
  }

  sb.auth.onAuthStateChange((_event, session)=>{
    currentUser = session?.user || null;

    if(currentUser){
      setTimeout(start,500);
    }
  });

  sb.auth.getSession().then(({data})=>{
    currentUser = data?.session?.user || null;

    if(currentUser) start();
  });

})();
