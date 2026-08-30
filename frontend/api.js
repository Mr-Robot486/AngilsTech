/**
 * api.js  –  AngilsTech Frontend → Flask Backend connector
 *
 * Drop this file next to your HTML files and add:
 *   <script src="api.js"></script>
 * BEFORE angil.js in every page that needs the backend.
 *
 * All original function names (handleNext, processMpesa, etc.) are
 * preserved so your existing HTML onclick attributes keep working.
 */

const API_BASE = "http://127.0.0.1:5000/api"; // ← change to your server URL in prod

/* ══════════════════════════════════════════════════════════════════
   UTILITIES
══════════════════════════════════════════════════════════════════ */
function getToken()  { return localStorage.getItem("at_token"); }
function saveToken(t){ localStorage.setItem("at_token", t); }
function saveUser(u) { localStorage.setItem("at_user",  JSON.stringify(u)); }
function getUser()   {
  try { return JSON.parse(localStorage.getItem("at_user")); }
  catch(e){ return null; }
}
function clearSession() {
  localStorage.removeItem("at_token");
  localStorage.removeItem("at_user");
}

async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res  = await fetch(API_BASE + path, { ...options, headers });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data: json };
}


/* ══════════════════════════════════════════════════════════════════
   INDIVIDUAL REGISTRATION  (angilReg.html  –  handleNext step 3)
   Replaces the localStorage.setItem("ps_users") block
══════════════════════════════════════════════════════════════════ */
async function submitRegistration() {
  const payload = {
    firstName:   document.getElementById("firstname")?.value.trim(),
    lastName:    document.getElementById("lastname")?.value.trim(),
    phone:       document.getElementById("phone")?.value.trim(),
    age:         document.getElementById("age")?.value.trim(),
    email:       document.getElementById("email")?.value.trim(),
    country:     document.getElementById("country")?.value,
    institution: document.getElementById("inst")?.value.trim(),
    course:      document.getElementById("crs")?.value.trim(),
    skill:       document.getElementById("skill")?.value,
    level:       document.getElementById("level")?.value,
    password:    document.getElementById("password")?.value,
  };

  const { ok, data } = await apiFetch("/auth/register", {
    method: "POST",
    body:   JSON.stringify(payload),
  });

  if (ok) {
    saveToken(data.token);
    saveUser(data.user);
    showToast("Account created successfully!", "success");
    setTimeout(() => openPayment(), 1200);
  } else {
    // surface field-level errors back into the existing UI
    if (data.errors) {
      Object.entries(data.errors).forEach(([field, msg]) => {
        const err = document.getElementById("err_" + field);
        const wrap= document.getElementById("fw_"  + field);
        if (err)  { err.textContent = "⚠ " + msg; err.classList.add("show"); }
        if (wrap) { wrap.classList.add("invalid"); }
      });
    }
    showToast(data.message || "Registration failed. Please check the form.", "error");
  }
}


/* ══════════════════════════════════════════════════════════════════
   LOGIN
══════════════════════════════════════════════════════════════════ */
async function loginUser(email, password) {
  const { ok, data } = await apiFetch("/auth/login", {
    method: "POST",
    body:   JSON.stringify({ email, password }),
  });

  if (ok) {
    saveToken(data.token);
    saveUser(data.user);
    showToast("Welcome back, " + data.user.firstName + "!", "success");
    return data.user;
  } else {
    showToast(data.message || "Login failed.", "error");
    return null;
  }
}

function logoutUser() {
  clearSession();
  showToast("Logged out.", "info");
  window.location.href = "index.html";
}


/* ══════════════════════════════════════════════════════════════════
   SCHOOL REGISTRATION  (school-registration.html  – submitForm)
   Call this instead of the local success function
══════════════════════════════════════════════════════════════════ */
async function submitSchoolRegistration(formData) {
  const { ok, data } = await apiFetch("/school/register", {
    method: "POST",
    body:   JSON.stringify(formData),
  });

  if (ok) {
    return { success: true, refCode: data.refCode };
  } else {
    if (data.errors) {
      Object.entries(data.errors).forEach(([field, msg]) => {
        const err = document.getElementById("fg-" + field);
        if (err) err.classList.add("has-error");
        const errMsg = err?.querySelector(".error-msg");
        if (errMsg) errMsg.textContent = msg;
      });
    }
    showToast(data.message || "Registration failed.", "error");
    return { success: false };
  }
}


/* ══════════════════════════════════════════════════════════════════
   CONTACT FORM  (angilstech.html  –  submit enquiry)
══════════════════════════════════════════════════════════════════ */
async function submitContactForm(name, email, subject, message) {
  const { ok, data } = await apiFetch("/contact/send", {
    method: "POST",
    body:   JSON.stringify({ name, email, subject, message }),
  });

  if (ok) {
    showToast(data.message || "Message sent!", "success");
    return true;
  } else {
    showToast("Could not send message. Please try again.", "error");
    return false;
  }
}


/* ══════════════════════════════════════════════════════════════════
   PAYMENTS  –  replace the fake _showSuccess with real API calls
══════════════════════════════════════════════════════════════════ */

// M-Pesa  (replaces processMpesa in angil.js)
async function processMpesa() {
  const phone  = document.getElementById("mpesaPhone")?.value.trim().replace(/\s/g, "");
  const amount = _payOrder?.price || 1000;

  _hideErr("mpesaPhoneErr");
  document.getElementById("mpesaPhone")?.classList.remove("err");

  if (!phone || !/^(\+?254|0)[17]\d{8}$/.test(phone)) {
    _errField("mpesaPhone", "mpesaPhoneErr", true);
    return;
  }

  _runProcessing(
    "Sending STK Push…",
    "Check your phone for the M-Pesa prompt",
    ["Sending push to " + phone, "Waiting for PIN entry", "Verifying with Safaricom"],
    async () => {
      const { ok, data } = await apiFetch("/payment/mpesa", {
        method: "POST",
        body:   JSON.stringify({ phone, amount }),
      });
      if (ok) {
        _showSuccess("M-Pesa STK push sent to " + phone + ". Enter your PIN to confirm.", data.refCode);
      } else {
        showToast("M-Pesa request failed. Try again.", "error");
        showPayScreen("screenMpesa");
      }
    }
  );
}

// Card / PayPal  (replaces processPaypal in angil.js)
async function processPaypal() {
  const name   = document.getElementById("cardName")?.value.trim();
  const num    = document.getElementById("cardNumber")?.value.replace(/\s/g, "");
  const exp    = document.getElementById("cardExpiry")?.value.replace(/\s/g, "");
  const cvv    = document.getElementById("cardCvv")?.value.trim();
  const amount = _payOrder?.price || 1000;
  let ok = true;

  ["cardNameErr","cardNumberErr","cardExpiryErr","cardCvvErr"].forEach(_hideErr);
  ["cardName","cardNumber","cardExpiry","cardCvv"].forEach(i =>
    document.getElementById(i)?.classList.remove("err")
  );

  if (!name)                              { _errField("cardName",   "cardNameErr",   true); ok = false; }
  if (!num || num.length < 16)            { _errField("cardNumber", "cardNumberErr", true); ok = false; }
  if (!/^\d{2}\/\d{2}$/.test(exp))       { _errField("cardExpiry", "cardExpiryErr", true); ok = false; }
  if (!cvv || cvv.length < 3)            { _errField("cardCvv",    "cardCvvErr",    true); ok = false; }
  if (!ok) return;

  _runProcessing(
    "Processing Card Payment…",
    "Encrypting and authorizing your card",
    ["Encrypting card data", "Authorizing with bank", "Confirming transaction"],
    async () => {
      const { ok: apiOk, data } = await apiFetch("/payment/card", {
        method: "POST",
        body:   JSON.stringify({ cardName: name, cardNumber: num, cardExpiry: exp, cardCvv: cvv, amount }),
      });
      if (apiOk) {
        _showSuccess("Card payment approved for " + name + ". Order confirmed!", data.refCode);
      } else {
        showToast("Card payment failed. Please check details.", "error");
        showPayScreen("screenPaypal");
      }
    }
  );
}

// Bank Transfer  (replaces processBank in angil.js)
async function processBank() {
  const name   = document.getElementById("bankSenderName")?.value.trim();
  const bank   = document.getElementById("bankSenderBank")?.value.trim();
  const amount = _payOrder?.price || 1000;
  let ok = true;

  ["bankNameErr","bankBankErr"].forEach(_hideErr);
  ["bankSenderName","bankSenderBank"].forEach(i =>
    document.getElementById(i)?.classList.remove("err")
  );

  if (!name) { _errField("bankSenderName", "bankNameErr", true); ok = false; }
  if (!bank) { _errField("bankSenderBank", "bankBankErr", true); ok = false; }
  if (!ok) return;

  _runProcessing(
    "Registering Transfer…",
    "Recording your transfer details",
    ["Saving transfer info", "Generating confirmation", "Notifying finance team"],
    async () => {
      const { ok: apiOk, data } = await apiFetch("/payment/bank", {
        method: "POST",
        body:   JSON.stringify({ senderName: name, senderBank: bank, amount }),
      });
      if (apiOk) {
        // also show real bank details from server
        const ref = data.refCode;
        if (data.bankDetails) {
          document.getElementById("bankRef")?.textContent && (
            document.getElementById("bankRef").textContent = ref
          );
        }
        _showSuccess(
          `Transfer registered for ${name} via ${bank}. We'll confirm when funds arrive (1–3 days). Ref: ${ref}`,
          ref
        );
      } else {
        showToast("Could not register transfer. Try again.", "error");
        showPayScreen("screenBank");
      }
    }
  );
}


/* ══════════════════════════════════════════════════════════════════
   PATCH handleNext so step-3 calls the real API instead of
   writing to localStorage
══════════════════════════════════════════════════════════════════ */
// We wrap the original handleNext defined in angil.js
document.addEventListener("DOMContentLoaded", () => {
  // Intercept the Create Account button click at step 3
  const btnNext = document.getElementById("btnNext");
  if (btnNext) {
    btnNext.addEventListener("click", async (e) => {
      // Only intercept at step 3 (currentStep is a global in angil.js)
      if (typeof currentStep !== "undefined" && currentStep === 3) {
        e.stopImmediatePropagation();
        // Run the existing client-side validation first
        if (typeof validateStep === "function" && !validateStep(3)) {
          showToast("Please complete all required fields", "error");
          return;
        }
        await submitRegistration();
      }
      // Steps 1 & 2: let the original handler in angil.js run normally
    }, true); // capture phase so it fires before angil.js listener
  }

  // Restore session indicator if user is already logged in
  const user = getUser();
  if (user) {
    const tag = document.querySelector(".nav-actions, .nave-actions");
    if (tag) {
      const pill = document.createElement("span");
      pill.textContent = "👤 " + user.firstName;
      pill.style.cssText = "font-size:.8rem;color:#2563eb;font-weight:600;cursor:pointer;";
      pill.onclick = logoutUser;
      tag.prepend(pill);
    }
  }
});


/* ══════════════════════════════════════════════════════════════════
   SCHOOL REGISTRATION PAGE HOOK
   In school-registration.html, replace the local submitForm()
   by patching the Submit button
══════════════════════════════════════════════════════════════════ */
window._schoolFormData = {};  // filled step by step

function collectSchoolStep(step) {
  if (step === 1) {
    Object.assign(window._schoolFormData, {
      schoolName:  document.getElementById("schoolName")?.value.trim(),
      schoolType:  document.getElementById("schoolType")?.value,
      regNumber:   document.getElementById("regNumber")?.value.trim(),
      yearEst:     document.getElementById("yearEst")?.value.trim(),
      county:      document.getElementById("county")?.value,
      town:        document.getElementById("town")?.value.trim(),
      postalAddr:  document.querySelector("[placeholder*='P.O. Box']")?.value.trim() || "",
    });
  }
  if (step === 2) {
    const tracks = [...document.querySelectorAll("input[name='tracks']:checked")]
                    .map(c => c.value);
    Object.assign(window._schoolFormData, {
      contactName:  document.getElementById("contactName")?.value.trim(),
      contactRole:  document.getElementById("role")?.value,
      contactEmail: document.getElementById("email")?.value.trim(),
      contactPhone: document.getElementById("phone")?.value.trim(),
      tracks,
      heardFrom:    document.querySelector("select:last-of-type")?.value || "",
    });
  }
  if (step === 3) {
    Object.assign(window._schoolFormData, {
      numTeams:      document.getElementById("numTeams")?.value.trim(),
      teamSize:      document.getElementById("teamSize")?.value.trim(),
      ageGroup:      document.getElementById("ageGroup")?.value,
      techResources: document.querySelector("textarea")?.value.trim() || "",
      termsAgreed:   document.getElementById("terms")?.checked || false,
      dataConsent:   document.getElementById("dataConsent")?.checked || false,
    });
  }
}

// Monkey-patch school page's nextStep to also collect data + call API on step 3
if (document.title.toLowerCase().includes("school") ||
    document.querySelector("#fg-schoolName")) {
  document.addEventListener("DOMContentLoaded", () => {
    const orig = window.nextStep;
    window.nextStep = async function() {
      collectSchoolStep(window.currentStep);
      if (window.currentStep === 3) {
        collectSchoolStep(3);
        const result = await submitSchoolRegistration(window._schoolFormData);
        if (!result.success) return;
        // success – let the original show the success panel
        document.getElementById("refCode").textContent = "REF: #" + result.refCode;
        for (let i = 1; i <= 3; i++)
          document.getElementById("step" + i)?.classList.remove("active");
        document.getElementById("successPanel")?.classList.add("active");
        document.getElementById("cardFooter").style.display = "none";
        document.querySelectorAll(".step-tab").forEach(t => t.className = "step-tab done");
        document.getElementById("progressBar").style.width = "100%";
        document.getElementById("progressPct").textContent = "100%";
      } else {
        orig && orig();
      }
    };
  });
}
