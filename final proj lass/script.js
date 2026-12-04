/* =========================================================
   Trip Fuel Cost Calculator
   Sections:
   1. Setup and helpers
   2. Storage (save / load / delete, per user)
   3. Calculation (unit conversion, fuel, cost)
   4. Display (results and math solution)
   5. Saved trips list
   6. Event listeners
   7. Login and sign up
   8. Start
   ========================================================= */

/* ---------- 1. Setup and helpers ---------- */
const $ = (id) => document.getElementById(id);
const USERS_KEY = "tripfuel.users";        // all registered accounts
const SESSION_KEY = "tripfuel.session";    // who is logged in (this tab only)
let currentUser = null;
// Each user gets their own saved trips
const tripsKey = () => "tripfuel.trips." + currentUser;
let pendingDeleteId = null;   // trip waiting for delete confirmation

// Format money/liters with 2 decimals
const fmt = (n, d = 2) =>
  Number(n).toLocaleString("en-PH", { minimumFractionDigits: d, maximumFractionDigits: d });

// Trim long decimals for the math display
const short = (n) => (+n).toFixed(4).replace(/\.?0+$/, "");

// Prevent HTML injection from the trip name
const escapeHtml = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---------- 2. Storage ---------- */
function loadTrips() {
  if (!currentUser) return [];
  try { return JSON.parse(localStorage.getItem(tripsKey())) || []; }
  catch (e) { return []; }
}

function saveTrips(trips) {
  try { localStorage.setItem(tripsKey(), JSON.stringify(trips)); }
  catch (e) { $("error").textContent = "Could not save in this browser."; }
}

/* ---------- 3. Calculation ---------- */
function calculateTrip() {
  const distance = parseFloat($("dist").value);
  const efficiency = parseFloat($("eff").value);
  const price = parseFloat($("price").value);

  // Validation
  if (!(distance > 0) || !(efficiency > 0) || !(price > 0)) {
    $("error").textContent = "Please enter distance, efficiency, and price greater than 0.";
    return null;
  }
  $("error").textContent = "";

  // Unit conversion: C · x = x'  (C is a diagonal matrix of conversion factors)
  const factors = [
    parseFloat($("distUnit").value),    // to km
    parseFloat($("effUnit").value),     // to km/L
    parseFloat($("priceUnit").value),   // to ₱/L
  ];
  const input = [distance, efficiency, price];
  const [D, E, P] = input.map((v, i) => v * factors[i]);

  // Fuel (L) = D · (1/E)   |   Cost (₱) = Fuel · P
  const fuel = D * (1 / E);
  const cost = fuel * P;

  return {
    name: $("name").value.trim() || "Untitled trip",
    input, factors, D, E, P, fuel, cost,
  };
}

/* ---------- 4. Display ---------- */
function showResults(t) {
  $("results").className = "";
  $("results").innerHTML = `
    <p><b>${escapeHtml(t.name)}</b></p>
    <div class="stats">
      <div class="stat"><b>${fmt(t.fuel)} L</b><span>Estimated fuel consumption</span></div>
      <div class="stat"><b>₱${fmt(t.cost)}</b><span>Total travel cost</span></div>
    </div>`;
  $("converted").textContent =
    `Converted values: ${short(t.D)} km · ${short(t.E)} km/L · ₱${short(t.P)} per L`;
  showMath(t);
}

function showMath(t) {
  $("math").className = "";
  $("math").innerHTML = `
<b>Step 1 – Unit conversion (matrix × vector)</b>
<div class="math">⎡ ${short(t.factors[0])}   0    0 ⎤ ⎡ ${short(t.input[0])} ⎤   ⎡ ${short(t.D)} ⎤  km
⎢   0   ${short(t.factors[1])}   0 ⎥ ⎢ ${short(t.input[1])} ⎥ = ⎢ ${short(t.E)} ⎥  km/L
⎣   0    0   ${short(t.factors[2])} ⎦ ⎣ ${short(t.input[2])} ⎦   ⎣ ${short(t.P)} ⎦  ₱/L</div>

<b>Step 2 – Fuel consumption (dot product)</b>
<div class="math">a = [ D , 1 ]        b = [ 1/E , 0 ]
a · b = D(1/E) + 1(0)
      = ${short(t.D)} × ${short(1 / t.E)} + 0
      = ${short(t.fuel)} L</div>

<b>Step 3 – Travel cost (dot product)</b>
<div class="math">u = [ Fuel , 0 ]     v = [ P , 0 ]
u · v = (${short(t.fuel)})(${short(t.P)}) + 0
      = ₱${fmt(t.cost)}</div>

<b>Step 4 – Both results at once (row vector × matrix)</b>
<div class="math">[ D  1 ] ⎡ 1/E   P/E ⎤ = [ ${short(t.fuel)}   ${short(t.cost)} ]
         ⎣  0     0  ⎦   (Fuel, Cost)</div>`;
}

/* ---------- 5. Saved trips list ---------- */
function renderSavedTrips() {
  const trips = loadTrips();
  const list = $("savedList");

  if (!trips.length) {
    list.className = "muted";
    list.textContent = "No saved trips yet.";
    return;
  }

  list.className = "";
  list.innerHTML = trips.map((t) => `
    <div class="trip">
      <div>
        <b>${escapeHtml(t.name)}</b>
        <small>${short(t.D)} km · ${short(t.E)} km/L · ₱${short(t.P)}/L → ${fmt(t.fuel)} L, ₱${fmt(t.cost)}</small>
      </div>
      <div class="btns">
        <button class="ghost" data-view="${t.id}">View</button>
        <button class="delete" data-delete="${t.id}">${pendingDeleteId === t.id ? "Confirm delete" : "Delete"}</button>
      </div>
    </div>`).join("");
}

function viewTrip(id) {
  const t = loadTrips().find((x) => x.id === id);
  if (!t) return;

  $("name").value = t.name;
  $("dist").value = t.input[0];
  $("eff").value = t.input[1];
  $("price").value = t.input[2];

  // Restore the unit dropdowns
  [["distUnit", 0], ["effUnit", 1], ["priceUnit", 2]].forEach(([sel, i]) => {
    [...$(sel).options].forEach((o) => { if (+o.value === +t.factors[i]) o.selected = true; });
  });
  showResults(t);
}

function deleteTrip(id) {
  if (pendingDeleteId === id) {            // second click confirms
    saveTrips(loadTrips().filter((x) => x.id !== id));
    pendingDeleteId = null;
  } else {                                 // first click asks for confirmation
    pendingDeleteId = id;
  }
  renderSavedTrips();
}

/* ---------- 6. Event listeners ---------- */
$("calcBtn").addEventListener("click", () => {
  const trip = calculateTrip();
  if (trip) showResults(trip);
});

$("saveBtn").addEventListener("click", () => {
  const trip = calculateTrip();
  if (!trip) return;
  showResults(trip);
  const trips = loadTrips();
  trips.unshift({ ...trip, id: Date.now().toString(36) });
  saveTrips(trips);
  renderSavedTrips();
});

$("savedList").addEventListener("click", (e) => {
  if (e.target.dataset.view) viewTrip(e.target.dataset.view);
  if (e.target.dataset.delete) deleteTrip(e.target.dataset.delete);
});

/* =========================================================
   7. Login and sign up
   NOTE: this is a front-end demo. Accounts live in this
   browser only, so it is not real security.
   ========================================================= */
let signupMode = false;

function getUsers() {
  try { return JSON.parse(localStorage.getItem(USERS_KEY)) || {}; }
  catch (e) { return {}; }
}

// Hash the password (SHA-256) so it is not stored as plain text
async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(salt + password);
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  return btoa(salt + password);   // fallback if crypto is unavailable
}

const newSalt = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function setAuthMode(isSignup) {
  signupMode = isSignup;
  $("confirmWrap").hidden = !isSignup;
  $("authSub").textContent = isSignup ? "Create your account." : "Log in to continue.";
  $("authBtn").textContent = isSignup ? "Create account" : "Log in";
  $("authSwitchText").textContent = isSignup ? "Already have an account?" : "No account yet?";
  $("authSwitch").textContent = isSignup ? "Log in" : "Create one";
  $("authPass").autocomplete = isSignup ? "new-password" : "current-password";
  $("authError").textContent = "";
}

function showApp(username) {
  currentUser = username;
  try { sessionStorage.setItem(SESSION_KEY, username); } catch (e) {}
  $("userLabel").textContent = username;
  $("authScreen").hidden = true;
  $("app").hidden = false;
  renderSavedTrips();
}

function logout() {
  currentUser = null;
  pendingDeleteId = null;
  try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  $("app").hidden = true;
  $("authScreen").hidden = false;
  $("authForm").reset();
  setAuthMode(false);
}

async function handleAuth(e) {
  e.preventDefault();
  const username = $("authUser").value.trim().toLowerCase();
  const password = $("authPass").value;
  const users = getUsers();

  if (username.length < 3) { $("authError").textContent = "Username must be at least 3 characters."; return; }
  if (password.length < 6) { $("authError").textContent = "Password must be at least 6 characters."; return; }

  if (signupMode) {
    if (password !== $("authConfirm").value) { $("authError").textContent = "Passwords do not match."; return; }
    if (users[username]) { $("authError").textContent = "That username is already taken."; return; }
    const salt = newSalt();
    users[username] = { salt, hash: await hashPassword(password, salt) };
    try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); }
    catch (err) { $("authError").textContent = "Could not save the account in this browser."; return; }
    showApp(username);
  } else {
    const user = users[username];
    if (!user || user.hash !== (await hashPassword(password, user.salt))) {
      $("authError").textContent = "Incorrect username or password.";
      return;
    }
    showApp(username);
  }
}

$("authForm").addEventListener("submit", handleAuth);
$("authSwitch").addEventListener("click", (e) => { e.preventDefault(); setAuthMode(!signupMode); });
$("logoutBtn").addEventListener("click", logout);

/* ---------- 8. Start ---------- */
(function init() {
  let user = null;
  try { user = sessionStorage.getItem(SESSION_KEY); } catch (e) {}
  if (user && getUsers()[user]) showApp(user);
  else setAuthMode(Object.keys(getUsers()).length === 0);   // first visit opens "Create account"
})();