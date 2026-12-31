/* =====================================================
   PRYAN HOME CARE - PAGES
   LIVE = false (data.js): demo with sample data, nothing is saved.
   LIVE = true: records are saved on the server (api/index.php).
   ===================================================== */

const app = document.getElementById("app");
const toastBox = document.getElementById("toast");
const viewer = document.getElementById("viewer");
let loggedIn = false, owner = "Pryan Owner", token = "", nextIds = {}, commonToken = "";
if (!LIVE) try { loggedIn = sessionStorage.getItem("pryan-login") === "yes"; } catch (e) {}

/* ---------- Small helpers ---------- */
const $ = (sel, box = document) => box.querySelector(sel);
const $$ = (sel, box = document) => [...box.querySelectorAll(sel)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = n => `<svg class="icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const rupees = n => n ? "₹" + Number(n).toLocaleString("en-IN") : "Not given";
const phoneText = p => p.replace(/^(\d{5})(\d{5})$/, "$1 $2");
const dateText = s => s ? new Date(s + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Not given";
const getWorker = id => workers.find(w => w.id === id);
const getClient = id => clients.find(c => c.id === id);
const nextId = (letter, list) => nextIds[letter] || `PRY-${letter}-${String(Math.max(0, ...list.map(x => +x.id.slice(6))) + 1).padStart(3, "0")}`;
const status = s => `<span class="status s-${s.toLowerCase().replace(/ /g, "-")}">${s}</span>`;
const or = v => v ? esc(v) : `<span class="muted">Not given</span>`;

function toast(text, undo, ic = "check") {
  clearTimeout(toast.timer);
  toastBox.innerHTML = `${icon(ic)}<span>${esc(text)}</span>${undo ? `<button type="button">Undo</button>` : ""}`;
  toastBox.classList.add("show");
  if (undo) $("button", toastBox).onclick = () => { toastBox.classList.remove("show"); undo(); };
  toast.timer = setTimeout(() => toastBox.classList.remove("show"), undo ? 7000 : 3500);
}

/* ---------- Server ---------- */
/* Put fresh records from the server into the same lists the pages use */
function sync(data) {
  if (data.token) token = data.token;
  if (data.owner) owner = data.owner;
  if (data.next) nextIds = data.next;
  if ("common" in data) commonToken = data.common;
  if ("loggedIn" in data) loggedIn = data.loggedIn;
  Object.entries({ workers, clients, supplies, links }).forEach(([key, list]) => { if (data[key]) list.splice(0, list.length, ...data[key]); });
}
async function api(action, body) {
  let res, data;
  try {
    res = await fetch("api/index.php?a=" + action, body ? { method: "POST", headers: { "X-Pryan-Token": token }, body: toForm(body) } : { cache: "no-store" });
    data = await res.json();
  } catch (e) { throw new Error("Cannot reach the server. Check the internet and try again."); }
  if (res.status === 401) { loggedIn = false; route(); }
  if (!res.ok) throw new Error(data.error);
  sync(data);
  return data;
}
function toForm(values) {
  const form = new FormData();
  Object.entries(values).forEach(([k, v]) => { if (v !== undefined && v !== null) form.append(k, v); });
  return form;
}
/* Save on the server, or only on this page in the demo. Returns the record ID, or nothing when it failed. */
async function save(action, values, demo) {
  if (!LIVE) return demo();
  if (save.busy) return;
  save.busy = true; save.count = (save.count || 0) + 1;
  document.body.classList.add("saving");
  try { return (await api(action, values)).id || "ok"; }
  catch (e) { toast(e.message, null, "x"); }
  finally { save.busy = false; document.body.classList.remove("saving"); }
}
/* Phone photos are very big, so make them smaller before upload. This also removes the location saved in the photo. */
async function smallImage(file) {
  try {
    const pic = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(pic.width, pic.height)), c = document.createElement("canvas");
    c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
    const draw = c.getContext("2d");
    draw.fillStyle = "#fff"; draw.fillRect(0, 0, c.width, c.height); draw.drawImage(pic, 0, 0, c.width, c.height);
    return await new Promise(done => c.toBlob(b => done(b || file), "image/jpeg", .85));
  } catch (e) { return file; }
}

/* Sample people have dummy numbers, so WhatsApp opens with the message
   but without a number. Newly added people open their own chat. */
function whatsapp(person, message, label = "WhatsApp") {
  const number = person.whatsapp || person.phone, to = person.sample || !number ? "" : "91" + number;
  return `<a class="btn btn-wa" target="_blank" rel="noopener" href="https://wa.me/${to}?text=${encodeURIComponent(message)}"
    aria-label="WhatsApp ${esc(person.name)}">${icon("whatsapp")}<span>${label}</span></a>`;
}
const waWorker = w => whatsapp(w, `Hello ${w.name}, this is Pryan Home Care.`);
const waClient = c => whatsapp(c, `Hello ${c.name}, this is Pryan Home Care. About your ${c.service} enquiry (${c.id}).`);

/* ---------- Drawn pictures ---------- */
function portrait(l) {
  const woman = l.style === "bun" || l.style === "long";
  const back = l.style === "long" ? `<path d="M34 54c0-24 12-34 26-34s26 10 26 34v34H34z" fill="${l.hair}"/>`
    : l.style === "bun" ? `<circle cx="60" cy="19" r="10" fill="${l.hair}"/><path d="M36 56c-2-24 8-35 24-35s26 11 24 35z" fill="${l.hair}"/>` : "";
  const front = woman
    ? `<path d="M39 53c0-18 8-27 21-28 13 1 21 10 21 28-6-5-14-12-21-23-7 11-15 18-21 23z" fill="${l.hair}"/><circle cx="60" cy="45" r="2" fill="#a51f2d"/>`
    : l.style === "side"
      ? `<path d="M38 52c-3-22 8-32 24-31 15 0 22 11 20 31l-4-11c-12 1-24-2-31-7-4 4-6 9-6 18z" fill="${l.hair}"/>`
      : `<path d="M38 51c-2-20 7-30 22-30s24 10 22 30l-4-11c-9-5-27-5-36 0z" fill="${l.hair}"/>`;
  const dress = woman
    ? `<path d="M12 120c2-23 16-32 34-35l14 7 14-7c18 3 32 12 34 35z" fill="${l.cloth}"/><path d="M80 86 38 120h24l31-27z" fill="#fff" opacity=".28"/><path d="M47 85q13 17 26 0" fill="none" stroke="${l.chain || "#e0b23c"}" stroke-width="2"/>`
    : `<path d="M12 120c2-23 16-32 34-35l14 9 14-9c18 3 32 12 34 35z" fill="${l.cloth}"/><path d="m46 84 14 11-9 9-10-17zM74 84 60 95l9 9 10-17z" fill="#fff" opacity=".55"/>`;
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><rect width="120" height="120" fill="${l.bg}"/>${back}
    <path d="M50 70h20v16q-10 11-20 0z" fill="${l.skin}"/><path d="M50 76q10 8 20 0v5q-10 6-20 0z" opacity=".16"/>${dress}
    <circle cx="38.5" cy="55" r="4.5" fill="${l.skin}"/><circle cx="81.5" cy="55" r="4.5" fill="${l.skin}"/>
    <path d="M39 48c0-14 9-22 21-22s21 8 21 22c0 17-9 30-21 30S39 65 39 48z" fill="${l.skin}"/>${front}
    <path d="M47 49q4-3 8 0M65 49q4-3 8 0" fill="none" stroke="#2a1c18" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="51" cy="54" r="2" fill="#22181a"/><circle cx="69" cy="54" r="2" fill="#22181a"/>
    ${l.moustache ? `<path d="M50 65q5-5 10-2 5-3 10 2-5 1-10 0-5 1-10 0z" fill="${l.hair}"/>` : ""}
    <path d="M53 68q7 6 14 0" fill="none" stroke="#6b2f24" stroke-width="2" stroke-linecap="round"/></svg>`;
}
function photo(w, cls = "") {
  const pic = w.photo ? `<img src="${w.photo}" alt="Photo of ${esc(w.name)}">`
    : w.look ? portrait({ ...w.look, bg: "#e9ebed", cloth: w.look.appCloth || w.look.cloth, chain: "#f4f4f4" }) : `<b aria-hidden="true">${esc(w.name.charAt(0).toUpperCase())}</b>`;
  return `<span class="photo ${cls}">${pic}</span>`;
}
/* Plain sample card. It is not a copy of a real Aadhaar card. */
function aadhaarSample(w, side) {
  const lines = side === "front"
    ? `<rect x="22" y="58" width="76" height="92" rx="8" fill="#e6e7e9"/><circle cx="60" cy="92" r="17" fill="#aeb2b7"/><path d="M30 150c2-26 14-34 30-34s28 8 30 34z" fill="#aeb2b7"/>
       <text x="114" y="80" font-size="17" font-weight="600">${esc(w.name)}</text><text x="114" y="104" font-size="14">Age: ${esc(w.age)}</text><text x="114" y="126" font-size="14">${esc(w.gender)}</text>`
    : `<text x="22" y="80" font-size="14" font-weight="600">Address</text><text x="22" y="104" font-size="14">${esc(w.address)}</text><text x="22" y="126" font-size="14">${esc(w.place)}</text>`;
  return `<svg viewBox="0 0 340 214" role="img" aria-label="Sample Aadhaar ${side} image of ${esc(w.name)}" fill="#1f1f1f">
    <rect width="340" height="214" fill="#fafafa"/><rect width="340" height="38" fill="#e2e4e7"/><text x="22" y="25" font-size="15" font-weight="600" fill="#1f1f1f">ID proof, ${side} side</text>${lines}
    <text x="170" y="190" font-size="21" font-weight="600" text-anchor="middle" letter-spacing="2">XXXX XXXX ${w.aadhaar}</text>
    <text x="250" y="150" font-size="34" font-weight="600" opacity=".1" text-anchor="middle" transform="rotate(-18 250 150)">SAMPLE</text></svg>`;
}
const logo = `<img class="logo" src="images/logo.webp" width="640" height="549" alt="">`;

/* ---------- Page frame: top bar, and bottom menu on phones ---------- */
const MENU = [
  ["dashboard", "Dashboard", "Home", "layout-dashboard"],
  ["workers", "Workers", "Workers", "users"],
  ["clients", "Clients", "Clients", "contact"],
  ["supplied", "Supplied", "Supplied", "clipboard-list"],
  ["supply", "Supply Manpower", "Supply", "handshake"]
];
const initials = name => { const p = name.trim().split(/\s+/); return esc(((p[0] || "")[0] || "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase(); };
/* Small list that opens under a button */
const drop = (cls, label, button, content) => `<details class="drop ${cls}"><summary aria-label="${label}">${button}</summary><div class="drop-box">${content}</div></details>`;
const pendingClients = () => clients.filter(c => c.status === "Pending").sort((a, b) => b.enquiryDate.localeCompare(a.enquiryDate));

function bellMenu() {
  const need = needNew(), waiting = pendingClients().filter(c => !need.some(s => s.clientId === c.id));
  const line = (to, title, text, cls = "") => `<a class="note ${cls}" href="#/${to}"><b>${esc(title)}</b><small>${esc(text)}</small></a>`;
  const list = [
    ...need.map(s => line(`supply?client=${s.clientId}&amp;replace=${s.id}`, getClient(s.clientId).name, `${getWorker(s.workerId).name} left. New worker needed.`, "urgent")),
    ...waiting.slice(0, 5).map(c => line(`clients/${c.id}`, c.name, `${c.byLink ? "Sent the form. " : ""}Waiting for ${c.service}`))];
  return drop("bell-menu", list.length ? `Alerts, ${need.length + waiting.length} open` : "Alerts, none", `${icon("bell")}${list.length ? "<i></i>" : ""}`,
    `<h2>Alerts</h2>${list.join("") || `<p class="none">No alerts now</p>`}`);
}
function frame(active, content) {
  const link = ([key, long, short, ic], small) =>
    `<a href="#/${key}" ${key === active ? 'aria-current="page"' : ""}>${icon(ic)}<span>${small ? short : long}</span>${key === "supplied" && needNew().length ? `<em class="badge" aria-label="${needNew().length} new worker needed">${needNew().length}</em>` : ""}</a>`;
  app.className = "shell";
  app.innerHTML = `
    <header class="topbar"><div class="bar">
      <a class="brand" href="#/dashboard">${logo}<span><b><i>P</i>ryan</b><small>Home Care</small></span></a>
      <nav class="topnav" aria-label="Main menu">${MENU.map(m => link(m)).join("")}</nav>
      <div class="finder"><label class="search">${icon("search")}<input id="finder" type="search" autocomplete="off" placeholder="Search..." aria-label="Search workers and clients"></label><div class="drop-box" id="found" aria-live="polite" hidden></div></div>
      <a class="btn btn-gold top-add" href="#/workers/add">${icon("plus")}Add Worker</a>
      ${bellMenu()}
      ${drop("me", "Owner menu", `<span class="avatar">${initials(owner)}</span><span class="me-name"><b>${esc(owner)}</b><small>Admin / Owner</small></span>${icon("chevron-down")}`,
        `<p class="me-small"><b>${esc(owner)}</b><small>Admin / Owner</small></p><button type="button" data-password>${icon("key-round")}Change password</button><button type="button" data-logout>${icon("log-out")}Log out</button>`)}
    </div></header>
    <main id="main">${content}</main>
    <nav class="tabs" aria-label="Main menu">${MENU.map(m => link(m, true)).join("")}</nav>`;
  $("[data-logout]").onclick = () => setLogin(false);
  $("[data-password]").onclick = () => { closeDrops(); openPassword(); };
  wireFinder();
}
function closeDrops(except) {
  $$("details.drop[open]").forEach(d => { if (d !== except) d.open = false; });
  if ($("#found") && !except) $("#found").hidden = true;
}
document.addEventListener("click", e => { if (!e.target.closest(".finder")) closeDrops(e.target.closest("details.drop")); });
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  const d = $("details.drop[open]");
  closeDrops();
  if (d) $("summary", d).focus();
});
/* Search workers and clients from every page */
function wireFinder() {
  const input = $("#finder"), box = $("#found");
  input.oninput = input.onfocus = () => {
    const t = input.value.trim();
    box.hidden = !t;
    if (!t) return;
    const hit = (list, page, what) => list.filter(x => matches(t, [x.id, x.name], x.phone)).slice(0, 5).map(x =>
      `<a class="note" href="#/${page}/${x.id}"><b>${esc(x.name)}</b><small>${x.id}, ${esc(x[what])}</small></a>`);
    const w = hit(workers, "workers", "workType"), c = hit(clients, "clients", "service");
    box.innerHTML = (w.length ? `<h2>Workers</h2>${w.join("")}` : "") + (c.length ? `<h2>Clients</h2>${c.join("")}` : "") || `<p class="none">No worker or client found</p>`;
  };
  input.onkeydown = e => { const first = $("a", box); if (e.key === "Enter" && !box.hidden && first) location.hash = first.getAttribute("href"); };
}
async function setLogin(on, values) {
  if (LIVE && !await save(on ? "login" : "logout", values || { bye: 1 })) return;
  toastBox.classList.remove("show");
  loggedIn = on;
  if (LIVE && !on) [workers, clients, supplies, links].forEach(list => list.length = 0);
  Object.keys(saved).forEach(k => saved[k] = {});
  if (!LIVE) try { on ? sessionStorage.setItem("pryan-login", "yes") : sessionStorage.removeItem("pryan-login"); } catch (e) {}
  go(on ? "dashboard" : "login");
}
const heading = (title, right = "") => `<div class="page-head"><h1 tabindex="-1">${title}</h1>${right}</div>`;
const backLink = (to, text) => `<a class="back" href="#/${to}">${icon("arrow-left")}${text}</a>`;
const empty = (title, text, action = "") => `<div class="empty"><b>${title}</b><p>${text}</p>${action}</div>`;
const facts = rows => `<dl class="facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;

/* ---------- 1. Owner login ---------- */
function loginPage() {
  app.className = "login";
  app.innerHTML = `
    <main class="login-form"><form novalidate>
      <div class="site-brand">${logo}<span><b>Pryan Home Care</b><small>Surandai</small></span></div>
      <h1 tabindex="-1">Owner Login</h1>
      <div class="field"><label for="user">Username</label><input id="user" ${LIVE ? 'autocomplete="username"' : 'autocomplete="off" value="owner"'}></div>
      <div class="field"><label for="pass">Password</label><div class="pass"><input id="pass" type="password" ${LIVE ? 'autocomplete="current-password"' : 'autocomplete="off" value="demo1234"'}>
        <button type="button" aria-label="Show password">${icon("eye")}</button></div></div>
      <button class="btn btn-main btn-big">Login</button>
      ${LIVE ? "" : `<p class="hint">This is a demo. Click Login to continue.</p>`}
    </form></main>`;
  const eye = $(".pass button"), pass = $("#pass");
  eye.onclick = () => {
    const show = pass.type === "password";
    pass.type = show ? "text" : "password";
    eye.innerHTML = icon(show ? "eye-off" : "eye");
    eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
  };
  $("form").onsubmit = e => { e.preventDefault(); setLogin(true, { username: $("#user").value, password: pass.value }); };
}

/* ---------- 2. Dashboard ---------- */
/* Services shown in the bottom row, with their icons */
const SERVICE_CARDS = [["Home Nurse", "stethoscope"], ["Elder Care", "hand-heart"], ["House Maid", "house"], ["Cook", "chef-hat"], ["Driver", "car"]];

/* Line drawing on the right side of the banner */
const bannerArt = `<svg class="art" viewBox="0 0 340 150" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6 148V84l48-38 34 27M20 148V92h26v56M58 148v-40h22"/><circle cx="112" cy="46" r="15"/><path d="M84 148V96q0-26 28-26 12 0 19 6"/><circle cx="160" cy="34" r="17"/><path d="M128 148V92q0-32 32-32t32 32v56"/><circle cx="210" cy="42" r="16"/><path d="M193 74q7-6 17-6 30 0 30 28v52"/>
  <path d="M284 148V52M284 118q-34-4-36-34 32 2 36 34zM284 98q-26-10-22-42 24 12 22 42zM284 118q34-4 36-34-32 2-36 34zM284 98q26-10 22-42-24 12-22 42zM284 66q-14-20 0-42 14 22 0 42zM0 148h334"/></svg>`;

function dashboardPage() {
  const free = workers.filter(w => w.status === "Available"), busy = workers.filter(w => w.status === "Working");
  const pending = pendingClients(), n = pending.length;
  const waiting = n ? `${n} client${n > 1 ? "s are" : " is"} waiting for manpower today` : "No client is waiting for manpower today";
  const thisWeek = d => dateIs(d, { when: "week" }), thisMonth = d => dateIs(d, { when: "month" });
  const weekPending = pending.filter(c => thisWeek(c.enquiryDate)).length, newFree = free.filter(w => thisWeek(w.added)).length, monthClients = clients.filter(c => thisMonth(c.enquiryDate)).length;

  const up = (count, text) => count ? `<em>${icon("arrow-up")}${count} ${text}</em>` : "";
  const stat = (to, cls, ic, label, value, extra) => `<a class="stat-card ${cls}" href="#/${to}"><span class="stat-icon">${icon(ic)}</span><span class="stat-text"><b>${value}</b><small>${label}</small></span>${extra}</a>`;
  const action = (to, cls, ic, title, text) => `<li><a class="quick ${cls}" href="#/${to}"><span>${icon(ic)}</span><div><b>${title}</b><small>${text}</small></div>${icon("chevron-right")}</a></li>`;
  const table = supplies.length ? `<table class="recent"><thead><tr><th>Supply ID</th><th>Worker</th><th>Client</th><th>Date</th><th>Status</th><th><span class="sr">More</span></th></tr></thead><tbody>${[...supplies].reverse().slice(0, 5).map(s => {
    const w = getWorker(s.workerId), c = getClient(s.clientId);
    return `<tr><td class="r-id">${s.id}</td><td class="r-worker"><a href="#/workers/${w.id}"><span class="avatar tint-${+w.id.slice(6) % 4}">${initials(w.name)}</span>${esc(w.name)}</a></td><td class="r-client"><a href="#/clients/${c.id}">${esc(c.name)}</a></td><td class="r-date">${dateText(s.date)}</td><td class="r-status">${status(s.status)}</td>
      <td class="r-more">${drop("", `More for ${s.id}`, icon("ellipsis"), `<a href="#/workers/${w.id}">View worker</a><a href="#/clients/${c.id}">View client</a>${s.status === "Working" ? `<button type="button" data-end="${s.id}">Update status</button>` : ""}`)}</td></tr>`;
  }).join("")}</tbody></table>` : empty("No supply yet", "Supplied workers will show here.");

  frame("dashboard", `
    <section class="welcome"><div class="welcome-text"><p class="over">Pryan Home Care <i></i> Owner Dashboard</p>
        <h1 tabindex="-1" data-title="Dashboard">Welcome, ${esc(owner)}</h1><a class="waiting" href="#/clients?status=Pending">${waiting}<span>${icon("arrow-right")}</span></a></div>
      ${bannerArt}
      <div class="welcome-side"><a class="btn btn-gold" href="#/supply">${icon("arrow-right")}Supply Manpower</a>
        <ul>${[["hand-heart", "Trusted Care"], ["user-check", "Verified Workers"], ["clock", "On-time Supply"]].map(([ic, t]) => `<li>${icon(ic)}${t}</li>`).join("")}</ul></div></section>
    ${alerts()}
    <div class="stats">
      ${stat("clients?status=Pending", "is-gold", "clock", "Pending Enquiries", n, up(weekPending, "this week"))}
      ${stat("workers?status=Available", "is-green", "users", "Available Workers", free.length, up(newFree, "new"))}
      ${stat("workers?status=Working", "is-blue", "briefcase", "Working Now", busy.length, busy.length ? `<em class="dot">Active today</em>` : "")}
      ${stat("clients", "is-purple", "contact", "Total Clients", clients.length, up(monthClients, "this month"))}
    </div>
    <div class="split">
      <section class="panel"><header><h2>Recent Supplied List</h2><a class="see-all" href="#/supplied">View all${icon("arrow-right")}</a></header>${table}</section>
      <section class="panel"><header><h2>Quick Actions</h2></header><ul class="quicks">
        ${action("workers/add", "is-gold", "user-plus", "Add New Worker", "Register a worker")}${action("supply", "is-blue", "handshake", "Supply Manpower", "Assign to a client")}
        ${action("clients/add", "is-green", "users", "Add New Client", "Onboard a client")}${action("supplied", "is-purple", "clipboard-list", "View Supplied List", "Track all supplies")}</ul></section>
      <section class="panel"><header><h2>Pending Clients</h2><span class="count">${n}</span></header>
        ${n ? `<ul class="people">${pending.slice(0, 4).map(c => `<li><div><a href="#/clients/${c.id}">${esc(c.name)}</a><small>${[c.service, c.place].filter(Boolean).map(esc).join(", ")}</small></div>
          <a class="btn btn-main" href="#/supply?client=${c.id}" aria-label="Supply worker to ${esc(c.name)}">Supply</a></li>`).join("")}</ul><a class="see-all" href="#/clients?status=Pending">View all pending clients${icon("arrow-right")}</a>` : `<p class="none">No pending client</p>`}</section>
    </div>
    <section class="services"><h2>Service wise workers</h2><ul>${SERVICE_CARDS.map(([name, ic]) =>
      `<li>${icon(ic)}<span>${name}</span><b>${workers.filter(w => w.workType === name).length}</b></li>`).join("")}</ul></section>`);
}

/* ---------- Filters (Workers, Clients, Supplied List) ---------- */
const options = (list, chosen, first) => (first ? `<option value="">${first}</option>` : "") +
  list.map(v => `<option ${v === chosen ? "selected" : ""}>${v}</option>`).join("");
const suggest = (id, list) => `<datalist id="${id}">${list.map(v => `<option value="${v}">`).join("")}</datalist>`;

const WORKER_STATUS = ["Available", "Working", "Left from Client"];
const PLACES = ["Surandai", "Tenkasi", "Alangulam", "Kadayanallur", "Pavoorchatram"];
const QUALIFICATIONS = ["Below 10th", "10th", "12th", "Diploma", "Degree", "Nursing Course"];
const SALARIES = [["0-9999", "Below 10000"], ["10000-15000", "10000-15000"], ["15000-20000", "15000-20000"], ["20000-", "20000+"]];
const AGES = [["18-25", "18-25"], ["26-35", "26-35"], ["36-45", "36-45"], ["46-55", "46-55"], ["56-75", "55+"]];
const AGE_MIN = 18, AGE_MAX = 75;

const same = v => [v, v];
const yesNo = name => [["yes", `${name}: Yes`], ["no", `${name}: No`]];
const isYesNo = (want, has) => !want || (want === "yes") === !!has;
/* "10000-15000" includes both ends. An empty value never matches. */
function inRange(value, range) {
  if (!range) return true;
  const [lo, hi] = range.split("-");
  return value !== "" && value != null && +value >= +lo && (!hi || +value <= +hi);
}
const placeIs = (place, want) => {
  if (!want) return true;
  const known = PLACES.find(p => p.toLowerCase() === (place || "").trim().toLowerCase());
  return want === "Other" ? !known : known === want;
};
/* Qualification and experience are typed freely, so read the group from the words */
function qualificationGroup(text) {
  const t = (text || "").toLowerCase();
  if (/nurs|\banm\b|\bgnm\b/.test(t)) return "Nursing Course";
  if (/degree|graduate|\b[bm]\.? ?(a|sc|com|e|tech|ba|ca|ed)\b/.test(t)) return "Degree";
  if (/diploma|\biti\b|polytechnic/.test(t)) return "Diploma";
  if (/below 10/.test(t)) return "Below 10th";
  if (/12|\+2|\bhsc\b/.test(t)) return "12th";
  if (/10|sslc/.test(t)) return "10th";
  return /\b\d\b|\d(st|nd|rd|th)/.test(t) ? "Below 10th" : "";
}
function years(text) {
  const t = (text || "").toLowerCase(), n = parseFloat((t.match(/\d+(\.\d+)?/) || [])[0]);
  if (/fresh|no exp/.test(t)) return 0;
  if (isNaN(n)) return null;
  return /month/.test(t) ? n / 12 : n;
}
function experienceGroup(text) {
  const y = years(text);
  return y === null ? "" : y < 1 ? "Fresher" : y < 3 ? "1-2 years" : y <= 5 ? "3-5 years" : "5+ years";
}
/* Week starts on Monday */
function dateIs(date, f) {
  if (!f.when) return true;
  if (!date) return false;
  if (f.when === "today") return date === day(0);
  if (f.when === "week") { const back = (new Date().getDay() + 6) % 7; return date >= day(-back) && date <= day(6 - back); }
  if (f.when === "month") return date.slice(0, 7) === day(0).slice(0, 7);
  if (f.when === "date") return !f.from || date === f.from;
  return (!f.from || date >= f.from) && (!f.to || date <= f.to);
}
function matches(text, words, phone = "") {
  const t = (text || "").trim().toLowerCase(), digits = t.replace(/\s/g, "");
  return !t || words.some(v => v.toLowerCase().includes(t)) || (/^\d+$/.test(digits) && phone.includes(digits));
}
/* Smaller first. Empty values always go last. */
const bySmall = get => (a, b) => (get(a) || Infinity) - (get(b) || Infinity);
const byBig = get => (a, b) => (get(b) ?? -1) - (get(a) ?? -1);

/* Chosen filters stay while the owner opens a record and comes back */
const saved = { workers: {}, clients: {}, supplied: {} };

/* One filter bar for all three lists. Results change at once, without page refresh. */
function filterPage(p) {
  if (p.query.get("status")) saved[p.key] = { status: p.query.get("status") };
  const f = saved[p.key];
  const filterBox = ([name, label, list]) => `<select id="f-${name}" data-f="${name}" aria-label="${label}"><option value="">${label}</option>${list.map(([v, t]) =>
    `<option value="${v}">${t}</option>`).join("")}</select>`;
  const dateBox = (name, label) => `<label class="f-date" data-date="${name}" hidden><span>${label}</span><input type="date" data-f="${name}"></label>`;
  frame(p.key, `${p.top}
    <div class="filters">
      <div class="f-top">
        <label class="search">${icon("search")}<input id="find" data-f="text" type="search" placeholder="${p.placeholder}" aria-label="${p.placeholder}"></label>
        ${p.sorts ? `<select id="f-sort" data-f="sort" aria-label="Sort by">${Object.keys(p.sorts).map(t => `<option value="${t}">${t}</option>`).join("")}</select>` : ""}
        <button class="btn btn-line f-open" type="button" aria-expanded="false" aria-controls="f-more">${icon("filter")}<span></span></button>
      </div>
      <div class="f-more" id="f-more">${p.selects.map(filterBox).join("")}${p.extra || ""}${dateBox("from", "")}${dateBox("to", "To")}</div>
      <div class="f-end"><p id="count" aria-live="polite"></p><button class="btn btn-line" id="clear" type="button">Clear All Filters</button></div>
    </div><div id="list"></div>`);
  const bar = $(".filters"), open = $(".f-open");

  const show = () => {
    $$("[data-f]", bar).forEach(el => {
      const v = f[el.dataset.f] ?? (el.id === "f-sort" ? Object.keys(p.sorts)[0] : "");
      if (el.value !== v) el.value = v;
      el.classList.toggle("on", !!f[el.dataset.f] && el.matches("select:not(#f-sort)"));
    });
    const custom = f.when === "date" || f.when === "range";
    $("[data-date=from]").hidden = !custom;
    $("[data-date=from] span").textContent = f.when === "range" ? "From" : "Date";
    $("[data-date=to]").hidden = f.when !== "range";
    if (p.showExtra) p.showExtra(f);
    const active = p.selects.filter(([name]) => f[name] && name !== "ages").length + (f.min || f.max ? 1 : 0);
    $("span", open).textContent = active ? `Filter (${active})` : "Filter";
    $("#clear").disabled = !active && !f.text;

    const found = p.data.filter(x => p.test(x, f));
    if (p.sorts) found.sort(p.sorts[f.sort] || Object.values(p.sorts)[0]);
    $("#count").textContent = `${found.length} ${p.noun}${found.length === 1 ? "" : "s"} found`;
    $("#list").innerHTML = found.length ? `<ul class="rows card">${found.map(p.row).join("")}</ul>`
      : `<div class="card">${empty(`No ${p.noun}s found for this filter`, "Change a filter or press Clear All Filters.")}</div>`;
  };
  bar.oninput = e => {
    const name = e.target.dataset.f;
    if (!name) return;
    f[name] = e.target.value;
    if (name === "when") { delete f.from; delete f.to; }
    show();
  };
  $("#clear").onclick = () => {
    Object.keys(f).forEach(k => { if (k !== "sort") delete f[k]; });
    show();
    $("#find").focus();
  };
  open.onclick = () => open.setAttribute("aria-expanded", $("#f-more").classList.toggle("open"));
  if (p.wireExtra) p.wireExtra(f, show);
  show();
}

/* ---------- 3. Workers list ---------- */
const newFirst = list => (a, b) => list.indexOf(b) - list.indexOf(a);

function workersPage(query) {
  filterPage({
    key: "workers", noun: "worker", data: workers, query, placeholder: "Search worker ID, name or phone",
    top: heading("Workers", `<a class="btn btn-main" href="#/workers/add">${icon("plus")}Add Worker</a>`),
    selects: [
      ["type", "Work type", WORK_TYPES.map(same)], ["gender", "Gender", ["Male", "Female"].map(same)],
      ["time", "Work time", WORK_TIMES.map(same)], ["status", "Status", WORKER_STATUS.map(same)],
      ["qual", "Qualification", QUALIFICATIONS.map(same)], ["exp", "Experience", ["Fresher", "1-2 years", "3-5 years", "5+ years"].map(same)],
      ["place", "Place", [...PLACES, "Other"].map(same)], ["salary", "Expected salary", SALARIES],
      ["aadhaar", "Aadhaar upload", yesNo("Aadhaar")], ["voice", "Voice upload", yesNo("Voice note")], ["photo", "Photo upload", yesNo("Photo")],
      ["ages", "Age group", AGES]],
    extra: `<div class="f-age" role="group" aria-label="Age range"><span>Age</span><input type="number" id="age-min" inputmode="numeric" min="${AGE_MIN}" max="${AGE_MAX}" aria-label="Minimum age">
      <div class="slider"><i></i><input type="range" id="age-lo" min="${AGE_MIN}" max="${AGE_MAX}" aria-label="Minimum age slider"><input type="range" id="age-hi" min="${AGE_MIN}" max="${AGE_MAX}" aria-label="Maximum age slider"></div>
      <input type="number" id="age-max" inputmode="numeric" min="${AGE_MIN}" max="${AGE_MAX}" aria-label="Maximum age"></div>`,
    showExtra: showAge, wireExtra: wireAge,
    test: (w, f) => matches(f.text, [w.id, w.name], w.phone) && (!f.type || w.workType === f.type) && (!f.gender || w.gender === f.gender)
      && (!f.time || w.workTime === f.time) && (!f.status || w.status === f.status) && (!f.qual || qualificationGroup(w.qualification) === f.qual)
      && (!f.exp || experienceGroup(w.experience) === f.exp) && placeIs(w.place, f.place) && inRange(w.salary, f.salary)
      && isYesNo(f.aadhaar, w.aadhaar || (w.aadhaarFront && w.aadhaarBack)) && isYesNo(f.voice, w.voice || w.voiceFile) && isYesNo(f.photo, w.look || w.photo)
      && (!(f.min || f.max) || inRange(w.age, `${f.min || 0}-${f.max || ""}`)),
    sorts: {
      "New worker first": newFirst(workers), "Age low to high": bySmall(w => +w.age), "Age high to low": byBig(w => +w.age),
      "Salary low to high": bySmall(w => +w.salary), "Experience high first": byBig(w => years(w.experience))
    },
    row: w => `<li class="row worker">
      ${photo(w)}
      <div class="who"><a class="cover" href="#/workers/${w.id}">${esc(w.name)}</a><small>${w.id}</small></div>
      <div class="tel">${phoneText(w.phone)}</div>
      <div class="need"><b>${esc(w.workType)}</b><small>${esc(w.workTime)}</small></div>
      <div class="stat">${status(w.status)}</div>
      <div class="act">${waWorker(w)}</div></li>`
  });
}
/* Age group, slider and the two boxes always show the same age range */
function showAge(f) {
  const lo = f.min || AGE_MIN, hi = f.max || AGE_MAX, typing = document.activeElement;
  [["#age-min", lo], ["#age-lo", lo], ["#age-max", hi], ["#age-hi", hi]].forEach(([id, v]) => { const el = $(id); if (el !== typing || el.type === "range") el.value = v; });
  const at = v => (v - AGE_MIN) / (AGE_MAX - AGE_MIN) * 100;
  $(".slider i").style.cssText = `left:${at(lo)}%;right:${100 - at(hi)}%`;
  $(".f-age").classList.toggle("on", !!(f.min || f.max));
  $("#age-lo").style.zIndex = lo > (AGE_MIN + AGE_MAX) / 2 ? 2 : 1;
}
function wireAge(f, show) {
  const set = (lo, hi) => {
    lo === AGE_MIN ? delete f.min : f.min = lo;
    hi === AGE_MAX ? delete f.max : f.max = hi;
    f.ages = (AGES.find(([v]) => v === `${lo}-${hi}`) || [""])[0];
    show();
  };
  const lo = () => f.min || AGE_MIN, hi = () => f.max || AGE_MAX, ok = v => v >= AGE_MIN && v <= AGE_MAX;
  $("#f-ages").addEventListener("input", e => {
    e.stopPropagation();
    const [a, b] = (e.target.value || `${AGE_MIN}-${AGE_MAX}`).split("-");
    set(+a, +b);
  });
  $("#age-lo").oninput = e => set(Math.min(+e.target.value, hi()), hi());
  $("#age-hi").oninput = e => set(lo(), Math.max(+e.target.value, lo()));
  $("#age-min").oninput = e => { const v = Math.round(+e.target.value); if (ok(v)) set(v, Math.max(v, hi())); };
  $("#age-max").oninput = e => { const v = Math.round(+e.target.value); if (ok(v)) set(Math.min(v, lo()), v); };
  $("#age-min").onblur = $("#age-max").onblur = () => setTimeout(() => $(".f-age") && showAge(f));
}

/* ---------- Form parts ---------- */
const field = (name, label, attrs = "", extra = "") => `<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" ${attrs}>${extra}<p class="error" id="${name}-error" hidden></p></div>`;
const val = v => `value="${esc(v)}"`;
const area = (name, label, attrs = "", text = "") => `<div class="field wide"><label for="${name}">${label}</label><textarea id="${name}" name="${name}" rows="3" ${attrs}>${esc(text)}</textarea></div>`;
const choose = (name, label, list, chosen) => `<div class="field"><label for="${name}">${label}</label><select id="${name}" name="${name}">${options(list, chosen)}</select></div>`;
const pills = (name, label, list, chosen) => `<fieldset class="field"><legend>${label}</legend><div class="pills">${list.map(v =>
  `<label><input type="radio" name="${name}" value="${v}" ${v === chosen ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></fieldset>`;
const upload = (name, title, text, accept, cls = "") => `<label class="upload ${cls}"><input type="file" name="${name}" accept="${accept}" aria-label="${title}">
  <span class="upload-box">${icon("upload")}</span><b>${title}</b><small>${text}</small></label>`;
const phoneAttrs = 'type="tel" inputmode="numeric" maxlength="16" autocomplete="off"';
const cleanPhone = v => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");

/* Show chosen image or voice note inside its upload box */
function wireUploads(form, files) {
  $$(".upload input", form).forEach(input => input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    const box = $(".upload-box", input.parentNode), isVoice = input.name === "voiceFile";
    /* Windows does not know the type of WhatsApp voice notes (.opus) */
    if (!file.type.startsWith(isVoice ? "audio/" : "image/") && !(isVoice && /\.(opus|ogg|m4a|amr|aac|3gp)$/i.test(file.name))) {
      input.value = "";
      return toast(isVoice ? "Please choose a sound file" : "Please choose an image file");
    }
    if (files[input.name]) URL.revokeObjectURL(files[input.name]);
    files[input.name] = URL.createObjectURL(file);
    input.parentNode.classList.add("has-file");
    box.innerHTML = isVoice ? icon("check") : `<img src="${files[input.name]}" alt="Chosen image">`;
    $("small", input.parentNode).textContent = isVoice ? file.name : "Tap to change";
  });
}
/* Check needed fields and phone numbers. Returns true when all is fine. */
function check(form, needed) {
  const bad = [];
  $$(".error[id$='-error']", form).forEach(p => {
    const input = p.parentNode.querySelector("input"), v = input.value.trim(), key = input.name;
    let msg = "";
    if (needed[key] && !v) msg = needed[key];
    else if (v && input.type === "tel" && !/^[6-9]\d{9}$/.test(cleanPhone(v))) msg = "Enter a 10 digit mobile number";
    else if (v && input.type === "number" && !input.checkValidity()) msg = key === "age" ? "Age must be 18 to 75" : "Enter a correct amount";
    else if (v && input.type === "date" && !input.checkValidity()) msg = "Choose a date from the supply date to today";
    p.hidden = !msg; p.textContent = msg;
    input.setAttribute("aria-invalid", msg ? "true" : "false");
    msg ? input.setAttribute("aria-describedby", p.id) : input.removeAttribute("aria-describedby");
    if (msg) bad.push(input);
  });
  if (bad[0]) bad[0].focus();
  return !bad.length;
}
const values = form => Object.fromEntries([...new FormData(form)].filter(([, v]) => typeof v === "string").map(([k, v]) => [k, v.trim()]));

/* ---------- 4. Add worker, and edit worker ---------- */
function addWorkerPage(editId) {
  const old = editId && getWorker(editId);
  if (editId && !old) return missing("workers", "Worker");
  const id = editId || nextId("W", workers), files = {}, w = old || {}, back = old ? "workers/" + id : "workers";
  const busy = old && supplies.some(s => s.workerId === id && s.status === "Working");
  frame("workers", `${backLink(back, old ? "Worker details" : "Workers")}
    <form class="card one" novalidate>${heading(old ? "Edit Worker" : "Add Worker", `<span class="idtag">${id}</span>`)}
      <div class="fields">
        ${field("name", "Name", `autocomplete="off" maxlength="100" ${val(w.name)}`)}
        ${field("phone", "Phone", `${phoneAttrs} ${val(w.phone)}`)}
        ${field("whatsapp", "WhatsApp", `${phoneAttrs} ${val(w.whatsapp)}`, `<p class="hint">Leave empty if same as phone</p>`)}
        ${field("age", "Age", `type="number" inputmode="numeric" min="18" max="75" ${val(w.age)}`)}
        ${pills("gender", "Gender", ["Female", "Male"], w.gender || "Female")}
        ${area("address", "Address", 'maxlength="500"', w.address)}
        ${field("place", "Place", `autocomplete="off" maxlength="100" list="place-list" ${val(w.place)}`, suggest("place-list", PLACES))}
        ${field("qualification", "Qualification", `autocomplete="off" maxlength="150" list="qual-list" ${val(w.qualification)}`, suggest("qual-list", QUALIFICATIONS))}
        ${field("experience", "Experience", `placeholder="Example: 5 years" autocomplete="off" maxlength="100" ${val(w.experience)}`)}
        ${choose("workType", "Work type", WORK_TYPES, w.workType)}
        ${choose("workTime", "Work time", WORK_TIMES, w.workTime)}
        ${field("salary", "Expected salary (₹ per month)", `type="number" inputmode="numeric" min="0" max="9999999" ${val(w.salary)}`)}
        ${!old ? "" : busy ? `<div class="field"><span class="label">Status</span><p>${status("Working")} Change this from the Supplied List when the work ends.</p></div>`
          : pills("status", "Status", WORKER_STATUS.filter(s => s !== "Working" || w.status === s), w.status)}
        ${upload("photo", "Upload worker photo", w.photo ? "Uploaded. Tap to change." : "Camera or gallery", "image/*")}
        ${upload("aadhaarFront", "Upload Aadhaar front image", w.aadhaarFront ? "Uploaded. Tap to change." : "Photo of the front side", "image/*", "upload-wide")}
        ${upload("aadhaarBack", "Upload Aadhaar back image", w.aadhaarBack ? "Uploaded. Tap to change." : "Photo of the back side", "image/*", "upload-wide")}
        ${upload("voiceFile", "Upload voice note", w.voiceFile ? "Uploaded. Tap to change." : "Worker can speak about their work", "audio/*")}
      </div>
      <div class="form-end"><button class="btn btn-main">Submit</button><a class="btn btn-line" href="#/${back}">Cancel</a></div>
    </form>`);
  const form = $("form");
  wireUploads(form, files);
  form.onsubmit = async e => {
    e.preventDefault();
    if (!check(form, { name: "Enter the worker name", phone: "Enter the phone number" })) return;
    const v = values(form);
    v.phone = cleanPhone(v.phone); v.whatsapp = cleanPhone(v.whatsapp) || v.phone;
    const body = { ...v };
    if (old) body.id = id;
    if (LIVE) for (const input of $$(".upload input", form)) if (input.files[0]) body[input.name] = input.name === "voiceFile" ? input.files[0] : await smallImage(input.files[0]);
    const saved = await save("worker", body, () => { old ? Object.assign(old, v, files) : workers.push({ ...v, ...files, id, status: "Available", added: day(0), past: [] }); return id; });
    if (!saved) return;
    toast(old ? `${v.name} updated` : `${v.name} added`);
    go("workers/" + saved);
  };
}

/* Edit and delete. A record with supply history cannot be deleted. */
const hasHistory = id => supplies.some(s => s.workerId === id || s.clientId === id);
const editBtns = (page, x) => `<a class="btn btn-line" href="#/${page}/${x.id}/edit">${icon("pencil")}Edit</a>${hasHistory(x.id) ? "" : `<button class="btn btn-danger" type="button" data-remove="${x.id}">Delete</button>`}`;
function openRemove(id) {
  const isWorker = id.startsWith("PRY-W"), list = isWorker ? workers : clients, x = list.find(y => y.id === id);
  ender.innerHTML = `<form class="ender"><h2 id="ender-title">Delete ${esc(x.name)}?</h2><p>All details${isWorker ? ", photos and the voice note" : ""} will be erased. This cannot be undone.</p>
    <div class="ender-end"><button class="btn btn-line" type="button" data-close>Cancel</button><button class="btn btn-danger">Delete</button></div></form>`;
  $("form", ender).onsubmit = async e => {
    e.preventDefault();
    if (!await save(isWorker ? "removeWorker" : "removeClient", { id }, () => list.splice(list.indexOf(x), 1))) return;
    ender.close();
    toast(`${x.name} deleted`);
    go(isWorker ? "workers" : "clients");
  };
  ender.showModal();
}

/* ---------- 5. Worker details ---------- */
function workerPage(id) {
  const w = getWorker(id);
  if (!w) return missing("workers", "Worker");
  const history = [
    ...supplies.filter(s => s.workerId === id).map(s => ({ client: getClient(s.clientId), place: getClient(s.clientId).place, work: getClient(s.clientId).service, from: s.date, to: s.endDate, status: s.status })),
    ...w.past].sort((a, b) => b.from.localeCompare(a.from));
  const card = side => {
    const img = w[side === "front" ? "aadhaarFront" : "aadhaarBack"];
    const pic = img ? `<img src="${img}" alt="Aadhaar ${side} image of ${esc(w.name)}">` : w.aadhaar ? aadhaarSample(w, side) : "";
    return `<div class="aadhaar">${pic ? `<button type="button" data-view aria-label="View Aadhaar ${side} image">${pic}</button>` : `<div class="noimage">${icon("id-card")}Not uploaded</div>`}<span>${side === "front" ? "Front" : "Back"}</span></div>`;
  };
  frame("workers", `${backLink("workers", "Workers")}
    <div class="card person">${photo(w, "photo-big")}
      <div class="person-text"><h1 tabindex="-1">${esc(w.name)}</h1><p class="person-sub">${w.id}</p>
        <p class="person-work"><b>${esc(w.workType)}</b>${status(w.status)}</p></div>
      <div class="actions">${waWorker(w)}${w.status === "Available" ? `<a class="btn btn-main" href="#/supply?worker=${w.id}">${icon("handshake")}Supply</a>` : ""}${supplies.filter(s => s.workerId === id && s.status === "Working").map(leftBtn).join("")}${editBtns("workers", w)}</div></div>
    <div class="two">
      <div><section class="card pad"><h2>Worker details</h2>${facts([
        ["Phone", phoneText(w.phone)], ["WhatsApp", phoneText(w.whatsapp)], ["Age", or(w.age)], ["Gender", esc(w.gender)],
        ["Place", or(w.place)], ["Address", or(w.address)], ["Qualification", or(w.qualification)], ["Experience", or(w.experience)],
        ["Work time", esc(w.workTime)], ["Expected salary", w.salary ? rupees(w.salary) + " per month" : or("")]])}</section>
        <section class="card pad"><h2>Work history</h2>${history.length ? `<ol class="history">${history.map(h => `<li>
          <div><b>${h.client ? `<a href="#/clients/${h.client.id}">${esc(h.client.name)}</a>, ` : ""}${esc(h.place || "Place not given")}</b><p>${esc(h.work)}</p><small>${dateText(h.from)} to ${h.to ? dateText(h.to) : "now"}</small></div>${status(h.status)}</li>`).join("")}</ol>`
          : empty("No work history yet", "Work will show here after the first supply.")}</section></div>
      <div><section class="card pad"><h2>Voice note</h2>${w.voice || w.voiceFile ? voicePlayer() : `<p class="muted">No voice note uploaded.</p>`}</section>
        <section class="card pad"><h2>Aadhaar card</h2><div class="aadhaars">${card("front")}${card("back")}</div></section></div>
    </div>`);
  $$("[data-view]").forEach(b => b.onclick = () => { $("#viewer-body").innerHTML = b.innerHTML; viewer.showModal(); });
  if ($(".voice")) wireVoice(w);
}
const voicePlayer = () => `<div class="voice"><button type="button" aria-label="Play voice note">${icon("play")}</button>
  <div class="wave" aria-hidden="true">${Array.from({ length: 34 }, (_, i) => `<i style="height:${Math.round(22 + 74 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .43)))}%"></i>`).join("")}</div><time>0:00</time></div>`;
let stopVoice = () => {};
/* Uploaded voice notes really play. Sample ones only show the design, without sound. */
function wireVoice(w) {
  const btn = $(".voice button"), bars = $$(".wave i"), time = $(".voice time");
  const audio = w.voiceFile ? new Audio(w.voiceFile) : null;
  let playing = false, now = 0, timer;
  const total = () => audio ? (isFinite(audio.duration) ? audio.duration : 0) : w.voice;
  const show = () => {
    const t = audio ? audio.currentTime : now, all = total(), s = Math.floor(playing || t ? t : all);
    time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    bars.forEach((b, i) => b.classList.toggle("on", all > 0 && i / bars.length < t / all));
  };
  const set = on => {
    playing = on; clearInterval(timer);
    btn.innerHTML = icon(on ? "pause" : "play");
    btn.setAttribute("aria-label", on ? "Pause voice note" : "Play voice note");
    if (on) timer = setInterval(() => { if (!audio && (now += .1) >= w.voice) { now = 0; set(false); } show(); }, 100);
    show();
  };
  btn.onclick = () => {
    if (audio) playing ? audio.pause() : audio.play().catch(() => { set(false); toast("This voice note cannot be played"); });
    set(!playing);
  };
  if (audio) { audio.onloadedmetadata = show; audio.onended = () => { audio.currentTime = 0; set(false); }; }
  stopVoice = () => { clearInterval(timer); if (audio) audio.pause(); };
  show();
}

/* ---------- 6. Clients list ---------- */
function clientsPage(query) {
  filterPage({
    key: "clients", noun: "client", data: clients, query, placeholder: "Search client ID, name or phone",
    top: heading("Clients", `<div class="actions"><a class="btn btn-line" href="#/links">${icon("link")}Client Links</a><a class="btn btn-main" href="#/clients/add">${icon("plus")}Add Client</a></div>`),
    selects: [
      ["service", "Service needed", [...WORK_TYPES, "Other"].map(same)], ["gender", "Male / Female", [["Male", "Male worker"], ["Female", "Female worker"]]],
      ["time", "Work time", WORK_TIMES.map(same)], ["status", "Status", [same("Pending"), ["Supplied", "Worker Supplied"], same("Completed"), same("Cancelled")]],
      ["place", "Place", [...PLACES, "Other"].map(same)], ["salary", "Salary offered", SALARIES],
      ["when", "Start date", [["today", "Today"], ["week", "This week"], ["month", "This month"], ["date", "Custom date"]]]],
    test: (c, f) => matches(f.text, [c.id, c.name], c.phone) && (!f.service || (f.service === "Other" ? isOther(c.service) : c.service === f.service)) && (!f.gender || c.gender === f.gender)
      && (!f.time || c.workTime === f.time) && (!f.status || c.status === f.status) && placeIs(c.place, f.place) && inRange(c.salary, f.salary) && dateIs(c.startDate, f),
    sorts: {
      "New client first": newFirst(clients),
      "Old pending first": (a, b) => (a.status !== "Pending") - (b.status !== "Pending") || a.enquiryDate.localeCompare(b.enquiryDate)
    },
    row: c => `<li class="row client">
      <div class="who"><a class="cover" href="#/clients/${c.id}">${esc(c.name)}</a><small>${c.id}</small></div>
      <div class="tel">${phoneText(c.phone)}</div>
      <div class="need"><b>${esc(c.service)}</b><small>${esc(c.place)}</small></div>
      <div class="stat">${status(c.status)}</div><div class="act">${waClient(c)}</div></li>`
  });
}

/* ---------- 7. Add client, and edit client ---------- */
/* The same fields for the owner and for the client link */
const isOther = service => !!service && !WORK_TYPES.includes(service);
const serviceNeeded = form => form.elements.service.value === "Other" ? { serviceOther: "Enter the service needed" } : {};
function wireService(form) {
  form.elements.service.onchange = () => {
    const other = form.elements.service.value === "Other";
    $("#service-own", form).hidden = !other;
    if (other) form.elements.serviceOther.focus();
  };
}
const clientFields = (c, startDate, who = "Male / Female") => `
        ${field("name", "Name", `autocomplete="off" maxlength="100" ${val(c.name)}`)}
        ${field("phone", "Phone", `${phoneAttrs} ${val(c.phone)}`)}
        ${field("whatsapp", "WhatsApp", `${phoneAttrs} ${val(c.whatsapp)}`, `<p class="hint">Leave empty if same as phone</p>`)}
        ${area("address", "Address", 'maxlength="500"', c.address)}
        ${field("place", "Place", `autocomplete="off" maxlength="100" ${val(c.place)}`)}
        ${choose("service", "Service needed", [...WORK_TYPES, "Other"], isOther(c.service) ? "Other" : c.service)}
        <div id="service-own" ${isOther(c.service) ? "" : "hidden"}>${field("serviceOther", "Which service?", `autocomplete="off" maxlength="40" placeholder="Example: Gardener" ${val(isOther(c.service) ? c.service : "")}`)}</div>
        ${pills("gender", who, ["Female", "Male"], c.gender || "Female")}
        ${choose("workTime", "Work time", WORK_TIMES, c.workTime)}
        ${field("salary", "Salary (₹ per month)", `type="number" inputmode="numeric" min="0" max="9999999" ${val(c.salary)}`)}
        ${field("startDate", "Start date", `type="date" ${val(startDate)}`)}
        ${area("notes", "Notes", 'placeholder="Anything the worker should know" maxlength="1000"', c.notes)}`;
function addClientPage(editId) {
  const old = editId && getClient(editId);
  if (editId && !old) return missing("clients", "Client");
  const id = editId || nextId("C", clients), c = old || {}, back = old ? "clients/" + id : "clients";
  const busy = old && supplies.some(s => s.clientId === id && s.status === "Working");
  frame("clients", `${backLink(back, old ? "Client details" : "Clients")}
    <form class="card one" novalidate>${heading(old ? "Edit Client" : "Add Client", `<span class="idtag">${id}</span>`)}
      <div class="fields">
        ${clientFields(c, old ? c.startDate : day(1))}
        ${!old ? "" : busy ? `<div class="field"><span class="label">Status</span><p>${status("Supplied")} Change this from the Supplied List when the work ends.</p></div>` : pills("status", "Status", ["Pending", "Completed", "Cancelled"], c.status)}
      </div>
      <div class="form-end"><button class="btn btn-main">Submit</button><a class="btn btn-line" href="#/${back}">Cancel</a></div>
    </form>`);
  const form = $("form");
  wireService(form);
  form.onsubmit = async e => {
    e.preventDefault();
    if (!check(form, { name: "Enter the client name", phone: "Enter the phone number", ...serviceNeeded(form) })) return;
    const v = values(form);
    v.phone = cleanPhone(v.phone); v.whatsapp = cleanPhone(v.whatsapp) || v.phone;
    const saved = await save("client", old ? { ...v, id } : v, () => {
      if (!old) clients.push({ ...v, id, enquiryDate: day(0), status: "Pending" });
      else { Object.assign(old, v); if (v.status && v.status !== "Pending") needNew(id).forEach(s => s.replace = ""); }
      return id;
    });
    if (!saved) return;
    toast(old ? `${v.name} updated` : `${v.name} added`);
    go("clients/" + saved);
  };
}

/* ---------- 8. Client details ---------- */
function clientPage(id) {
  const c = getClient(id);
  if (!c) return missing("clients", "Client");
  const given = supplies.filter(s => s.clientId === id).reverse();
  const supplyBtn = `<a class="btn btn-main" href="#/supply?client=${id}">${icon("handshake")}Supply Worker</a>`;
  frame("clients", `${backLink("clients", "Clients")}
    <div class="card person"><div class="person-text"><h1 tabindex="-1">${esc(c.name)}</h1><p class="person-sub">${c.id}</p>
      <p class="person-work"><b>${esc(c.service)}</b>${status(c.status)}</p></div>
      <div class="actions">${waClient(c)}${given.some(s => s.status === "Working") || needNew(id).length ? "" : supplyBtn}${editBtns("clients", c)}</div></div>
    ${alerts(id)}
    <div class="two">
      <section class="card pad"><h2>Client details</h2>${facts([
        ["Phone", phoneText(c.phone)], ["WhatsApp", phoneText(c.whatsapp)], ["Place", or(c.place)], ["Address", or(c.address)],
        ["Service needed", esc(c.service)], ["Male / Female", esc(c.gender)], ["Work time", esc(c.workTime)],
        ["Salary", c.salary ? rupees(c.salary) + " per month" : or("")], ["Start date", c.startDate ? dateText(c.startDate) : or("")], ["Notes", or(c.notes)], ...(c.byLink ? [["Received", "Client filled the form on " + dateText(c.enquiryDate)]] : [])])}</section>
      <section class="card pad"><h2>Supplied manpower</h2>${given.length ? given.map(s => {
        const w = getWorker(s.workerId);
        return `<article class="given"><header>${photo(w)}<div class="who"><a href="#/workers/${w.id}">${esc(w.name)}</a><small>${w.id}</small></div>${status(s.status)}</header>
          ${facts([["Phone", phoneText(w.phone)], ["Qualification", or(w.qualification)], ["Salary", rupees(s.salary)], ["Supply date", dateText(s.date)], ...(s.status === "Working" ? [] : [["Last date", dateText(s.endDate)]]), ...(s.reason ? [["Reason", esc(s.reason)]] : [])])}${s.status === "Working" ? `<div class="given-end">${updateBtn(s)}</div>` : ""}</article>`;
      }).join("") : empty("No worker supplied yet", "Select a worker for this client.", supplyBtn)}</section>
    </div>`);
}

/* ---------- Client links: the owner makes one link for each client ---------- */
const linkUrl = l => location.href.split("#")[0] + "#/form/" + l.token;
const waCommon = () => whatsapp({ name: "common link", phone: "" }, `Hello, this is Pryan Home Care. If you need a worker, please open this link, fill your details and press Submit: ${linkUrl({ token: commonToken })}`);
const waLink = l => whatsapp(l, `Hello ${l.name}, this is Pryan Home Care. Please open this link, fill your details and press Submit: ${linkUrl(l)}`);
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const box = document.createElement("textarea");
    box.value = text; document.body.append(box); box.select();
    const done = document.execCommand("copy"); box.remove();
    if (!done) return prompt("Copy this link", text);
  }
  toast("Link copied");
}
function askDelete(title, text, button, action, body, done) {
  ender.innerHTML = `<div class="ender"><h2 id="ender-title">${title}</h2><p>${text}</p>
    <div class="ender-end"><button class="btn btn-line" type="button" data-close>Cancel</button><button class="btn btn-danger" type="button" data-yes>${button}</button></div></div>`;
  $("[data-yes]", ender).onclick = async () => { const ok = await save(action, body, () => ""); ender.close(); if (ok) { linksPage(); toast(done); } };
  ender.showModal();
}
function linksPage() {
  frame("clients", `${backLink("clients", "Clients")}${heading("Client Links")}
    <section class="card pad link-new"><h2>Common link</h2><p class="hint">One link for everybody. No name or phone needed. Many clients can use it, and all details come to your Clients list.</p>
      ${commonToken ? `<p class="link-text">${esc(linkUrl({ token: commonToken }))}</p>
      <div class="actions">${waCommon()}<button class="btn btn-main" type="button" id="common-copy">${icon("link")}Copy link</button><button class="btn btn-danger" type="button" id="common-off">Stop this link</button></div>`
      : `<div class="actions link-text"><button class="btn btn-main" type="button" id="common-on">${icon("link")}Create Common Link</button></div>`}</section>
    <form class="card pad link-new" novalidate><h2>Link for one client</h2><p class="hint">Works one time, only for this client. The client's name shows in the form already.</p>
      <div class="link-fields">${field("name", "Client name", 'autocomplete="off" maxlength="100"')}${field("phone", "Phone", phoneAttrs, `<p class="hint">Opens their WhatsApp directly</p>`)}
      <button class="btn btn-main">${icon("link")}Create Link</button></div></form>
    ${links.length ? `<ul class="rows card">${links.map(l => `<li class="row link-row" data-link="${l.id}">
      <div class="who"><b>${esc(l.name)}</b><small>${l.phone ? phoneText(l.phone) : "No phone"}</small></div>
      <div class="need">${l.clientId ? `<span class="status s-available">Received</span>` : l.expired ? `<span class="status s-completed">Too old</span>` : `<span class="status s-pending">Not filled yet</span>`}
        <small>${l.clientId ? l.clientId : l.expired ? "Make a new link" : "Works until " + dateText(l.lastDay)}</small></div>
      <div class="actions">${l.clientId ? `<a class="btn btn-line" href="#/clients/${l.clientId}">View details</a>`
        : `${l.expired ? "" : `${waLink(l)}<button class="btn btn-line" type="button" data-copy>Copy link</button>`}<button class="btn btn-danger" type="button" data-cancel aria-label="Delete the link of ${esc(l.name)}">Delete</button>`}</div></li>`).join("")}</ul>`
      : `<div class="card">${empty("No links yet", "Links you make will show here.")}</div>`}`);
  const form = $("form.link-new"), common = { on: $("#common-on"), copy: $("#common-copy"), off: $("#common-off") };
  if (common.on) common.on.onclick = async () => { if (await save("commonLink", { on: 1 }, () => "")) { linksPage(); toast("Common link is ready"); } };
  if (common.copy) common.copy.onclick = () => copyText(linkUrl({ token: commonToken }));
  if (common.off) common.off.onclick = () => askDelete("Stop the common link?", "It will stop working for everybody who has it. You can make a new one after this.", "Stop link", "commonLink", { on: 0 }, "Common link stopped");
  form.onsubmit = async e => {
    e.preventDefault();
    if (!check(form, { name: "Enter the client name" })) return;
    const v = values(form);
    if (!await save("link", { name: v.name, phone: cleanPhone(v.phone) }, () => "")) return;
    linksPage();
    toast(`Link for ${v.name} is ready. Send it now.`);
  };
  $$("[data-link]").forEach(li => {
    const l = links.find(x => x.id === +li.dataset.link), copy = $("[data-copy]", li), cancel = $("[data-cancel]", li);
    if (copy) copy.onclick = () => copyText(linkUrl(l));
    if (cancel) cancel.onclick = () => askDelete(`Delete the link of ${esc(l.name)}?`, "The link will stop working for the client.", "Delete", "removeLink", { id: l.id }, "Link deleted");
  });
}

/* ---------- The form a client sees from the link. No login and no menu. ---------- */
const publicPage = content => {
  app.className = "public";
  app.innerHTML = `<main><div class="site-brand">${logo}<span><b>Pryan Home Care</b><small>Manpower Supply</small></span></div>${content}</main>`;
};
const publicNote = (title, text, ic) => publicPage(`<div class="card public-note"><span class="bell ${ic === "check" ? "bell-ok" : ""}">${icon(ic)}</span><h1 tabindex="-1">${title}</h1><p>${esc(text)}</p></div>`);
async function clientForm(link) {
  publicPage(`<p class="public-wait">Opening the form...</p>`);
  let known;
  try { known = await api("form&link=" + encodeURIComponent(link)); }
  catch (e) { return publicNote("Form not open", e.message, "x"); }
  publicPage(`<form class="card one" novalidate><h1 tabindex="-1">Tell us what you need</h1><p class="hint">Fill your details and press Submit. We will contact you.</p>
    <div class="fields">${clientFields(known, "", "Male or female worker")}</div><div class="form-end"><button class="btn btn-main">Submit</button></div></form>`);
  const form = $("form");
  wireService(form);
  form.onsubmit = async e => {
    e.preventDefault();
    if (!check(form, { name: "Enter your name", phone: "Enter your phone number", ...serviceNeeded(form) })) return;
    const v = values(form);
    if (!await save("sendForm", { ...v, phone: cleanPhone(v.phone), whatsapp: cleanPhone(v.whatsapp), link }, () => "")) return;
    publicNote("Thank you", "Your details were sent. Pryan Home Care will contact you soon.", "check");
    window.scrollTo(0, 0); $("h1").focus({ preventScroll: true });
  };
}
/* While the application is open, look for new forms every minute */
async function news() {
  if (!LIVE || !loggedIn || save.busy || document.hidden) return;
  const count = save.count, had = new Set(clients.map(c => c.id));
  let data;
  try { const res = await fetch("api/index.php?a=news", { cache: "no-store" }); if (!res.ok) return; data = await res.json(); } catch (e) { return; }
  if (!loggedIn || save.busy || save.count !== count) return;
  const fresh = data.clients.filter(c => c.byLink && !had.has(c.id));
  if (!fresh.length) return;
  sync(data);
  const page = location.hash.replace(/^#\/?/, "").split("?")[0], typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (["", "dashboard", "clients", "links"].includes(page) && !ender.open && !typing) { const y = scrollY; route(); window.scrollTo(0, y); }
  else if ($(".bell-menu") && !$(".bell-menu").open) $(".bell-menu").outerHTML = bellMenu();
  toast(fresh.length > 1 ? `${fresh.length} clients sent their forms` : `${fresh[0].name} sent the form`, null, "bell");
}
setInterval(news, 60000);
document.addEventListener("visibilitychange", news);

/* ---------- 9. Supply manpower ---------- */
function supplyPage(q) {
  const free = workers.filter(w => w.status === "Available");
  const order = [...clients].sort((a, b) => (a.status !== "Pending") - (b.status !== "Pending"));
  const label = c => `${c.name} (${c.service}, ${c.status})`;
  frame("supply", `${heading("Supply Manpower")}
    ${free.length ? `<form class="card form" novalidate>
      <section><h2>Client</h2><div class="field"><label for="client">Select client</label>
        <select id="client" name="client"><option value="">Choose a client</option>${order.map(c => `<option value="${c.id}" ${c.id === q.get("client") ? "selected" : ""}>${esc(label(c))}</option>`).join("")}</select>
        <p class="error" id="client-err" hidden>Select a client</p></div><div id="need"></div></section>
      <section><h2 id="pick-title">Available worker</h2><p class="error" id="worker-err" hidden>Select a worker</p><div class="picks" role="radiogroup" aria-labelledby="pick-title"></div></section>
      <section><h2>Supply details</h2><div class="grid grid-3">${field("date", "Supply date", `type="date" value="${day(0)}"`)}${field("salary", "Salary (₹ per month)", 'type="number" inputmode="numeric" min="0"')}${choose("workTime", "Work time", WORK_TIMES)}</div></section>
      <div class="form-end"><button class="btn btn-main btn-big">${icon("handshake")}Supply</button></div>
    </form>` : `<div class="card pad">${empty("No available worker", "Change a worker to Available, or add a new worker.", `<a class="btn btn-main" href="#/workers/add">${icon("plus")}Add Worker</a>`)}</div>`}`);
  if (!free.length) return;
  const form = $("form"), select = $("#client");
  const drawWorkers = () => {
    const c = getClient(select.value), chosen = form.elements.worker?.value || q.get("worker");
    const fit = w => c && suits(w, c), old = supplies.find(s => s.id === q.get("replace") && s.replace === "needed" && s.clientId === c?.id);
    $("#need").innerHTML = c ? `${old ? `<p class="replacing">New worker in place of <b>${esc(getWorker(old.workerId).name)}</b>, who left on ${dateText(old.endDate)}</p>` : ""}<p class="needline"><b>${esc(c.gender)} ${esc(c.service)}</b><span>${esc(c.workTime)}</span><span>${rupees(c.salary)}</span>${c.place ? `<span>${esc(c.place)}</span>` : ""}</p>` : "";
    $(".picks").innerHTML = [...free].sort((a, b) => !!fit(b) - !!fit(a) || (c ? leftClient(a, c) - leftClient(b, c) : 0)).map(w => `<label class="pick"><input type="radio" name="worker" value="${w.id}" ${w.id === chosen ? "checked" : ""}>
      <span class="pick-in">${photo(w)}<span class="pick-text"><b>${esc(w.name)}</b><small>${w.id}</small><span>${esc(w.workType)}, ${esc(w.workTime)}</span><span>${rupees(w.salary)}</span></span>${fit(w) ? `<em>Matches need</em>` : c && leftClient(w, c) ? `<em class="was-left">Left this client</em>` : ""}</span></label>`).join("");
  };
  const fill = () => {
    const c = getClient(select.value);
    if (c) { form.elements.salary.value = c.salary || ""; form.elements.workTime.value = c.workTime; $("#client-err").hidden = true; }
    drawWorkers();
  };
  select.onchange = fill;
  $(".picks").onchange = () => $("#worker-err").hidden = true;
  fill();
  form.onsubmit = async e => {
    e.preventDefault();
    const c = getClient(select.value), w = getWorker(form.elements.worker?.value || "");
    $("#client-err").hidden = !!c; $("#worker-err").hidden = !!w;
    const ok = check(form, { date: "Select the supply date", salary: "Enter the salary" });
    if (!c) return select.focus();
    if (!w) return $(".picks input").focus();
    if (!ok) return;
    const v = { date: form.elements.date.value, salary: form.elements.salary.value, workTime: form.elements.workTime.value };
    const saved = await save("supply", { ...v, client: c.id, worker: w.id, replace: q.get("replace") }, () => {
      const id = nextId("S", supplies), waiting = needNew(c.id);
      const old = waiting.find(s => s.id === q.get("replace")) || waiting[0];
      if (old) { old.replace = "done"; old.replacedBy = id; }
      supplies.push({ id, clientId: c.id, workerId: w.id, ...v, endDate: "", status: "Working" });
      w.status = "Working"; setClientStatus(c);
      return id;
    });
    if (!saved) return;
    toast(`${w.name} supplied to ${c.name}`);
    go("supplied");
  };
}

/* ---------- 10. Supplied list ---------- */
function suppliedPage(query) {
  filterPage({
    key: "supplied", noun: "supply record", data: [...supplies].reverse(), query, placeholder: "Search supply, worker or client",
    top: heading("Supplied List", `<a class="btn btn-main" href="#/supply">${icon("plus")}New Supply</a>`) + alerts(),
    selects: [
      ["status", "Status", ["Working", "Completed", "Left", "Replaced"].map(same)],
      ["when", "Supply date", [["today", "Today"], ["week", "This week"], ["month", "This month"], ["range", "Custom date range"]]],
      ["type", "Work type", WORK_TYPES.map(same)], ["place", "Place", [...PLACES, "Other"].map(same)], ["salary", "Salary", SALARIES]],
    test: (s, f) => {
      const c = getClient(s.clientId), w = getWorker(s.workerId);
      return matches(f.text, [s.id, w.id, c.id, w.name, c.name]) && (!f.status || (f.status === "Replaced" ? s.replace === "done" : s.status === f.status))
        && dateIs(s.date, f) && (!f.type || w.workType === f.type) && placeIs(c.place, f.place) && inRange(s.salary, f.salary);
    },
    row: s => {
      const c = getClient(s.clientId), w = getWorker(s.workerId);
      return `<li class="row supplied"><div class="sid">${s.id}</div>
        <div class="who"><small>Client</small><a href="#/clients/${c.id}">${esc(c.name)}</a></div>
        <div class="who whow"><small>Worker</small><a href="#/workers/${w.id}">${esc(w.name)}</a></div>
        <div class="when"><small>Supply date</small>${dateText(s.date)}</div>
        <div class="pay"><small>Salary</small>${rupees(s.salary)}</div>
        <div class="stat">${status(s.status)}${s.status === "Working" ? updateBtn(s) : endNote(s)}</div></li>`;
    }
  });
}

/* ---------- Worker left / completed ----------
   The app cannot know this by itself. The owner presses "Update"
   and then the app keeps the alert until a new worker is supplied. */
const LEFT_REASONS = ["Family reason", "Health problem", "Salary problem", "Got another job", "Client not satisfied", "Stopped without telling", "Other"];
const needNew = clientId => supplies.filter(s => s.replace === "needed" && (!clientId || s.clientId === clientId));
const setClientStatus = c => c.status = needNew(c.id).length ? "Pending"
  : supplies.some(s => s.clientId === c.id && s.status === "Working") ? "Supplied" : "Completed";
const leftBtn = s => `<button class="btn btn-danger btn-small" type="button" data-left="${s.id}" aria-label="${esc(getWorker(s.workerId).name)} left from client">Left from Client</button>`;
const updateBtn = s => `<button class="btn btn-line btn-small" type="button" data-end="${s.id}" aria-label="Update ${s.id}, ${esc(getWorker(s.workerId).name)}">Update</button>${leftBtn(s)}`;
const waLeft = s => {
  const c = getClient(s.clientId);
  return whatsapp(c, `Hello ${c.name}, this is Pryan Home Care. Your worker ${getWorker(s.workerId).name} has stopped work from ${dateText(s.endDate)}. We will send a new worker soon.`, "Tell client");
};
/* Extra line under the status of a finished supply */
function endNote(s) {
  if (s.status === "Working") return "";
  const next = supplies.find(x => x.id === s.replacedBy);
  return `<p class="endnote">${dateText(s.endDate)}${s.reason ? `<br>${esc(s.reason)}` : ""}${s.replace === "needed" ? `<br><b class="warn">New worker needed</b>` : next ? `<br>Replaced by ${esc(getWorker(next.workerId).name)}` : ""}</p>`;
}
function alerts(clientId) {
  const list = needNew(clientId);
  return list.length ? `<section class="alerts" aria-label="New worker needed"><h2>${icon("bell")}New worker needed${list.length > 1 ? ` (${list.length})` : ""}</h2><ul>${list.map(s => {
    const c = getClient(s.clientId), w = getWorker(s.workerId);
    return `<li><div><b>${esc(c.name)}</b><p>${esc(w.name)} left on ${dateText(s.endDate)}. Needs ${esc(c.gender)} ${esc(c.service)}.</p></div>
      <div class="actions"><a class="btn btn-main" href="#/supply?client=${c.id}&amp;replace=${s.id}">Supply New Worker</a>${waLeft(s)}<button class="btn btn-danger" type="button" data-noneed="${s.id}">Not needed</button></div></li>`;
  }).join("")}</ul></section>` : "";
}

const ender = document.getElementById("ender");
/* hasLeft = opened from the "Left from Client" button, so the status is not asked again */
function openEnder(s, hasLeft) {
  const c = getClient(s.clientId), w = getWorker(s.workerId), today = day(0);
  ender.innerHTML = `<form class="ender" novalidate><h2 id="ender-title">${hasLeft ? "Left from Client" : "Update work status"}</h2>
    <p><b>${esc(w.name)}</b> is working for <b>${esc(c.name)}</b></p>
    ${hasLeft ? `<input type="hidden" name="status" value="Left">` : pills("status", "Status now", ["Working", "Left", "Completed"], "Working")}
    <div class="only-ended" ${hasLeft ? "" : "hidden"}>${field("endDate", "Last working date", `type="date" value="${today < s.date ? s.date : today}" min="${s.date}" max="${today < s.date ? s.date : today}"`)}</div>
    <div class="only-left" ${hasLeft ? "" : "hidden"}>${choose("reason", "Why did the worker leave?", LEFT_REASONS)}
      ${pills("replace", "Does the client need a new worker?", ["Yes", "No"], "Yes")}</div>
    <div class="ender-end"><button class="btn btn-line" type="button" data-close>Cancel</button><button class="btn btn-main">Save</button></div></form>`;
  const form = $("form", ender);
  form.onchange = () => {
    const now = form.elements.status.value;
    $(".only-ended", form).hidden = now === "Working";
    $(".only-left", form).hidden = now !== "Left";
  };
  form.onsubmit = async e => {
    e.preventDefault();
    if (form.elements.status.value === "Working") { ender.close(); return toast(`No change. ${w.name} is still working.`); }
    if (!check(form, { endDate: "Select the last working date" })) return;
    const v = values(form), left = v.status === "Left";
    if (!await save("end", { ...v, id: s.id }, () => {
      Object.assign(s, { status: v.status, endDate: v.endDate, reason: left ? v.reason : "", replace: left && v.replace === "Yes" ? "needed" : "" });
      w.status = left ? "Left from Client" : "Available";
      setClientStatus(c);
      return s.id;
    })) return;
    s = supplies.find(x => x.id === s.id);
    route();
    if (s.replace === "needed") showAlert(s);
    else toast(`${w.name} marked ${s.status}`);
  };
  ender.showModal();
}
function openPassword() {
  const pass = (name, label, fill) => field(name, label, `type="password" autocomplete="${fill}"`);
  ender.innerHTML = `<form class="ender" novalidate><h2 id="ender-title">Change password</h2>
    ${pass("oldPass", "Current password", "current-password")}${pass("newPass", "New password", "new-password")}${pass("newPass2", "New password again", "new-password")}
    <div class="ender-end"><button class="btn btn-line" type="button" data-close>Cancel</button><button class="btn btn-main">Save</button></div></form>`;
  const form = $("form", ender);
  form.onsubmit = async e => {
    e.preventDefault();
    if (!check(form, { oldPass: "Enter the current password", newPass: "Enter the new password", newPass2: "Enter the new password again" })) return;
    if (form.elements.newPass.value !== form.elements.newPass2.value) {
      const error = $("#newPass2-error");
      error.textContent = "Both new passwords must be the same"; error.hidden = false;
      return form.elements.newPass2.focus();
    }
    if (LIVE && form.elements.newPass.value.length < 8) {
      const error = $("#newPass-error");
      error.textContent = "Use 8 letters or more"; error.hidden = false;
      return form.elements.newPass.focus();
    }
    if (!await save("password", { old: form.elements.oldPass.value, new: form.elements.newPass.value }, () => "ok")) return;
    ender.close();
    toast(LIVE ? "Password changed" : "Demo only. The password is not changed.");
  };
  ender.showModal();
}
/* Alert shown straight after the owner marks a worker as Left */
function showAlert(s) {
  const c = getClient(s.clientId), w = getWorker(s.workerId);
  const fit = workers.filter(x => suits(x, c)).length;
  ender.innerHTML = `<div class="ender ender-alert"><span class="bell">${icon("bell")}</span><h2 id="ender-title">New worker needed for ${esc(c.name)}</h2>
    <p>${esc(w.name)} left on ${dateText(s.endDate)}. ${fit ? `${fit} available worker${fit > 1 ? "s match" : " matches"} this client.` : "No exact match is available now. You can choose another available worker."}</p>
    <a class="btn btn-main btn-big" href="#/supply?client=${c.id}&amp;replace=${s.id}">Supply New Worker</a>
    <div class="actions">${waLeft(s)}<button class="btn btn-line" type="button" data-close>Later</button></div>
    <p class="hint">This alert stays on the Dashboard until you supply a new worker.</p></div>`;
  if (!ender.open) ender.showModal();
}
/* Available, right work, right gender, and did not leave this client before */
const leftClient = (w, c) => supplies.some(s => s.workerId === w.id && s.clientId === c.id && s.status === "Left");
const suits = (w, c) => w.status === "Available" && w.workType === c.service && w.gender === c.gender && !leftClient(w, c);

ender.addEventListener("click", e => { if (e.target === ender || e.target.closest("[data-close]")) ender.close(); });
app.addEventListener("click", e => {
  const end = e.target.closest("[data-end]"), gone = e.target.closest("[data-left]"), no = e.target.closest("[data-noneed]"), del = e.target.closest("[data-remove]");
  if (del) openRemove(del.dataset.remove);
  if (end) openEnder(supplies.find(s => s.id === end.dataset.end));
  if (gone) openEnder(supplies.find(s => s.id === gone.dataset.left), true);
  if (no) {
    const id = no.dataset.noneed, name = getClient(supplies.find(x => x.id === id).clientId).name;
    const setNeed = on => save("need", { id, on: on ? 1 : 0 }, () => {
      const s = supplies.find(x => x.id === id);
      s.replace = on ? "needed" : ""; setClientStatus(getClient(s.clientId));
      return id;
    }).then(ok => { if (ok) route(); return ok; });
    setNeed(false).then(ok => { if (ok) toast(`Alert closed for ${name}`, () => setNeed(true)); });
  }
});

function missing(list, what) {
  frame(list, `${backLink(list, "Back to list")}<h1 class="sr" tabindex="-1">${what} not found</h1><div class="card pad">${empty(what + " not found", LIVE ? "It may have been deleted." : "New records are cleared when the page is refreshed.")}</div>`);
}

/* ---------- Page change ---------- */
function go(path) { location.hash === "#/" + path ? route() : location.hash = "#/" + path; }
function route() {
  stopVoice(); stopVoice = () => {};
  if (viewer.open) viewer.close();
  if (ender.open) ender.close();
  const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
  const [page, sub, more] = path.split("/"), q = new URLSearchParams(query);
  if (LIVE && page === "form") { document.title = "Client Form | Pryan Home Care"; return clientForm(sub); }
  if (!loggedIn) loginPage();
  else if (page === "workers") sub === "add" ? addWorkerPage() : more === "edit" ? addWorkerPage(sub) : sub ? workerPage(sub) : workersPage(q);
  else if (page === "clients") sub === "add" ? addClientPage() : more === "edit" ? addClientPage(sub) : sub ? clientPage(sub) : clientsPage(q);
  else if (LIVE && page === "links") linksPage();
  else if (page === "supply") supplyPage(q);
  else if (page === "supplied") suppliedPage(q);
  else dashboardPage();
  window.scrollTo(0, 0);
  $("meta[name=theme-color]").content = loggedIn ? "#ffffff" : "#f7f8fa";
  const h1 = $("h1");
  document.title = `${h1.dataset.title || h1.textContent} | Pryan Home Care`;
  h1.focus({ preventScroll: true });
}
/* Remove the red message when the owner starts correcting the field */
document.addEventListener("input", e => {
  const error = document.getElementById(e.target.id + "-error");
  if (error) { error.hidden = true; e.target.setAttribute("aria-invalid", "false"); }
});
viewer.onclick = e => { if (e.target === viewer || e.target.closest(".viewer-close")) viewer.close(); };
const isForm = () => /^#\/?form\//.test(location.hash);
let started = !LIVE;
window.addEventListener("hashchange", () => started || isForm() ? route() : start());
/* The live application first asks the server who is logged in */
function start() {
  if (!LIVE || isForm()) return route();
  api("me").then(() => { started = true; route(); }, e => { app.innerHTML = `<div class="offline"><b>${esc(e.message)}</b><a class="btn btn-main" href="">Try again</a></div>`; });
}
start();
