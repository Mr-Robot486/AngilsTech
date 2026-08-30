(function (window) {
  'use strict';

  if (!window.AT) {
    console.error('admin-shared.js requires auth-shared.js to be loaded first.');
  }

  // ---- storage keys ----------------------------------------------------
  const KEY_ADMINS       = 'admin_admins';    // array of admin accounts
  const KEY_SESSIONS     = 'admin_sessions';  // { token: adminId }
  const KEY_TOKEN        = 'admin_token';     // current tab's admin session token
  const KEY_ADMIN_USER   = 'admin_user';      // cached copy of logged-in admin (no password)
  const KEY_ADMIN_CODE   = 'admin_code';      // shared registration code
  const KEY_SCHOOLS      = 'at_schools';      // school partnership registrations (public site can write to this)
  const KEY_MESSAGES     = 'at_messages';     // contact-form messages (public site can write to this)

  const DEFAULT_ADMIN_CODE = 'AGT-2026-SECURE';

  // ---- tiny helpers ------------------------------------------------------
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
    return btoa(unescape(encodeURIComponent(pw)));
  }
  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
  function isSameDay(isoA, isoB) {
    if (!isoA || !isoB) return false;
    const a = new Date(isoA), b = new Date(isoB);
    return a.toDateString() === b.toDateString();
  }
  function stripPassword(admin) {
    if (!admin) return admin;
    const { password, ...safe } = admin;
    return safe;
  }

  // ---- low-level admin data access ---------------------------------------
  function getAdmins() { return readJSON(KEY_ADMINS, []); }
  function saveAdmins(list) { writeJSON(KEY_ADMINS, list); }
  function getAdminSessions() { return readJSON(KEY_SESSIONS, {}); }
  function saveAdminSessions(s) { writeJSON(KEY_SESSIONS, s); }

  const ADMIN = {};

  // ==================================================================
  // ADMIN CODE
  // Controls who's allowed to register as an admin. The very first
  // admin ever registered bootstraps the system (no code needed) and
  // becomes a Super Admin; everyone after that needs the current code.
  // ==================================================================
  ADMIN.getCode = function () {
    let code = localStorage.getItem(KEY_ADMIN_CODE);
    if (!code) {
      code = DEFAULT_ADMIN_CODE;
      localStorage.setItem(KEY_ADMIN_CODE, code);
    }
    return code;
  };

  ADMIN.setCode = function (newCode) {
    if (!newCode || newCode.trim().length < 4) {
      return { success: false, message: 'Admin code must be at least 4 characters.' };
    }
    localStorage.setItem(KEY_ADMIN_CODE, newCode.trim().toUpperCase());
    return { success: true, message: 'Admin code updated.' };
  };

  ADMIN.isBootstrapMode = function () {
    return getAdmins().length === 0;
  };

  // ==================================================================
  // ADMIN ACCOUNTS & SESSIONS
  // ==================================================================

  /**
   * Register a new admin.
   * data: { firstName, lastName, email, phone, department, role, adminCode, password }
   * Returns { success, message, admin, token, errors? }
   */
  ADMIN.register = function (data) {
    data = data || {};
    const email = (data.email || '').trim().toLowerCase();
    const errors = {};

    if (!data.firstName) errors.firstName = 'First name is required.';
    if (!data.lastName) errors.lastName = 'Last name is required.';
    if (!isValidEmail(email)) errors.email = 'Enter a valid email address.';
    if (!data.phone) errors.phone = 'Valid phone required.';
    if (!data.department) errors.department = 'Select a department.';
    if (!data.role) errors.role = 'Select a role.';
    if (!data.password || data.password.length < 8) errors.password = 'Password must be at least 8 characters.';

    const admins = getAdmins();
    const bootstrap = admins.length === 0;

    if (!bootstrap) {
      const submittedCode = (data.adminCode || '').trim().toUpperCase();
      if (!submittedCode) {
        errors.adminCode = 'Enter a valid admin code.';
      } else if (submittedCode !== ADMIN.getCode()) {
        errors.adminCode = 'Incorrect admin code.';
      }
    }

    if (Object.keys(errors).length) {
      return { success: false, message: 'Please fix the highlighted fields.', errors };
    }

    if (admins.some(a => a.email === email)) {
      return { success: false, message: 'An admin with that email already exists.' };
    }

    const admin = {
      id: uid('adm'),
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      email,
      phone: data.phone.trim(),
      department: data.department,
      role: bootstrap ? 'super' : data.role, // first admin is always Super Admin
      password: obfuscate(data.password),
      createdAt: new Date().toISOString(),
    };

    admins.push(admin);
    saveAdmins(admins);

    const token = ADMIN._createSession(admin.id);
    writeJSON(KEY_ADMIN_USER, stripPassword(admin));

    return { success: true, message: 'Admin account created.', admin: stripPassword(admin), token };
  };

  /** Log in with email + password. Returns { success, message, admin, token } */
  ADMIN.login = function (email, password) {
    email = (email || '').trim().toLowerCase();
    const admins = getAdmins();
    const admin = admins.find(a => a.email === email);

    if (!admin || admin.password !== obfuscate(password || '')) {
      return { success: false, message: 'Invalid credentials.' };
    }

    const token = ADMIN._createSession(admin.id);
    writeJSON(KEY_ADMIN_USER, stripPassword(admin));

    return { success: true, message: 'Signed in.', admin: stripPassword(admin), token };
  };

  ADMIN._createSession = function (adminId) {
    const token = uid('atok');
    const sessions = getAdminSessions();
    sessions[token] = adminId;
    saveAdminSessions(sessions);
    localStorage.setItem(KEY_TOKEN, token);
    return token;
  };

  ADMIN.logout = function () {
    const token = localStorage.getItem(KEY_TOKEN);
    if (token) {
      const sessions = getAdminSessions();
      delete sessions[token];
      saveAdminSessions(sessions);
    }
    localStorage.removeItem(KEY_TOKEN);
    localStorage.removeItem(KEY_ADMIN_USER);
  };

  /** Resolve the current admin from the live session table. Returns admin or null. */
  ADMIN.currentAdmin = function () {
    const token = localStorage.getItem(KEY_TOKEN);
    if (!token) return null;
    const sessions = getAdminSessions();
    const adminId = sessions[token];
    if (!adminId) return null;
    const admin = getAdmins().find(a => a.id === adminId);
    if (!admin) return null;
    const safe = stripPassword(admin);
    writeJSON(KEY_ADMIN_USER, safe);
    return safe;
  };

  ADMIN.isLoggedIn = function () {
    return !!ADMIN.currentAdmin();
  };

  /** Guard for admin_dashboard.html — redirects to admin_login.html if not signed in. */
  ADMIN.requireAuth = function (redirectTo) {
    redirectTo = redirectTo || 'admin_login.html';
    if (!ADMIN.isLoggedIn()) {
      window.location.href = redirectTo;
      return null;
    }
    return ADMIN.currentAdmin();
  };

  /** Guard for admin_login.html / admin_register.html — bounce signed-in admins to the dashboard. */
  ADMIN.redirectIfAuthed = function (redirectTo) {
    redirectTo = redirectTo || 'admin_dashboard.html';
    if (ADMIN.isLoggedIn()) {
      window.location.href = redirectTo;
      return true;
    }
    return false;
  };

  /** All admin accounts (no passwords). */
  ADMIN.getAllAdmins = function () {
    return getAdmins().map(stripPassword);
  };

  /**
   * Remove an admin account. Refuses to remove the last remaining
   * Super Admin so the console can never lock everyone out.
   */
  ADMIN.deleteAdmin = function (adminId) {
    const admins = getAdmins();
    const target = admins.find(a => a.id === adminId);
    if (!target) return { success: false, message: 'Admin not found.' };

    const superAdmins = admins.filter(a => a.role === 'super');
    if (target.role === 'super' && superAdmins.length <= 1) {
      return { success: false, message: 'Cannot remove the last Super Admin.' };
    }

    const next = admins.filter(a => a.id !== adminId);
    saveAdmins(next);

    const sessions = getAdminSessions();
    Object.keys(sessions).forEach(tok => { if (sessions[tok] === adminId) delete sessions[tok]; });
    saveAdminSessions(sessions);

    return { success: true, message: 'Admin removed.' };
  };

  // ==================================================================
  // SCHOOL REGISTRATIONS
  // No school-facing registration form exists on the public site yet,
  // so this store starts empty and the Schools panel shows a real
  // (honest) empty state until one is built. The API is ready either
  // way — a future "Register your school" page just needs to call
  // ADMIN.submitSchool(data).
  // ==================================================================
  ADMIN.submitSchool = function (data) {
    data = data || {};
    if (!data.schoolName || !data.contactEmail) {
      return { success: false, message: 'School name and contact email are required.' };
    }
    const schools = readJSON(KEY_SCHOOLS, []);
    const school = {
      id: uid('sch'),
      schoolName: data.schoolName,
      schoolType: data.schoolType || 'Not specified',
      county: data.county || '',
      regNumber: data.regNumber || '—',
      contactName: data.contactName || '',
      contactEmail: data.contactEmail,
      tracks: data.tracks || [],
      numTeams: data.numTeams || 1,
      teamSize: data.teamSize || 1,
      status: 'pending',
      submittedAt: new Date().toISOString(),
    };
    schools.push(school);
    writeJSON(KEY_SCHOOLS, schools);
    return { success: true, school };
  };

  ADMIN.getAllSchools = function () {
    return readJSON(KEY_SCHOOLS, []);
  };

  ADMIN.setSchoolStatus = function (schoolId, status) {
    const schools = readJSON(KEY_SCHOOLS, []);
    const idx = schools.findIndex(s => s.id === schoolId);
    if (idx === -1) return { success: false, message: 'School not found.' };
    schools[idx].status = status;
    writeJSON(KEY_SCHOOLS, schools);
    return { success: true, school: schools[idx] };
  };

  // ==================================================================
  // CONTACT MESSAGES
  // Same situation as schools: the store and API exist and are wired
  // into the dashboard; the public site doesn't have a contact form
  // yet, so it starts empty rather than showing fake messages.
  // ==================================================================
  ADMIN.submitMessage = function (data) {
    data = data || {};
    if (!data.email || !data.message) {
      return { success: false, message: 'Email and message are required.' };
    }
    const messages = readJSON(KEY_MESSAGES, []);
    const msg = {
      id: uid('msg'),
      name: data.name || 'Anonymous',
      email: data.email,
      subject: data.subject || '(no subject)',
      message: data.message,
      receivedAt: new Date().toISOString(),
      status: 'unread',
    };
    messages.push(msg);
    writeJSON(KEY_MESSAGES, messages);
    return { success: true, message: msg };
  };

  ADMIN.getAllMessages = function () {
    return readJSON(KEY_MESSAGES, []);
  };

  ADMIN.markMessageRead = function (msgId) {
    const messages = readJSON(KEY_MESSAGES, []);
    const idx = messages.findIndex(m => m.id === msgId);
    if (idx === -1) return { success: false };
    messages[idx].status = 'read';
    writeJSON(KEY_MESSAGES, messages);
    return { success: true };
  };

    // ==================================================================
  // PROGRAM REGISTRATION CONTROLS (attachment / internship open-close)
  // Thin wrapper around AT's status store, so the dashboard never has
  // to touch localStorage keys directly.
  // ==================================================================
  ADMIN.getProgramStatus = function (program) {
    return window.AT ? window.AT.getProgramStatus(program) : { open: true };
  };

  /** options: { reason, closedUntil (ISO datetime string, optional) } */
  ADMIN.closeProgram = function (program, options) {
    if (!window.AT) return { success: false, message: 'Site data layer unavailable.' };
    return window.AT.closeProgram(program, options);
  };

  ADMIN.openProgram = function (program) {
    if (!window.AT) return { success: false, message: 'Site data layer unavailable.' };
    return window.AT.openProgram(program);
  };

   // ==================================================================
  // SERVICES
  // Lets an admin add a program/service card that isn't in the site's
  // built-in catalog. Storage lives in auth-shared.js (AT) since
  // index.html — the public site — is what renders these; this is
  // just the admin-facing wrapper around that same store.
  // ==================================================================
  ADMIN.addService = function (data) {
    if (!window.AT) return { success: false, message: 'Site data layer unavailable.' };
    return window.AT.addService(data);
  };

  ADMIN.getAllServices = function () {
    return window.AT ? window.AT.getAllServices() : [];
  };

  ADMIN.deleteService = function (id) {
    if (!window.AT) return { success: false, message: 'Site data layer unavailable.' };
    return window.AT.deleteService(id);
  };

  // ==================================================================
  // STUDENTS (delegates to auth-shared.js — the public site's store)
  // ==================================================================
  ADMIN.getAllStudents = function () {
    return window.AT ? window.AT.getAllUsersForAdmin() : [];
  };

  ADMIN.deleteStudent = function (studentId) {
    if (!window.AT) return { success: false, message: 'Site data layer unavailable.' };
    return window.AT.adminDeleteUser(studentId);
  };

  // ==================================================================
  // DASHBOARD STATS
  // Pulls live numbers from AT's stores (students, attachments,
  // internships, course enrollments) plus this file's own stores
  // (schools, messages) — this is the "communication" layer between
  // the admin console and everything happening on the main site.
  // ==================================================================

  /** Bucket a raw `skill` string from registration into one of 5 track categories. */
  function bucketTrack(skill) {
    const s = (skill || '').toLowerCase();
    if (s.includes('devops') || s.includes('cloud')) return 'DevOps & Cloud';
    if (s.includes('cyber')) return 'Cybersecurity';
    if (s.includes('ai') || s.includes('data')) return 'AI & Data';
    if (s.includes('frontend') || s.includes('backend') || s.includes('full-stack') ||
        s.includes('software') || s.includes('qa')) return 'Software & Web Dev';
    return 'Other';
  }

  ADMIN.getStats = function () {
    const students     = ADMIN.getAllStudents();
    const schools       = ADMIN.getAllSchools();
    const messages       = ADMIN.getAllMessages();
    const attachments   = window.AT ? window.AT.getAllAttachments() : [];
    const internships   = window.AT ? window.AT.getAllInternships() : [];

    const today = new Date().toISOString();
    const activeToday = students.filter(s => isSameDay(s.lastLoginAt, today)).length;

    const pendingSchools = schools.filter(s => s.status === 'pending').length;
    const unreadMessages = messages.filter(m => m.status === 'unread').length;

    let totalRevenue = 0;
    const tracks = {};
    students.forEach(s => {
      (s.enrollments || []).forEach(e => { totalRevenue += Number(e.price) || 0; });
      const bucket = bucketTrack(s.skill);
      tracks[bucket] = (tracks[bucket] || 0) + 1;
    });

    // ── Recent activity feed, assembled from real events across the site ──
    const activity = [];
    students.forEach(s => {
      activity.push({
        type: 'reg',
        title: `${s.firstName} ${s.lastName} registered`,
        detail: s.skill || 'New student',
        at: s.createdAt,
      });
      (s.enrollments || []).forEach(e => {
        activity.push({
          type: 'cert',
          title: `${s.firstName} ${s.lastName} enrolled in ${e.courseName}`,
          detail: e.price ? `Ksh ${Number(e.price).toLocaleString()} · ${e.paymentMethod || 'paid'}` : '',
          at: e.enrolledAt,
        });
      });
    });
    attachments.forEach(a => {
      activity.push({
        type: 'job',
        title: `${a.applicantName} applied for attachment`,
        detail: a.organization || '',
        at: a.submittedAt,
      });
    });
    internships.forEach(i => {
      activity.push({
        type: 'job',
        title: `${i.applicantName} applied for internship`,
        detail: i.track || '',
        at: i.submittedAt,
      });
    });
    schools.forEach(s => {
      activity.push({
        type: 'school',
        title: `${s.schoolName} registered as a partner school`,
        detail: s.county || '',
        at: s.submittedAt,
      });
    });

    activity.sort((a, b) => new Date(b.at) - new Date(a.at));
    const recentActivity = activity.slice(0, 8).map(a => ({
      type: a.type,
      title: a.title,
      detail: a.detail,
      time: timeAgo(a.at),
    }));

    return {
      success: true,
      stats: {
        totalUsers: students.length,
        activeToday,
        totalSchools: schools.length,
        pendingSchools,
        unreadMessages,
        totalRevenue,
      },
      tracks,
      recentActivity,
    };
  };

  function timeAgo(iso) {
    if (!iso) return '';
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + 'm ago';
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    const days = Math.floor(hrs / 24);
    if (days < 30) return days + 'd ago';
    return new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
  }

  window.ADMIN = ADMIN;
})(window);
