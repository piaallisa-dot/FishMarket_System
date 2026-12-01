/* =====================================
   BACKEND CONNECTION
   All accounts and reports are stored in Supabase
   through the Node.js backend (npm run dev).
===================================== */

const AUTH_TOKEN_KEY = "fishMarketAuthToken";
const THEME_KEY = "fishMarketTheme";

const API_BASE_URL = (() => {
    const host = window.location.hostname;
    const port = window.location.port;

    if (host === "localhost" || host === "127.0.0.1") {
        return port === "3000" ? "" : "http://localhost:3000";
    }

    if (["5500", "5501", "5502"].includes(port)) {
        return `http://${host}:3000`;
    }

    return window.location.origin;
})();

let currentUser = null;

// Translation helper (i18n.js). Falls back to the English text.
const t = (key, english, vars) =>
    window.FMI18N ? window.FMI18N.t(key, english, vars) : english;

function getAuthToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY) || "";
}

// fetch() helper: adds the login token and turns errors into readable messages
async function apiRequest(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getAuthToken();

    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body !== undefined) headers["Content-Type"] = "application/json";

    let response;

    try {
        response = await fetch(`${API_BASE_URL}${path}`, {
            ...options,
            headers,
            body: options.body !== undefined ? JSON.stringify(options.body) : undefined
        });
    } catch (error) {
        throw new Error(t(
            "err.server",
            "Cannot reach the server. Check your internet connection and try again."
        ));
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const message = data.error || `Server error (${response.status})`;
        const error = new Error(t("srv." + message, message));
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}


/* =====================================
   SHARED LISTS (municipalities, fish, ID types)
===================================== */

const MUNICIPALITIES = [
    "Abra de Ilog", "Calintaan", "Looc", "Lubang", "Magsaysay", "Mamburao",
    "Paluan", "Rizal", "Sablayan", "San Jose", "Santa Cruz", "Batangas City", "Other"
];

const DEFAULT_FISH = [
    "Bangus", "Tilapia", "Tambakol", "Tulingan", "Galunggong", "Alumahan",
    "Lapu-lapu", "Dalagang-bukid", "Dilis", "Talakitok", "Bisugo", "Tanigue",
    "Tamban", "Hasa-hasa", "Matangbaka", "Bolador", "Salay-salay", "Espada",
    "Bonito", "Saramulyete", "Tunsoy", "Pusit", "Hito", "Dalag", "Carp", "Biya"
];

// value = what is saved; key = translation key
const SELLER_ID_TYPES = [
    ["FishR ID (BFAR Fisherfolk Registration)", "id.t.fishr"],
    ["Municipal Agriculture Office Certification", "id.t.mao"],
    ["Fisherfolk Association / Cooperative ID", "id.t.assoc"],
    ["Barangay Certification as Fisherfolk", "id.t.brgy"],
    ["BoatR / Fishing Boat Registration", "id.t.boatr"]
];

let fishList = DEFAULT_FISH.slice();

// Fill a <select>, keeping its first "Choose…" option
function fillSelect(select, items) {
    const keep = select.value;
    const first = select.querySelector("option[value='']");

    select.innerHTML = "";
    if (first) select.appendChild(first);

    items.forEach(item => {
        const [value, label] = Array.isArray(item) ? item : [item, item];
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        select.appendChild(option);
    });

    if (keep && [...select.options].some(o => o.value === keep)) select.value = keep;
}

function fillSharedSelects() {
    document.querySelectorAll(".municipality-select").forEach(s => fillSelect(s, MUNICIPALITIES));
    document.querySelectorAll(".fish-select").forEach(s => fillSelect(s, fishList));
    document.querySelectorAll(".id-type-select").forEach(s =>
        fillSelect(s, SELLER_ID_TYPES.map(([value, key]) => [value, t(key, value)]))
    );
}

async function loadFishList() {
    try {
        const list = await apiRequest("/api/fish");
        if (Array.isArray(list) && list.length) fishList = list;
    } catch (error) {
        console.warn("Using built-in fish list:", error.message);
    }
    fillSharedSelects();
}


/* =====================================
   PICTURES (resize in the browser before upload)
===================================== */

function resizeImageFile(file, maxSize = 1280, quality = 0.82) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();

        img.onload = () => {
            const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");

            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);

            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL("image/jpeg", quality));
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error(t("err.pictureOpen", "This picture could not be opened. Please use a JPG or PNG photo.")));
        };

        img.src = url;
    });
}

// Valid ID pictures (registration and pending screen)
const idPhotos = {};

function clearIdPhoto(inputId) {
    delete idPhotos[inputId];
    const input = document.getElementById(inputId);
    if (input) input.value = "";
    document.querySelector(`[data-id-preview="${inputId}"]`)?.classList.add("hidden");
    document.querySelector(`[data-id-drop="${inputId}"]`)?.classList.remove("hidden");
}

document.querySelectorAll(".id-file-input").forEach(input => {
    input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            alert(t("err.chooseImage", "Please choose a picture file."));
            clearIdPhoto(input.id);
            return;
        }

        try {
            // Bigger size so the admin can read the ID clearly
            idPhotos[input.id] = await resizeImageFile(file, 1600, 0.85);

            const preview = document.querySelector(`[data-id-preview="${input.id}"]`);
            preview.querySelector("img").src = idPhotos[input.id];
            preview.classList.remove("hidden");
            document.querySelector(`[data-id-drop="${input.id}"]`)?.classList.add("hidden");
        } catch (error) {
            alert(error.message);
            clearIdPhoto(input.id);
        }
    });
});

document.querySelectorAll("[data-id-clear]").forEach(button => {
    button.addEventListener("click", () => {
        const inputId = button.dataset.idClear;
        clearIdPhoto(inputId);
        document.getElementById(inputId)?.click();
    });
});


/* =====================================
   AUTHENTICATION SCREENS
===================================== */

function clearAuthErrors() {
    document.querySelectorAll(".auth-error, .auth-info").forEach(el => {
        el.textContent = "";
    });
}

function showAuthPanel(panelId) {
    ["loginPanel", "registerPanel", "forgotPanel", "pendingPanel"].forEach(id => {
        document.getElementById(id)?.classList.toggle("hidden", id !== panelId);
    });

    clearAuthErrors();
}

function showLogin() {
    showAuthPanel("loginPanel");
}

function showRegister() {
    showAuthPanel("registerPanel");
    resetRegisterSteps();
}

function showLoginError(message) {
    const error = document.getElementById("loginError");
    if (error) error.textContent = message;
}

function showRegisterError(message) {
    const error = document.getElementById("registerError");
    if (error) error.textContent = message;
}

function togglePassword(inputId, button) {
    const input = document.getElementById(inputId);

    if (!input) return;

    const show = input.type === "password";
    input.type = show ? "text" : "password";

    if (button) button.textContent = show ? t("common.hide", "Hide") : t("common.show", "Show");
}


/* =====================================
   REGISTRATION (BUYER OR SELLER)
===================================== */

function getSelectedRole() {
    return document.querySelector('input[name="registerRole"]:checked')?.value || "";
}

// Show the right fields for buyers or sellers
function applyRegisterRole() {
    const role = getSelectedRole();
    const form = document.getElementById("registerForm");

    if (form) form.dataset.role = role;

    document.querySelectorAll("#registerForm [data-for-role]").forEach(element => {
        const visible = element.dataset.forRole === role;

        element.classList.toggle("hidden", !visible);

        element.querySelectorAll("input, select").forEach(input => {
            if (input.dataset.required === "true") input.required = visible;
        });
    });

    const stepTitle = document.getElementById("registerDetailsTitle");
    if (stepTitle) {
        stepTitle.textContent = role === "seller"
            ? t("reg.sellerDetails", "Seller Verification Details")
            : t("reg.details", "Your Details");
    }
}

function resetRegisterSteps() {
    document.querySelectorAll(".register-step").forEach((step, index) => {
        step.classList.toggle("active", index === 0);
    });

    updateRegisterProgress(0);
    applyRegisterRole();
}

function getCurrentRegisterStep() {
    return Array.from(document.querySelectorAll(".register-step"))
        .findIndex(step => step.classList.contains("active"));
}

function updateRegisterProgress(index) {
    document.querySelectorAll(".register-progress span").forEach((dot, i) => {
        dot.classList.toggle("done", i <= index);
    });
}

function validateRegisterStep(step) {
    const fields = step.querySelectorAll("input:not([type=file]), select");

    for (const field of fields) {
        if (field.closest(".hidden")) continue;

        if (!field.checkValidity()) {
            field.reportValidity();
            return false;
        }
    }

    return true;
}

function nextRegisterStep() {
    const steps = document.querySelectorAll(".register-step");
    const currentIndex = getCurrentRegisterStep();

    if (currentIndex < 0 || currentIndex >= steps.length - 1) return;

    clearAuthErrors();

    if (currentIndex === 0 && !getSelectedRole()) {
        showRegisterError(t("err.chooseRole", "Please choose Buyer or Seller."));
        return;
    }

    if (!validateRegisterStep(steps[currentIndex])) return;

    if (currentIndex === 1) {
        const username = document.getElementById("registerUsername").value.trim();
        const password = document.getElementById("registerPassword").value;
        const confirmValue = document.getElementById("confirmPassword").value;

        if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
            showRegisterError(t("err.username", "Username can only contain letters, numbers, and underscores."));
            return;
        }

        if (password !== confirmValue) {
            showRegisterError(t("err.passwordMatch", "Passwords do not match."));
            return;
        }
    }

    steps[currentIndex].classList.remove("active");
    steps[currentIndex + 1].classList.add("active");
    updateRegisterProgress(currentIndex + 1);
}

function previousRegisterStep() {
    const steps = document.querySelectorAll(".register-step");
    const currentIndex = getCurrentRegisterStep();

    if (currentIndex <= 0) return;

    steps[currentIndex].classList.remove("active");
    steps[currentIndex - 1].classList.add("active");
    updateRegisterProgress(currentIndex - 1);

    clearAuthErrors();
}

async function registerAccount(event) {
    event.preventDefault();
    clearAuthErrors();

    const steps = document.querySelectorAll(".register-step");
    const lastStep = steps[steps.length - 1];

    if (getCurrentRegisterStep() !== steps.length - 1) {
        nextRegisterStep();
        return;
    }

    if (!validateRegisterStep(lastStep)) return;

    const value = id => document.getElementById(id)?.value.trim() || "";
    const role = getSelectedRole();

    if (role === "seller" && !idPhotos.registerIdPhoto) {
        showRegisterError(t("err.needId", "Please upload a photo of your valid fisherfolk ID."));
        return;
    }

    const payload = {
        role,
        username: value("registerUsername"),
        email: value("registerEmail"),
        password: document.getElementById("registerPassword").value,
        fullName: value("registerFullName"),
        phone: value("registerPhone"),
        municipality: value("registerMunicipality"),
        barangay: value("registerBarangay"),
        businessName: value("registerBusiness"),
        fishrNumber: value("registerFishr"),
        boatName: value("registerBoat"),
        association: value("registerAssociation"),
        idType: role === "seller" ? value("registerIdType") : undefined,
        idPhoto: role === "seller" ? idPhotos.registerIdPhoto : undefined,
        certify: Boolean(document.getElementById("registerCertify")?.checked)
    };

    const submitButton = event.submitter || lastStep.querySelector('[type="submit"]');
    if (submitButton) submitButton.disabled = true;

    try {
        const result = await apiRequest("/api/auth/register", {
            method: "POST",
            body: payload
        });

        localStorage.setItem(AUTH_TOKEN_KEY, result.token);
        document.getElementById("registerForm")?.reset();
        clearIdPhoto("registerIdPhoto");

        enterApp(result.user);
    } catch (error) {
        showRegisterError(error.message);
    } finally {
        if (submitButton) submitButton.disabled = false;
    }
}


/* =====================================
   FORGOT PASSWORD
===================================== */

let resetLogin = "";

function showForgot() {
    showAuthPanel("forgotPanel");

    document.getElementById("forgotRequestForm")?.classList.remove("hidden");
    document.getElementById("forgotResetForm")?.classList.add("hidden");

    const loginValue = document.getElementById("loginUsername")?.value.trim();
    if (loginValue) document.getElementById("forgotLogin").value = loginValue;

    const subtitle = document.getElementById("forgotSubtitle");
    if (subtitle) {
        subtitle.textContent = t(
            "forgot.sub1",
            "Enter your username or email. We will send a 6-digit code to your email."
        );
    }
}

async function requestResetCode(login, button) {
    clearAuthErrors();
    if (button) button.disabled = true;

    try {
        const result = await apiRequest("/api/auth/forgot-password", {
            method: "POST",
            body: { login }
        });

        resetLogin = login;

        document.getElementById("forgotRequestForm")?.classList.add("hidden");
        document.getElementById("forgotResetForm")?.classList.remove("hidden");

        document.getElementById("forgotSubtitle").textContent = t(
            "forgot.sub2",
            "Enter the 6-digit code from your email and choose a new password."
        );
        document.getElementById("forgotInfo").textContent = t("forgot.sent", result.message);
        document.getElementById("resetCode")?.focus();
    } catch (error) {
        document.getElementById("forgotError").textContent =
            error.status === 503
                ? t("forgot.noEmail", error.message)
                : error.message;
    } finally {
        if (button) button.disabled = false;
    }
}

function resendResetCode() {
    if (resetLogin) requestResetCode(resetLogin);
}

document.getElementById("forgotRequestForm")?.addEventListener("submit", event => {
    event.preventDefault();
    const login = document.getElementById("forgotLogin").value.trim();
    if (login) requestResetCode(login, event.submitter);
});

document.getElementById("forgotResetForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    clearAuthErrors();

    const code = document.getElementById("resetCode").value.trim();
    const password = document.getElementById("resetPassword").value;
    const confirmValue = document.getElementById("resetConfirm").value;

    if (password !== confirmValue) {
        document.getElementById("forgotError").textContent = t("err.passwordMatch", "Passwords do not match.");
        return;
    }

    const button = event.submitter;
    if (button) button.disabled = true;

    try {
        const result = await apiRequest("/api/auth/reset-password", {
            method: "POST",
            body: { login: resetLogin, code, newPassword: password }
        });

        localStorage.setItem(AUTH_TOKEN_KEY, result.token);
        event.target.reset();

        alert(t("forgot.done", "Your password has been changed. You are now logged in."));
        enterApp(result.user);
    } catch (error) {
        document.getElementById("forgotError").textContent = error.message;
    } finally {
        if (button) button.disabled = false;
    }
});


/* =====================================
   LOGIN / LOGOUT / SESSION
===================================== */

async function loginAccount(event) {
    event.preventDefault();
    clearAuthErrors();

    const username = document.getElementById("loginUsername")?.value.trim();
    const password = document.getElementById("loginPassword")?.value;

    if (!username || !password) {
        showLoginError(t("err.loginEmpty", "Please enter your username/email and password."));
        return;
    }

    const submitButton = event.submitter;
    if (submitButton) submitButton.disabled = true;

    try {
        const result = await apiRequest("/api/auth/login", {
            method: "POST",
            body: { username, password }
        });

        localStorage.setItem(AUTH_TOKEN_KEY, result.token);
        document.getElementById("loginForm")?.reset();

        enterApp(result.user);
    } catch (error) {
        showLoginError(error.status === 401 ? t("err.loginWrong", error.message) : error.message);
    } finally {
        if (submitButton) submitButton.disabled = false;
    }
}

// Decide what the user sees after logging in
function enterApp(user) {
    currentUser = user;

    if (user.role === "seller" && user.status !== "approved") {
        showPendingScreen(user);
        return;
    }

    openAuthenticatedApp(user);
}

// Sellers waiting for (or refused) verification
function showPendingScreen(user) {
    document.getElementById("appShell")?.classList.add("hidden");
    document.getElementById("authScreen")?.classList.remove("hidden");

    showAuthPanel("pendingPanel");

    const rejected = user.status === "rejected";
    const needsId = !user.has_valid_id || rejected;

    document.getElementById("pendingPanel")?.classList.toggle("is-rejected", rejected);
    document.getElementById("pendingIcon").textContent = rejected ? "✕" : "⏳";

    document.getElementById("pendingTitle").textContent = rejected
        ? t("pending.rejectedTitle", "Verification Not Approved")
        : t("pending.title", "Waiting for Verification");

    document.getElementById("pendingMessage").textContent = rejected
        ? t("pending.rejectedMsg", "The administrator could not verify your seller account. You can send a new valid ID below.")
        : !user.has_valid_id
            ? t("pending.needIdMsg", "Please upload your valid fisherfolk ID. The administrator cannot approve your account without it.")
            : t("pending.msg", "Thank you for registering! The administrator is checking your details and ID. You can sell your catch once your account is approved.");

    const rows = [
        [t("pending.name", "Name"), user.full_name],
        [t("pending.mobile", "Mobile"), user.phone],
        [t("pending.location", "Location"), [user.barangay, user.municipality].filter(Boolean).join(", ")],
        [t("pending.fishr", "FishR No."), user.fishr_number],
        [t("pending.validId", "Valid ID"), user.has_valid_id
            ? `✔ ${t(SELLER_ID_TYPES.find(([v]) => v === user.id_type)?.[1] || "", user.id_type || "")}`
            : t("pending.noId", "Not uploaded yet")],
        [t("pending.status", "Status"), rejected
            ? t("pending.statusRejected", "Not approved")
            : t("pending.statusPending", "Pending review")]
    ];

    if (rejected && user.admin_note) rows.push([t("pending.reason", "Reason"), user.admin_note]);

    document.getElementById("pendingDetails").innerHTML = rows.map(([label, value]) => `
        <div><span>${escapeHTML(label)}</span><strong>${escapeHTML(value || "—")}</strong></div>
    `).join("");

    const idForm = document.getElementById("pendingIdForm");
    idForm?.classList.toggle("hidden", !needsId);

    document.getElementById("pendingIdTitle").textContent = rejected
        ? t("id.resendTitle", "Send a new valid ID")
        : t("id.needTitle", "Upload your valid fisherfolk ID");
}

document.getElementById("pendingIdForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const idType = document.getElementById("pendingIdType").value;

    if (!idType) {
        document.getElementById("pendingIdType").reportValidity();
        return;
    }

    if (!idPhotos.pendingIdPhoto) {
        alert(t("err.needId", "Please upload a photo of your valid fisherfolk ID."));
        return;
    }

    const button = event.submitter;
    if (button) button.disabled = true;

    try {
        const { user } = await apiRequest("/api/auth/seller-id", {
            method: "POST",
            body: { idType, idPhoto: idPhotos.pendingIdPhoto }
        });

        clearIdPhoto("pendingIdPhoto");
        event.target.reset();

        alert(t("id.sent", "Your ID was sent. Please wait for the administrator to check it."));
        enterApp(user);
    } catch (error) {
        alert(error.message);
    } finally {
        if (button) button.disabled = false;
    }
});

async function checkSellerStatus(button) {
    if (button) button.disabled = true;

    try {
        const { user } = await apiRequest("/api/auth/me");

        if (user.status === "approved") {
            alert(t("pending.approved", "Your seller account is now verified! Welcome to FishMarket Connect."));
        }

        enterApp(user);
    } catch (error) {
        alert(error.message);
    } finally {
        if (button) button.disabled = false;
    }
}

function roleLabel(user) {
    return user.role === "buyer"
        ? t("role.buyer", "Buyer")
        : t("role.seller", "✔ Verified Seller");
}

function applyRoleToPage(user) {
    const role = user.role;

    document.body.dataset.role = role;

    const firstName = (user.full_name || user.username || "").split(" ")[0];

    const welcome = document.getElementById("welcomeTitle");
    if (welcome) {
        welcome.textContent = t("home.welcome", "Welcome, {name}!", {
            name: firstName || (role === "buyer" ? t("role.buyerPlain", "Buyer") : t("role.fisherfolk", "Fisherfolk"))
        });
    }

    const name = document.getElementById("userDisplayName");
    if (name) name.textContent = user.full_name || user.username;

    const avatar = document.getElementById("userAvatar");
    if (avatar) avatar.textContent = (user.full_name || user.username || "?").charAt(0).toUpperCase();

    const badge = document.getElementById("userRoleBadge");
    if (badge) {
        badge.textContent = roleLabel(user);
        badge.className = `role-badge ${role}`;
    }

    const fisherName = document.getElementById("fisherName");
    if (fisherName) fisherName.value = user.full_name || "";

    const contact = document.getElementById("contactPhone");
    if (contact && !contact.value) contact.value = user.phone || "";

    renderSettings();
}

function openAuthenticatedApp(user) {
    document.getElementById("authScreen")?.classList.add("hidden");
    document.getElementById("appShell")?.classList.remove("hidden");

    applyRoleToPage(user);

    // Always start on Home
    showPage("home", document.querySelector('#sideNav button[data-page="home"]'));

    renderPrices();
    renderBuyers();
    updateDashboard();

    if (user.role === "seller") {
        loadReportsFromServer();
    }

    loadListings();
}

function logout(skipConfirm) {
    if (!skipConfirm && !confirm(t("settings.logoutConfirm", "Are you sure you want to log out?"))) {
        return;
    }

    localStorage.removeItem(AUTH_TOKEN_KEY);
    currentUser = null;
    reports = [];
    marketListings = [];
    delete document.body.dataset.role;

    document.getElementById("appShell")?.classList.add("hidden");
    document.getElementById("authScreen")?.classList.remove("hidden");

    document.getElementById("loginForm")?.reset();
    document.getElementById("contactPhone") && (document.getElementById("contactPhone").value = "");

    showLogin();
}

// When the page opens: if there is a saved login, use it
async function checkAuthSession() {
    if (!getAuthToken()) {
        showLogin();
        return;
    }

    try {
        const { user } = await apiRequest("/api/auth/me");
        enterApp(user);
    } catch (error) {
        if (error.status === 401) {
            localStorage.removeItem(AUTH_TOKEN_KEY);
            showLogin();
        } else {
            showLogin();
            showLoginError(error.message);
        }
    }
}


/* =====================================
   SETTINGS: ACCOUNT, THEME, LANGUAGE, PASSWORD
===================================== */

function openSettings() {
    showPage("settings", document.querySelector('#sideNav button[data-page="settings"]'));
}

function renderSettings() {
    const user = currentUser;
    if (!user) return;

    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };

    setText("settingsAvatar", (user.full_name || user.username || "?").charAt(0).toUpperCase());
    setText("settingsName", user.full_name || user.username);

    const role = document.getElementById("settingsRole");
    if (role) {
        role.textContent = roleLabel(user);
        role.className = `role-badge ${user.role}`;
    }

    const rows = [
        [t("settings.username", "Username"), "@" + user.username],
        [t("reg.email", "Email Address"), user.email],
        [t("reg.mobile", "Mobile Number"), user.phone],
        [t("pending.location", "Location"), [user.barangay, user.municipality].filter(Boolean).join(", ")]
    ];

    if (user.role === "buyer" && user.business_name) {
        rows.push([t("reg.business", "Store / Business Name"), user.business_name]);
    }

    if (user.role === "seller") {
        rows.push([t("pending.fishr", "FishR No."), user.fishr_number]);
        if (user.boat_name) rows.push([t("reg.boat", "Boat Name"), user.boat_name]);
        rows.push([t("pending.validId", "Valid ID"), user.has_valid_id
            ? "✔ " + t(SELLER_ID_TYPES.find(([v]) => v === user.id_type)?.[1] || "", user.id_type || "")
            : t("pending.noId", "Not uploaded yet")]);
    }

    const list = document.getElementById("settingsDetails");
    if (list) {
        list.innerHTML = rows.map(([label, value]) =>
            `<dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value || "—")}</dd>`
        ).join("");
    }
}

function getTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function setTheme(theme) {
    const value = theme === "dark" ? "dark" : "light";

    document.documentElement.dataset.theme = value;
    try { localStorage.setItem(THEME_KEY, value); } catch (e) {}

    document.querySelectorAll("[data-set-theme]").forEach(button => {
        button.classList.toggle("active", button.dataset.setTheme === value);
        button.setAttribute("aria-pressed", button.dataset.setTheme === value);
    });

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = value === "dark" ? "#0f1b26" : "#079bd5";
}

document.querySelectorAll("[data-set-theme]").forEach(button => {
    button.addEventListener("click", () => setTheme(button.dataset.setTheme));
});

// Called by i18n.js after the language changes
function refreshTranslatedContent() {
    fillSharedSelects();
    applyRegisterRole();

    if (currentUser) {
        if (document.getElementById("pendingPanel") && !document.getElementById("pendingPanel").classList.contains("hidden")) {
            showPendingScreen(currentUser);
        } else {
            applyRoleToPage(currentUser);
        }
    }

    if (typeof renderMarket === "function") {
        renderMarket();
        renderHomeListings();
        renderReports();
    }

    updateTopbarTitle();
}

document.getElementById("changePasswordForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const message = document.getElementById("passwordMessage");
    const current = document.getElementById("currentPassword").value;
    const next = document.getElementById("newPassword").value;
    const confirmValue = document.getElementById("newPasswordConfirm").value;

    message.className = "settings-message";

    if (next !== confirmValue) {
        message.textContent = t("err.passwordMatch", "Passwords do not match.");
        message.classList.add("error");
        return;
    }

    const button = event.submitter;
    if (button) button.disabled = true;

    try {
        await apiRequest("/api/auth/change-password", {
            method: "POST",
            body: { currentPassword: current, newPassword: next }
        });

        event.target.reset();
        message.textContent = t("settings.passwordSaved", "Your password has been changed.");
        message.classList.add("success");
    } catch (error) {
        message.textContent = error.message;
        message.classList.add("error");
    } finally {
        if (button) button.disabled = false;
    }
});

function updateTopbarTitle() {
    const active = document.querySelector("#sideNav button.active [data-i18n]");
    const title = document.getElementById("topbarTitle");
    if (title) title.textContent = active ? active.textContent.trim() : "FishMarket Connect";
}


function initializeAuthentication() {
    document.getElementById("loginForm")?.addEventListener("submit", loginAccount);
    document.getElementById("registerForm")?.addEventListener("submit", registerAccount);

    document.querySelectorAll('input[name="registerRole"]').forEach(input => {
        input.addEventListener("change", () => {
            applyRegisterRole();
            clearAuthErrors();
        });
    });

    setTheme(getTheme());
    fillSharedSelects();
    applyRegisterRole();
}

initializeAuthentication();


/* =====================================
   FISH PRICE DATA
===================================== */

const fishPrices = [
    {fish:"Bangus", market:"Mamburao", price:220, status:"Regional reference"},
    {fish:"Tilapia", market:"Mamburao", price:120, status:"Regional reference"},
    {fish:"Galunggong", market:"Mamburao", price:215, status:"PSA provincial average"},
    {fish:"Alumahan", market:"Mamburao", price:280, status:"BFAR reference"},
    {fish:"Tambakol", market:"Mamburao", price:300, status:"Pending market price"},
    {fish:"Tulingan", market:"Mamburao", price:220, status:"Pending market price"},
    {fish:"Lapu-lapu", market:"Mamburao", price:520, status:"Pending market price"},
    {fish:"Pusit", market:"Mamburao", price:200, status:"Pending market price"},

    {fish:"Bangus", market:"Sablayan", price:220, status:"Regional reference"},
    {fish:"Tilapia", market:"Sablayan", price:120, status:"Regional reference"},
    {fish:"Galunggong", market:"Sablayan", price:215, status:"Provincial reference"},
    {fish:"Alumahan", market:"Sablayan", price:280, status:"BFAR reference"},
    {fish:"Tambakol", market:"Sablayan", price:300, status:"Pending market price"},
    {fish:"Tulingan", market:"Sablayan", price:220, status:"Pending market price"},
    {fish:"Lapu-lapu", market:"Sablayan", price:500, status:"Pending market price"},
    {fish:"Pusit", market:"Sablayan", price:200, status:"Pending market price"},

    {fish:"Bangus", market:"San Jose", price:220, status:"Regional reference"},
    {fish:"Tilapia", market:"San Jose", price:120, status:"Regional reference"},
    {fish:"Galunggong", market:"San Jose", price:215, status:"Provincial reference"},
    {fish:"Alumahan", market:"San Jose", price:280, status:"BFAR reference"},
    {fish:"Tambakol", market:"San Jose", price:300, status:"Regional reference - verify locally"},
    {fish:"Tulingan", market:"San Jose", price:200, status:"Estimated - verify locally"},
    {fish:"Lapu-lapu", market:"San Jose", price:500, status:"Reference price - verify locally"},
    {fish:"Pusit", market:"San Jose", price:180, status:"Historical local reference - verify current price"},

    {fish:"Bangus", market:"Batangas", price:240, status:"DA regional reference"},
    {fish:"Tilapia", market:"Batangas", price:160, status:"DA regional reference"},
    {fish:"Galunggong", market:"Batangas", price:255, status:"PSA Batangas reference"},
    {fish:"Alumahan", market:"Batangas", price:280, status:"BFAR reference"},
    {fish:"Tambakol", market:"Batangas", price:340, status:"Public market comparison"},
    {fish:"Tulingan", market:"Batangas", price:190, status:"Public market comparison"},
    {fish:"Lapu-lapu", market:"Batangas", price:500, status:"Public market comparison"},
    {fish:"Pusit", market:"Batangas", price:250, status:"Public market comparison"}
];


/* =====================================
   BUYERS
===================================== */


// Load administrator-managed price overrides shared through localStorage.
try {
    const adminPriceOverrides = JSON.parse(
        localStorage.getItem("fishMarketPriceOverrides") || "{}"
    );

    fishPrices.forEach(item => {
        const key = `${item.fish}::${item.market}`;
        const override = adminPriceOverrides[key];

        if (override && Number(override.price) > 0) {
            item.price = Number(override.price);
            item.status = override.status || "Admin updated";
        }
    });
} catch (error) {
    console.warn("Could not load administrator price overrides.", error);
}

const buyers = [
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

try {
    const savedStatuses = JSON.parse(
        localStorage.getItem("buyerStatuses") || "null"
    );

    if (savedStatuses) {
        buyers.forEach(buyer => {
            if (
                savedStatuses[buyer.name] === "Available" ||
                savedStatuses[buyer.name] === "Unavailable"
            ) {
                buyer.status = savedStatuses[buyer.name];
            }
        });
    }
} catch (error) {
    console.log("Could not load buyer statuses.");
}

function saveBuyerStatuses() {
    const statuses = {};

    buyers.forEach(buyer => {
        statuses[buyer.name] = buyer.status;
    });

    localStorage.setItem(
        "buyerStatuses",
        JSON.stringify(statuses)
    );
}

function getAvailableBuyers() {
    return buyers.filter(
        buyer => buyer.status === "Available"
    );
}


/* =====================================
   REPORTS (SELLER) AND FRESH CATCH (BUYER)
   Data comes from Supabase through the backend.
===================================== */

let reports = [];         // the logged-in seller's own catch reports
let marketListings = [];  // available fish from verified sellers

// Seller: load my own catch reports
async function loadReportsFromServer() {
    try {
        const serverReports = await apiRequest("/api/reports");

        reports = Array.isArray(serverReports) ? serverReports : [];

        renderReports();
        renderAnalytics();
        updateDashboard();
    } catch (error) {
        console.warn("Could not load reports:", error.message);
    }
}

// Seller: save one new catch report
async function submitReportToServer(report) {
    return apiRequest("/api/reports", {
        method: "POST",
        body: report
    });
}

// Seller: mark as sold / available, or delete
async function setReportAvailability(id, isAvailable) {
    try {
        const updated = await apiRequest(`/api/reports/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: { isAvailable }
        });

        reports = reports.map(r => String(r.id) === String(id) ? updated : r);

        renderReports();
        renderAnalytics();
        loadListings();
    } catch (error) {
        alert(error.message);
    }
}

async function deleteMyReport(id) {
    if (!confirm(t("report.deleteConfirm", "Delete this catch report?"))) return;

    try {
        await apiRequest(`/api/reports/${encodeURIComponent(id)}`, { method: "DELETE" });

        reports = reports.filter(r => String(r.id) !== String(id));

        renderReports();
        renderAnalytics();
        updateDashboard();
        loadListings();
    } catch (error) {
        alert(error.message);
    }
}

// Everyone: load fish posted by verified sellers
async function loadListings() {
    try {
        const data = await apiRequest("/api/listings");
        marketListings = Array.isArray(data) ? data : [];
    } catch (error) {
        console.warn("Could not load fresh catch:", error.message);
        marketListings = [];
    }

    renderMarket();
    renderHomeListings();
}

function formatPeso(value) {
    return "₱" + Number(value || 0).toLocaleString("en-PH", {
        maximumFractionDigits: 2
    });
}

function formatListingDate(value) {
    if (!value) return "Date not recorded";

    const date = new Date(`${value}T00:00:00`);

    return isNaN(date)
        ? value
        : date.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

function listingCardHTML(item) {
    const seller = item.seller || {};
    const place = [seller.barangay, seller.municipality].filter(Boolean).join(", ");

    return `
        <article class="listing-card">
            ${item.photoUrl
                ? `<a class="listing-photo" href="${escapeHTML(item.photoUrl)}" target="_blank" rel="noopener">
                       <img src="${escapeHTML(item.photoUrl)}" alt="Photo of ${escapeHTML(item.species)}" loading="lazy">
                   </a>`
                : `<div class="listing-photo no-photo"><span>🐟</span><small>${t("market.noPhoto", "No photo yet")}</small></div>`}

            <div class="listing-top">
                <div>
                    <span class="listing-species">${escapeHTML(item.species)}</span>
                    <h3>${t("market.kgAvailable", "{kg} kg available", { kg: Number(item.quantity).toLocaleString("en-PH") })}</h3>
                </div>
                <div class="listing-price">
                    <strong>${formatPeso(item.price)}</strong>
                    <small>${t("market.perKilo", "per kilo")}</small>
                </div>
            </div>

            <div class="listing-seller">
                <div class="seller-avatar">${escapeHTML((seller.fullName || "?").charAt(0))}</div>
                <div>
                    <strong>${escapeHTML(seller.fullName || item.name || "Seller")}</strong>
                    ${seller.verified ? `<span class="verified-badge">${t("role.seller", "✔ Verified Seller")}</span>` : ""}
                </div>
            </div>

            <ul class="listing-meta">
                <li>📍 ${escapeHTML(place || t("market.noLocation", "Location not set"))}</li>
                <li>🗓️ ${t("market.caught", "Caught")} ${escapeHTML(formatListingDate(item.date))}</li>
                ${seller.boatName ? `<li>🚤 ${escapeHTML(seller.boatName)}</li>` : ""}
                <li>🏪 ${t("market.sellingAt", "Selling at:")} ${escapeHTML(item.location || "—")}</li>
            </ul>

            ${item.notes ? `<p class="listing-notes">“${escapeHTML(item.notes)}”</p>` : ""}

            ${item.contactPhone ? `
                <div class="listing-actions">
                    <a class="btn-primary" href="tel:${escapeHTML(item.contactPhone)}">📞 ${t("market.call", "Call")}</a>
                    <a class="btn-outline" href="sms:${escapeHTML(item.contactPhone)}">💬 ${t("market.text", "Text")}</a>
                </div>
            ` : ""}

        </article>
    `;
}

function renderMarket() {
    const list = document.getElementById("marketList");
    if (!list) return;

    const search = (document.getElementById("marketSearch")?.value || "").toLowerCase();
    const species = document.getElementById("marketSpecies")?.value || "";
    const town = document.getElementById("marketTown")?.value || "";

    const filtered = marketListings.filter(item => {
        const seller = item.seller || {};
        const text = [
            item.species, item.location, item.notes,
            seller.fullName, seller.barangay, seller.municipality
        ].join(" ").toLowerCase();

        return (!search || text.includes(search)) &&
            (!species || item.species === species) &&
            (!town || seller.municipality === town);
    });

    const count = document.getElementById("marketCount");
    if (count) {
        count.textContent = t(filtered.length === 1 ? "market.count1" : "market.countN", "{n} listings", { n: filtered.length });
    }

    list.innerHTML = filtered.length
        ? filtered.map(listingCardHTML).join("")
        : `<div class="empty-state">
               <span>🐟</span>
               <p>${marketListings.length
                   ? t("market.noMatch", "No fish matches your search.")
                   : t("market.empty", "No fresh catch posted yet. Check again later!")}</p>
           </div>`;
}

function renderHomeListings() {
    const container = document.getElementById("homeListings");

    if (container) {
        container.innerHTML = marketListings.length
            ? marketListings.slice(0, 3).map(listingCardHTML).join("")
            : `<div class="empty-state"><span>🐟</span><p>${t("market.empty", "No fresh catch posted yet. Check again later!")}</p></div>`;
    }

    const listingCount = document.getElementById("listingCount");
    if (listingCount) listingCount.textContent = marketListings.length;

    const sellerCount = document.getElementById("verifiedSellerCount");
    if (sellerCount) {
        sellerCount.textContent = new Set(marketListings.map(item => item.sellerId)).size;
    }

    const lowest = marketListings.reduce(
        (best, item) => (!best || item.price < best.price ? item : best),
        null
    );

    const bestPrice = document.getElementById("bestListingPrice");
    const bestFish = document.getElementById("bestListingFish");
    if (bestPrice) bestPrice.textContent = lowest ? formatPeso(lowest.price) : "₱0";
    if (bestFish) bestFish.textContent = lowest ? `${lowest.species} / kg` : t("home.noListings", "No listings yet");
}

function openMarket() {
    showPage("market", document.querySelector('#sideNav button[data-page="market"]'));
}

["marketSearch", "marketSpecies", "marketTown"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", renderMarket);
});

// Buttons on "My Submitted Reports"
document.getElementById("myReports")?.addEventListener("click", event => {
    const button = event.target.closest("[data-report-action]");
    if (!button) return;

    const id = button.dataset.reportId;

    if (button.dataset.reportAction === "toggle") {
        setReportAvailability(id, button.dataset.available !== "true");
    }

    if (button.dataset.reportAction === "delete") {
        deleteMyReport(id);
    }
});
 /* =====================================================
   REGIONAL FISH CATCH REPORTS
   Mamburao, Sablayan, San Jose, Batangas
   Weekly, Monthly, Yearly
   SIMULATED SAMPLE DATA FOR 2025
===================================================== */

const MAMBURAO_REPORTS_KEY = "fishMarketRegionalReports2025_v2";

const mamburaoFishTypes = [
    { species: "Galunggong", price: 120 },
    { species: "Tamban", price: 90 },
    { species: "Bangus", price: 180 },
    { species: "Tilapia", price: 130 },
    { species: "Alumahan", price: 200 },
    { species: "Tuna", price: 220 }
];

/*
   PUBLICLY DOCUMENTED FISHERFOLK /
   ASSOCIATION REPRESENTATIVES

   These names are sample references, not a verified
   registry of individual fish catch contributors.
*/

const mamburaoFisherfolk = [
    // MAMBURAO, OCCIDENTAL MINDORO
    {
        name: "Eric Christian D. Custodio",
        location: "Mamburao"
    },
    {
        name: "Samuel P. Flores",
        location: "Mamburao"
    },
    {
        name: "Erik L. Teguihanon",
        location: "Mamburao"
    },

    // SABLAYAN, OCCIDENTAL MINDORO
    {
        name: "Ryan Acosta",
        location: "Sablayan"
    },

    // SAN JOSE, OCCIDENTAL MINDORO
    {
        name: "Eduardo Santesteban",
        location: "San Jose"
    },
    {
        name: "Renato R. Oquindo",
        location: "San Jose"
    },

    // BATANGAS
    {
        name: "Orlando Perez",
        location: "Batangas"
    },
    {
        name: "Landilo Magboo",
        location: "Batangas"
    },
    {
        name: "Silverio Bilaro",
        location: "Batangas"
    },
    {
        name: "Nasiano Dudas",
        location: "Batangas"
    },
    {
        name: "Nemesio Balmes",
        location: "Batangas"
    },
    {
        name: "Dalmacio Dote",
        location: "Batangas"
    },
    {
        name: "Nanding G. Daguis",
        location: "Batangas"
    },
    {
        name: "Loreto Arellano",
        location: "Batangas"
    },
    {
        name: "Faustino Abella",
        location: "Batangas"
    },
    {
        name: "Tranquilino Mariano",
        location: "Batangas"
    },
    {
        name: "Ervin Doremon",
        location: "Batangas"
    },
    {
        name: "Rolando Mendoza",
        location: "Batangas"
    },
    {
        name: "Eufronio C. Baylon",
        location: "Batangas"
    },
    {
        name: "Ronald Ebora",
        location: "Batangas"
    },
    {
        name: "Wilmer Gualberto",
        location: "Batangas"
    },
    {
        name: "Reine Garcia",
        location: "Batangas"
    }
];

const mamburaoBuyers = [
    "D&L Seafoods",
    "Mamburao Public Market",
    "Mathy Fish Buyer",
    "Ricky Fish Buyer",
    "Sitio Aroma Fishing Port",
    "Local Fish Vendors"
];


/* =====================================================
   GENERATE SAMPLE REPORTS
===================================================== */

function generateMamburaoReports() {
    const savedReports = localStorage.getItem(MAMBURAO_REPORTS_KEY);

    if (savedReports) {
        try {
            return JSON.parse(savedReports);
        } catch (error) {
            console.error("Unable to read saved reports:", error);
        }
    }

    const reports = [];

    for (let month = 0; month < 12; month++) {
        for (let week = 0; week < 4; week++) {
            for (let fishIndex = 0; fishIndex < 3; fishIndex++) {

                const fish = mamburaoFishTypes[
                    (month + week + fishIndex) % mamburaoFishTypes.length
                ];

                const fisherfolk = mamburaoFisherfolk[
                    (month * 12 + week * 3 + fishIndex) %
                    mamburaoFisherfolk.length
                ];

                const quantity =
                    80 + ((month * 37 + week * 23 + fishIndex * 41) % 220);

                const price = fish.price;
                const totalSales = quantity * price;
                const day = 1 + (week * 7);

                reports.push({
                    id: `REG-${month + 1}-${week + 1}-${fishIndex + 1}`,
                    fisherfolk: fisherfolk.name,
                    species: fish.species,
                    quantity: quantity,
                    price: price,
                    totalSales: totalSales,
                    location: fisherfolk.location,
                    buyer: mamburaoBuyers[
                        (month + week + fishIndex) % mamburaoBuyers.length
                    ],
                    date: new Date(2025, month, day)
                        .toISOString()
                        .split("T")[0]
                });
            }
        }
    }

    localStorage.setItem(
        MAMBURAO_REPORTS_KEY,
        JSON.stringify(reports)
    );

    return reports;
}

let mamburaoReports = generateMamburaoReports();


/* =====================================================
   DASHBOARD HTML
===================================================== */

function createMamburaoReportDashboard() {
    const analyticsPage = document.getElementById("analytics");

    if (!analyticsPage) {
        console.error("Analytics section was not found.");
        return;
    }

    const oldDashboard = document.getElementById("mamburao-report-dashboard");

    if (oldDashboard) {
        oldDashboard.remove();
    }

    const dashboard = document.createElement("div");

    dashboard.id = "mamburao-report-dashboard";

    dashboard.innerHTML = `
        <style>
            #mamburao-report-dashboard {
                width: 100%;
                padding: 20px;
                color: #172333;
                font-family: Arial, sans-serif;
            }

            #mamburao-report-dashboard .report-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-wrap: wrap;
                gap: 15px;
                margin-bottom: 22px;
            }

            #mamburao-report-dashboard h2 {
                font-size: 25px;
                margin-bottom: 6px;
            }

            #mamburao-report-dashboard .subtitle {
                color: #748294;
                font-size: 14px;
            }

            #mamburao-report-dashboard .report-controls {
                display: flex;
                gap: 10px;
                flex-wrap: wrap;
            }

            #mamburao-report-dashboard select,
            #mamburao-report-dashboard button {
                padding: 11px 14px;
                border: 1px solid #dce3eb;
                border-radius: 8px;
                background: white;
                font-size: 14px;
            }

            #mamburao-report-dashboard button {
                background: #079bd5;
                color: white;
                border: none;
                cursor: pointer;
            }

            #mamburao-report-dashboard .report-cards {
                display: grid;
                grid-template-columns: repeat(4, minmax(150px, 1fr));
                gap: 15px;
                margin-bottom: 22px;
            }

            #mamburao-report-dashboard .report-card {
                background: white;
                padding: 20px;
                border-radius: 12px;
                border: 1px solid #e6ebf1;
                box-shadow: 0 3px 12px rgba(0,0,0,.04);
            }

            #mamburao-report-dashboard .report-card p {
                color: #748294;
                font-size: 13px;
                margin-bottom: 12px;
            }

            #mamburao-report-dashboard .report-card h3 {
                font-size: 23px;
                overflow-wrap: anywhere;
            }

            #mamburao-report-dashboard .report-panel {
                background: white;
                border: 1px solid #e6ebf1;
                border-radius: 12px;
                padding: 20px;
                margin-bottom: 20px;
                box-shadow: 0 3px 12px rgba(0,0,0,.04);
            }

            #mamburao-report-dashboard .report-panel h3 {
                font-size: 18px;
                margin-bottom: 18px;
            }

            #mamburao-report-dashboard .report-table-wrapper {
                width: 100%;
                overflow-x: auto;
            }

            #mamburao-report-dashboard table {
                width: 100%;
                border-collapse: collapse;
                min-width: 850px;
            }

            #mamburao-report-dashboard th,
            #mamburao-report-dashboard td {
                padding: 13px;
                border-bottom: 1px solid #edf0f4;
                text-align: left;
                font-size: 13px;
                white-space: nowrap;
            }

            #mamburao-report-dashboard th {
                background: #f5f8fb;
                color: #526173;
            }

            #mamburao-report-dashboard .species-row {
                margin-bottom: 17px;
            }

            #mamburao-report-dashboard .species-info {
                display: flex;
                justify-content: space-between;
                margin-bottom: 7px;
                font-size: 13px;
            }

            #mamburao-report-dashboard .bar-background {
                width: 100%;
                height: 11px;
                background: #eaf0f5;
                border-radius: 20px;
                overflow: hidden;
            }

            #mamburao-report-dashboard .bar-fill {
                height: 100%;
                background: #079bd5;
                border-radius: 20px;
            }

            #mamburao-report-dashboard .sample-note {
                color: #748294;
                font-size: 12px;
                margin-top: 12px;
            }

            @media (max-width: 900px) {
                #mamburao-report-dashboard .report-cards {
                    grid-template-columns: repeat(2, 1fr);
                }
            }

            @media (max-width: 500px) {
                #mamburao-report-dashboard .report-cards {
                    grid-template-columns: 1fr;
                }
            }
        </style>

        <div class="report-header">
            <div>
                <h2>Fish Catch Reports</h2>
                <p class="subtitle">Regional Fish Production Analytics - 2025</p>
            </div>

            <div class="report-controls">
                <select id="mamburaoPeriodType">
                    <option value="weekly">Weekly</option>
                    <option value="monthly" selected>Monthly</option>
                    <option value="yearly">Yearly</option>
                </select>

                <select id="mamburaoPeriodValue">
                    <option value="all">All Months</option>
                </select>

                <button type="button" id="mamburaoPrintButton">
                    Print Report
                </button>
            </div>
        </div>

        <div class="report-cards">
            <div class="report-card">
                <p>Total Fish Catch</p>
                <h3 id="mamburaoTotalCatch">0 kg</h3>
            </div>

            <div class="report-card">
                <p>Total Sales</p>
                <h3 id="mamburaoTotalSales">₱0</h3>
            </div>

            <div class="report-card">
                <p>Average Price</p>
                <h3 id="mamburaoAveragePrice">₱0</h3>
            </div>

            <div class="report-card">
                <p>Total Records</p>
                <h3 id="mamburaoTotalRecords">0</h3>
            </div>
        </div>

        <div class="report-panel">
            <h3>Fish Production Summary - All Locations</h3>

            <div id="mamburaoLocationSummary"></div>

            <div id="mamburaoSpeciesChart"></div>

            <p class="sample-note">
                Note: These are simulated sample records for demonstration.
                Names are sample references and catch quantities are not verified
                official records.
            </p>
        </div>

        <div class="report-panel">
            <h3>Fish Catch Records</h3>

            <div class="report-table-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Fisherfolk</th>
                            <th>Location</th>
                            <th>Fish Species</th>
                            <th>Quantity</th>
                            <th>Price/Kg</th>
                            <th>Total Sales</th>
                            <th>Buyer</th>
                        </tr>
                    </thead>

                    <tbody id="mamburaoReportTable"></tbody>
                </table>
            </div>
        </div>
    `;

    analyticsPage.appendChild(dashboard);

    document.getElementById("mamburaoPeriodType")
        .addEventListener("change", updateMamburaoPeriodOptions);

    document.getElementById("mamburaoPeriodValue")
        .addEventListener("change", updateMamburaoDashboard);

    document.getElementById("mamburaoPrintButton")
        .addEventListener("click", printMamburaoReport);

    updateMamburaoPeriodOptions();
}


/* =====================================================
   PERIOD FILTER
===================================================== */

function updateMamburaoPeriodOptions() {
    const type = document.getElementById("mamburaoPeriodType").value;
    const select = document.getElementById("mamburaoPeriodValue");

    select.innerHTML = "";

    if (type === "weekly") {
        select.innerHTML = `
            <option value="all">All Weeks</option>
            <option value="1">Week 1</option>
            <option value="2">Week 2</option>
            <option value="3">Week 3</option>
            <option value="4">Week 4</option>
        `;
    }

    if (type === "monthly") {
        select.innerHTML = `
            <option value="all">All Months</option>
            <option value="0">January</option>
            <option value="1">February</option>
            <option value="2">March</option>
            <option value="3">April</option>
            <option value="4">May</option>
            <option value="5">June</option>
            <option value="6">July</option>
            <option value="7">August</option>
            <option value="8">September</option>
            <option value="9">October</option>
            <option value="10">November</option>
            <option value="11">December</option>
        `;
    }

    if (type === "yearly") {
        select.innerHTML = `<option value="2025">2025</option>`;
    }

    updateMamburaoDashboard();
}


/* =====================================================
   GET FILTERED REPORTS
===================================================== */

function getFilteredMamburaoReports() {
    const type = document.getElementById("mamburaoPeriodType").value;
    const value = document.getElementById("mamburaoPeriodValue").value;

    return mamburaoReports.filter(report => {
        const date = new Date(report.date + "T00:00:00");
        const month = date.getMonth();
        const week = Math.ceil(date.getDate() / 7);
        const year = date.getFullYear();

        if (type === "weekly") {
            return value === "all" || week === Number(value);
        }

        if (type === "monthly") {
            return value === "all" || month === Number(value);
        }

        if (type === "yearly") {
            return year === Number(value);
        }

        return true;
    });
}


/* =====================================================
   UPDATE DASHBOARD
===================================================== */

function updateMamburaoDashboard() {
    const reports = getFilteredMamburaoReports();

    const totalCatch = reports.reduce(
        (sum, report) => sum + Number(report.quantity), 0
    );

    const totalSales = reports.reduce(
        (sum, report) => sum + Number(report.totalSales), 0
    );

    const averagePrice = totalCatch > 0
        ? totalSales / totalCatch
        : 0;

    document.getElementById("mamburaoTotalCatch").textContent =
        totalCatch.toLocaleString("en-PH") + " kg";

    document.getElementById("mamburaoTotalSales").textContent =
        "₱" + totalSales.toLocaleString("en-PH", {
            maximumFractionDigits: 2
        });

    document.getElementById("mamburaoAveragePrice").textContent =
        "₱" + averagePrice.toFixed(2);

    document.getElementById("mamburaoTotalRecords").textContent =
        reports.length.toLocaleString("en-PH");

    renderMamburaoLocationSummary(reports);
    renderMamburaoSpeciesChart(reports);
    renderMamburaoReportTable(reports);
}


/* =====================================================
   LOCATION SUMMARY
===================================================== */

function renderMamburaoLocationSummary(reports) {
    const container = document.getElementById("mamburaoLocationSummary");

    const locations = {};

    reports.forEach(report => {
        if (!locations[report.location]) {
            locations[report.location] = 0;
        }

        locations[report.location] += Number(report.quantity);
    });

    container.innerHTML = Object.entries(locations).map(
        ([location, quantity]) => `
            <div class="species-row">
                <div class="species-info">
                    <strong>${location}</strong>
                    <span>${quantity.toLocaleString("en-PH")} kg</span>
                </div>
            </div>
        `
    ).join("");
}


/* =====================================================
   SPECIES CHART
===================================================== */

function renderMamburaoSpeciesChart(reports) {
    const container = document.getElementById("mamburaoSpeciesChart");

    const speciesTotals = {};

    reports.forEach(report => {
        speciesTotals[report.species] =
            (speciesTotals[report.species] || 0) +
            Number(report.quantity);
    });

    const entries = Object.entries(speciesTotals);

    const highest = Math.max(
        1,
        ...entries.map(entry => entry[1])
    );

    if (entries.length === 0) {
        container.innerHTML = "<p>No records available.</p>";
        return;
    }

    container.innerHTML = entries.map(([species, quantity]) => {
        const percentage = (quantity / highest) * 100;

        return `
            <div class="species-row">
                <div class="species-info">
                    <strong>${species}</strong>
                    <span>${quantity.toLocaleString("en-PH")} kg</span>
                </div>

                <div class="bar-background">
                    <div class="bar-fill" style="width:${percentage}%"></div>
                </div>
            </div>
        `;
    }).join("");
}


/* =====================================================
   REPORT TABLE
===================================================== */

function renderMamburaoReportTable(reports) {
    const tbody = document.getElementById("mamburaoReportTable");

    if (reports.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" style="text-align:center;">
                    No records found.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = reports.map(report => `
        <tr>
            <td>${report.date}</td>
            <td>${report.fisherfolk}</td>
            <td>${report.location}</td>
            <td>${report.species}</td>
            <td>${Number(report.quantity).toLocaleString("en-PH")} kg</td>
            <td>₱${Number(report.price).toLocaleString("en-PH")}</td>
            <td>₱${Number(report.totalSales).toLocaleString("en-PH")}</td>
            <td>${report.buyer}</td>
        </tr>
    `).join("");
}


/* =====================================================
   PRINT REPORT
===================================================== */

function printMamburaoReport() {
    const reports = getFilteredMamburaoReports();

    const totalCatch = reports.reduce(
        (sum, report) => sum + Number(report.quantity), 0
    );

    const totalSales = reports.reduce(
        (sum, report) => sum + Number(report.totalSales), 0
    );

    const rows = reports.map(report => `
        <tr>
            <td>${report.date}</td>
            <td>${report.fisherfolk}</td>
            <td>${report.location}</td>
            <td>${report.species}</td>
            <td>${report.quantity} kg</td>
            <td>₱${report.price}</td>
            <td>₱${report.totalSales.toLocaleString("en-PH")}</td>
            <td>${report.buyer}</td>
        </tr>
    `).join("");

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
        alert("Please allow pop-ups to print the report.");
        return;
    }

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Regional Fish Catch Reports</title>

            <style>
                body {
                    font-family: Arial, sans-serif;
                    padding: 25px;
                }

                h2, p {
                    text-align: center;
                }

                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 25px;
                }

                th, td {
                    border: 1px solid #ccc;
                    padding: 8px;
                    font-size: 12px;
                    text-align: left;
                }

                th {
                    background: #eaf3f8;
                }
            </style>
        </head>

        <body>
            <h2>Fish Catch Reports</h2>
            <p>Regional Fish Production Report - 2025</p>

            <h3>Total Fish Catch: ${totalCatch.toLocaleString("en-PH")} kg</h3>
            <h3>Total Sales: ₱${totalSales.toLocaleString("en-PH")}</h3>

            <table>
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Fisherfolk</th>
                        <th>Location</th>
                        <th>Species</th>
                        <th>Quantity</th>
                        <th>Price/Kg</th>
                        <th>Total Sales</th>
                        <th>Buyer</th>
                    </tr>
                </thead>

                <tbody>${rows}</tbody>
            </table>
        </body>
        </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
}


/* =====================================================
   START DASHBOARD
===================================================== */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        createMamburaoReportDashboard
    );
} else {
    createMamburaoReportDashboard();
}
/* =====================================
   HELPER FUNCTIONS
===================================== */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
        "&":"&amp;",
        "<":"&lt;",
        ">":"&gt;",
        '"':"&quot;",
        "'":"&#39;"
    })[c]);
}


/* =====================================
   PAGE NAVIGATION
===================================== */

function showPage(page, button) {
    document.querySelectorAll(".page").forEach(p => {
        p.classList.remove("active");
    });

    document.querySelectorAll("nav button").forEach(b => {
        b.classList.remove("active");
    });

    const selectedPage = document.getElementById(page);

    if (!selectedPage) return;

    selectedPage.classList.add("active");

    if (button) {
        button.classList.add("active");
    }

    if (page === "analytics") renderAnalytics();
    if (page === "report") renderReports();
    if (page === "prices") renderPrices();
    if (page === "buyers") renderBuyers();
    if (page === "settings") renderSettings();

    updateTopbarTitle();

    window.scrollTo({
        top:0,
        behavior:"smooth"
    });
}


/* =====================================
   MAP FUNCTIONS
===================================== */

function updateMap() {
    const mapSelect = document.getElementById("mapSelect");
    const mapFrame = document.getElementById("mapFrame");

    if (!mapSelect || !mapFrame) return;

    mapFrame.src =
        "https://www.google.com/maps?q=" +
        encodeURIComponent(mapSelect.value) +
        "&output=embed";
}

function openMap() {
    const mapButton = document.querySelector(
        'nav button[onclick*="map"]'
    );

    showPage("map", mapButton);
    updateMap();
}

function getBuyerMapURL(buyer) {
    const location =
        buyer.name + ", " +
        buyer.address +
        ", Mamburao, Occidental Mindoro, Philippines";

    return "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(location);
}

function openBuyerLocation(index) {
    const buyer = buyers[index];

    if (!buyer) return;

    const mapButton = document.querySelector(
        'nav button[onclick*="map"]'
    );

    showPage("map", mapButton);

    const mapFrame = document.getElementById("mapFrame");

    if (mapFrame) {
        const location =
            buyer.name + ", " +
            buyer.address +
            ", Mamburao, Occidental Mindoro, Philippines";

        mapFrame.src =
            "https://www.google.com/maps?q=" +
            encodeURIComponent(location) +
            "&output=embed";
    }

    renderAvailableBuyerMapList();
}

function renderAvailableBuyerMapList() {
    const mapFrame = document.getElementById("mapFrame");

    if (!mapFrame) return;

    let buyerMapList = document.getElementById("buyerMapList");

    if (!buyerMapList) {
        buyerMapList = document.createElement("div");
        buyerMapList.id = "buyerMapList";
        mapFrame.insertAdjacentElement("afterend", buyerMapList);
    }

    const availableBuyers = getAvailableBuyers();

    if (availableBuyers.length === 0) {
        buyerMapList.innerHTML = `
            <h3>Available Buyers</h3>
            <p>No buyers are currently marked as available.</p>
        `;
        return;
    }

    buyerMapList.innerHTML = `
        <h3 style="margin-top:20px;">
            Available Buyers (${availableBuyers.length})
        </h3>

        ${availableBuyers.map(buyer => `
            <div class="buyer-card">
                <h3>${escapeHTML(buyer.name)}</h3>
                <p>📍 ${escapeHTML(buyer.address)}</p>
                <p>${escapeHTML(buyer.type)}</p>

                <p style="color:#20bd69;font-weight:bold;">
                    ● Available
                </p>

                <a
                    href="${getBuyerMapURL(buyer)}"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    View on Google Maps
                </a>
            </div>
        `).join("")}
    `;
}


/* =====================================
   FISH PRICE DASHBOARD
   UPDATED LOCATION CARD VERSION
===================================== */

function renderPrices() {
    const searchInput = document.getElementById("priceSearch");
    const fishFilter = document.getElementById("fishFilter");
    const marketFilter = document.getElementById("marketFilter");
    const priceList = document.getElementById("priceList");

    if (!priceList) return;

    const search = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    const fish = fishFilter
        ? fishFilter.value
        : "all";

    const market = marketFilter
        ? marketFilter.value
        : "all";

    /*
       IMPORTANT:
       Hindi na pinapalitan ang buong priceList.
       Sa bawat location card lang ilalagay ang fish rows.
    */

    const locationCards = priceList.querySelectorAll(
        ".price-location-card"
    );

    // Kung wala ang location-card HTML, huwag sirain ang existing layout.
    if (!locationCards.length) {
        console.warn(
            "Location cards were not found. Check the price dashboard HTML."
        );
        return;
    }

    let totalVisible = 0;

    locationCards.forEach(card => {
        const location = card.dataset.location;

        const fishContainer = card.querySelector(
            ".location-fish-list"
        );

        if (!fishContainer) return;

        const filteredFish = fishPrices.filter(item => {
            const matchesLocation = item.market === location;

            const matchesSearch =
                item.fish.toLowerCase().includes(search) ||
                item.market.toLowerCase().includes(search);

            const matchesFish =
                fish === "all" || item.fish === fish;

            const matchesMarket =
                market === "all" || item.market === market;

            return (
                matchesLocation &&
                matchesSearch &&
                matchesFish &&
                matchesMarket
            );
        });

        totalVisible += filteredFish.length;

        fishContainer.innerHTML = filteredFish.length
            ? filteredFish.map(item => `
                <div class="location-fish-row">

                    <div class="location-fish-info">
                        <h4 class="fish-name">
                            ${escapeHTML(item.fish)}
                        </h4>

                        <small class="fish-status">
                            ${escapeHTML(item.status)}
                        </small>
                    </div>

                    <div class="location-fish-price">
                        ₱${Number(item.price).toLocaleString("en-PH")}/kg
                    </div>

                </div>
            `).join("")
            : `
                <p class="no-fish-results">
                    No fish prices found.
                </p>
            `;

        // Itago ang location card kapag walang matching result.
        card.style.display = filteredFish.length ? "" : "none";
    });

    // Update last updated text, kung mayroon sa HTML.
    const lastUpdated = document.getElementById("lastUpdated");

    if (lastUpdated) {
        lastUpdated.textContent =
            "Last updated: " +
            new Date().toLocaleString("en-PH", {
                dateStyle:"medium",
                timeStyle:"short"
            });
    }

    // Optional result counter, kung mayroon sa HTML.
    const priceResultCount =
        document.getElementById("priceResultCount");

    if (priceResultCount) {
        priceResultCount.textContent =
            totalVisible + " fish prices found";
    }
}


/* =====================================
   PRICE FILTER EVENTS
===================================== */

document.getElementById("priceSearch")
    ?.addEventListener("input", renderPrices);

document.getElementById("fishFilter")
    ?.addEventListener("change", renderPrices);

document.getElementById("marketFilter")
    ?.addEventListener("change", renderPrices);


/* =====================================
   BUYERS
===================================== */

function renderBuyers() {
    const buyerSearch = document.getElementById("buyerSearch");
    const buyerList = document.getElementById("buyerList");

    if (!buyerSearch || !buyerList) return;

    const search = buyerSearch.value.toLowerCase();

    const filtered = buyers
        .map((buyer, index) => ({
            ...buyer,
            originalIndex:index
        }))
        .filter(b =>
            b.name.toLowerCase().includes(search) ||
            b.address.toLowerCase().includes(search)
        );

    buyerList.innerHTML = filtered.length
        ? filtered.map(b => `
            <div class="buyer-card">
                <h3>${escapeHTML(b.name)}</h3>

                <p>📍 ${escapeHTML(b.address)}</p>
                <p>${escapeHTML(b.type)}</p>

                <p>
                    Status:
                    <strong style="
                        color:${b.status === "Available" ? "#20bd69" : "#e74c3c"};
                    ">
                        ${b.status}
                    </strong>
                </p>

               

                <button onclick="openBuyerLocation(${b.originalIndex})">
                    View Location
                </button>
            </div>
        `).join("")
        : "<p>No buyers found.</p>";
}

function toggleBuyerStatus(index) {
    const buyer = buyers[index];

    if (!buyer) return;

    buyer.status =
        buyer.status === "Available"
            ? "Unavailable"
            : "Available";

    saveBuyerStatuses();

    renderBuyers();
    updateDashboard();

    if (document.getElementById("buyerMapList")) {
        renderAvailableBuyerMapList();
    }
}

document.getElementById("buyerSearch")
    ?.addEventListener("input", renderBuyers);


/* =====================================
   CATCH REPORT FORM
===================================== */

const catchDateInput = document.getElementById("catchDate");

if (catchDateInput) {
    const today = new Date();

    catchDateInput.value =
        today.getFullYear() + "-" +
        String(today.getMonth() + 1).padStart(2, "0") + "-" +
        String(today.getDate()).padStart(2, "0");
}

/* =====================================
   CATCH PHOTO (SELLER)
   The photo is made smaller in the browser before upload,
   so it is quick to send even on mobile data.
===================================== */

let selectedCatchPhoto = ""; // data URL of the resized photo


function clearCatchPhoto() {
    selectedCatchPhoto = "";

    const input = document.getElementById("catchPhoto");
    if (input) input.value = "";

    document.getElementById("photoPreview")?.classList.add("hidden");
    document.getElementById("photoDrop")?.classList.remove("hidden");
}

document.getElementById("catchPhoto")?.addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
        alert(t("err.chooseImage", "Please choose a picture file."));
        clearCatchPhoto();
        return;
    }

    if (file.size > 20 * 1024 * 1024) {
        alert(t("err.tooBig", "This picture is too big. Please choose a smaller photo."));
        clearCatchPhoto();
        return;
    }

    try {
        selectedCatchPhoto = await resizeImageFile(file);

        document.getElementById("photoPreviewImg").src = selectedCatchPhoto;
        document.getElementById("photoPreview")?.classList.remove("hidden");
        document.getElementById("photoDrop")?.classList.add("hidden");
    } catch (error) {
        alert(error.message);
        clearCatchPhoto();
    }
});

document.getElementById("photoRemove")?.addEventListener("click", clearCatchPhoto);

document.getElementById("catchForm")
    ?.addEventListener("submit", async function(e) {
        e.preventDefault();

        const buyerName =
            document.getElementById("sellingLocation").value;

        const selectedBuyer = buyers.find(
            b => b.name === buyerName
        );

        const report = {
            id:Date.now(),

            name:
                currentUser?.full_name ||
                document.getElementById("fisherName").value.trim(),

            species:
                document.getElementById("species").value,

            quantity:
                Number(document.getElementById("quantity").value),

            price:
                Number(document.getElementById("sellingPrice").value),

            location:buyerName,

            address:selectedBuyer
                ? selectedBuyer.address
                : "Address not available",

            date:
                document.getElementById("catchDate").value,

            notes:
                document.getElementById("notes").value.trim(),

            photo: selectedCatchPhoto || undefined,

            contactPhone:
                document.getElementById("contactPhone").value.trim()
        };

        if (
            report.quantity <= 0 ||
            report.price <= 0 ||
            !report.name ||
            !report.species ||
            !report.location ||
            !report.date
        ) {
            alert(t("err.fields", "Please complete all fields correctly."));
            return;
        }

        const submitButton = this.querySelector('[type="submit"]');
        if (submitButton) submitButton.disabled = true;

        try {
            // Save to Supabase; use the saved copy (it has the real id)
            const savedReport = await submitReportToServer(report);
            reports.unshift(savedReport);
            loadListings();
        } catch (error) {
            console.error("Could not save report to Supabase:", error);
            alert(
                t("report.saveError", "Could not save the report.") + "\n\n" + error.message
            );
            return;
        } finally {
            if (submitButton) submitButton.disabled = false;
        }

        alert(t("report.saved", "Your catch was posted! Buyers can now see it on Fresh Catch."));

        this.reset();
        clearCatchPhoto();

        if (currentUser) {
            document.getElementById("fisherName").value = currentUser.full_name || "";
            document.getElementById("contactPhone").value = currentUser.phone || "";
        }

        const today = new Date();

        document.getElementById("catchDate").value =
            today.getFullYear() + "-" +
            String(today.getMonth() + 1).padStart(2, "0") + "-" +
            String(today.getDate()).padStart(2, "0");

        renderReports();
        renderAnalytics();
        updateDashboard();

        const analyticsButton = document.querySelector(
            'nav button[onclick*="analytics"]'
        );

        showPage("analytics", analyticsButton);
    });


/* =====================================
   REPORT DISPLAY
===================================== */
 
function renderReports() {
    const container = document.getElementById("myReports");

    if (!container) return;

    container.innerHTML = reports.length
        ? reports.map(r => {
            const available = r.isAvailable !== false;

            return `
            <div class="report-item ${available ? "" : "is-sold"} ${r.photoUrl ? "has-photo" : ""}">
                ${r.photoUrl ? `
                    <a class="report-photo" href="${escapeHTML(r.photoUrl)}" target="_blank" rel="noopener">
                        <img src="${escapeHTML(r.photoUrl)}" alt="Photo of ${escapeHTML(r.species)}" loading="lazy">
                    </a>
                ` : ""}
                <div class="report-item-head">
                    <h3>
                        ${escapeHTML(r.species)} - ${r.quantity} kg
                    </h3>
                    <span class="status-pill ${available ? "available" : "sold"}">
                        ${available ? t("report.available", "Available to buyers") : t("report.sold", "Sold")}
                    </span>
                </div>

                <p>${t("report.sellingAt", "Selling at")}: ${escapeHTML(r.location)}</p>
                ${r.contactPhone ? `<p>${t("report.contactShort", "Contact")}: ${escapeHTML(r.contactPhone)}</p>` : ""}

                <p>
                    ${t("report.addressL", "Address")}: ${escapeHTML(r.address || t("report.noAddress", "Address not available"))}
                </p>

                <p>${t("report.priceL", "Price")}: ₱${Number(r.price).toLocaleString()}/kg</p>
                <p>${t("report.dateL", "Date")}: ${escapeHTML(r.date)}</p>

                <p>
                    ${t("report.totalL", "Total")}: ₱${(r.quantity * r.price).toLocaleString()}
                </p>

                ${r.notes ? `
                    <p>${t("report.notesL", "Notes")}: ${escapeHTML(r.notes)}</p>
                ` : ""}

                <div class="report-actions">
                    <button type="button" class="btn-outline"
                            data-report-action="toggle"
                            data-report-id="${escapeHTML(r.id)}"
                            data-available="${available}">
                        ${available ? t("report.markSold", "Mark as Sold") : t("report.markAvailable", "Mark as Available")}
                    </button>
                    <button type="button" class="btn-danger"
                            data-report-action="delete"
                            data-report-id="${escapeHTML(r.id)}">
                        ${t("common.delete", "Delete")}
                    </button>
                </div>
            </div>
        `;
        }).join("")
        : `<p class="muted-text">${t("report.none", "You have not posted any catch yet.")}</p>`;
}



/* =====================================
   ANALYTICS
===================================== */

function renderAnalytics() {
    const totalKg = reports.reduce(
        (sum, r) => sum + Number(r.quantity || 0), 0
    );

    const totalSales = reports.reduce(
        (sum, r) => sum + (Number(r.quantity || 0) * Number(r.price || 0)), 0
    );

    const average = reports.length
        ? reports.reduce((sum, r) => sum + Number(r.price || 0), 0) / reports.length
        : 0;

    const analyticsCatch = document.getElementById("analyticsCatch");
    const analyticsReports = document.getElementById("analyticsReports");
    const averagePrice = document.getElementById("averagePrice");
    const totalSalesElement = document.getElementById("totalSales");

    if (analyticsCatch) analyticsCatch.textContent = totalKg + " kg";
    if (analyticsReports) analyticsReports.textContent = reports.length;
    if (averagePrice) averagePrice.textContent = "₱" + average.toFixed(2);

    if (totalSalesElement) {
        totalSalesElement.textContent = "₱" + totalSales.toLocaleString();
    }

    const totals = {};

    reports.forEach(r => {
        totals[r.species] =
            (totals[r.species] || 0) + Number(r.quantity || 0);
    });

    const max = Math.max(1, ...Object.values(totals));

    const speciesChart = document.getElementById("speciesChart");

    if (speciesChart) {
        speciesChart.innerHTML = Object.entries(totals).length
            ? Object.entries(totals).map(([name, kg]) => `
                <p>${escapeHTML(name)} - ${kg} kg</p>

                <div style="
                    height:12px;
                    background:#edf1f5;
                    border-radius:20px;
                    margin:8px 0 15px;
                ">
                    <div style="
                        height:12px;
                        width:${kg / max * 100}%;
                        background:#079bd5;
                        border-radius:20px;
                    "></div>
                </div>
            `).join("")
            : "<p>No catch data available.</p>";
    }

    const analyticsList = document.getElementById("analyticsList");

    if (analyticsList) {
        analyticsList.innerHTML = reports.length
            ? reports.map(r => `
                <div class="report-item">

                    <h3>
                        ${escapeHTML(r.species)} - ${r.quantity} kg
                    </h3>

                    <p>${t("report.fisherfolkL", "Fisherfolk")}: ${escapeHTML(r.name)}</p>
                    <p>${t("report.sellingAt", "Selling at")}: ${escapeHTML(r.location)}</p>

                    <p>
                        ${t("report.addressL", "Address")}: ${escapeHTML(r.address || t("report.noAddress", "Address not available"))}
                    </p>

                    <p>${t("report.priceL", "Price")}: ₱${Number(r.price).toLocaleString()}/kg</p>
                    <p>${t("report.dateL", "Date")}: ${escapeHTML(r.date)}</p>

                    <p>
                        ${t("report.totalL", "Total")}: ₱${(r.quantity * r.price).toLocaleString()}
                    </p>

                    ${r.notes ? `
                        <p>${t("report.notesL", "Notes")}: ${escapeHTML(r.notes)}</p>
                    ` : ""}

                     

                </div>
            `).join("")
            : "<p>No reports submitted yet.</p>";
    }
}


/* =====================================
   MAIN DASHBOARD
===================================== */

function updateDashboard() {
    if (fishPrices.length > 0) {
        const highest = fishPrices.reduce(
            (a, b) => a.price > b.price ? a : b
        );

        const lowest = fishPrices.reduce(
            (a, b) => a.price < b.price ? a : b
        );

        const highestElement = document.getElementById("highest");
        const highestFishElement = document.getElementById("highestFish");
        const lowestElement = document.getElementById("lowest");
        const lowestFishElement = document.getElementById("lowestFish");

        if (highestElement) {
            highestElement.textContent = "₱" + highest.price;
        }

        if (highestFishElement) {
            highestFishElement.textContent =
                highest.fish + " - " + highest.market;
        }

        if (lowestElement) {
            lowestElement.textContent = "₱" + lowest.price;
        }

        if (lowestFishElement) {
            lowestFishElement.textContent =
                lowest.fish + " - " + lowest.market;
        }
    }

    const totalCatch = reports.reduce(
        (sum, r) => sum + Number(r.quantity || 0), 0
    );

    const totalCatchElement = document.getElementById("totalCatch");

    if (totalCatchElement) {
        totalCatchElement.textContent = totalCatch + " kg";
    }

    const availableCount = getAvailableBuyers().length;
    const buyerCountElement = document.getElementById("buyerCount");

    if (buyerCountElement) {
        buyerCountElement.textContent = availableCount;
    }

    const homeMarkets = document.getElementById("homeMarkets");

    if (homeMarkets) {
        homeMarkets.innerHTML = `
            <div class="card">
                <h3>Mamburao Public Market</h3>
                <p>Rizal Street, Mamburao</p>
            </div>

            <div class="card">
                <h3>Sitio Aroma Fishing Port</h3>
                <p>Barangay Tayamaan, Mamburao</p>
            </div>
        `;
    }

    const homeBuyers = document.getElementById("homeBuyers");

    if (homeBuyers) {
        homeBuyers.innerHTML = buyers.slice(0, 3).map(b => {
            const index = buyers.indexOf(b);

            return `
                <div class="card">
                    <h3>${escapeHTML(b.name)}</h3>

                    <p>${escapeHTML(b.address)}</p>

                    <p style="
                        color:${b.status === "Available" ? "#20bd69" : "#e74c3c"};
                        font-weight:bold;
                    ">
                        ● ${b.status}
                    </p>

                    <button onclick="openBuyerLocation(${index})">
                        View Location
                    </button>
                </div>
            `;
        }).join("");
    }
}


/* =====================================
   HIGHEST AND LOWEST PRICE
===================================== */

function openHighestPrice() {
    if (!fishPrices.length) return;

    const highest = fishPrices.reduce(
        (a, b) => b.price > a.price ? b : a
    );

    const search = document.getElementById("priceSearch");
    const fish = document.getElementById("fishFilter");
    const market = document.getElementById("marketFilter");

    if (search) search.value = highest.fish;
    if (fish) fish.value = "all";
    if (market) market.value = highest.market;

    const pricesButton = document.querySelector(
        'nav button[onclick*="prices"]'
    );

    showPage("prices", pricesButton);
    renderPrices();
}

function openLowestPrice() {
    if (!fishPrices.length) return;

    const lowest = fishPrices.reduce(
        (a, b) => b.price < a.price ? b : a
    );

    const search = document.getElementById("priceSearch");
    const fish = document.getElementById("fishFilter");
    const market = document.getElementById("marketFilter");

    if (search) search.value = lowest.fish;
    if (fish) fish.value = "all";
    if (market) market.value = lowest.market;

    const pricesButton = document.querySelector(
        'nav button[onclick*="prices"]'
    );

    showPage("prices", pricesButton);
    renderPrices();
}

function openTotalCatch() {
    const reportButton = document.querySelector(
        'nav button[onclick*="report"]'
    );

    showPage("report", reportButton);

    renderReports();

    const reportsSection = document.getElementById("myReports");

    if (reportsSection) {
        reportsSection.scrollIntoView({
            behavior:"smooth",
            block:"start"
        });
    }
}


/* =====================================
   ALL BUYER LOCATIONS
===================================== */

function openAllBuyerLocations() {
    const mapButton = document.querySelector(
        'nav button[onclick*="map"]'
    );

    showPage("map", mapButton);

    const availableBuyers = getAvailableBuyers();
    const mapFrame = document.getElementById("mapFrame");

    if (availableBuyers.length > 0 && mapFrame) {
        const firstBuyer = availableBuyers[0];

        const location =
            firstBuyer.name + ", " +
            firstBuyer.address +
            ", Mamburao, Occidental Mindoro, Philippines";

        mapFrame.src =
            "https://www.google.com/maps?q=" +
            encodeURIComponent(location) +
            "&output=embed";
    } else if (mapFrame) {
        mapFrame.src =
            "https://www.google.com/maps?q=Mamburao,Occidental+Mindoro&output=embed";
    }

    renderAvailableBuyerMapList();
}


/* =====================================
   INITIAL RENDER
===================================== */

renderPrices();
renderBuyers();
renderReports();
renderAnalytics();
updateDashboard();
 /* =====================================================
   FISHMARKET CONNECT AI CHATBOT
   COMPLETE SYSTEM KNOWLEDGE + LIVE DATA CONTEXT
===================================================== */

const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const chatMessages = document.getElementById("chatMessages");
const chatSendButton = document.getElementById("chatSendButton");

const CHATBOT_API_URL = (() => {
    const host = window.location.hostname;
    const port = window.location.port;

    if (host === "localhost" || host === "127.0.0.1") {
        return "http://localhost:3000/api/chat";
    }

    if (["5500", "5501", "5502"].includes(port)) {
        return `http://${host}:3000/api/chat`;
    }

    return `${window.location.origin}/api/chat`;
})();

let chatHistory = [];

/* =====================================================
   COMPLETE SYSTEM KNOWLEDGE
===================================================== */

const FISHMARKET_SYSTEM_KNOWLEDGE = {
    systemName: "FishMarket Connect",
    purpose: "A fish market information and fish catch reporting web application for fisherfolk and market users.",

    navigation: [
        {
            name: "Home",
            pageId: "home",
            purpose: "Dashboard overview of fish prices, total catch, buyer locations, nearby markets, and featured buyers."
        },
        {
            name: "Prices",
            pageId: "prices",
            purpose: "Fish Price Dashboard showing fish species and listed prices grouped by Mamburao, Sablayan, San Jose, and Batangas."
        },
        {
            name: "Casas / Buyers",
            pageId: "buyers",
            purpose: "Searchable list of fish buyers and casas, with address, buyer type, availability status, and map navigation."
        },
        {
            name: "Map",
            pageId: "map",
            purpose: "Embedded Google Map with selectable public fish market locations in Mamburao, Sablayan, San Jose, and Batangas."
        },
        {
            name: "Report",
            pageId: "report",
            purpose: "Fish Catch Report form that records fisherfolk name, fish species, quantity in kilograms, selling price per kilo, buyer/casa/market, catch date, and notes."
        },
        {
            name: "Reports",
            pageId: "analytics",
            purpose: "Analytics dashboard showing total catch, total reports, average price, total sales, catch volume by species, and recent submitted reports."
        },
        {
            name: "AI Chatbot",
            pageId: "chatbot",
            purpose: "Assistant that explains system features and answers questions using the data context supplied with each request."
        }
    ],

    homeFeatures: [
        "Highest Price card",
        "Lowest Price card",
        "Total Catch card",
        "Buyer Locations card",
        "Nearby Markets list",
        "Featured Buyers list"
    ],

    priceLocations: [
        "Mamburao",
        "Sablayan",
        "San Jose",
        "Batangas"
    ],

    priceFeatures: [
        "Fish Price Dashboard",
        "Fish species and price per kilogram",
        "Price status/reference label",
        "Search and fish/location filters"
    ],

    buyerFeatures: [
        "Buyer name",
        "Address or location description",
        "Buyer type",
        "Available or Unavailable status",
        "Search by buyer name or location",
        "View buyer location on the map"
    ],

    mapLocations: [
        {
            name: "Mamburao Fish Market",
            address: "Mamburao Public Market, Mamburao, Occidental Mindoro, Philippines"
        },
        {
            name: "Sablayan Fish Market",
            address: "Sablayan Public Market, Sablayan, Occidental Mindoro, Philippines"
        },
        {
            name: "San Jose Fish Market",
            address: "San Jose Public Market, San Jose, Occidental Mindoro, Philippines"
        },
        {
            name: "Batangas Fish Market",
            address: "New Batangas City Public Market, Batangas City, Philippines"
        }
    ],

    catchReportFields: [
        "Fisherfolk Name",
        "Fish Species",
        "Quantity (kg)",
        "Price per kilo (PHP)",
        "Buyer / Casa / Market",
        "Catch Date",
        "Notes"
    ],

    analyticsFeatures: [
        "Total Catch in kilograms",
        "Total Reports",
        "Average Price per kilogram",
        "Total Sales",
        "Catch Volume by Species",
        "Recent Reports",
        "Regional sample reports with weekly, monthly, and yearly filters"
    ],

    accuracyRules: [
        "Use actualSubmittedReports for actual user-submitted catch records.",
        "Use regionalSampleReports only when the user specifically asks about the regional 2025 sample dashboard or sample data.",
        "Never combine actual submitted reports and simulated sample reports unless the user explicitly requests a combined total.",
        "Never describe simulated fisherfolk names or sample catch quantities as verified real people or official catch records.",
        "Distinguish number of report records from number of unique fisherfolk.",
        "Use catchDate as the date the fish was caught.",
        "Calculate totals from the supplied records. Do not invent missing values.",
        "Fish price entries may be regional references, estimates, or pending verification. Include their status label when relevant.",
        "Buyer status means the status saved in this browser's current application data. It is not proof of real-time business operation.",
        "If the supplied data does not answer a question, clearly say that the information is not available in the current system data.",
        "Do not claim to update, submit, delete, or change anything. The user must perform those actions through the application controls."
    ]
};

/* =====================================================
   CHAT MESSAGE DISPLAY
===================================================== */

function addChatMessage(message, sender) {
    if (!chatMessages) return null;

    const messageDiv = document.createElement("div");

    messageDiv.className = sender === "user"
        ? "chat-message user-message"
        : "chat-message bot-message";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = sender === "user" ? "You" : "AI";

    const content = document.createElement("div");
    content.className = "message-content";

    const name = document.createElement("strong");
    name.textContent = sender === "user"
        ? "You"
        : "FishMarket AI";

    const paragraph = document.createElement("p");
    paragraph.textContent = String(message ?? "");

    content.appendChild(name);
    content.appendChild(paragraph);

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(content);

    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    return messageDiv;
}

/* =====================================================
   ACTUAL USER-SUBMITTED CATCH REPORTS
   Source: localStorage fishReports
===================================================== */

function getActualCatchReports() {
    if (!Array.isArray(reports)) return [];

    return reports.map((report, index) => {
        const quantity = Number(report.quantity || 0);
        const price = Number(report.price || 0);

        return {
            id: report.id ?? null,
            fisherfolk: report.name || "Not recorded",
            fish: report.species || "Not recorded",
            quantityKg: quantity,
            pricePerKg: price,
            totalSales: quantity * price,
            buyerCasaOrMarket: report.location || "Not recorded",
            address: report.address || "Not recorded",
            catchDate: report.date || "Not recorded",
            notes: report.notes || "",
            currentListPosition: index + 1,
            recordSource: "ACTUAL USER-SUBMITTED REPORT"
        };
    });
}

/* =====================================================
   REGIONAL SAMPLE REPORTS
   SIMULATED SAMPLE DATA FOR 2025
===================================================== */

function getRegionalSampleReports() {
    if (!Array.isArray(mamburaoReports)) return [];

    return mamburaoReports.map(report => ({
        id: report.id ?? null,
        fisherfolk: report.fisherfolk || "Not recorded",
        fish: report.species || "Not recorded",
        quantityKg: Number(report.quantity || 0),
        pricePerKg: Number(report.price || 0),
        totalSales: Number(report.totalSales || 0),
        location: report.location || "Not recorded",
        buyer: report.buyer || "Not recorded",
        catchDate: report.date || "Not recorded",
        recordSource: "SIMULATED REGIONAL SAMPLE DATA - 2025"
    }));
}

/* =====================================================
   DATE-BASED SUMMARIES FOR ACTUAL REPORTS
===================================================== */

function getActualReportDateSummaries(actualReports) {
    const valid = actualReports.filter(report =>
        report.catchDate &&
        report.catchDate !== "Not recorded" &&
        !Number.isNaN(
            new Date(`${report.catchDate}T00:00:00`).getTime()
        )
    );

    const byMonth = {};
    const byYear = {};
    const byWeek = {};

    valid.forEach(report => {
        const date = new Date(`${report.catchDate}T00:00:00`);

        const year = String(date.getFullYear());

        const month =
            `${year}-${String(date.getMonth() + 1).padStart(2, "0")}`;

        const start = new Date(date);
        const day = (date.getDay() + 6) % 7;

        start.setDate(date.getDate() - day);

        const weekStart = [
            start.getFullYear(),
            String(start.getMonth() + 1).padStart(2, "0"),
            String(start.getDate()).padStart(2, "0")
        ].join("-");

        const add = (bucket, key) => {
            if (!bucket[key]) {
                bucket[key] = {
                    reportCount: 0,
                    totalCatchKg: 0,
                    totalSales: 0
                };
            }

            bucket[key].reportCount += 1;
            bucket[key].totalCatchKg += report.quantityKg;
            bucket[key].totalSales += report.totalSales;
        };

        add(byYear, year);
        add(byMonth, month);
        add(byWeek, `Week starting ${weekStart}`);
    });

    return {
        byWeek,
        byMonth,
        byYear
    };
}

/* =====================================================
   COMPLETE LIVE SYSTEM DATA CONTEXT
===================================================== */

function getFishMarketContext() {
    const actualReports = getActualCatchReports();
    const regionalReports = getRegionalSampleReports();

    const currentFishPrices = Array.isArray(fishPrices)
        ? fishPrices
        : [];

    const currentBuyers = Array.isArray(buyers)
        ? buyers
        : [];

    const totalCatchKg = actualReports.reduce(
        (sum, report) => sum + report.quantityKg,
        0
    );

    const totalSales = actualReports.reduce(
        (sum, report) => sum + report.totalSales,
        0
    );

    const averagePricePerKg = actualReports.length
        ? actualReports.reduce(
            (sum, report) => sum + report.pricePerKg,
            0
        ) / actualReports.length
        : 0;

    const uniqueFisherfolk = [
        ...new Set(
            actualReports
                .map(report => report.fisherfolk)
                .filter(name =>
                    name && name !== "Not recorded"
                )
        )
    ];

    const speciesSummary = {};

    actualReports.forEach(report => {
        const species = report.fish;

        if (!speciesSummary[species]) {
            speciesSummary[species] = {
                reportCount: 0,
                totalCatchKg: 0,
                uniqueFisherfolk: []
            };
        }

        speciesSummary[species].reportCount += 1;
        speciesSummary[species].totalCatchKg += report.quantityKg;

        if (
            report.fisherfolk !== "Not recorded" &&
            !speciesSummary[species].uniqueFisherfolk.includes(
                report.fisherfolk
            )
        ) {
            speciesSummary[species].uniqueFisherfolk.push(
                report.fisherfolk
            );
        }
    });

    const highestPrice = currentFishPrices.length
        ? currentFishPrices.reduce((best, item) =>
            Number(item.price) > Number(best.price)
                ? item
                : best
        )
        : null;

    const lowestPrice = currentFishPrices.length
        ? currentFishPrices.reduce((best, item) =>
            Number(item.price) < Number(best.price)
                ? item
                : best
        )
        : null;

    const availableBuyers = currentBuyers.filter(
        buyer => buyer.status === "Available"
    );

    return {
        knowledge: FISHMARKET_SYSTEM_KNOWLEDGE,

        liveSystemData: {
            generatedAt: new Date().toISOString(),
marketLocations: [
    {
        name: "Mamburao Public Market",
        municipality: "Mamburao",
        province: "Occidental Mindoro",
        country: "Philippines"
    },
    {
        name: "Sablayan Public Market",
        municipality: "Sablayan",
        province: "Occidental Mindoro",
        country: "Philippines"
    },
    {
        name: "San Jose Public Market",
        municipality: "San Jose",
        province: "Occidental Mindoro",
        country: "Philippines"
    },
    {
        name: "New Batangas City Public Market",
        municipality: "Batangas City",
        province: "Batangas",
        country: "Philippines"
    }
],
            home: {
                highestListedPrice: highestPrice
                    ? {
                        fish: highestPrice.fish,
                        location: highestPrice.market,
                        pricePerKg: Number(highestPrice.price),
                        status: highestPrice.status
                    }
                    : null,

                lowestListedPrice: lowestPrice
                    ? {
                        fish: lowestPrice.fish,
                        location: lowestPrice.market,
                        pricePerKg: Number(lowestPrice.price),
                        status: lowestPrice.status
                    }
                    : null,

                totalActualCatchKg: totalCatchKg,
                availableBuyerCount: availableBuyers.length,

                nearbyMarkets: [
                    {
                        name: "Mamburao Public Market",
                        address: "Rizal Street, Mamburao"
                    },
                    {
                        name: "Sitio Aroma Fishing Port",
                        address: "Barangay Tayamaan, Mamburao"
                    }

                    
                ],


                featuredBuyers: currentBuyers.slice(0, 3)
            },

            fishPrices: currentFishPrices.map(item => ({
                fish: item.fish,
                location: item.market,
                pricePerKg: Number(item.price),
                status: item.status
            })),

            buyers: currentBuyers.map(buyer => ({
                name: buyer.name,
                address: buyer.address,
                type: buyer.type,
                status: buyer.status
            })),

            availableBuyers: availableBuyers.map(buyer => ({
                name: buyer.name,
                address: buyer.address,
                type: buyer.type,
                status: buyer.status
            })),

            mapLocations: FISHMARKET_SYSTEM_KNOWLEDGE.mapLocations,

            actualSubmittedReports: actualReports,

            regionalSampleReports: regionalReports,

            actualReportAnalytics: {
                totalReports: actualReports.length,
                totalCatchKg,
                totalSales,
                averagePricePerKg,
                uniqueFisherfolkCount: uniqueFisherfolk.length,
                uniqueFisherfolk,
                speciesSummary,
                dateSummaries:
                    getActualReportDateSummaries(actualReports)
            }
        }
    };
}

/* =====================================================
   SEND QUESTION TO BACKEND AI
===================================================== */

async function sendChatMessage(message) {
    const userMessage = String(message || "").trim();

    if (!userMessage) return;

    if (!chatMessages || !chatInput || !chatSendButton) {
        console.error(
            "Chatbot HTML elements were not found. Check index.html IDs."
        );
        return;
    }

    addChatMessage(userMessage, "user");

    const previousHistory = chatHistory.slice(-10);

    chatHistory.push({
        role: "user",
        content: userMessage
    });

    chatInput.value = "";
    chatSendButton.disabled = true;
    chatSendButton.textContent = "Thinking...";

    const loadingMessage = addChatMessage(
        "Checking the FishMarket Connect system and available records...",
        "bot"
    );

    try {
        const systemContext = getFishMarketContext();

        const response = await fetch(CHATBOT_API_URL, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                message: userMessage,
                history: previousHistory,
                context: systemContext
            })
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error(
                `Backend returned an invalid response (HTTP ${response.status}).`
            );
        }

        if (!response.ok) {
            throw new Error(
                data.error || `AI server error: HTTP ${response.status}`
            );
        }

        if (!data.success || !data.reply) {
            throw new Error(
                data.error ||
                "The AI server returned an empty or invalid response."
            );
        }

        if (loadingMessage) {
            loadingMessage.remove();
        }

        addChatMessage(data.reply, "bot");

        chatHistory.push({
            role: "assistant",
            content: data.reply
        });

        chatHistory = chatHistory.slice(-10);

    } catch (error) {
        if (loadingMessage) {
            loadingMessage.remove();
        }

        console.error("FishMarket AI error:", error);

        addChatMessage(
            `Hindi ako makakonekta sa AI server. ${
                error.message || "Check kung tumatakbo ang backend."
            }`,
            "bot"
        );

    } finally {
        chatSendButton.disabled = false;
        chatSendButton.textContent = "Send";
        chatInput.focus();
    }
}

/* =====================================================
   CHAT FORM EVENT
===================================================== */

if (chatForm && chatInput && chatSendButton) {
    chatForm.addEventListener("submit", event => {
        event.preventDefault();
        sendChatMessage(chatInput.value);
    });
} else {
    console.warn(
        "Chatbot elements not found. Confirm chatForm, chatInput, chatMessages, and chatSendButton in index.html."
    );
}

 
// =================================
// HAMBURGER MENU FUNCTIONS
// =================================

function toggleNav() {
    const nav = document.getElementById("sideNav");
    const overlay = document.getElementById("navOverlay");
    const menuButton = document.getElementById("menuToggle");

    const isOpen = nav.classList.toggle("open");

    overlay.classList.toggle("show", isOpen);

    menuButton.setAttribute("aria-expanded", isOpen);
}

function closeNav() {
    const nav = document.getElementById("sideNav");
    const overlay = document.getElementById("navOverlay");
    const menuButton = document.getElementById("menuToggle");

    nav.classList.remove("open");
    overlay.classList.remove("show");

    menuButton.setAttribute("aria-expanded", "false");
}





// =================================
// SIDEBAR MENU FUNCTIONS
// =================================

function toggleNav() {
    const nav = document.getElementById("sideNav");
    const overlay = document.getElementById("navOverlay");
    const menuButton = document.getElementById("menuToggle");

    const isOpen = nav.classList.toggle("open");

    overlay.classList.toggle("show", isOpen);
    menuButton.classList.toggle("hidden", isOpen);
}

function closeNav() {
    document.getElementById("sideNav").classList.remove("open");
    document.getElementById("navOverlay").classList.remove("show");
    document.getElementById("menuToggle").classList.remove("hidden");
}

loadFishList();
checkAuthSession();
