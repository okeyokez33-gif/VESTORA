(()=>{
  "use strict";

  const c=window.VESTORA_CONFIG;
  const sb=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY,{
    auth:{experimental:{passkey:true}}
  });
// Share the existing authenticated client with VESTORA add-on modules.
  window.VESTORA_SUPABASE=sb;
  const $=id=>document.getElementById(id);
  let user=null,role="customer";
  let selectedBalanceCustomer=null;
  let usdHistory=[];
  let selectedPortfolioRange="1M";
  let portfolioDragStart=null;

  const safe=s=>String(s??"").replace(/[&<>"]/g,x=>({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"
  }[x]));

  function toast(s){
    const t=$("toast");
    t.textContent=s;
    t.classList.add("show");
    setTimeout(()=>t.classList.remove("show"),4000);
  }

  function money(value){
    return new Intl.NumberFormat("en-US",{
      style:"currency",currency:"USD",
      minimumFractionDigits:2,maximumFractionDigits:2
    }).format(Number(value||0));
  }

  function formatVST(value){
    return Number(value||0).toLocaleString("en-US",{
      maximumFractionDigits:8
    })+" VST";
  }

  function auth(tab){
    ["login","signup","reset"].forEach(x=>
      $(x).classList.toggle("hide",x!==tab)
    );
    document.querySelectorAll("[data-tab]").forEach(b=>
      b.classList.toggle("selected",b.dataset.tab===tab)
    );
  }

  function showApp(){
    $("auth").classList.add("hide");
    $("app").classList.remove("hide");
  }

  function go(page){
    if(page==="admin"&&role!=="admin")
      return toast("Administrator access required.");

    document.querySelectorAll(".page").forEach(x=>
      x.classList.toggle("hide",x.id!==page)
    );

    document.querySelectorAll("[data-page]").forEach(x=>
      x.classList.toggle("active",x.dataset.page===page)
    );

    $("title").textContent=({
      overview:"Overview",
      markets:"Crypto markets",
      wallet:"Wallet & deposits",
      activity:"Activity",
      admin:"Admin Dashboard"
    })[page];

    if(page==="markets"&&window.VestoraMarkets)
      window.VestoraMarkets.load();

    if(page==="overview")
      loadUsdHistory();

    if(page==="wallet")
      loadDeposits();

    if(page==="admin"&&role==="admin")
      openAdminView("dashboard");
  }

  // =====================================================
  // USD WALLET PERFORMANCE CHART
  // =====================================================

  function prepareUsdHistory(records){
    usdHistory=(records||[])
      .map(record=>({
        time:new Date(record.recorded_at).getTime(),
        balance:Number(record.balance)
      }))
      .filter(point=>
        Number.isFinite(point.time)&&Number.isFinite(point.balance)
      )
      .sort((a,b)=>a.time-b.time);
  }

  async function loadUsdHistory(){
    if(!user)return;

    const {data,error}=await sb.from("wallet_balance_history")
      .select("balance,recorded_at")
      .eq("user_id",user.id)
      .eq("currency","USD")
      .order("recorded_at",{ascending:true})
      .limit(2000);

    if(error){
      const status=$("portfolioChartStatus");
      if(status)status.textContent=
        "Unable to load wallet history: "+error.message;
      console.error("VESTORA wallet history:",error);
      return;
    }

    prepareUsdHistory(data||[]);
    drawPortfolioChart();
  }

  function getRangeStart(range){
    const now=Date.now();
    const day=86400000;

    const ranges={
      "1D":day,
      "1W":7*day,
      "1M":30*day,
      "3M":90*day,
      "1Y":365*day,
      "ALL":Infinity
    };

    return now-(ranges[range]||30*day);
  }

  function drawPortfolioChart(){
    const svg=$("portfolioChart");
    const status=$("portfolioChartStatus");

    if(!svg||!status)return;

    const rangeStart=getRangeStart(selectedPortfolioRange);
    const points=usdHistory.filter(point=>point.time>=rangeStart);

    if(!points.length){
      svg.innerHTML=`
        <text x="450" y="105" text-anchor="middle"
          fill="#929bb8" font-size="15">
          No recorded USD balance history for this period
        </text>
        <text x="450" y="132" text-anchor="middle"
          fill="#68738c" font-size="11">
          Historical balance snapshots are required to draw this chart
        </text>
      `;

      status.textContent=usdHistory.length
        ?"No balance snapshots available for this period"
        :"No USD balance history available yet";
      return;
    }

    const width=900;
    const height=230;
    const padLeft=65;
    const padRight=25;
    const padTop=20;
    const padBottom=35;

    const values=points.map(p=>p.balance);
    let min=Math.min(...values);
    let max=Math.max(...values);

    if(min===max){
      const padding=Math.max(Math.abs(min)*0.03,1);
      min-=padding;
      max+=padding;
    }

    const xSpan=Math.max(
      points[points.length-1].time-points[0].time,1
    );

    const ySpan=max-min;

    const x=time=>padLeft+
      ((time-points[0].time)/xSpan)*
      (width-padLeft-padRight);

    const y=value=>padTop+
      ((max-value)/ySpan)*
      (height-padTop-padBottom);

    const path=points.map((p,index)=>
      (index===0?"M":"L")+
      x(p.time).toFixed(2)+" "+y(p.balance).toFixed(2)
    ).join(" ");

    const area=path+
      ` L ${x(points[points.length-1].time)} ${height-padBottom}`+
      ` L ${x(points[0].time)} ${height-padBottom} Z`;

    const gridLines=[0,1,2,3].map(i=>{
      const gy=padTop+i*((height-padTop-padBottom)/3);
      const value=max-i*(ySpan/3);

      return `
        <line x1="${padLeft}" y1="${gy}"
          x2="${width-padRight}" y2="${gy}"
          stroke="#ffffff12" stroke-dasharray="4 6"/>
        <text x="${padLeft-10}" y="${gy+4}"
          text-anchor="end" fill="#8994ac" font-size="10">
          ${money(value)}
        </text>
      `;
    }).join("");

    const last=points[points.length-1];
    const first=points[0];

    const dateLabel=time=>new Date(time).toLocaleDateString(undefined,{
      month:"short",day:"numeric"
    });

    svg.innerHTML=`
      <defs>
        <linearGradient id="portfolioAreaFill"
          x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d9b45f" stop-opacity=".28"/>
          <stop offset="100%" stop-color="#d9b45f" stop-opacity="0"/>
        </linearGradient>
      </defs>

      ${gridLines}

      <path d="${area}" fill="url(#portfolioAreaFill)"/>

      <path d="${path}" fill="none" stroke="#d9b45f"
        stroke-width="3" stroke-linecap="round"
        stroke-linejoin="round"/>

      <circle cx="${x(last.time)}" cy="${y(last.balance)}"
        r="5" fill="#e6c878" stroke="#101622" stroke-width="3"/>

      <text x="${padLeft}" y="${height-8}"
        fill="#8994ac" font-size="10">${dateLabel(first.time)}</text>

      <text x="${width-padRight}" y="${height-8}"
        text-anchor="end" fill="#8994ac" font-size="10">
        ${dateLabel(last.time)}
      </text>
    `;

    status.textContent=
      points.length+" recorded USD balance snapshot"+
      (points.length===1?"":"s")+" · Historical records only";
  }

  function setupPortfolioChart(){
    const controls=$("portfolioIntervals");
    if(!controls)return;

    controls.querySelectorAll("[data-range]").forEach(button=>{
      button.addEventListener("click",()=>{
        selectedPortfolioRange=button.dataset.range;

        controls.querySelectorAll("[data-range]").forEach(b=>
          b.classList.toggle("selected",b===button)
        );

        drawPortfolioChart();
      });
    });

    const viewport=$("portfolioChartViewport");

    if(viewport){
      viewport.addEventListener("pointerdown",event=>{
        portfolioDragStart={
          x:event.clientX,
          scroll:viewport.scrollLeft
        };
      });

      viewport.addEventListener("pointermove",event=>{
        if(!portfolioDragStart)return;

        if(event.buttons!==1){
          portfolioDragStart=null;
          return;
        }

        viewport.scrollLeft=
          portfolioDragStart.scroll-
          (event.clientX-portfolioDragStart.x);
      });

      ["pointerup","pointercancel","pointerleave"].forEach(name=>
        viewport.addEventListener(name,()=>{
          portfolioDragStart=null;
        })
      );
    }
  }

  setupPortfolioChart();

  // =====================================================
  // ADMIN DASHBOARD NAVIGATION
  // =====================================================

  function openAdminView(view){
    if(role!=="admin")
      return toast("Administrator access required.");

    const dashboard=$("adminDashboardHome");

    const views={
      deposits:$("adminViewDeposits"),
      balance:$("adminViewBalance"),
      history:$("adminViewHistory")
    };

    dashboard.classList.toggle("hide",view!=="dashboard");

    Object.entries(views).forEach(([name,element])=>{
      element.classList.toggle("hide",name!==view);
    });

    const titles={
      dashboard:"Admin Dashboard",
      deposits:"Pending Deposits",
      balance:"Balance Management",
      history:"Balance Adjustment History"
    };

    $("title").textContent=titles[view]||"Admin Dashboard";

    if(view==="deposits")loadAdminDeposits();
    if(view==="history")loadBalanceAdjustmentLogs();
  }

  document.querySelectorAll("[data-admin-view]").forEach(button=>{
    button.onclick=()=>openAdminView(button.dataset.adminView);
  });

  document.querySelectorAll("[data-admin-back]").forEach(button=>{
    button.onclick=()=>openAdminView("dashboard");
  });

  // =====================================================
  // LOAD USER ACCOUNT
  // =====================================================

  async function enter(u){
    user=u;
    showApp();

    const [
      {data:p},
      {data:r},
      {data:w},
      {data:tx},
      {data:history,error:historyError}
    ]=await Promise.all([

      sb.from("profiles")
        .select("full_name")
        .eq("id",u.id)
        .maybeSingle(),

      sb.from("user_roles")
        .select("role")
        .eq("user_id",u.id)
        .maybeSingle(),

      sb.from("wallets")
        .select("balance,currency,vst_balance")
        .eq("user_id",u.id)
        .maybeSingle(),

      sb.from("transactions")
        .select("*")
        .eq("user_id",u.id)
        .order("created_at",{ascending:false})
        .limit(500),

      sb.from("wallet_balance_history")
        .select("balance,recorded_at")
        .eq("user_id",u.id)
        .eq("currency","USD")
        .order("recorded_at",{ascending:true})
        .limit(2000)
    ]);

    role=r?.role||"customer";

    const n=p?.full_name||(u.email||"VESTORA user").split("@")[0];

    $("name").textContent=n.split(" ")[0];
    $("avatar").textContent=(n[0]||"V").toUpperCase();

    $("adminNav").classList.toggle("hide",role!=="admin");

    const usdBalance=Number(w?.balance||0);
    const vstBalance=Number(w?.vst_balance||0);
    const currency=String(w?.currency||"USD").toUpperCase();

    const displayMoney=currency==="USD"
      ?money(usdBalance)
      :new Intl.NumberFormat("en-US",{
        style:"currency",currency:currency
      }).format(usdBalance);

    $("balance").textContent=displayMoney;
    $("balance2").textContent=displayMoney;
    $("portfolioBalance").textContent=money(usdBalance);
    $("vstBalance").textContent=formatVST(vstBalance);

    if(historyError){
      console.error("VESTORA wallet history:",historyError);
      $("portfolioChartStatus").textContent=
        "Unable to load wallet history: "+historyError.message;
      prepareUsdHistory([]);
      drawPortfolioChart();
    }else{
      prepareUsdHistory(history||[]);
      drawPortfolioChart();
    }

    $("activityRows").innerHTML=(tx||[])
      .slice(0,20)
      .map(t=>`
        <tr>
          <td>${safe(t.type)}</td>
          <td>${safe(t.description||"Account activity")}</td>
          <td>${safe(t.currency||"USD")} ${Number(t.amount).toFixed(2)}</td>
          <td>${safe(t.status)}</td>
        </tr>
      `).join("")||
      '<tr><td colspan="4">No activity yet.</td></tr>';

    $("date").textContent=new Date().toLocaleDateString(undefined,{
      month:"short",day:"numeric",year:"numeric"
    });
  }

  // =====================================================
  // AUTHENTICATION
  // =====================================================

  document.querySelectorAll("[data-tab]").forEach(b=>
    b.onclick=()=>auth(b.dataset.tab)
  );

  $("forgot").onclick=()=>auth("reset");
  $("back").onclick=()=>auth("login");

  $("loginBtn").onclick=async()=>{
    const {data,error}=await sb.auth.signInWithPassword({
      email:$("liEmail").value.trim(),
      password:$("liPass").value
    });

    if(error)toast(error.message);
    else enter(data.user);
  };

  $("registerPasskeyBtn").onclick=async()=>{
    if(!window.isSecureContext||!window.PublicKeyCredential)
      return toast("Passkeys are not supported in this browser.");

    if(!user)return toast("Please sign in first.");

    const b=$("registerPasskeyBtn");
    b.disabled=true;

    try{
      const {error}=await sb.auth.registerPasskey();
      if(error)toast(error.message);
      else toast("Passkey registered successfully.");
    }catch(e){
      toast(e.message||"Passkey setup failed.");
    }finally{
      b.disabled=false;
    }
  };

  $("passkeyLoginBtn").onclick=async()=>{
    if(!window.isSecureContext||!window.PublicKeyCredential)
      return toast("Passkeys are not supported in this browser.");

    const b=$("passkeyLoginBtn");
    b.disabled=true;

    try{
      const {error}=await sb.auth.signInWithPasskey();
      if(error)toast(error.message);
    }catch(e){
      toast(e.message||"Passkey sign-in failed.");
    }finally{
      b.disabled=false;
    }
  };

  $("signupBtn").onclick=async()=>{
    const name=$("suName").value.trim();
    const username=$("suUser").value.trim();
    const email=$("suEmail").value.trim();
    const password=$("suPass").value;

    if(!name||!username||!email||password.length<8)
      return toast("Complete all fields. Password must be at least 8 characters.");

    const {data,error}=await sb.auth.signUp({
      email,password,
      options:{data:{full_name:name,username}}
    });

    if(error)toast(error.message);
    else if(data.session)enter(data.user);
    else toast("Registration received. Check your email to confirm your account.");
  };

  $("resetBtn").onclick=async()=>{
    const {error}=await sb.auth.resetPasswordForEmail(
      $("reEmail").value.trim(),
      {redirectTo:location.origin}
    );

    toast(error
      ?error.message
      :"If the account exists, a reset email has been sent."
    );
  };

  $("logout").onclick=async()=>{
    await sb.auth.signOut();

    user=null;
    role="customer";
    selectedBalanceCustomer=null;
    usdHistory=[];

    $("app").classList.add("hide");
    $("auth").classList.remove("hide");
    auth("login");
  };

  document.querySelectorAll("[data-page]").forEach(b=>
    b.onclick=()=>go(b.dataset.page)
  );

  document.querySelectorAll("[data-go]").forEach(b=>
    b.onclick=()=>go(b.dataset.go)
  );

  document.querySelectorAll("[data-copy]").forEach(b=>
    b.onclick=async()=>{
      try{
        await navigator.clipboard.writeText(b.dataset.copy);
        toast("Address copied.");
      }catch{
        toast("Copy is unavailable in this browser.");
      }
    }
  );

  // =====================================================
  // CUSTOMER DEPOSITS
  // =====================================================

  $("submitDeposit").onclick=async()=>{
    if(!user)return toast("Please sign in first.");

    const network=$("depositNetwork").value;
    const asset=network==="BTC_MAINNET"?"BTC":"BNB";
    const amount=Number($("depositAmount").value);
    const hash=$("depositHash").value.trim();

    if(!(amount>0)||!hash)
      return toast("Enter the amount and transaction hash.");

    const {error}=await sb.rpc("submit_deposit_request",{
      p_network:network,
      p_asset_symbol:asset,
      p_tx_hash:hash,
      p_amount_crypto:amount
    });

    if(error){
      toast(error.message);
    }else{
      $("depositAmount").value="";
      $("depositHash").value="";
      toast("Deposit request submitted for review.");
      loadDeposits();
    }
  };

  async function loadDeposits(){
    if(!user)return;

    const {data,error}=await sb.from("deposit_requests")
      .select("id,asset_symbol,amount_crypto,status,created_at")
      .eq("user_id",user.id)
      .order("created_at",{ascending:false});

    if(error){
      $("depositRows").innerHTML=
        `<tr><td colspan="4">${safe(error.message)}</td></tr>`;
      return;
    }

    $("depositRows").innerHTML=(data||[]).map(d=>`
      <tr>
        <td>${safe(d.asset_symbol)}</td>
        <td>${Number(d.amount_crypto)}</td>
        <td>${safe(d.status)}</td>
        <td>${new Date(d.created_at).toLocaleString()}</td>
      </tr>
    `).join("")||'<tr><td colspan="4">No deposit requests.</td></tr>';
  }

  // =====================================================
  // ADMIN DEPOSIT MANAGEMENT
  // =====================================================

  async function loadAdminDeposits(){
    const {data,error}=await sb.from("deposit_requests")
      .select("id,user_id,network,asset_symbol,amount_crypto,tx_hash,created_at")
      .eq("status","pending")
      .order("created_at",{ascending:true});

    if(error){
      $("adminDeposits").innerHTML=
        `<tr><td colspan="5">${safe(error.message)}</td></tr>`;
      return;
    }

    $("adminDeposits").innerHTML=(data||[]).map(d=>`
      <tr>
        <td>${safe(d.user_id.slice(0,8))}…</td>
        <td>${safe(d.network)} / ${safe(d.asset_symbol)}</td>
        <td>${Number(d.amount_crypto)}</td>
        <td><code>${safe(d.tx_hash)}</code></td>
        <td>
          <button class="approve" data-id="${safe(d.id)}">Approve</button>
          <button class="reject" data-id="${safe(d.id)}">Reject</button>
        </td>
      </tr>
    `).join("")||'<tr><td colspan="5">No pending requests.</td></tr>';

    document.querySelectorAll(".approve").forEach(b=>
      b.onclick=async()=>{
        const amount=prompt(
          "Enter the independently verified USD credit amount. Only proceed after checking the blockchain transaction."
        );

        if(amount===null)return;
        if(!(Number(amount)>0))
          return toast("Enter a valid USD amount.");

        if(!confirm(
          "Have you verified the correct network, receiving address, amount, confirmations and duplicate status on the blockchain?"
        ))return;

        const {error}=await sb.rpc("approve_deposit",{
          p_deposit_id:b.dataset.id,
          p_amount_usd:Number(amount)
        });

        if(error)toast(error.message);
        else{
          toast("Deposit approved.");
          loadAdminDeposits();
        }
      }
    );

    document.querySelectorAll(".reject").forEach(b=>
      b.onclick=async()=>{
        const note=prompt("Optional reason for rejection:")||null;

        const {error}=await sb.rpc("reject_deposit",{
          p_deposit_id:b.dataset.id,
          p_admin_note:note
        });

        if(error)toast(error.message);
        else{
          toast("Deposit rejected.");
          loadAdminDeposits();
        }
      }
    );
  }

  // =====================================================
  // ADMIN CUSTOMER BALANCE MANAGEMENT
  // =====================================================

  async function searchBalanceCustomers(){
    if(role!=="admin")
      return toast("Administrator access required.");

    const term=$("balanceCustomerSearch").value.trim();

    if(term.length<2)
      return toast("Enter at least 2 characters to search.");

    const results=$("balanceCustomerResults");
    results.innerHTML="<p>Searching customers...</p>";

    selectedBalanceCustomer=null;
    $("balanceCustomerSelected").classList.add("hide");
    $("applyBalanceAdjustment").disabled=true;

    const pattern="%"+term+"%";

    const [byName,byUsername]=await Promise.all([
      sb.from("profiles")
        .select("id,full_name,username")
        .ilike("full_name",pattern)
        .limit(15),

      sb.from("profiles")
        .select("id,full_name,username")
        .ilike("username",pattern)
        .limit(15)
    ]);

    if(byName.error||byUsername.error){
      results.innerHTML="<p>Unable to search customers. Check administrator permissions.</p>";
      return toast(byName.error?.message||byUsername.error?.message);
    }

    const combined=[...(byName.data||[]),...(byUsername.data||[])];

    const unique=Array.from(
      new Map(combined.map(p=>[p.id,p])).values()
    );

    if(!unique.length){
      results.innerHTML="<p>No matching customers found.</p>";
      return;
    }

    results.innerHTML=unique.map(p=>`
      <button type="button"
        class="balance-customer-result"
        data-customer-id="${safe(p.id)}">
        <strong>${safe(p.full_name||"Unnamed customer")}</strong>
        <span>@${safe(p.username||"No username")}</span>
      </button>
    `).join("");

    results.querySelectorAll("[data-customer-id]").forEach(b=>{
      b.onclick=()=>{
        const selected=unique.find(p=>p.id===b.dataset.customerId);
        if(selected)selectBalanceCustomer(selected);
      };
    });
  }

  async function selectBalanceCustomer(customer){
    if(role!=="admin")return;

    selectedBalanceCustomer=customer;

    $("balanceCustomerName").textContent=
      customer.full_name||"Unnamed customer";

    $("balanceCustomerUsername").textContent=
      "@"+(customer.username||"No username");

    $("balanceCustomerSelected").classList.remove("hide");
    $("applyBalanceAdjustment").disabled=true;

    $("adminUsdBalance").textContent="Loading...";
    $("adminVstBalance").textContent="Loading...";

    const {data,error}=await sb.from("wallets")
      .select("balance,vst_balance")
      .eq("user_id",customer.id)
      .maybeSingle();

    if(error){
      toast(error.message);
      return;
    }

    if(!data){
      $("adminUsdBalance").textContent="No wallet found";
      $("adminVstBalance").textContent="No wallet found";
      selectedBalanceCustomer=null;
      return;
    }

    $("adminUsdBalance").textContent=money(data.balance);
    $("adminVstBalance").textContent=formatVST(data.vst_balance);

    $("applyBalanceAdjustment").disabled=false;
  }

  function formatBalance(value,currency){
    const number=Number(value||0);
    if(currency==="USD")return money(number);
    return formatVST(number);
  }

  // =====================================================
  // ADMIN BALANCE ADJUSTMENT HISTORY
  // =====================================================

  async function loadBalanceAdjustmentLogs(){
    if(role!=="admin")return;

    const tbody=$("balanceAdjustmentLogs");
    tbody.innerHTML='<tr><td colspan="9">Loading history...</td></tr>';

    const {data,error}=await sb.from("balance_adjustment_logs")
      .select("id,admin_id,user_id,currency,adjustment_type,amount,balance_before,balance_after,reason,created_at")
      .order("created_at",{ascending:false})
      .limit(50);

    if(error){
      tbody.innerHTML=
        `<tr><td colspan="9">${safe(error.message)}</td></tr>`;
      return;
    }

    if(!data||!data.length){
      tbody.innerHTML='<tr><td colspan="9">No records yet.</td></tr>';
      return;
    }

    const ids=[...new Set(
      data.flatMap(log=>[log.admin_id,log.user_id])
    )];

    const {data:profiles,error:profileError}=await sb.from("profiles")
      .select("id,full_name,username")
      .in("id",ids);

    if(profileError){
      tbody.innerHTML=
        `<tr><td colspan="9">${safe(profileError.message)}</td></tr>`;
      return;
    }

    const people={};

    (profiles||[]).forEach(p=>{
      people[p.id]=p.full_name||p.username||"Unknown user";
    });

    tbody.innerHTML=data.map(log=>`
      <tr>
        <td>${new Date(log.created_at).toLocaleString()}</td>
        <td>${safe(people[log.user_id]||"Unknown customer")}</td>
        <td>${safe(people[log.admin_id]||"Unknown admin")}</td>
        <td>${safe(log.currency)}</td>
        <td>${safe(log.adjustment_type)}</td>
        <td>${formatBalance(log.amount,log.currency)}</td>
        <td>${formatBalance(log.balance_before,log.currency)}</td>
        <td>${formatBalance(log.balance_after,log.currency)}</td>
        <td>${safe(log.reason)}</td>
      </tr>
    `).join("");
  }

  // =====================================================
  // APPLY ADMIN BALANCE ADJUSTMENT
  // =====================================================

  async function applyBalanceAdjustment(){
    if(role!=="admin")
      return toast("Administrator access required.");

    if(!selectedBalanceCustomer)
      return toast("Search and select a customer first.");

    const currency=$("balanceCurrency").value;
    const adjustmentType=$("balanceAdjustmentType").value;
    const amount=Number($("balanceAdjustmentAmount").value);
    const reason=$("balanceAdjustmentReason").value.trim();

    if(!Number.isFinite(amount)||amount<=0)
      return toast("Enter a valid amount greater than zero.");

    if(reason.length<5)
      return toast("Please enter a reason of at least 5 characters.");

    const customerName=selectedBalanceCustomer.full_name||
      selectedBalanceCustomer.username||"this customer";

    const message=
      "Please confirm this balance adjustment:\n\n"+
      "Customer: "+customerName+"\n"+
      "Currency: "+currency+"\n"+
      "Action: "+adjustmentType.toUpperCase()+"\n"+
      "Amount: "+formatBalance(amount,currency)+"\n"+
      "Reason: "+reason+"\n\n"+
      "Do you want to proceed?";

    if(!confirm(message))return;

    const button=$("applyBalanceAdjustment");
    button.disabled=true;
    button.textContent="Processing...";

    try{
      const {error}=await sb.rpc("admin_adjust_wallet_balance",{
        p_user_id:selectedBalanceCustomer.id,
        p_currency:currency,
        p_adjustment_type:adjustmentType,
        p_amount:amount,
        p_reason:reason
      });

      if(error){
        toast(error.message);
        return;
      }

      $("balanceAdjustmentAmount").value="";
      $("balanceAdjustmentReason").value="";

      toast("Balance adjustment completed successfully.");

      await selectBalanceCustomer(selectedBalanceCustomer);
      await loadBalanceAdjustmentLogs();

    }catch(e){
      toast(e.message||"Unable to complete adjustment.");
    }finally{
      button.textContent="Review and Apply Adjustment";
      button.disabled=!selectedBalanceCustomer;
    }
  }

  // =====================================================
  // BALANCE MANAGEMENT BUTTONS
  // =====================================================

  $("balanceCustomerSearchBtn").onclick=searchBalanceCustomers;

  $("balanceCustomerSearch").addEventListener("keydown",e=>{
    if(e.key==="Enter"){
      e.preventDefault();
      searchBalanceCustomers();
    }
  });

  $("applyBalanceAdjustment").onclick=applyBalanceAdjustment;

  // =====================================================
  // INITIAL SESSION
  // =====================================================

  $("date").textContent=new Date().toLocaleDateString();

  sb.auth.getSession().then(({data})=>
    data.session?enter(data.session.user):auth("login")
  );

  sb.auth.onAuthStateChange((_e,s)=>{
    if(s?.user&&!user)
      enter(s.user);

    if(!s&&user){
      user=null;
      role="customer";
      selectedBalanceCustomer=null;
      usdHistory=[];

      $("app").classList.add("hide");
      $("auth").classList.remove("hide");

      auth("login");
    }
  });

})();
