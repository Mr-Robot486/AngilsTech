const BACKEND = 'http://127.0.0.1:5000';  

// ── OVERRIDE: submitRegistration (replaces the one in api.js) ────
async function submitRegistration() {
  const payload = {
    firstName:   document.getElementById('firstname')?.value.trim(),
    lastName:    document.getElementById('lastname')?.value.trim(),
    phone:       document.getElementById('phone')?.value.trim(),
    age:         document.getElementById('age')?.value.trim(),
    email:       document.getElementById('email')?.value.trim(),
    country:     document.getElementById('country')?.value,
    institution: document.getElementById('inst')?.value.trim(),
    course:      document.getElementById('crs')?.value.trim(),
    skill:       document.getElementById('skill')?.value,
    level:       document.getElementById('level')?.value,
    password:    document.getElementById('password')?.value,
  };

  // Show a loading state on your existing btn
  const btn = document.getElementById('btnNext') || document.getElementById('createBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Creating account…'; }

  try {
    const res  = await fetch(`${BACKEND}/register`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(payload),
    });
    const data = await res.json();

    if (data.success) {
      // ── Save token + user locally ───────────────────────────
      localStorage.setItem('at_token', data.token);
      localStorage.setItem('at_user',  JSON.stringify(data.user));

      // ── Pass a message to the login page via sessionStorage ─
      sessionStorage.setItem('at_reg_success',
        `Account created! Welcome, ${data.user.firstName}. Please sign in to continue.`);

      // ── Redirect to login ───────────────────────────────────
      window.location.href = "/login";

    } else {
      // Surface backend field errors to your existing error UI
      if (data.errors) {
        Object.entries(data.errors).forEach(([field, msg]) => {
          const errEl  = document.getElementById('err_'  + field);
          const wrapEl = document.getElementById('fw_'   + field);
          if (errEl)  { errEl.textContent  = '⚠ ' + msg; errEl.classList.add('show'); }
          if (wrapEl) { wrapEl.classList.add('invalid'); }
        });
      }
      showToast(data.message || 'Registration failed. Please check the form.', 'error');
    }
  } catch (err) {
    showToast('Connection error — is the server running?', 'error');
    console.error(err);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Create Account'; }
  }
}


// ── LOGIN PAGE: show registration success toast ───────────────────
// (runs on login.html — harmless no-op on other pages)
document.addEventListener('DOMContentLoaded', () => {
  const msg = sessionStorage.getItem('at_reg_success');
  if (msg && document.getElementById('loginBtn')) {
    sessionStorage.removeItem('at_reg_success');
    // Small delay so the page finishes rendering first
    setTimeout(() => {
      const toast = document.createElement('div');
      toast.style.cssText = `
        position:fixed;bottom:28px;right:28px;z-index:9999;
        background:#0d1b2e;color:white;padding:14px 20px;border-radius:10px;
        font-size:.84rem;font-weight:500;border-left:3px solid #10b981;
        box-shadow:0 8px 24px rgba(0,0,0,.2);max-width:340px;line-height:1.5;
        opacity:0;transform:translateY(16px);transition:opacity .3s,transform .3s;
      `;
      toast.textContent = '✅ ' + msg;
      document.body.appendChild(toast);
      requestAnimationFrame(() => {
        toast.style.opacity    = '1';
        toast.style.transform  = 'none';
      });
      setTimeout(() => {
        toast.style.opacity   = '0';
        toast.style.transform = 'translateY(16px)';
        setTimeout(() => toast.remove(), 400);
      }, 5000);
    }, 300);
  }
});


// ── INTERCEPT: hook into angilReg.html handleNext at step 3 ──────
// Works whether handleNext is defined in angil.js or inline.
document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('btnNext');
  if (!btn) return;

  btn.addEventListener('click', async (e) => {
    // Only intercept at step 3 (uses the global currentStep from angil.js)
    if (typeof currentStep !== 'undefined' && currentStep === 3) {
      e.stopImmediatePropagation();

      // Run existing client-side validation if available
      if (typeof validateStep === 'function' && !validateStep(3)) return;

      await submitRegistration();
    }
    // Steps 1 & 2 fall through to the original angil.js handler
  }, true);  // capture phase = fires before any angil.js listener
});
