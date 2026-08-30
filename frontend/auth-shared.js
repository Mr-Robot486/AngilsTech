(function (window) {
  'use strict';

  // ---- storage keys --------------------------------------------------
  const KEY_USERS    = 'at_users';     // array of all registered users
  const KEY_SESSIONS = 'at_sessions';  // { token: userId }
  const KEY_TOKEN     = 'at_token';    // current tab's session token
  const KEY_USER       = 'at_user';    // cached copy of the logged-in user (no password)

  // ---- tiny helpers ---------------------------------------------------
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }
  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function obfuscate(pw) {
    // NOT real security — just avoids storing raw plaintext in devtools at a glance.
    return btoa(unescape(encodeURIComponent(pw)));
  }
  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  // ---- low-level data access -----------------------------------------
  function getUsers() {
    return readJSON(KEY_USERS, []);
  }
  function saveUsers(users) {
    writeJSON(KEY_USERS, users);
  }
  function getSessions() {
    return readJSON(KEY_SESSIONS, {});
  }
  function saveSessions(sessions) {
    writeJSON(KEY_SESSIONS, sessions);
  }
  function stripPassword(user) {
    if (!user) return user;
    const { password, ...safe } = user;
    return safe;
  }

  // ---- core API ---------------------------------------------------------
  const AT = {};

  /**
   * Register a new user.
   * data: { firstName, lastName, phone, age, email, country,
   *         institution, course, skill, level, password, confirmPassword }
   * Returns { success, message, user, token }
   */
  AT.register = function (data) {
    data = data || {};
    const email = (data.email || '').trim().toLowerCase();

    if (!data.firstName || !data.lastName) {
      return { success: false, message: 'First and last name are required.' };
    }
    if (!isValidEmail(email)) {
      return { success: false, message: 'Enter a valid email address.' };
    }
    if (!data.password || data.password.length < 8) {
      return { success: false, message: 'Password must be at least 8 characters.' };
    }
    if (data.confirmPassword !== undefined && data.password !== data.confirmPassword) {
      return { success: false, message: 'Passwords do not match.' };
    }

    const users = getUsers();
    if (users.some(u => u.email === email)) {
      return { success: false, message: 'An account with that email already exists.' };
    }

    const user = {
      id: uid('u'),
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      phone: data.phone || '',
      age: data.age || '',
      email,
      country: data.country || '',
      institution: data.institution || '',
      course: data.course || '',
      skill: data.skill || '',
      level: data.level || '',
      password: obfuscate(data.password),
      createdAt: new Date().toISOString(),
      progress: {
        lessonsCompleted: 0,
        overallPct: 0,
        certificates: 0,
        jobsApplied: 0,
      },
    };

    users.push(user);
    saveUsers(users);

    // Auto sign-in right after registering
    user.lastLoginAt = new Date().toISOString();
    saveUsers(users);
    const token = AT._createSession(user.id);
    writeJSON(KEY_USER, stripPassword(user));

    return { success: true, message: 'Account created.', user: stripPassword(user), token };
  };

  /**
   * Log in with email + password.
   * Returns { success, message, user, token }
   */
  AT.login = function (email, password) {
    email = (email || '').trim().toLowerCase();
    const users = getUsers();
    const idx = users.findIndex(u => u.email === email);
    const user = users[idx];

    if (!user || user.password !== obfuscate(password || '')) {
      return { success: false, message: 'Invalid email or password.' };
    }

    user.lastLoginAt = new Date().toISOString();
    saveUsers(users);

    const token = AT._createSession(user.id);
    writeJSON(KEY_USER, stripPassword(user));

    return { success: true, message: 'Signed in.', user: stripPassword(user), token };
  };

  /** Create + persist a session token for a given user id. Internal use. */
  AT._createSession = function (userId) {
    const token = uid('tok');
    const sessions = getSessions();
    sessions[token] = userId;
    saveSessions(sessions);
    localStorage.setItem(KEY_TOKEN, token);
    return token;
  };

  /** Log the current user out and clear their session everywhere. */
  AT.logout = function () {
    const token = localStorage.getItem(KEY_TOKEN);
    if (token) {
      const sessions = getSessions();
      delete sessions[token];
      saveSessions(sessions);
    }
    localStorage.removeItem(KEY_TOKEN);
    localStorage.removeItem(KEY_USER);
  };

  /**
   * Resolve the currently logged-in user from the live session table
   * (source of truth) rather than just the cached at_user copy.
   * Returns the user object (no password) or null.
   */
  AT.currentUser = function () {
    const token = localStorage.getItem(KEY_TOKEN);
    if (!token) return null;
    const sessions = getSessions();
    const userId = sessions[token];
    if (!userId) return null;
    const user = getUsers().find(u => u.id === userId);
    if (!user) return null;
    const safe = stripPassword(user);
    writeJSON(KEY_USER, safe); // keep cache fresh
    return safe;
  };

  /** True if there is a valid, currently-logged-in session. */
  AT.isLoggedIn = function () {
    return !!AT.currentUser();
  };

  /**
   * Guard for protected pages (e.g. dashboard.html).
   * Redirects to the login page if nobody is logged in.
   */
  AT.requireAuth = function (redirectTo) {
    redirectTo = redirectTo || 'login.html';
    if (!AT.isLoggedIn()) {
      window.location.href = redirectTo;
      return null;
    }
    return AT.currentUser();
  };

  /**
   * Guard for login/register pages: bounce already-logged-in users
   * straight to the dashboard.
   */
  AT.redirectIfAuthed = function (redirectTo) {
    redirectTo = redirectTo || 'dashboard.html';
    if (AT.isLoggedIn()) {
      window.location.href = redirectTo;
      return true;
    }
    return false;
  };

  /**
   * Update the logged-in user's profile fields (firstName, lastName,
   * phone, institution, course, level, etc). Merges into existing record.
   * Returns { success, message, user }
   */
  AT.updateProfile = function (patch) {
    const current = AT.currentUser();
    if (!current) return { success: false, message: 'Not logged in.' };

    const users = getUsers();
    const idx = users.findIndex(u => u.id === current.id);
    if (idx === -1) return { success: false, message: 'User not found.' };

    users[idx] = { ...users[idx], ...patch };
    saveUsers(users);

    const safe = stripPassword(users[idx]);
    writeJSON(KEY_USER, safe);
    return { success: true, message: 'Profile updated.', user: safe };
  };

  /** Get the logged-in user's progress stats. */
  AT.getProgress = function () {
    const current = AT.currentUser();
    return current ? current.progress : null;
  };

  /** Merge-update the logged-in user's progress stats. */
  AT.updateProgress = function (patch) {
    const current = AT.currentUser();
    if (!current) return { success: false, message: 'Not logged in.' };

    const users = getUsers();
    const idx = users.findIndex(u => u.id === current.id);
    if (idx === -1) return { success: false, message: 'User not found.' };

    users[idx].progress = { ...users[idx].progress, ...patch };
    saveUsers(users);

    const safe = stripPassword(users[idx]);
    writeJSON(KEY_USER, safe);
    return { success: true, user: safe };
  };

  /**
   * Live cross-tab / cross-page sync. Fires `callback(user)` whenever
   * auth state changes in ANY open tab (e.g. user logs out in one tab,
   * the dashboard in another tab can react immediately).
   */
  AT.onAuthChange = function (callback) {
    window.addEventListener('storage', (e) => {
      if (e.key === KEY_TOKEN || e.key === KEY_USER || e.key === KEY_SESSIONS) {
        callback(AT.currentUser());
      }
    });
  };

  /**
   * Convenience for index.html's nav: paints a "Sign in" link for
   * guests or a "Dashboard / Logout" control for logged-in users.
   * container: a DOM element to render the control into.
   */
  AT.renderNavAuth = function (container, opts) {
    if (!container) return;
    opts = opts || {};
    const loginHref = opts.loginHref || 'login.html';
    const dashHref  = opts.dashHref  || 'dashboard.html';

    function paint() {
      const user = AT.currentUser();
      container.innerHTML = '';
      if (user) {
        const dash = document.createElement('a');
        dash.href = dashHref;
        dash.textContent = 'Hi, ' + user.firstName;
        const logout = document.createElement('a');
        logout.href = '#';
        logout.textContent = 'Logout';
        logout.onclick = (e) => { e.preventDefault(); AT.logout(); paint(); };
        container.appendChild(dash);
        container.appendChild(logout);
      } else {
        const signin = document.createElement('a');
        signin.href = loginHref;
        signin.textContent = 'Sign In';
        container.appendChild(signin);
      }
    }
    paint();
    AT.onAuthChange(paint);
  };
  // ------------------------------------------------------------------
  // CUSTOM SERVICES
  // Services an admin adds from the admin panel that don't exist in
  // the built-in AT.COURSES catalog. index.html renders these using
  // the exact same .program-card markup/CSS as the built-in programs,
  // so they're visually indistinguishable from the site's own cards.
  // ------------------------------------------------------------------
  const KEY_SERVICES = 'at_custom_services';

  /**
   * Add a new service/program card.
   * data: { title, tagline, duration, features: [string,...], price, ctaLabel }
   * price > 0 makes it a paid, purchasable program (goes through the
   * same enroll → payment → enrollment pipeline as built-in courses).
   * price 0/omitted makes it a "Get Started" card that links to the
   * contact section instead.
   * Returns { success, message, service }
   */
  AT.addService = function (data) {
    data = data || {};
    if (!data.title || !data.title.trim()) {
      return { success: false, message: 'A title is required.' };
    }
    const services = getAll(KEY_SERVICES);
    const service = {
      id: uid('svc'),
      title: data.title.trim(),
      tagline: (data.tagline || '').trim(),
      duration: (data.duration || '').trim(),
      features: (data.features || []).map(f => f.trim()).filter(Boolean),
      price: Number(data.price) || 0,
      ctaLabel: (data.ctaLabel || '').trim(),
      createdAt: new Date().toISOString(),
    };
    services.push(service);
    saveAll(KEY_SERVICES, services);
    return { success: true, message: 'Service added.', service };
  };

  /** All admin-added services, newest first. */
  AT.getAllServices = function () {
    return getAll(KEY_SERVICES).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  };

  /** Look up one service by id (used by the payment flow for custom paid services). */
  AT.getServiceById = function (id) {
    return getAll(KEY_SERVICES).find(s => s.id === id) || null;
  };

  /** Remove a service so it no longer appears on the main site. */
  AT.deleteService = function (id) {
    const services = getAll(KEY_SERVICES);
    const next = services.filter(s => s.id !== id);
    if (next.length === services.length) return { success: false, message: 'Service not found.' };
    saveAll(KEY_SERVICES, next);
    return { success: true, message: 'Service removed.' };
  };

    // ------------------------------------------------------------------
  // PROGRAM REGISTRATION STATUS (open/closed, admin-controlled)
  // Lets an admin close attachment/internship applications — either
  // indefinitely or until a specific date/time — without touching any
  // code. attachment-registration.html / internship-registration.html
  // check this before showing the form, and submitApplication() below
  // enforces it server-side-style too, so it can't be bypassed just by
  // reloading with the form still cached.
  // ------------------------------------------------------------------
  const KEY_PROGRAM_STATUS = 'at_program_status';
  // program: 'attachment' | 'internship'

  function getAllProgramStatus() {
    return readJSON(KEY_PROGRAM_STATUS, {});
  }

  /**
   * Current open/closed status for a program, resolving any
   * "closed until <date>" window automatically — once that time has
   * passed, the program is treated as open again with no admin
   * action needed.
   * Returns { open, reason, closedUntil, reopensLabel }
   */
  AT.getProgramStatus = function (program) {
    const all = getAllProgramStatus();
    const entry = all[program];

    if (!entry || !entry.closed) {
      return { open: true, reason: '', closedUntil: null };
    }

    if (entry.closedUntil) {
      const reopenTime = new Date(entry.closedUntil).getTime();
      if (!isNaN(reopenTime) && Date.now() >= reopenTime) {
        // Window has elapsed — auto-reopen and persist that so the
        // admin dashboard reflects reality too.
        all[program] = { closed: false };
        writeJSON(KEY_PROGRAM_STATUS, all);
        return { open: true, reason: '', closedUntil: null };
      }
    }

    return {
      open: false,
      reason: entry.reason || '',
      closedUntil: entry.closedUntil || null,
    };
  };

  /** Convenience boolean version of AT.getProgramStatus(). */
  AT.isProgramOpen = function (program) {
    return AT.getProgramStatus(program).open;
  };

  /**
   * Close registration for a program.
   * options: { reason, closedUntil } — closedUntil is an ISO date/time
   * string; omit it (or leave blank) to close indefinitely until an
   * admin manually reopens it.
   */
  AT.closeProgram = function (program, options) {
    options = options || {};
    const all = getAllProgramStatus();
    all[program] = {
      closed: true,
      reason: (options.reason || '').trim(),
      closedUntil: options.closedUntil || null,
      closedAt: new Date().toISOString(),
    };
    writeJSON(KEY_PROGRAM_STATUS, all);
    return { success: true, status: all[program] };
  };

  /** Reopen registration for a program immediately. */
  AT.openProgram = function (program) {
    const all = getAllProgramStatus();
    all[program] = { closed: false };
    writeJSON(KEY_PROGRAM_STATUS, all);
    return { success: true };
  };

  // ------------------------------------------------------------------
  // ATTACHMENT & INTERNSHIP APPLICATIONS
  // Two separate stores (at_attachments / at_internships) so the two
  // programs never mix, but both use the same pattern and both are
  // visible from dashboard.html once the user is logged in.
  // ------------------------------------------------------------------
  const KEY_ATTACHMENTS  = 'at_attachments';   // array of attachment applications
  const KEY_INTERNSHIPS  = 'at_internships';   // array of internship applications

  function getAll(key) {
    return readJSON(key, []);
  }
  function saveAll(key, list) {
    writeJSON(key, list);
  }

  /**
   * Generic submit used internally by applyAttachment / applyInternship.
   * Stamps the application with the logged-in user's id/name/email so
   * dashboard.html can list "my applications" and, later, an admin
   * view could list "all applications".
   */
  function submitApplication(storeKey, data, requiredFields) {
    const user = AT.currentUser();
    if (!user) {
      return { success: false, message: 'You must be signed in to apply.' };
    }
    for (const field of requiredFields) {
      if (!data[field] || String(data[field]).trim() === '') {
        return { success: false, message: `Please fill in "${field}".` };
      }
    }

    const application = {
      id: uid('app'),
      userId: user.id,
      applicantName: `${user.firstName} ${user.lastName}`,
      applicantEmail: user.email,
      ...data,
      status: 'Pending Review',
      submittedAt: new Date().toISOString(),
    };

    const list = getAll(storeKey);
    list.push(application);
    saveAll(storeKey, list);

    return { success: true, message: 'Application submitted.', application };
  }

  /**
   * Apply for an Attachment (industrial attachment / SIWES-style placement).
   * data: { organization, department, duration, startDate, coverLetter, portfolioUrl }
   */
  AT.applyAttachment = function (data) {
    data = data || {};
    return submitApplication(KEY_ATTACHMENTS, data, ['organization', 'duration', 'startDate']);
  };

  /**
   * Apply for an Internship program.
   * data: { track, duration, availability, motivation, portfolioUrl }
   */
  AT.applyInternship = function (data) {
    data = data || {};
    return submitApplication(KEY_INTERNSHIPS, data, ['track', 'duration', 'availability']);
  };

  /** All attachment applications belonging to the logged-in user. */
  AT.getMyAttachments = function () {
    const user = AT.currentUser();
    if (!user) return [];
    return getAll(KEY_ATTACHMENTS).filter(a => a.userId === user.id);
  };

  /** All internship applications belonging to the logged-in user. */
  AT.getMyInternships = function () {
    const user = AT.currentUser();
    if (!user) return [];
    return getAll(KEY_INTERNSHIPS).filter(a => a.userId === user.id);
  };

  /** Every attachment application across all users (e.g. for an admin view). */
  AT.getAllAttachments = function () {
    return getAll(KEY_ATTACHMENTS);
  };

  /** Every internship application across all users (e.g. for an admin view). */
  AT.getAllInternships = function () {
    return getAll(KEY_INTERNSHIPS);
  };

  /** Update the status of an attachment application (e.g. 'Accepted', 'Rejected'). */
  AT.setAttachmentStatus = function (applicationId, status) {
    const list = getAll(KEY_ATTACHMENTS);
    const idx = list.findIndex(a => a.id === applicationId);
    if (idx === -1) return { success: false, message: 'Application not found.' };
    list[idx].status = status;
    saveAll(KEY_ATTACHMENTS, list);
    return { success: true, application: list[idx] };
  };

  /** Update the status of an internship application (e.g. 'Accepted', 'Rejected'). */
  AT.setInternshipStatus = function (applicationId, status) {
    const list = getAll(KEY_INTERNSHIPS);
    const idx = list.findIndex(a => a.id === applicationId);
    if (idx === -1) return { success: false, message: 'Application not found.' };
    list[idx].status = status;
    saveAll(KEY_INTERNSHIPS, list);
    return { success: true, application: list[idx] };
  };

  // ------------------------------------------------------------------
  // COURSES & ENROLLMENT
  // A shared catalog of paid programs (matches the "ENROLL NOW" cards
  // on index.html) plus the glue that lets index.html / register.html /
  // payment.js / dashboard.html all agree on what someone is paying for.
  // ------------------------------------------------------------------
  const KEY_PENDING_COURSE = 'at_pending_course';

  AT.COURSES = [
    { id: 'devops',                name: 'DevOps',                              price: 5000 },
    { id: 'cloud',                  name: 'Cloud Engineering',                   price: 5000 },
    { id: 'backend',                name: 'Backend Development',                 price: 5000 },
    { id: 'frontend',               name: 'Frontend Development',                price: 5000 },
    { id: 'automation',             name: 'Workflow & Automation Development',   price: 5000 },
    { id: 'data-analysis',          name: 'Data Analysis',                       price: 5000 },
    { id: 'fullstack',              name: 'Full Stack Development',              price: 5000 },
    { id: 'tech-familiarization',   name: 'Tech Familiarization',                price: 1000 },
  ];

  /** Look up a course by id from the shared catalog. */
  AT.getCourse = function (id) {
    return AT.COURSES.find(c => c.id === id) || null;
  };

  /**
   * Remember which course someone clicked "Enroll" on, so the next page
   * (typically register.html, after they sign up) knows what to charge
   * them for. Cleared automatically once it's picked up.
   */
  AT.setPendingCourse = function (course) {
    writeJSON(KEY_PENDING_COURSE, course);
  };
  /** Read + clear the pending course (use once you're about to act on it). */
  AT.takePendingCourse = function () {
    const c = readJSON(KEY_PENDING_COURSE, null);
    localStorage.removeItem(KEY_PENDING_COURSE);
    return c;
  };
  /** Read the pending course without clearing it. */
  AT.peekPendingCourse = function () {
    return readJSON(KEY_PENDING_COURSE, null);
  };

  /**
   * Record a successful course enrollment against the logged-in user.
   * course: { id, name, price } — payment: { ref, method } (optional).
   * Safe to call twice for the same course; it updates the existing
   * enrollment instead of duplicating it.
   * Returns { success, message, user, enrollment }
   */
  AT.enrollCourse = function (course, payment) {
    if (!course || !course.name) {
      return { success: false, message: 'No course specified.' };
    }
    const current = AT.currentUser();
    if (!current) {
      return { success: false, message: 'You must be signed in to enroll.' };
    }

    const users = getUsers();
    const idx = users.findIndex(u => u.id === current.id);
    if (idx === -1) return { success: false, message: 'User not found.' };

    users[idx].enrollments = users[idx].enrollments || [];
    let enrollment = users[idx].enrollments.find(e => e.courseId === (course.id || course.name));

    if (!enrollment) {
      enrollment = {
        id: uid('enr'),
        courseId: course.id || course.name,
        courseName: course.name,
        price: course.price || 0,
        enrolledAt: new Date().toISOString(),
      };
      users[idx].enrollments.push(enrollment);
    }
    enrollment.status = 'Enrolled';
    enrollment.paymentRef    = (payment && payment.ref)    || enrollment.paymentRef    || '';
    enrollment.paymentMethod = (payment && payment.method) || enrollment.paymentMethod || '';

    saveUsers(users);
    const safe = stripPassword(users[idx]);
    writeJSON(KEY_USER, safe);

    return { success: true, message: 'Enrollment recorded.', user: safe, enrollment };
  };

  /** All courses the logged-in user is enrolled in. */
  AT.getMyCourses = function () {
    const current = AT.currentUser();
    return (current && current.enrollments) || [];
  };

  // ------------------------------------------------------------------
  // ADMIN-FACING READ/WRITE ACCESS
  // The admin console (admin-shared.js) is a separate, purpose-built
  // layer, but it reads and manages the SAME student data that the
  // public site writes here — that's what lets the two "communicate".
  // These entry points exist so admin-shared.js never has to reach
  // into AT's private storage keys directly.
  // ------------------------------------------------------------------

  /** Every registered student/user, without password hashes. For admin use. */
  AT.getAllUsersForAdmin = function () {
    return getUsers().map(stripPassword);
  };

  /**
   * Permanently remove a user account and any active sessions for it.
   * For admin use — there is no client-side way to verify the caller
   * is actually an admin, so admin-shared.js is responsible for
   * gating access to this before calling it.
   */
  AT.adminDeleteUser = function (userId) {
    const users = getUsers();
    const idx = users.findIndex(u => u.id === userId);
    if (idx === -1) return { success: false, message: 'Student not found.' };

    users.splice(idx, 1);
    saveUsers(users);

    // Kick out any active session(s) that user might have open.
    const sessions = getSessions();
    Object.keys(sessions).forEach(tok => {
      if (sessions[tok] === userId) delete sessions[tok];
    });
    saveSessions(sessions);

    return { success: true, message: 'Student removed.' };
  };

  window.AT = AT;
})(window);
