(()=> {
  "use strict";

  const cfg=window.VESTORA_CONFIG;
  if(!cfg||!window.supabase)return;

  const sb=window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY,
    {auth:{experimental:{passkey:true}}}
  );

  const $=id=>document.getElementById(id);

  let currentUser=null;
  let passkeyBusy=false;

  function toast(message){
    let t=$("toast");
    if(!t){
      t=document.createElement("div");
      t.id="toast";
      document.body.appendChild(t);
    }
    t.textContent=message;
    t.classList.add("show");
    setTimeout(()=>t.classList.remove("show"),3800);
  }

  function removeOldPasskeyNotice(){
    document.querySelectorAll("#overview .notice").forEach(el=>{
      if((el.textContent||"").toLowerCase()
        .includes("secure your account with a passkey")){
        el.remove();
      }
    });
  }

  // =====================================================
  // SETTINGS PAGE
  // =====================================================

  function addSettingsPage(){
    const nav=document.querySelector(".app aside nav");
    const content=document.querySelector(".content");

    if(!nav||!content||$("settings"))return;

    const button=document.createElement("button");
    button.type="button";
    button.dataset.page="settings";
    button.id="settingsNav";
    button.innerHTML="⚙　Settings";
    nav.appendChild(button);

    const page=document.createElement("section");
    page.id="settings";
    page.className="page hide";

    page.innerHTML=`
      <div class="lux-page-heading">
        <small>PERSONALISE YOUR EXPERIENCE</small>
        <h1>Settings</h1>
        <p>Manage your VESTORA account, appearance and security.</p>
      </div>

      <div class="lux-settings-grid">

        <article class="lux-setting-card">
          <div class="lux-card-icon">◐</div>
          <div>
            <h3>Appearance</h3>
            <p>Choose the look that feels right for you.</p>
          </div>

          <div class="lux-setting-row">
            <div>
              <b>Theme</b>
              <small>Switch between dark and light mode</small>
            </div>
            <button id="luxThemeToggle" class="lux-action">
              Switch to light mode
            </button>
          </div>
        </article>

        <article class="lux-setting-card">
          <div class="lux-card-icon">⌑</div>
          <div>
            <h3>Passkey security</h3>
            <p>
              Use your device's supported passkey authentication.
              Face ID availability is controlled by your device.
            </p>
          </div>

          <div class="lux-passkey-status" id="luxPasskeyStatus">
            Checking your registered passkeys…
          </div>

          <div class="lux-actions">
            <button id="luxAddPasskey" class="lux-action primary">
              Set up a passkey
            </button>
            <button id="luxRemovePasskey" class="lux-action danger">
              Remove a passkey
            </button>
          </div>
        </article>

        <article class="lux-setting-card">
          <div class="lux-card-icon">✳</div>
          <div>
            <h3>Change password</h3>
            <p>Confirm your current password before choosing a new one.</p>
          </div>

          <form id="luxPasswordForm" class="lux-form">
            <label>
              Current password
              <input id="luxCurrentPassword" type="password"
                autocomplete="current-password" required>
            </label>

            <label>
              New password
              <input id="luxNewPassword" type="password"
                autocomplete="new-password" minlength="8" required>
            </label>

            <label>
              Confirm new password
              <input id="luxConfirmPassword" type="password"
                autocomplete="new-password" minlength="8" required>
            </label>

            <button class="lux-action primary" type="submit">
              Update password
            </button>
          </form>
        </article>

        <article class="lux-setting-card">
          <div class="lux-card-icon">✉</div>
          <div>
            <h3>Help & feedback</h3>
            <p>Send a report, account question, security concern or suggestion.</p>
          </div>

          <form id="luxFeedbackForm" class="lux-form">
            <label>
              Category
              <select id="luxFeedbackCategory">
                <option>Feedback</option>
                <option>Report</option>
                <option>Security</option>
                <option>Account</option>
              </select>
            </label>

            <label>
              Your message
              <textarea id="luxFeedbackMessage"
                minlength="8" maxlength="5000" rows="4"
                required placeholder="Tell us how we can help…"></textarea>
            </label>

            <button class="lux-action primary" type="submit">
              Send message
            </button>

            <small class="lux-note">
              Your message is saved securely for the VESTORA support team to review.
            </small>
          </form>
        </article>

      </div>
    `;

    content.appendChild(page);

    button.addEventListener("click",showSettings);
    $("luxThemeToggle").addEventListener("click",toggleTheme);

    addProfileStyles();
    renderProfilePhoto();

    $("luxAddPasskey").addEventListener("click",addPasskey);
    $("luxRemovePasskey").addEventListener("click",removePasskey);
    $("luxPasswordForm").addEventListener("submit",changePassword);
    $("luxFeedbackForm").addEventListener("submit",sendFeedback);

    applyTheme(localStorage.getItem("vestora-theme")||"dark");
  }

  function showSettings(){
    showPage("settings","Settings");
    refreshPasskeys();
  }

  // =====================================================
  // PROFILE PAGE
  // =====================================================

  function addProfilePage(){
    const content=document.querySelector(".content");
    const avatar=$("avatar");

    if(!content||!avatar||$("profile"))return;

    const page=document.createElement("section");
    page.id="profile";
    page.className="page hide";

    page.innerHTML=`
      <div class="lux-profile-page">
        <div class="lux-profile-top">
          <button type="button" id="luxProfileBack" class="lux-action">
            ← Back to overview
          </button>
          <small>YOUR VESTORA ACCOUNT</small>
        </div>

        <div class="lux-profile-hero">
          <div class="lux-profile-large-avatar" id="luxProfileLargeAvatar">V</div>
          <div class="lux-profile-hero-text">
            <span class="lux-profile-eyebrow">PERSONAL PROFILE</span>
            <h1 id="luxProfileName">Your profile</h1>
            <p id="luxProfileEmail">Loading account email…</p>
            <span class="lux-profile-role" id="luxProfileRole">CUSTOMER</span>
          </div>
        </div>

        <div class="lux-profile-photo-tools">
          <label class="lux-action primary lux-upload-label" for="luxProfileFile">
            Choose photo
          </label>
          <input
            id="luxProfileFile"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
          >
          <button
            id="luxRemoveProfilePhoto"
            class="lux-action danger"
            type="button"
          >
            Remove photo
          </button>
          <small>JPG, PNG or WebP · Maximum file size: 5MB</small>
        </div>

        <div class="lux-profile-details">
          <article class="lux-profile-detail-card">
            <small>FULL NAME</small>
            <strong id="luxProfileFullName">—</strong>
          </article>

          <article class="lux-profile-detail-card">
            <small>EMAIL ADDRESS</small>
            <strong id="luxProfileEmailDetail">—</strong>
          </article>

          <article class="lux-profile-detail-card">
            <small>ACCOUNT TYPE</small>
            <strong id="luxProfileAccountType">Customer</strong>
          </article>

          <article class="lux-profile-detail-card">
            <small>MEMBER SINCE</small>
            <strong id="luxProfileJoined">—</strong>
          </article>
        </div>

        <div class="lux-profile-footer">
          <div>
            <h3>Make your next move matter.</h3>
            <p>Keep your account details and security settings up to date.</p>
          </div>
          <button type="button" id="luxProfileSettings" class="lux-action primary">
            Manage settings →
          </button>
        </div>
      </div>
    `;

    content.appendChild(page);

    avatar.setAttribute("role","button");
    avatar.setAttribute("tabindex","0");
    avatar.setAttribute("aria-label","Open your VESTORA profile");
    avatar.setAttribute("title","View profile");
    avatar.style.cursor="pointer";

    avatar.addEventListener("click",showProfile);

    avatar.addEventListener("keydown",event=>{
      if(event.key==="Enter"||event.key===" "){
        event.preventDefault();
        showProfile();
      }
    });

    $("luxProfileBack").addEventListener("click",()=>{
      if(typeof window.go==="function"){
        window.go("overview");
      }else{
        showPage("overview","Overview");
      }
    });

    $("luxProfileSettings").addEventListener("click",showSettings);
    $("luxProfileFile").addEventListener("change",uploadProfilePhoto);
    $("luxRemoveProfilePhoto").addEventListener("click",removeProfilePhoto);

    addProfilePageStyles();
    setupProfileScrollMotion();
  }

  // =====================================================
  // SHRINK AND EXPAND PROFILE PICTURE ON SCROLL
  // =====================================================

  function setupProfileScrollMotion(){
    const header=document.querySelector(".work>header")||
      document.querySelector("header");

    if(!header||header.dataset.profileMotionReady)return;

    header.dataset.profileMotionReady="true";

    let lastY=window.scrollY||
      document.documentElement.scrollTop||0;

    let framePending=false;

    const update=()=>{
      const currentY=window.scrollY||
        document.documentElement.scrollTop||0;

      if(currentY>lastY+3){
        header.classList.add("profile-scrolling-down");
        header.classList.remove("profile-scrolling-up");
      }else if(currentY<lastY-3){
        header.classList.remove("profile-scrolling-down");
        header.classList.add("profile-scrolling-up");
      }

      if(currentY<12){
        header.classList.remove(
          "profile-scrolling-down",
          "profile-scrolling-up"
        );
      }

      lastY=currentY;
      framePending=false;
    };

    window.addEventListener("scroll",()=>{
      if(!framePending){
        framePending=true;
        requestAnimationFrame(update);
      }
    },{passive:true});
  }

  function showPage(page,title){
    document.querySelectorAll(".page").forEach(el=>{
      el.classList.toggle("hide",el.id!==page);
    });

    document.querySelectorAll("[data-page]").forEach(el=>{
      el.classList.toggle("active",el.dataset.page===page);
    });

    const heading=$("title");
    if(heading)heading.textContent=title;
  }

  async function showProfile(){
    if(!currentUser){
      return toast("Please sign in first.");
    }

    showPage("profile","My Profile");

    const fallbackName=
      currentUser.user_metadata?.full_name||
      currentUser.user_metadata?.name||
      (currentUser.email||"VESTORA user").split("@")[0];

    let fullName=fallbackName;
    let accountRole="customer";

    try{
      const [{data:profile},{data:roleData}]=await Promise.all([
        sb.from("profiles")
          .select("full_name")
          .eq("id",currentUser.id)
          .maybeSingle(),

        sb.from("user_roles")
          .select("role")
          .eq("user_id",currentUser.id)
          .maybeSingle()
      ]);

      if(profile?.full_name)fullName=profile.full_name;
      if(roleData?.role)accountRole=roleData.role;

    }catch(error){
      console.warn("Profile details could not be loaded:",error);
    }

    const email=currentUser.email||"Email unavailable";
    const roleLabel=accountRole==="admin"?"Administrator":"Customer";

    $("luxProfileName").textContent=fullName;
    $("luxProfileFullName").textContent=fullName;
    $("luxProfileEmail").textContent=email;
    $("luxProfileEmailDetail").textContent=email;
    $("luxProfileAccountType").textContent=roleLabel;
    $("luxProfileRole").textContent=roleLabel.toUpperCase();

    const joined=currentUser.created_at
      ?new Date(currentUser.created_at).toLocaleDateString(undefined,{
        day:"numeric",
        month:"long",
        year:"numeric"
      })
      :"Unavailable";

    $("luxProfileJoined").textContent=joined;

    paintAvatar($("luxProfileLargeAvatar"),profilePhotoUrl());

    const remove=$("luxRemoveProfilePhoto");
    if(remove)remove.disabled=!profilePhotoUrl();
  }

  function addProfilePageStyles(){
    if($("luxProfilePageStyles"))return;

    const style=document.createElement("style");
    style.id="luxProfilePageStyles";

    style.textContent=`
      header{
        position:sticky;
        top:0;
        z-index:900;
        transition:box-shadow .25s ease;
      }

      #avatar{
        width:66px!important;
        height:66px!important;
        min-width:66px;
        border:3px solid #d6b15c!important;
        box-shadow:0 0 0 4px rgba(214,177,92,.14),
          0 7px 22px rgba(0,0,0,.3);
        cursor:pointer;
        overflow:hidden;
        transition:width .28s ease,height .28s ease,
          min-width .28s ease,border-width .28s ease,
          box-shadow .28s ease,transform .28s ease;
      }

      header.profile-scrolling-down #avatar{
        width:43px!important;
        height:43px!important;
        min-width:43px;
        border-width:2px!important;
        box-shadow:0 0 0 2px rgba(214,177,92,.12),
          0 3px 12px rgba(0,0,0,.22);
      }

      header.profile-scrolling-up #avatar{
        transform:scale(1.06);
      }

      #avatar img{
        width:100%;
        height:100%;
        object-fit:cover;
        border-radius:inherit;
        display:block;
      }

      #avatar:hover{
        box-shadow:0 0 0 3px rgba(214,177,92,.25);
      }

      .lux-profile-photo-tools{
        display:flex;
        align-items:center;
        gap:12px;
        flex-wrap:wrap;
        margin:18px 0 22px;
        padding:16px 18px;
        border:1px solid rgba(214,177,92,.2);
        border-radius:15px;
        background:rgba(17,24,39,.55);
      }

      .lux-profile-photo-tools small{
        width:100%;
        color:#9ba6ba;
        font-size:11px;
      }

      .lux-profile-photo-tools .lux-upload-label{
        margin:0;
      }

      .lux-upload-label{
        display:inline-flex;
        align-items:center;
        justify-content:center;
        cursor:pointer;
      }

      .lux-profile-page{
        width:100%;
        max-width:1050px;
        margin:0 auto;
        padding:12px 0 35px;
      }

      .lux-profile-top{
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:14px;
        flex-wrap:wrap;
        margin-bottom:28px;
      }

      .lux-profile-top>small,
      .lux-profile-eyebrow{
        color:#d6b15c;
        font-size:10px;
        font-weight:800;
        letter-spacing:2px;
      }

      .lux-profile-hero{
        display:flex;
        align-items:center;
        gap:25px;
        padding:30px;
        border:1px solid rgba(214,177,92,.22);
        border-radius:20px;
        background:linear-gradient(130deg,#151b2a,#0b101b);
        margin-bottom:20px;
      }

      .lux-profile-large-avatar{
        width:112px;
        height:112px;
        min-width:112px;
        border-radius:50%;
        display:flex;
        align-items:center;
        justify-content:center;
        overflow:hidden;
        background:linear-gradient(145deg,#f0d58d,#80602a);
        color:#080b13;
        font-size:42px;
        font-weight:900;
        border:3px solid rgba(214,177,92,.75);
        box-shadow:0 0 35px rgba(214,177,92,.12);
      }

      .lux-profile-large-avatar img{
        width:100%;
        height:100%;
        object-fit:cover;
      }

      .lux-profile-hero-text h1{
        margin:7px 0;
        font-size:clamp(24px,4vw,36px);
        color:#fff;
        overflow-wrap:anywhere;
      }

      .lux-profile-hero-text p{
        margin:0 0 13px;
        color:#aeb7ca;
        overflow-wrap:anywhere;
      }

      .lux-profile-role{
        display:inline-block;
        padding:7px 12px;
        border:1px solid rgba(214,177,92,.4);
        border-radius:30px;
        color:#e6c878;
        font-size:10px;
        font-weight:800;
        letter-spacing:1px;
      }

      .lux-profile-details{
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:14px;
      }

      .lux-profile-detail-card{
        min-width:0;
        padding:21px;
        border:1px solid rgba(255,255,255,.08);
        border-radius:15px;
        background:rgba(17,24,39,.72);
      }

      .lux-profile-detail-card small{
        display:block;
        margin-bottom:10px;
        color:#8792a8;
        font-size:10px;
        font-weight:800;
        letter-spacing:1.5px;
      }

      .lux-profile-detail-card strong{
        display:block;
        color:#f3f5fa;
        font-size:15px;
        overflow-wrap:anywhere;
      }

      .lux-profile-footer{
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:18px;
        flex-wrap:wrap;
        margin-top:18px;
        padding:23px;
        border:1px solid rgba(214,177,92,.18);
        border-radius:16px;
        background:rgba(214,177,92,.045);
      }

      .lux-profile-footer h3{
        margin:0 0 6px;
        color:#e7c878;
      }

      .lux-profile-footer p{
        margin:0;
        color:#9ba6ba;
        font-size:13px;
      }

      @media(max-width:600px){
        #avatar{
          width:56px!important;
          height:56px!important;
          min-width:56px;
        }

        header.profile-scrolling-down #avatar{
          width:40px!important;
          height:40px!important;
          min-width:40px;
        }

        .lux-profile-photo-tools{
          gap:9px;
          padding:13px;
        }

        .lux-profile-hero{
          padding:21px;
          align-items:flex-start;
          gap:16px;
        }

        .lux-profile-large-avatar{
          width:78px;
          height:78px;
          min-width:78px;
          font-size:30px;
        }

        .lux-profile-details{
          grid-template-columns:1fr;
        }

        .lux-profile-footer{
          align-items:flex-start;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // =====================================================
  // PROFILE PICTURE
  // =====================================================

  function addProfileStyles(){
    if($("luxProfileStyles"))return;

    const style=document.createElement("style");
    style.id="luxProfileStyles";

    style.textContent=`
      .lux-profile-preview-wrap{
        display:flex;
        align-items:center;
        gap:16px;
        margin-top:18px;
        flex-wrap:wrap;
      }

      .lux-profile-preview{
        width:76px;
        height:76px;
        min-width:76px;
        border-radius:50%;
        display:flex;
        align-items:center;
        justify-content:center;
        overflow:hidden;
        background:linear-gradient(145deg,#d6b15c,#80602a);
        color:#080b13;
        font-size:27px;
        font-weight:800;
        border:2px solid rgba(214,177,92,.7);
      }

      .lux-profile-preview img{
        width:100%;
        height:100%;
        object-fit:cover;
      }

      .lux-profile-actions{
        display:flex;
        gap:9px;
        flex-wrap:wrap;
      }

      .lux-upload-label{
        display:inline-flex;
        align-items:center;
        justify-content:center;
        cursor:pointer;
      }

      #avatar img{
        width:100%;
        height:100%;
        object-fit:cover;
        border-radius:inherit;
        display:block;
      }
    `;

    document.head.appendChild(style);
  }

  function profileInitial(){
    const name=currentUser?.user_metadata?.full_name
      ||currentUser?.user_metadata?.name
      ||currentUser?.email
      ||"VESTORA";

    return String(name).trim().charAt(0).toUpperCase()||"V";
  }

  function profilePhotoUrl(){
    return currentUser?.user_metadata?.avatar_url||"";
  }

  function paintAvatar(element,url){
    if(!element)return;

    if(url){
      element.textContent="";

      const img=document.createElement("img");
      img.src=url;
      img.alt="Profile picture";

      img.onerror=()=>{
        element.textContent=profileInitial();
      };

      element.appendChild(img);
    }else{
      element.textContent=profileInitial();
    }
  }

  function renderProfilePhoto(){
    const url=profilePhotoUrl();

    paintAvatar($("avatar"),url);

    const remove=$("luxRemoveProfilePhoto");
    if(remove)remove.disabled=!url;

    const large=$("luxProfileLargeAvatar");
    if(large)paintAvatar(large,url);
  }

  async function uploadProfilePhoto(event){
    const input=event.target;
    const file=input.files&&input.files[0];

    if(!file)return;

    if(!currentUser){
      input.value="";
      return toast("Please sign in first.");
    }

    const allowed=["image/jpeg","image/png","image/webp"];

    if(!allowed.includes(file.type)){
      input.value="";
      return toast("Choose a JPG, PNG or WebP image.");
    }

    if(file.size>5*1024*1024){
      input.value="";
      return toast("Your photo must be 5MB or smaller.");
    }

    input.disabled=true;

    try{
      const extension=file.type==="image/png"?"png":
        file.type==="image/webp"?"webp":"jpg";

      const path=currentUser.id+"/profile-"+Date.now()+"."+extension;

      const {error:uploadError}=await sb.storage
        .from("profile-avatars")
        .upload(path,file,{
          upsert:false,
          contentType:file.type
        });

      if(uploadError)throw uploadError;

      const {data}=sb.storage
        .from("profile-avatars")
        .getPublicUrl(path);

      const publicUrl=data?.publicUrl;

      if(!publicUrl){
        throw new Error("Could not create the photo link.");
      }

      const oldPath=currentUser.user_metadata?.avatar_path||"";

      const {data:updateData,error:updateError}=await sb.auth.updateUser({
        data:{
          avatar_url:publicUrl,
          avatar_path:path
        }
      });

      if(updateError)throw updateError;

      currentUser=updateData?.user||{
        ...currentUser,
        user_metadata:{
          ...(currentUser.user_metadata||{}),
          avatar_url:publicUrl,
          avatar_path:path
        }
      };

      renderProfilePhoto();

      if(oldPath&&oldPath!==path){
        await sb.storage.from("profile-avatars").remove([oldPath]);
      }

      toast("Profile picture updated successfully.");

    }catch(error){
      toast(error.message||"Could not upload your profile picture.");

    }finally{
      input.disabled=false;
      input.value="";
    }
  }

  async function removeProfilePhoto(){
    if(!currentUser){
      return toast("Please sign in first.");
    }

    const oldPath=currentUser.user_metadata?.avatar_path||"";

    if(!currentUser.user_metadata?.avatar_url){
      return toast("You have no profile picture to remove.");
    }

    if(!confirm("Remove your profile picture?"))return;

    const removeButton=$("luxRemoveProfilePhoto");
    removeButton.disabled=true;

    try{
      const {data:updateData,error:updateError}=await sb.auth.updateUser({
        data:{
          avatar_url:null,
          avatar_path:null
        }
      });

      if(updateError)throw updateError;

      currentUser=updateData?.user||{
        ...currentUser,
        user_metadata:{
          ...(currentUser.user_metadata||{}),
          avatar_url:null,
          avatar_path:null
        }
      };

      renderProfilePhoto();

      if(oldPath){
        const {error:removeError}=await sb.storage
          .from("profile-avatars")
          .remove([oldPath]);

        if(removeError){
          console.warn("Old profile image could not be deleted:",removeError.message);
        }
      }

      toast("Profile picture removed.");

    }catch(error){
      toast(error.message||"Could not remove your profile picture.");

    }finally{
      removeButton.disabled=false;
    }
  }

  // =====================================================
  // APPEARANCE
  // =====================================================

  function applyTheme(theme){
    document.documentElement.dataset.vestoraTheme=theme;
    localStorage.setItem("vestora-theme",theme);

    const button=$("luxThemeToggle");

    if(button){
      button.textContent=theme==="dark"
        ?"Switch to light mode"
        :"Switch to dark mode";
    }
  }

  function toggleTheme(){
    const current=
      document.documentElement.dataset.vestoraTheme||"dark";

    applyTheme(current==="dark"?"light":"dark");
  }

  // =====================================================
  // PASSKEY MANAGEMENT
  // =====================================================

  async function refreshPasskeys(){
    const status=$("luxPasskeyStatus");
    if(!status)return;

    if(!currentUser){
      status.textContent="Sign in to manage passkeys.";
      return;
    }

    try{
      const {data,error}=await sb.auth.passkey.list();
      if(error)throw error;

      const keys=Array.isArray(data)?data:(data?.passkeys||[]);

      status.textContent=keys.length
        ?`${keys.length} passkey${keys.length===1?"":"s"} registered on this account.`
        :"No passkeys registered yet.";

    }catch(error){
      status.textContent=
        error.message||"Passkey status is unavailable right now.";
    }
  }

  async function addPasskey(){
    if(passkeyBusy)return;

    if(!currentUser)return toast("Please sign in first.");

    if(!window.isSecureContext||!window.PublicKeyCredential){
      return toast("Passkeys are not supported in this browser.");
    }

    passkeyBusy=true;
    $("luxAddPasskey").disabled=true;

    try{
      const {error}=await sb.auth.registerPasskey();
      if(error)throw error;

      toast("Passkey registered successfully.");
      await refreshPasskeys();

    }catch(error){
      toast(error.message||"Passkey setup failed.");

    }finally{
      passkeyBusy=false;
      $("luxAddPasskey").disabled=false;
    }
  }

  async function removePasskey(){
    if(!currentUser)return toast("Please sign in first.");

    try{
      const {data,error}=await sb.auth.passkey.list();
      if(error)throw error;

      const keys=Array.isArray(data)?data:(data?.passkeys||[]);

      if(!keys.length){
        return toast("There are no registered passkeys to remove.");
      }

      let selected=keys[0];

      if(keys.length>1){
        const choices=keys.map((key,index)=>
          `${index+1}. ${key.friendlyName||key.name||"Passkey"}`
        ).join("\n");

        const answer=prompt(
          "Choose the passkey number to remove:\n"+choices,
          "1"
        );

        if(answer===null)return;

        const number=Number(answer);

        if(!Number.isInteger(number)||number<1||number>keys.length){
          return toast("Invalid passkey selection.");
        }

        selected=keys[number-1];
      }

      if(!selected.id)return toast("Could not identify that passkey.");

      if(!confirm("Remove this passkey from your VESTORA account?"))return;

      const result=await sb.auth.passkey.delete({
        passkeyId:selected.id
      });

      if(result.error)throw result.error;

      toast("Passkey removed.");
      await refreshPasskeys();

    }catch(error){
      toast(error.message||"Could not remove passkey.");
    }
  }

  // =====================================================
  // CHANGE PASSWORD
  // =====================================================

  async function changePassword(event){
    event.preventDefault();

    if(!currentUser?.email){
      return toast("Your account email could not be confirmed. Sign in again.");
    }

    const current=$("luxCurrentPassword").value;
    const next=$("luxNewPassword").value;
    const confirmNext=$("luxConfirmPassword").value;

    if(next.length<8){
      return toast("Your new password must contain at least 8 characters.");
    }

    if(next!==confirmNext){
      return toast("The new passwords do not match.");
    }

    if(next===current){
      return toast("Choose a password different from your current one.");
    }

    const button=$("luxPasswordForm").querySelector("button");
    button.disabled=true;

    try{
      const {error:verifyError}=await sb.auth.signInWithPassword({
        email:currentUser.email,
        password:current
      });

      if(verifyError){
        throw new Error("Your current password is incorrect.");
      }

      const {error}=await sb.auth.updateUser({password:next});
      if(error)throw error;

      $("luxPasswordForm").reset();
      toast("Password updated successfully.");

    }catch(error){
      toast(error.message||"Password update failed.");

    }finally{
      button.disabled=false;
    }
  }

  // =====================================================
  // HELP AND FEEDBACK
  // =====================================================

  async function sendFeedback(event){
    event.preventDefault();

    if(!currentUser)return toast("Please sign in first.");

    const message=$("luxFeedbackMessage").value.trim();

    if(message.length<8){
      return toast("Please enter at least 8 characters.");
    }

    const button=$("luxFeedbackForm").querySelector("button");
    button.disabled=true;

    try{
      const {error}=await sb.from("user_feedback").insert({
        user_id:currentUser.id,
        category:$("luxFeedbackCategory").value,
        message
      });

      if(error)throw error;

      $("luxFeedbackForm").reset();
      toast("Your message has been sent to VESTORA Support.");

    }catch(error){
      toast(error.message||"Could not save your message.");

    }finally{
      button.disabled=false;
    }
  }

  // =====================================================
  // WELCOME ANIMATION
  // =====================================================

  function showWelcome(){
    const app=$("app");

    if(!app||app.classList.contains("hide"))return;
    if(document.querySelector(".lux-splash"))return;

    const splash=document.createElement("div");
    splash.className="lux-splash";

    splash.innerHTML=`
      <div class="lux-splash-orbit"></div>
      <div class="lux-splash-brand">
        <span class="lux-splash-mark">V</span>
        <strong>VESTORA</strong>
        <small>MAKE YOUR NEXT MOVE MATTER.</small>
      </div>
    `;

    document.body.appendChild(splash);

    requestAnimationFrame(()=>{
      splash.classList.add("visible");
    });

    setTimeout(()=>{
      splash.classList.add("leaving");
      setTimeout(()=>splash.remove(),750);
    },2400);
  }

  // =====================================================
  // APP AND AUTH STATE
  // =====================================================

  function observeApp(){
    const app=$("app");
    if(!app)return;

    let wasHidden=app.classList.contains("hide");

    new MutationObserver(()=>{
      const hidden=app.classList.contains("hide");

      if(wasHidden&&!hidden)showWelcome();

      wasHidden=hidden;

      if(!hidden)removeOldPasskeyNotice();

    }).observe(app,{
      attributes:true,
      attributeFilter:["class"]
    });
  }

  // =====================================================
  // STARTUP
  // =====================================================

  addSettingsPage();
  addProfilePage();
  observeApp();

  sb.auth.getSession().then(({data})=>{
    currentUser=data?.session?.user||null;

    if(currentUser){
      removeOldPasskeyNotice();
      refreshPasskeys();
      renderProfilePhoto();
    }
  });

  sb.auth.onAuthStateChange((_event,session)=>{
    currentUser=session?.user||null;

    renderProfilePhoto();

    if(currentUser){
      setTimeout(()=>{
        removeOldPasskeyNotice();
        refreshPasskeys();
        renderProfilePhoto();
      },500);
    }
  });

})();
