const ADMIN_USERNAME = "admin";
const ADMIN_PASSWORD = "Admin@123";
const ADMIN_SESSION_KEY = "fishMarketAdminSession";
const REPORTS_KEY = "fishReports";
const USERS_KEY = "fishMarketAccounts";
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
const readArray = key => {
  try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
};
const readObject = key => {
  try { const value = JSON.parse(localStorage.getItem(key) || "{}"); return value && typeof value === "object" ? value : {}; }
  catch { return {}; }
};
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const money = value => "₱" + Number(value || 0).toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2});
const getReports = () => readArray(REPORTS_KEY);
const getUsers = () => readArray(USERS_KEY);

let activePage = "dashboard";
let prices = defaultFishPrices.map(item => ({...item}));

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

function showAdmin() {
  $("loginScreen").classList.add("hidden");
  $("adminApp").classList.remove("hidden");
  $("todayDate").textContent = new Date().toLocaleDateString("en-PH",{month:"short",day:"numeric",year:"numeric"});
  refreshAll();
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
  const titles = {dashboard:"Admin Dashboard",reports:"Catch Reports",prices:"Fish Price Management",buyers:"Buyers & Casas",users:"User Accounts"};
  $("pageTitle").textContent = titles[page] || "Admin Dashboard";
  renderCurrentPage();
}
function refreshAll() {
  updateStats();
  renderRecentReports();
  renderReports();
  renderPrices();
  renderBuyers();
  renderUsers();
  renderCurrentPage();
}
function renderCurrentPage() {
  if(activePage==="dashboard"){updateStats();renderRecentReports();}
  if(activePage==="reports")renderReports();
  if(activePage==="prices")renderPrices();
  if(activePage==="buyers")renderBuyers();
  if(activePage==="users")renderUsers();
}
function updateStats() {
  const reports=getReports(), users=getUsers(), buyers=getBuyers();
  $("statReports").textContent=reports.length;
  $("statCatch").textContent=reports.reduce((sum,r)=>sum+Number(r.quantity||0),0).toLocaleString("en-PH")+" kg";
  $("statUsers").textContent=users.length;
  $("statBuyers").textContent=buyers.filter(b=>b.status==="Available").length;
}
function reportRows(reports, includeActions=false) {
  if(!reports.length)return `<tr><td colspan="${includeActions?7:5}" class="empty">No catch reports found.</td></tr>`;
  return reports.map(report=>{
    const qty=Number(report.quantity||0), price=Number(report.price||0);
    const date=report.date||report.catchDate||"Not recorded";
    return `<tr>
      <td><strong>${esc(report.name||report.fisherfolk||"Not recorded")}</strong></td>
      <td>${esc(report.species||report.fish||"Not recorded")}</td>
      <td>${qty.toLocaleString("en-PH")} kg</td>
      ${includeActions?`<td>${money(price)}</td>`:""}
      <td>${esc(report.location||report.buyer||"Not recorded")}</td>
      <td>${esc(date)}</td>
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
    const haystack=[r.name,r.species,r.location,r.address,r.notes].join(" ").toLowerCase();
    const matchesLocation=!location || [r.location,r.address].join(" ").toLowerCase().includes(location);
    return haystack.includes(search)&&matchesLocation;
  }).slice().reverse();
  $("reportsTable").innerHTML=reportRows(filtered,true);
}
function deleteReport(id){
  if(!confirm("Delete this catch report permanently from this browser?"))return;
  const updated=getReports().filter(r=>String(r.id)!==String(id));
  localStorage.setItem(REPORTS_KEY,JSON.stringify(updated));
  refreshAll();
}
function renderPrices(){
  const search=($("priceSearch").value||"").toLowerCase();
  const market=$("priceMarket").value||"";
  const overrides=getOverrides();
  const filtered=prices.filter(item=>(item.fish+" "+item.market).toLowerCase().includes(search)&&(!market||item.market===market));
  $("pricesTable").innerHTML=filtered.map(item=>{
    const key=`${item.fish}::${item.market}`;
    const current=overrides[key]?.price ?? item.price;
    const label=overrides[key]?.status || item.status || "Default reference";
    return `<tr>
      <td><strong>${esc(item.fish)}</strong></td><td>${esc(item.market)}</td>
      <td>${money(current)}</td>
      <td><input class="price-input" type="number" min="0.01" step="0.01" id="price-${esc(key)}" value="${Number(current)}"></td>
      <td><input class="price-input" type="text" id="label-${esc(key)}" value="${esc(label)}" maxlength="60"></td>
      <td><button class="action good" data-save-price="${esc(key)}">Save</button></td>
    </tr>`;
  }).join("")||`<tr><td colspan="6" class="empty">No fish price records found.</td></tr>`;
}
function savePrice(key){
  const priceInput=$("price-"+key), labelInput=$("label-"+key);
  const price=Number(priceInput?.value);
  if(!Number.isFinite(price)||price<=0){alert("Enter a valid price greater than zero.");return;}
  const overrides=getOverrides();
  overrides[key]={price,status:labelInput.value.trim()||"Admin updated",updatedAt:new Date().toISOString()};
  localStorage.setItem(PRICE_OVERRIDE_KEY,JSON.stringify(overrides));
  renderPrices();
  alert("Fish price updated. The user system will show the new price when refreshed.");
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
function renderUsers(){
  const users=getUsers();
  $("usersTable").innerHTML=users.length?users.map(user=>`
    <tr><td><strong>${esc(user.username||"Not recorded")}</strong></td><td>${esc(user.email||"Not recorded")}</td><td>${esc(user.id||"—")}</td></tr>
  `).join(""):`<tr><td colspan="3" class="empty">No registered user accounts found in this browser.</td></tr>`;
}
function exportReports(){
  const reports=getReports();
  if(!reports.length){alert("There are no reports to export.");return;}
  const columns=["id","name","species","quantity","price","location","address","date","notes"];
  const csv=[columns.join(","),...reports.map(row=>columns.map(key=>`"${String(row[key]??"").replace(/"/g,'""')}"`).join(","))].join("\r\n");
  const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8;"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="fishmarket-catch-reports.csv";link.click();URL.revokeObjectURL(url);
}

$("adminLoginForm").addEventListener("submit",event=>{
  event.preventDefault();
  const username=$("adminUsername").value.trim(),password=$("adminPassword").value;
  if(username===ADMIN_USERNAME&&password===ADMIN_PASSWORD){
    sessionStorage.setItem(ADMIN_SESSION_KEY,"authenticated");
    $("loginError").textContent="";
    showAdmin();
  }else $("loginError").textContent="Invalid administrator username or password.";
});
$("logoutButton").addEventListener("click",()=>{
  sessionStorage.removeItem(ADMIN_SESSION_KEY);showLogin();$("adminPassword").value="";
});
document.querySelectorAll(".nav-item").forEach(button=>button.addEventListener("click",()=>goToPage(button.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(button=>button.addEventListener("click",()=>goToPage(button.dataset.goto)));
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
  renderBuyers();updateStats();
});
window.addEventListener("storage",event=>{
  if([REPORTS_KEY,USERS_KEY,BUYER_STATUS_KEY,PRICE_OVERRIDE_KEY].includes(event.key))refreshAll();
});
if(sessionStorage.getItem(ADMIN_SESSION_KEY)==="authenticated")showAdmin();else showLogin();
