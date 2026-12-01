const ADMIN_TOKEN_KEY = "fishMarketAdminToken";
const BUYER_STATUS_KEY = "buyerStatuses";
const PRICE_OVERRIDE_KEY = "fishMarketPriceOverrides";

const defaultFishPrices = [
    {fish:"Bangus", market:"Mamburao", price:220, status:"Regional reference"},
    {fish:"Tilapia", market:"Mamburao", price:120, status:"Regional reference"},
    {fish:"Galunggong", market:"Mamburao", price:215, status:"PSA provincial average"},
    {fish:"Lumahan", market:"Mamburao", price:280, status:"BFAR reference"},
    {fish:"Tambakol", market:"Mamburao", price:300, status:"Pending market price"},
    {fish:"Tulingan", market:"Mamburao", price:220, status:"Pending market price"},
    {fish:"Lapu-lapu", market:"Mamburao", price:520, status:"Pending market price"},
    {fish:"Squid", market:"Mamburao", price:200, status:"Pending market price"},

    {fish:"Bangus", market:"Sablayan", price:220, status:"Regional reference"},
    {fish:"Tilapia", market:"Sablayan", price:120, status:"Regional reference"},
    {fish:"Galunggong", market:"Sablayan", price:215, status:"Provincial reference"},
    {fish:"Lumahan", market:"Sablayan", price:280, status:"BFAR reference"},
    {fish:"Tambakol", market:"Sablayan", price:300, status:"Pending market price"},
    {fish:"Tulingan", market:"Sablayan", price:220, status:"Pending market price"},
    {fish:"Lapu-lapu", market:"Sablayan", price:500, status:"Pending market price"},
    {fish:"Squid", market:"Sablayan", price:200, status:"Pending market price"},

    {fish:"Bangus", market:"San Jose", price:220, status:"Regional reference"},
    {fish:"Tilapia", market:"San Jose", price:120, status:"Regional reference"},
    {fish:"Galunggong", market:"San Jose", price:215, status:"Provincial reference"},
    {fish:"Lumahan", market:"San Jose", price:280, status:"BFAR reference"},
    {fish:"Tambakol", market:"San Jose", price:300, status:"Regional reference - verify locally"},
    {fish:"Tulingan", market:"San Jose", price:200, status:"Estimated - verify locally"},
    {fish:"Lapu-lapu", market:"San Jose", price:500, status:"Reference price - verify locally"},
    {fish:"Squid", market:"San Jose", price:180, status:"Historical local reference - verify current price"},

    {fish:"Bangus", market:"Batangas", price:240, status:"DA regional reference"},
    {fish:"Tilapia", market:"Batangas", price:160, status:"DA regional reference"},
    {fish:"Galunggong", market:"Batangas", price:255, status:"PSA Batangas reference"},
    {fish:"Lumahan", market:"Batangas", price:280, status:"BFAR reference"},
    {fish:"Tambakol", market:"Batangas", price:340, status:"Public market comparison"},
    {fish:"Tulingan", market:"Batangas", price:190, status:"Public market comparison"},
    {fish:"Lapu-lapu", market:"Batangas", price:500, status:"Public market comparison"},
    {fish:"Squid", market:"Batangas", price:250, status:"Public market comparison"}
];

const defaultBuyers = [
    {
        name:"D&L Seafoods",
        address:"Barangay 7, Mamburao",
        type:"BFAR-listed buying station",
        status:"Available"
    },
    {
        name:"Mathy Fish Buyer",
        address:"6HFQ+HH2, Mamburao",
        type:"Buyer listing - verify",
        status:"Available"
    },
    {
        name:"Ricky Fish Buyer",
        address:"Salvador Street, Mamburao",
        type:"Buyer listing - verify",
        status:"Available"
    },
    {
        name:"Mamburao Public Market",
        address:"Rizal Street, Mamburao",
        type:"Public Market",
        status:"Available"
    },
    {
        name:"Sitio Aroma Fishing Port",
        address:"Barangay Tayamaan, Mamburao",
        type:"Fishing Port",
        status:"Available"
    }
];

const $ = id => document.getElementById(id);
const readObject = key => {
  try { const value = JSON.parse(localStorage.getItem(key) || "{}"); return value && typeof value === "object" ? value : {}; }
  catch { return {}; }
};
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const money = value => "₱" + Number(value || 0).toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2});
const shortDate = value => value ? new Date(value).toLocaleDateString("en-PH",{month:"short",day:"numeric",year:"numeric"}) : "—";

/* =====================================================
   BACKEND CONNECTION (npm run dev)
===================================================== */

const API_BASE_URL = (() => {
  const host = window.location.hostname, port = window.location.port;
  if (host === "localhost" || host === "127.0.0.1") return port === "3000" ? "" : "http://localhost:3000";
  if (["5500","5501","5502"].includes(port)) return `http://${host}:3000`;
  return window.location.origin;
})();

async function api(path, options = {}) {
  const headers = {...(options.headers || {})};
  const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options, headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
  } catch {
    throw new Error("Cannot reach the server. Make sure the backend is running (npm run dev).");
  }

  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && path !== "/api/admin/login") {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    showLogin();
    throw new Error("Your admin session expired. Please sign in again.");
  }

  if (!response.ok) throw new Error(data.error || `Server error (${response.status})`);
  return data;
}

/* =====================================================
   DATA FROM SUPABASE: REPORTS AND ACCOUNTS
===================================================== */

let reportsCache = [];
let pricesCache = [];   // oldest first (pages reverse it to show newest on top)
let usersCache = [];
let loadError = "";
let verifyFilter = "pending";

const getReports = () => reportsCache;
const getUsers = () => usersCache;
const getSellers = () => usersCache.filter(user => user.role === "seller");

async function loadData() {
  try {
    const [reports, users, prices] = await Promise.all([api("/api/reports"), api("/api/admin/users"), api("/api/prices")]);
    pricesCache = Array.isArray(prices) ? prices : [];
    reportsCache = Array.isArray(reports) ? reports.slice().reverse() : [];
    usersCache = Array.isArray(users) ? users : [];
    loadError = "";
  } catch (error) {
    console.error("Could not load admin data:", error);
    loadError = error.message;
  }
  refreshAll();
}

function getBuyers() {
  const statuses = readObject(BUYER_STATUS_KEY);
  return defaultBuyers.map(buyer => ({
    ...buyer,
    status: statuses[buyer.name] === "Available" || statuses[buyer.name] === "Unavailable"
      ? statuses[buyer.name] : buyer.status
  }));
}
function saveBuyerStatus(name,status) {
  const statuses = readObject(BUYER_STATUS_KEY);
  statuses[name] = status;
  localStorage.setItem(BUYER_STATUS_KEY,JSON.stringify(statuses));
}
function getOverrides(){ return readObject(PRICE_OVERRIDE_KEY); }

/* =====================================================
   LOGIN AND NAVIGATION
===================================================== */

let activePage = "dashboard";
let prices = defaultFishPrices.map(item => ({...item}));

function showAdmin() {
  $("loginScreen").classList.add("hidden");
  $("adminApp").classList.remove("hidden");
  $("todayDate").textContent = new Date().toLocaleDateString("en-PH",{month:"short",day:"numeric",year:"numeric"});
  refreshAll();
  loadData();
}
function showLogin() {
  $("loginScreen").classList.remove("hidden");
  $("adminApp").classList.add("hidden");
}
function goToPage(page) {
  activePage = page;
  document.querySelectorAll(".page").forEach(section => section.classList.add("hidden"));
  $(page+"Page").classList.remove("hidden");
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active",button.dataset.page===page));
  const titles = {dashboard:"Admin Dashboard",verify:"Seller Verification",reports:"Catch Reports",prices:"Fish Price Management",buyers:"Buyers & Casas",users:"User Accounts"};
  $("pageTitle").textContent = titles[page] || "Admin Dashboard";
  renderCurrentPage();
  if (["dashboard","verify","reports","users","prices"].includes(page)) loadData();
}
function refreshAll() {
  updateStats();
  renderRecentReports();
  renderReports();
  renderVerification();
  renderPrices();
  renderBuyers();
  renderUsers();
}
function renderCurrentPage() {
  if(activePage==="dashboard"){updateStats();renderRecentReports();}
  if(activePage==="verify")renderVerification();
  if(activePage==="reports")renderReports();
  if(activePage==="prices")renderPrices();
  if(activePage==="buyers")renderBuyers();
  if(activePage==="users")renderUsers();
}

/* =====================================================
   DASHBOARD
===================================================== */

function updateStats() {
  const reports=getReports(), users=getUsers();
  const sellers=users.filter(u=>u.role==="seller"), buyers=users.filter(u=>u.role==="buyer");
  const pending=sellers.filter(u=>u.status==="pending").length;

  $("statReports").textContent=reports.length;
  $("statCatch").textContent=reports.reduce((sum,r)=>sum+Number(r.quantity||0),0).toLocaleString("en-PH")+" kg";
  $("statUsers").textContent=users.length;
  $("statUsersDetail").textContent=`${buyers.length} buyers · ${sellers.length} sellers`;
  $("statPending").textContent=pending;
  $("statVerified").textContent=`${sellers.filter(u=>u.status==="approved").length} verified sellers`;

  $("verifyCount").textContent = pending ? pending : "";
  $("pendingAlert").classList.toggle("hidden", !pending);
  $("pendingAlertText").textContent = `${pending} seller${pending===1?" is":"s are"} waiting for verification.`;
  $("loadErrorBox").classList.toggle("hidden", !loadError);
  $("loadErrorBox").textContent = loadError;
}

/* =====================================================
   CATCH REPORTS
===================================================== */

function reportRows(reports, includeActions=false) {
  const cols = includeActions ? 8 : 5;
  if(!reports.length)return `<tr><td colspan="${cols}" class="empty">${esc(loadError||"No catch reports found.")}</td></tr>`;
  return reports.map(report=>{
    const qty=Number(report.quantity||0), price=Number(report.price||0);
    const date=report.date||report.catchDate||"Not recorded";
    const available=report.isAvailable!==false;
    const verified=report.seller?.verified;
    return `<tr>
      <td><strong>${esc(report.name||report.fisherfolk||"Not recorded")}</strong>${verified?` <span class="status-pill approved">✔</span>`:""}</td>
      <td>${includeActions?`<span class="fish-cell">${report.photoUrl?`<a href="${esc(report.photoUrl)}" target="_blank" rel="noopener"><img class="fish-thumb" src="${esc(report.photoUrl)}" alt="Photo" loading="lazy"></a>`:`<span class="fish-thumb empty-thumb">🐟</span>`}${esc(report.species||report.fish||"Not recorded")}</span>`:esc(report.species||report.fish||"Not recorded")}</td>
      <td>${qty.toLocaleString("en-PH")} kg</td>
      ${includeActions?`<td>${money(price)}</td>`:""}
      <td>${esc(report.location||report.buyer||"Not recorded")}</td>
      <td>${esc(date)}</td>
      ${includeActions?`<td><span class="status-pill ${available?"available":"sold"}">${available?"Available":"Sold"}</span></td>`:""}
      ${includeActions?`<td><button class="action danger" data-delete-report="${esc(report.id)}">Delete</button></td>`:""}
    </tr>`;
  }).join("");
}
function renderRecentReports(){
  const reports=getReports().slice().reverse().slice(0,6);
  $("recentReports").innerHTML=reportRows(reports,false);
}
function renderReports(){
  const search=($("reportSearch").value||"").toLowerCase();
  const location=($("reportLocation").value||"").toLowerCase();
  const filtered=getReports().filter(r=>{
    const haystack=[r.name,r.species,r.location,r.address,r.notes,r.seller?.municipality].join(" ").toLowerCase();
    const matchesLocation=!location || [r.location,r.address,r.seller?.municipality].join(" ").toLowerCase().includes(location);
    return haystack.includes(search)&&matchesLocation;
  }).slice().reverse();
  $("reportsTable").innerHTML=reportRows(filtered,true);
}
async function deleteReport(id){
  if(!confirm("Delete this catch report permanently from the database?"))return;
  try {
    await api(`/api/reports/${encodeURIComponent(id)}`, {method:"DELETE"});
  } catch (error) {
    alert("Could not delete the report.\n\n" + error.message);
    return;
  }
  await loadData();
}

/* =====================================================
   SELLER VERIFICATION
===================================================== */

function renderVerification(){
  const sellers=getSellers();
  const counts={pending:0,approved:0,rejected:0};
  sellers.forEach(s=>counts[s.status]=(counts[s.status]||0)+1);
  document.querySelectorAll(".verify-tab").forEach(tab=>{
    tab.classList.toggle("active",tab.dataset.filter===verifyFilter);
    const label={pending:"Waiting",approved:"Verified",rejected:"Not approved"}[tab.dataset.filter];
    tab.textContent=`${label} (${counts[tab.dataset.filter]||0})`;
  });

  const list=sellers.filter(s=>s.status===verifyFilter);
  if(!list.length){
    $("verifyGrid").innerHTML=`<div class="verify-empty">${esc(loadError || {
      pending:"🎉 No sellers waiting for verification.",
      approved:"No verified sellers yet.",
      rejected:"No rejected sellers."
    }[verifyFilter])}</div>`;
    return;
  }

  $("verifyGrid").innerHTML=list.map(s=>{
    const statusLabel={pending:"Waiting",approved:"Verified",rejected:"Not approved"}[s.status];
    const details=[
      ["Username","@"+s.username],
      ["Mobile",s.phone],
      ["Email",s.email],
      ["Location",[s.barangay,s.municipality].filter(Boolean).join(", ")],
      ["FishR No.",s.fishr_number],
      ["Boat",s.boat_name],
      ["Association",s.association],
      ["Registered",shortDate(s.created_at)],
      ...(s.verified_at?[["Verified",shortDate(s.verified_at)]]:[])
    ];
    return `<article class="verify-card">
      <div class="verify-card-head">
        <div class="avatar">${esc((s.full_name||"?").charAt(0))}</div>
        <div><h3>${esc(s.full_name)}</h3><small>Seller / Fisherfolk</small></div>
        <span class="status-pill ${esc(s.status)}">${statusLabel}</span>
      </div>
      <dl class="verify-details">${details.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v||"—")}</dd>`).join("")}</dl>
      <div class="id-box ${s.has_valid_id?"":"missing"}">
        <div class="id-box-head"><b>🪪 Valid Fisherfolk ID</b>${s.id_submitted_at?`<small>Sent ${shortDate(s.id_submitted_at)}</small>`:""}</div>
        ${s.has_valid_id
          ? `<p class="id-type">${esc(s.id_type||"ID")}</p>
             ${s.id_image_url
               ? `<a href="${esc(s.id_image_url)}" target="_blank" rel="noopener" class="id-thumb" title="Open full size"><img src="${esc(s.id_image_url)}" alt="Valid ID of ${esc(s.full_name)}" loading="lazy"><span>Open full size ↗</span></a>`
               : `<p class="id-missing-text">The ID picture could not be loaded. Refresh the page.</p>`}`
          : `<p class="id-missing-text">⚠️ No valid ID uploaded yet. This seller cannot be approved until they upload one.</p>`}
      </div>
      ${s.status==="pending"?`<div class="verify-checklist">
        <b>Before approving, check:</b><br>
        ☐ The ID picture is clear and the name matches<br>
        ☐ FishR number matches BFAR / Municipal Agriculture Office records<br>
        ☐ Call or text the mobile number to confirm the person<br>
        ☐ Barangay and municipality are correct
      </div>`:""}
      ${s.status==="rejected"&&s.admin_note?`<div class="verify-reason"><b>Reason:</b> ${esc(s.admin_note)}</div>`:""}
      <div class="verify-actions">
        ${s.status!=="approved"?(s.has_valid_id
          ?`<button class="btn-success" data-verify="${esc(s.id)}" data-status="approved">✔ Approve</button>`
          :`<button class="btn-success" disabled title="The seller must upload a valid ID first">✔ Approve (needs ID)</button>`):""}
        ${s.status!=="rejected"?`<button class="btn-danger" data-verify="${esc(s.id)}" data-status="rejected">✕ ${s.status==="approved"?"Remove verification":"Reject"}</button>`:""}
        ${s.phone?`<a class="btn-outline" href="tel:${esc(s.phone)}">📞 Call</a>`:""}
      </div>
      <button class="remove-account" data-remove-user="${esc(s.id)}">🗑 Remove account permanently</button>
    </article>`;
  }).join("");
}

async function setSellerStatus(id, status){
  const seller=usersCache.find(u=>String(u.id)===String(id));
  const name=seller?.full_name||"this seller";
  let note="";

  if(status==="approved"){
    if(!confirm(`Approve ${name} as a verified seller?\nTheir fish will be shown to buyers.`))return;
  } else {
    note=prompt(`Why is ${name} not approved? (This will be shown to the seller)`, "FishR number could not be confirmed.");
    if(note===null)return;
  }

  try {
    await api(`/api/admin/users/${encodeURIComponent(id)}`,{method:"PATCH",body:{status,note}});
  } catch (error) {
    alert("Could not update the seller.\n\n" + error.message);
    return;
  }
  await loadData();
}

/* =====================================================
   PRICES AND BUYERS (still stored in this browser)
===================================================== */

const priceKey=(fish,market)=>`${fish}::${market}`;
function renderPrices(){
  const search=($("priceSearch").value||"").toLowerCase();
  const market=$("priceMarket").value||"";
  const filtered=pricesCache
    .filter(item=>(item.fish+" "+item.market).toLowerCase().includes(search)&&(!market||item.market===market));
  $("pricesTable").innerHTML=filtered.map(item=>{
    const key=priceKey(item.fish,item.market);
    const has=Number(item.price)>0;
    return `<tr>
      <td><strong>${esc(item.fish)}</strong></td><td>${esc(item.market)}</td>
      <td>${has?money(item.price):`<span class="muted">No price yet</span>`}</td>
      <td><input class="price-input" type="number" min="0.01" step="0.01" id="price-${esc(key)}" value="${has?Number(item.price):""}" placeholder="₱/kg"></td>
      <td><input class="price-input wide" type="text" id="label-${esc(key)}" value="${esc(item.status||"")}" maxlength="120" placeholder="e.g. Mamburao market, checked today"></td>
      <td><small class="muted">${item.updatedAt?shortDate(item.updatedAt):"—"}</small></td>
      <td><button class="action good" data-save-price="${esc(key)}">Save</button></td>
    </tr>`;
  }).join("")||`<tr><td colspan="7" class="empty">${esc(loadError||"No fish price records found.")}</td></tr>`;
}
async function savePrice(key){
  const [fish,market]=key.split("::");
  const raw=$("price-"+key)?.value.trim();
  const price=raw===""?null:Number(raw);
  if(price!==null&&(!Number.isFinite(price)||price<=0)){alert("Enter a valid price greater than zero, or leave it empty for \"No price yet\".");return;}
  const source=$("label-"+key)?.value.trim()||"Updated by admin";
  try{
    const saved=await api("/api/admin/prices",{method:"PUT",body:{fish,market,price,source}});
    pricesCache=pricesCache.map(p=>p.fish===fish&&p.market===market?saved:p);
    renderPrices();
  }catch(error){
    alert("Could not save the price.\n\n"+error.message);
  }
}
function renderBuyers(){
  const buyers=getBuyers();
  $("buyersGrid").innerHTML=buyers.map((buyer,index)=>`
    <article class="buyer-card">
      <h3>${esc(buyer.name)}</h3>
      <p>📍 ${esc(buyer.address)}</p><p>${esc(buyer.type)}</p>
      <p>Status: <span class="status ${buyer.status==="Available"?"available":"unavailable"}">${esc(buyer.status)}</span></p>
      <div class="buyer-actions"><small>Buyer #${index+1}</small>
        <button class="action ${buyer.status==="Available"?"danger":"good"}" data-buyer-name="${esc(buyer.name)}" data-next-status="${buyer.status==="Available"?"Unavailable":"Available"}">Set ${buyer.status==="Available"?"Unavailable":"Available"}</button>
      </div>
    </article>`).join("");
}

/* =====================================================
   USER ACCOUNTS
===================================================== */

function renderUsers(){
  const users=getUsers();
  $("usersTable").innerHTML=users.length?users.map(u=>`<tr>
    <td><strong>${esc(u.full_name)}</strong><br><small>@${esc(u.username)}</small></td>
    <td><span class="status-pill ${esc(u.role)}">${u.role==="seller"?"Seller":"Buyer"}</span></td>
    <td><span class="status-pill ${esc(u.status)}">${{pending:"Waiting",approved:u.role==="seller"?"Verified":"Active",rejected:"Not approved"}[u.status]}</span></td>
    <td>${esc([u.barangay,u.municipality].filter(Boolean).join(", ")||"—")}</td>
    <td>${esc(u.phone||"—")}</td>
    <td>${esc(u.email)}</td>
    <td>${shortDate(u.created_at)}</td>
    <td class="row-actions">
      <button class="action" data-reset-user="${esc(u.id)}" title="Give this user a temporary password">🔑 Reset password</button>
      <button class="action danger" data-remove-user="${esc(u.id)}" title="Remove this account permanently">🗑 Remove</button>
    </td>
  </tr>`).join(""):`<tr><td colspan="8" class="empty">${esc(loadError||"No registered accounts yet.")}</td></tr>`;
}

/* =====================================================
   REMOVE ACCOUNTS AND RESET PASSWORDS
===================================================== */

async function removeAccount(id){
  const user=usersCache.find(u=>String(u.id)===String(id));
  if(!user)return;
  const what=user.role==="seller"
    ?`Remove the seller account of ${user.full_name} (@${user.username})?\n\nThis also deletes all of their catch reports, photos and ID picture.\nThis cannot be undone.`
    :`Remove the buyer account of ${user.full_name} (@${user.username})?\n\nThis cannot be undone.`;
  if(!confirm(what))return;
  const typed=prompt(`To confirm, type the username: ${user.username}`);
  if(typed===null)return;
  if(typed.trim().toLowerCase()!==user.username){alert("The username did not match. Nothing was removed.");return;}
  try{
    const result=await api(`/api/admin/users/${encodeURIComponent(id)}`,{method:"DELETE"});
    alert(`Account removed.${result.removedReports?` ${result.removedReports} catch report(s) were also deleted.`:""}`);
  }catch(error){
    alert("Could not remove the account.\n\n"+error.message);
    return;
  }
  await loadData();
}

async function resetUserPassword(id){
  const user=usersCache.find(u=>String(u.id)===String(id));
  if(!user)return;
  if(!confirm(`Give ${user.full_name} (@${user.username}) a new temporary password?\nTheir old password will stop working.`))return;
  try{
    const {temporaryPassword}=await api(`/api/admin/users/${encodeURIComponent(id)}/reset-password`,{method:"POST"});
    prompt(`Temporary password for @${user.username} (copy it now, it will not be shown again).\nSend it to ${user.phone||"the user"} by text, and tell them to change it in Settings after logging in:`, temporaryPassword);
  }catch(error){
    alert("Could not reset the password.\n\n"+error.message);
  }
}

function exportReports(){
  const reports=getReports();
  if(!reports.length){alert("There are no reports to export.");return;}
  const columns=["id","name","species","quantity","price","location","contactPhone","address","date","notes"];
  const csv=[columns.join(","),...reports.map(row=>columns.map(key=>`"${String(row[key]??"").replace(/"/g,'""')}"`).join(","))].join("\r\n");
  const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8;"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="fishmarket-catch-reports.csv";link.click();URL.revokeObjectURL(url);
}

/* =====================================================
   EVENTS
===================================================== */

$("adminLoginForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const button=event.submitter;
  if(button)button.disabled=true;
  try{
    const {token}=await api("/api/admin/login",{method:"POST",body:{username:$("adminUsername").value.trim(),password:$("adminPassword").value}});
    sessionStorage.setItem(ADMIN_TOKEN_KEY,token);
    $("loginError").textContent="";
    $("adminPassword").value="";
    showAdmin();
  }catch(error){
    $("loginError").textContent=error.message;
  }finally{
    if(button)button.disabled=false;
  }
});
$("logoutButton").addEventListener("click",()=>{
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);showLogin();$("adminPassword").value="";
});
document.querySelectorAll(".nav-item").forEach(button=>button.addEventListener("click",()=>goToPage(button.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(button=>button.addEventListener("click",()=>goToPage(button.dataset.goto)));
document.querySelectorAll(".verify-tab").forEach(tab=>tab.addEventListener("click",()=>{verifyFilter=tab.dataset.filter;renderVerification();}));
document.addEventListener("click",event=>{
  const remove=event.target.closest("[data-remove-user]");
  if(remove)removeAccount(remove.dataset.removeUser);
  const reset=event.target.closest("[data-reset-user]");
  if(reset)resetUserPassword(reset.dataset.resetUser);
});
$("verifyGrid").addEventListener("click",event=>{
  const button=event.target.closest("[data-verify]");
  if(button)setSellerStatus(button.dataset.verify,button.dataset.status);
});
$("reportSearch").addEventListener("input",renderReports);
$("reportLocation").addEventListener("change",renderReports);
$("priceSearch").addEventListener("input",renderPrices);
$("priceMarket").addEventListener("change",renderPrices);
$("exportReports").addEventListener("click",exportReports);
$("reportsTable").addEventListener("click",event=>{
  const button=event.target.closest("[data-delete-report]");
  if(button)deleteReport(button.dataset.deleteReport);
});
$("pricesTable").addEventListener("click",event=>{
  const button=event.target.closest("[data-save-price]");
  if(button)savePrice(button.dataset.savePrice);
});
$("buyersGrid").addEventListener("click",event=>{
  const button=event.target.closest("[data-buyer-name]");
  if(!button)return;
  saveBuyerStatus(button.dataset.buyerName,button.dataset.nextStatus);
  renderBuyers();
});
if(sessionStorage.getItem(ADMIN_TOKEN_KEY))showAdmin();else showLogin();
