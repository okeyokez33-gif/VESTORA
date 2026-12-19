/* VESTORA KYC — customer submission and admin review
   Uses the existing window.VESTORA_SUPABASE client.
   No raw SSN is collected or stored in VESTORA.
*/
(() => {
  "use strict";
  const sb = window.VESTORA_SUPABASE;
  if (!sb) {
    console.error("VESTORA KYC: Supabase client not found. Load this script after app.js.");
    return;
  }

  const countries = [
    ["US","United States"],["NG","Nigeria"],["GB","United Kingdom"],["CA","Canada"],
    ["GH","Ghana"],["ZA","South Africa"],["KE","Kenya"],["IN","India"],
    ["AE","United Arab Emirates"],["AU","Australia"],["DE","Germany"],["FR","France"],
    ["OTHER","Other"]
  ];
  const documents = {
    US: ["US passport","State driver's licence","State identification card","Permanent resident card (Green Card)"],
    NG: ["NIN slip / NIN card","International passport","Driver's licence","Voter's card"],
    GB: ["UK passport","Photocard driving licence","Biometric residence permit"],
    CA: ["Canadian passport","Provincial driver's licence","Permanent resident card"],
    GH: ["Ghana Card","Passport","Driver's licence"],
    ZA: ["South African ID","Passport","Driver's licence"],
    KE: ["National ID","Passport","Driver's licence"],
    IN: ["Aadhaar (where legally permitted)","Passport","Voter ID","Driver's licence"],
    AE: ["Emirates ID","Passport","UAE driving licence"],
    AU: ["Australian passport","Driver's licence","Proof of age card"],
    DE: ["German identity card","Passport","Residence permit"],
    FR: ["French national identity card","Passport","Residence permit"],
    OTHER: ["National identity card","Passport","Driver's licence","Residence permit"]
  };

  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "vestora-kyc.css";
  document.head.appendChild(style);

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const $ = id => document.getElementById(id);
  const toast = msg => {
    const el = $("toast");
    if (el) { el.textContent = msg; el.classList.add("show"); setTimeout(() => el.classList.remove("show"), 3200); }
    else console.info(msg);
  };
  let currentUser = null;
  let isAdmin = false;
  let activeView = "customer";

  function injectMarkup() {
    if (!$("kycPage")) {
      const content = document.querySelector(".content");
      if (!content) return;
      const page = document.createElement("section");
      page.id = "kycPage";
      page.className = "page hide";
      page.innerHTML = `
        <div class="vk-hero">
          <div><span class="vk-kicker">ACCOUNT SECURITY</span><h2>Identity verification</h2>
          <p>Verify your identity to enable withdrawals when that feature is available.</p></div>
          <span class="vk-shield">✓</span>
        </div>
        <div id="vkStatus" class="vk-status"></div>
        <div id="vkCustomerPanel" class="vk-panel">
          <h3>Submit your identity documents</h3>
          <p class="vk-muted">Choose the country that issued your identity document. The United States is selected by default. Upload clear, genuine documents belonging to you.</p>
          <form id="vkForm">
            <label>Country / issuing authority
              <select id="vkCountry" required>${countries.map(([code,name])=>`<option value="${code}" ${code==="US"?"selected":""}>${name}</option>`).join("")}</select>
            </label>
            <label>Identity document type
              <select id="vkDocType" required></select>
            </label>
            <label>Document number (optional)
              <input id="vkDocNumber" type="text" maxlength="80" autocomplete="off" placeholder="Do not enter your SSN here">
            </label>
            <div class="vk-upload-grid">
              <label>Front of identity document <input id="vkFront" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required><small>JPEG, PNG, WebP or PDF · max 10 MB</small></label>
              <label>Back of identity document <input id="vkBack" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"><small>Required only if your document has a reverse side</small></label>
              <label>Selfie <input id="vkSelfie" type="file" accept="image/jpeg,image/png,image/webp" required><small>Use a clear, recent photo of yourself</small></label>
            </div>
            <p class="vk-privacy">Never enter or upload your Social Security number (SSN) into this form. If a regulated verification provider requires an SSN, it must collect it directly through its own secure, compliant verification flow—not through VESTORA.</p>
            <button class="vk-button" id="vkSubmit" type="submit">Submit for verification</button>
          </form>
        </div>
        <div id="vkAdminPanel" class="vk-panel hide">
          <div class="vk-admin-head"><div><h3>Verification applications</h3><p class="vk-muted">Review documents privately. Only authorised administrators should access identity records.</p></div><button id="vkRefresh" class="vk-secondary" type="button">Refresh</button></div>
          <div id="vkApplications"><p class="vk-muted">Loading applications…</p></div>
        </div>`;
      content.appendChild(page);
    }

    const nav = document.querySelector("aside nav");
    if (nav && !$("kycNav")) {
      const b = document.createElement("button");
      b.id = "kycNav"; b.type = "button";
      b.innerHTML = '<i class="vestora-icon" data-lucide="badge-check"></i>Identity verification';
      b.addEventListener("click", () => openPage("customer"));
      nav.insertBefore(b, $("adminNav") || null);
    }
    const adminHome = $("adminDashboardHome");
    if (adminHome && !$("vkAdminShortcut")) {
      const b = document.createElement("button");
      b.id = "vkAdminShortcut"; b.type = "button"; b.className = "admin-dashboard-card";
      b.innerHTML = '<i class="vestora-icon" data-lucide="badge-check"></i><span><b>Identity verification</b><small>Review KYC applications and documents</small></span>';
      b.addEventListener("click", () => openPage("admin"));
      adminHome.appendChild(b);
    }
    $("vkCountry")?.addEventListener("change", updateDocumentOptions);
    $("vkForm")?.addEventListener("submit", submitKyc);
    $("vkRefresh")?.addEventListener("click", loadApplications);
    updateDocumentOptions();
  }

  function updateDocumentOptions() {
    const country = $("vkCountry")?.value || "US";
    const select = $("vkDocType");
    if (select) select.innerHTML = (documents[country] || documents.OTHER)
      .map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("");
  }

  function openPage(view) {
    if (!currentUser) return toast("Please sign in first.");
    if (view === "admin" && !isAdmin) return toast("Administrator access required.");
    injectMarkup();
    activeView = view;
    document.querySelectorAll(".page").forEach(p => p.classList.toggle("hide", p.id !== "kycPage"));
    document.querySelectorAll("[data-page]").forEach(b => b.classList.toggle("active", b.dataset.page === "kyc"));
    $("kycNav")?.classList.toggle("active", true);
    if ($("title")) $("title").textContent = view === "admin" ? "KYC Applications" : "Identity Verification";
    $("vkCustomerPanel")?.classList.toggle("hide", view !== "customer");
    $("vkAdminPanel")?.classList.toggle("hide", view !== "admin");
    if (view === "admin") loadApplications(); else loadOwnStatus();
    if (window.lucide) window.lucide.createIcons();
  }

  async function loadOwnStatus() {
    const status = $("vkStatus");
    if (!status) return;
    const { data, error } = await sb.from("profiles")
      .select("verification_status,verified_at").eq("id", currentUser.id).maybeSingle();
    if (error) { status.textContent = "Unable to load verification status."; return; }
    const value = data?.verification_status || "unverified";
    const labels = {
      unverified: ["Not verified","Submit your identity documents below to start verification."],
      pending: ["Under review","Your documents have been submitted and are awaiting review."],
      in_review: ["Under review","Your application is being reviewed."],
      approved: ["Verified","Your identity has been approved. Your golden verification badge is active."],
      rejected: ["Not approved","Your application was not approved. Contact support if you need help."],
      resubmission_required: ["More information required","Please submit a new application with clear, valid documents."]
    };
    const [heading, message] = labels[value] || labels.unverified;
    status.innerHTML = `<div class="vk-status-mark ${value==="approved"?"is-approved":""}">${value==="approved"?"✓":"i"}</div><div><b>${esc(heading)}</b><p>${esc(message)}</p></div>`;
    $("vkForm")?.classList.toggle("hide", value === "approved" || value === "pending" || value === "in_review");
  }

  async function submitKyc(event) {
    event.preventDefault();
    const button = $("vkSubmit");
    const front = $("vkFront")?.files?.[0], back = $("vkBack")?.files?.[0], selfie = $("vkSelfie")?.files?.[0];
    if (!front || !selfie) return toast("Upload the front of your ID and a selfie.");
    const files = [front, back, selfie].filter(Boolean);
    const allowed = ["image/jpeg","image/png","image/webp","application/pdf"];
    if (files.some(f => f.size > 10 * 1024 * 1024 || !allowed.includes(f.type))) return toast("Use supported files under 10 MB each.");
    button.disabled = true; button.textContent = "Uploading securely…";
    try {
      const uid = currentUser.id;
      const upload = async (file, label) => {
        const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g,"");
        const path = `${uid}/${Date.now()}-${label}-${Math.random().toString(36).slice(2,9)}.${ext}`;
        const { error } = await sb.storage.from("kyc-documents").upload(path, file, { upsert:false, contentType:file.type });
        if (error) throw error;
        return path;
      };
      const frontPath = await upload(front,"front");
      const selfiePath = await upload(selfie,"selfie");
      const backPath = back ? await upload(back,"back") : null;
      const number = $("vkDocNumber")?.value.trim() || "";
      const last4 = number ? number.replace(/\s/g,"").slice(-4) : null;
      const { error } = await sb.from("kyc_submissions").insert({
        user_id:uid, country_code:$("vkCountry").value, id_type:$("vkDocType").value,
        id_number_last4:last4, document_front_path:frontPath,
        document_back_path:backPath, selfie_path:selfiePath, status:"pending"
      });
      if (error) throw error;
      $("vkForm").reset();
      $("vkCountry").value = "US"; updateDocumentOptions();
      toast("Your verification application has been submitted.");
      await loadOwnStatus();
    } catch (err) {
      console.error("KYC submission failed", err);
      toast(err?.message || "Unable to submit verification. Please try again.");
    } finally {
      button.disabled = false; button.textContent = "Submit for verification";
    }
  }

  async function loadApplications() {
    const host = $("vkApplications");
    if (!host) return;
    host.innerHTML = '<p class="vk-muted">Loading applications…</p>';
    const { data, error } = await sb.from("kyc_submissions")
      .select("id,user_id,country_code,id_type,id_number_last4,document_front_path,document_back_path,selfie_path,status,review_notes,created_at")
      .order("created_at", { ascending:false }).limit(100);
    if (error) { host.innerHTML = `<p class="vk-error">${esc(error.message)}</p>`; return; }
    if (!data?.length) { host.innerHTML = '<p class="vk-muted">No verification applications yet.</p>'; return; }
    const userIds = [...new Set(data.map(x => x.user_id))];
    const { data: profiles } = await sb.from("profiles").select("id,full_name").in("id", userIds);
    const names = Object.fromEntries((profiles || []).map(p => [p.id,p.full_name || "VESTORA user"]));
    host.innerHTML = data.map(row => `
      <article class="vk-application" data-application="${esc(row.id)}">
        <div class="vk-app-top"><div><b>${esc(names[row.user_id] || "VESTORA user")}</b><small>${esc(row.country_code)} · ${esc(row.id_type)}</small></div><span class="vk-pill">${esc(row.status.replaceAll("_"," "))}</span></div>
        <small class="vk-muted">Submitted ${esc(new Date(row.created_at).toLocaleString())}${row.id_number_last4 ? " · ID ending "+esc(row.id_number_last4) : ""}</small>
        <div class="vk-doc-links" data-doc-links="${esc(row.id)}">Preparing secure document links…</div>
        <label>Review note<textarea class="vk-review-note" rows="2" placeholder="Optional note to the applicant">${esc(row.review_notes || "")}</textarea></label>
        <div class="vk-review-actions">
          <button type="button" data-review="approved">Approve</button>
          <button type="button" data-review="resubmission_required">Request resubmission</button>
          <button type="button" data-review="rejected">Reject</button>
        </div>
      </article>`).join("");
    for (const row of data) {
      const box = host.querySelector(`[data-doc-links="${CSS.escape(row.id)}"]`);
      const docs = [["Front",row.document_front_path],["Back",row.document_back_path],["Selfie",row.selfie_path]].filter(x=>x[1]);
      const links = await Promise.all(docs.map(async ([label,path]) => {
        const { data: signed, error: signError } = await sb.storage.from("kyc-documents").createSignedUrl(path, 300);
        return signError ? `<span>${label}: unavailable</span>` : `<a href="${esc(signed.signedUrl)}" target="_blank" rel="noopener">View ${label}</a>`;
      }));
      if (box) box.innerHTML = links.join(" · ");
      host.querySelector(`[data-application="${CSS.escape(row.id)}"]`)?.querySelectorAll("[data-review]").forEach(btn => {
        btn.addEventListener("click", () => reviewApplication(row.id, btn.dataset.review, btn.closest(".vk-application").querySelector(".vk-review-note").value));
      });
    }
  }

  async function reviewApplication(id, status, note) {
    if (!isAdmin) return toast("Administrator access required.");
    const { data: auth } = await sb.auth.getUser();
    const { error } = await sb.from("kyc_submissions").update({
      status, review_notes:note || null, reviewed_by:auth.user.id, reviewed_at:new Date().toISOString()
    }).eq("id",id);
    if (error) return toast(error.message);
    toast("Application review saved.");
    loadApplications();
  }

  async function refreshIdentity() {
    const { data: auth } = await sb.auth.getUser();
    currentUser = auth?.user || null;
    if (!currentUser) return;
    const [{ data: roleRow }, { data: profile }] = await Promise.all([
      sb.from("user_roles").select("role").eq("user_id",currentUser.id).maybeSingle(),
      sb.from("profiles").select("verification_status").eq("id",currentUser.id).maybeSingle()
    ]);
    isAdmin = roleRow?.role === "admin";
    const approved = profile?.verification_status === "approved";
    const name = $("name");
    if (name) {
      name.querySelector(".vk-name-badge")?.remove();
      if (approved) {
        const badge = document.createElement("span");
        badge.className = "vk-name-badge"; badge.title = "Identity verified"; badge.textContent = "✓";
        name.appendChild(badge);
      }
    }
    const avatar = $("avatar");
    if (avatar) avatar.classList.toggle("vk-avatar-verified", approved);
    $("kycNav")?.classList.toggle("hide", false);
    $("vkAdminShortcut")?.classList.toggle("hide", !isAdmin);
  }

  // Wait for the main app to expose its authenticated session, then add KYC UI.
  const start = async () => {
    injectMarkup();
    await refreshIdentity();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  sb.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    if (currentUser) setTimeout(async () => { injectMarkup(); await refreshIdentity(); }, 250);
  });
  // Re-check after the existing app's login flow finishes.
  document.addEventListener("click", event => {
    if (event.target.closest("#loginBtn,#signupBtn")) setTimeout(refreshIdentity, 1200);
  });
  window.VestoraKYC = { open:openPage, refresh:refreshIdentity };
})();