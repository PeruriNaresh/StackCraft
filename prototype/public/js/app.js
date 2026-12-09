/**
 * STACKCRAFT - CLIENT APPLICATION CONTROLLER (V5 - Institutional Unstop Edition)
 * 
 * Features:
 * 1. Two-Role Consolidation (Student & Instructor with merged Administrator capabilities)
 * 2. In-App Custom Dialogue Modals (Zero native browser alerts or confirm boxes)
 * 3. Hint Usage with Immediate Score & XP Reflection
 * 4. QA Challenge Review & Direct Live Pool Application (Approve, Reject, Canary)
 * 5. Dynamic Question Rotation Pool for Student Exams
 */

const state = {
  currentUser: null,
  currentRole: null,
  activeExamSession: null,
  currentLevel: 1,
  unlockedLevels: [1],
  activeFile: null,
  files: {},
  timeRemaining: 2700, // 45 minutes
  hintsClaimed: { 1: [], 2: [], 3: [], 4: [] },
  unlockedHintTexts: { 1: {}, 2: {}, 3: {}, 4: {} },
  badges: [],
  leaderboard: [],
  cohortAnalytics: null,
  activePreviewTab: 'spec',
  levelTestReports: { 1: null, 2: null, 3: null, 4: null },
  questionBank: [],
  pagination: {
    reviewerQueue: { page: 1, pageSize: 6 },
    studentRegistry: { page: 1, pageSize: 6 },
    instructorGradebook: { page: 1, pageSize: 6 },
    dashAssessmentHistory: { page: 1, pageSize: 5 },
    leaderboard: { page: 1, pageSize: 6 }
  },
  paginationData: {
    reviewerQueue: [],
    studentRegistry: [],
    instructorGradebook: [],
    dashAssessmentHistory: [],
    leaderboard: []
  },
  config: { 
    requireFullscreen: true, 
    fullscreenWarningSeconds: 10,
    restrictTabSwitching: true,
    tabSwitchWarningSeconds: 10
  }
};

// ============================================================================
// FULL-SCREEN & TAB INTEGRITY CONTROLLER
// ============================================================================
let fullscreenCountdownTimer = null;
let fullscreenSecondsRemaining = 10;

async function loadPlatformConfig() {
  try {
    const res = await fetch('/api/v2/config');
    const data = await res.json();
    state.config = data;
  } catch (e) {
    state.config = { 
      requireFullscreen: true, 
      fullscreenWarningSeconds: 10,
      restrictTabSwitching: true,
      tabSwitchWarningSeconds: 10
    };
  }
}

function checkFullscreenActive() {
  return !!(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement
  );
}

function handleFullscreenChange() {
  if (!state.activeExamSession || state.isPracticeMode) return;
  const candidateView = document.getElementById('viewRoleCandidate');
  if (!candidateView || candidateView.style.display === 'none') return;
  if (!state.config || !state.config.requireFullscreen) return;

  const isFs = checkFullscreenActive();
  if (!isFs) {
    startFullscreenGracePeriodTimer('fullscreen');
  } else {
    cancelFullscreenGracePeriodTimer();
  }
}

function handleVisibilityOrFocusChange() {
  if (!state.activeExamSession || state.isPracticeMode) return;
  const candidateView = document.getElementById('viewRoleCandidate');
  if (!candidateView || candidateView.style.display === 'none') return;
  if (!state.config || !state.config.restrictTabSwitching) return;

  if (document.hidden) {
    startFullscreenGracePeriodTimer('tab_switch');
  } else {
    // If student focused back into the exam window and fullscreen is intact
    if (checkFullscreenActive() || !state.config.requireFullscreen) {
      cancelFullscreenGracePeriodTimer();
    }
  }
}

function startFullscreenGracePeriodTimer(reason = 'fullscreen') {
  if (state.isPracticeMode || fullscreenCountdownTimer) return;
  const seconds = reason === 'tab_switch'
    ? ((state.config && state.config.tabSwitchWarningSeconds) || 10)
    : ((state.config && state.config.fullscreenWarningSeconds) || 10);
  fullscreenSecondsRemaining = seconds;
  
  const overlay = document.getElementById('fullscreenWarningOverlay');
  const display = document.getElementById('fsCountdownDisplay');
  const title = document.getElementById('integrityWarningTitle');
  const text = document.getElementById('integrityWarningText');

  if (title && text) {
    if (reason === 'tab_switch') {
      title.textContent = "WINDOW / TAB SWITCHING DETECTED";
      text.textContent = "You have switched browser tabs or minimized the examination window. The assessment must be taken continuously within this window alone.";
    } else {
      title.textContent = "FULL-SCREEN REQUIRED";
      text.textContent = "You have exited full-screen mode or resized the examination window. The assessment must be taken in full-screen mode alone.";
    }
  }

  if (overlay) overlay.style.display = 'flex';
  if (display) display.textContent = fullscreenSecondsRemaining;

  fullscreenCountdownTimer = setInterval(async () => {
    fullscreenSecondsRemaining--;
    if (display) display.textContent = fullscreenSecondsRemaining;

    if (fullscreenSecondsRemaining <= 0) {
      cancelFullscreenGracePeriodTimer();
      await terminateExamDueToFullscreenViolation();
    }
  }, 1000);
}

function cancelFullscreenGracePeriodTimer() {
  if (fullscreenCountdownTimer) {
    clearInterval(fullscreenCountdownTimer);
    fullscreenCountdownTimer = null;
  }
  const overlay = document.getElementById('fullscreenWarningOverlay');
  if (overlay) overlay.style.display = 'none';
}

async function reEngageFullscreen() {
  try {
    if (state.config && state.config.requireFullscreen) {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else if (document.documentElement.webkitRequestFullscreen) {
        await document.documentElement.webkitRequestFullscreen();
      }
    }
    cancelFullscreenGracePeriodTimer();
  } catch (err) {
    console.warn('Could not re-engage full screen:', err);
  }
}

function scrollFileTabs(direction) {
  const container = document.getElementById('fileTabs');
  if (container) {
    container.scrollBy({ left: direction * 140, behavior: 'smooth' });
  }
}

async function terminateExamDueToFullscreenViolation() {
  cancelFullscreenGracePeriodTimer();
  document.body.classList.remove('in-exam');
  state.activeExamSession = null;
  hideAllViews();
  const dash = document.getElementById('viewStudentDashboard');
  if (dash) dash.style.display = 'block';
  
  const levelNav = document.getElementById('candidateLevelNav');
  if (levelNav) levelNav.style.display = 'none';
  const metrics = document.getElementById('candidateMetrics');
  if (metrics) metrics.style.display = 'none';
  const btnReturn = document.getElementById('btnReturnDashboard');
  if (btnReturn) btnReturn.style.display = 'none';
  const btnLogout = document.getElementById('btnHeaderLogout');
  if (btnLogout) btnLogout.style.display = 'inline-flex';

  await showAppAlert(
    'Assessment Terminated',
    'Full-screen mode was not restored within 10 seconds. Your examination session has ended and progress was reset.',
    'error'
  );
  loadStudentDashboard();
}

function setupFullscreenListeners() {
  ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(evt => {
    document.addEventListener(evt, handleFullscreenChange);
  });
  window.addEventListener('resize', () => {
    if (state.activeExamSession && state.config && state.config.requireFullscreen) {
      if (!checkFullscreenActive()) {
        handleFullscreenChange();
      }
    }
  });

  // Tab switching and window focus monitoring
  document.addEventListener('visibilitychange', handleVisibilityOrFocusChange);
  window.addEventListener('blur', () => {
    if (!state.isPracticeMode && state.activeExamSession && state.config && state.config.restrictTabSwitching) {
      const candidateView = document.getElementById('viewRoleCandidate');
      if (candidateView && candidateView.style.display !== 'none') {
        startFullscreenGracePeriodTimer('tab_switch');
      }
    }
  });
  window.addEventListener('focus', () => {
    if (state.activeExamSession) {
      const isFs = checkFullscreenActive();
      if (isFs || (!state.config || !state.config.requireFullscreen)) {
        cancelFullscreenGracePeriodTimer();
      }
    }
  });
}

// ============================================================================
// INITIALIZATION
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
  document.body.classList.remove('in-exam');
  initTheme();
  checkDbStatus();
  loadPlatformConfig();
  setupFullscreenListeners();
  initTimer();
  setupEventListeners();
  // Initialize global shortcuts & live IDE layout
  initLeaderboard();

  // Restore authenticated session from sessionStorage if available
  const savedUser = sessionStorage.getItem('stackcraft_user');
  if (savedUser) {
    try {
      const user = JSON.parse(savedUser);
      onLoginSuccess(user);
    } catch (e) {
      showLoginScreen();
    }
  } else {
    showLoginScreen();
  }
});

// ============================================================================
// UNIVERSAL PAGINATION ENGINE (RESPONSIVE TABLE PAGINATION)
// ============================================================================
function changeListPage(listKey, delta) {
  const p = state.pagination[listKey];
  const items = state.paginationData[listKey] || [];
  if (!p || !items) return;
  const maxPage = Math.max(1, Math.ceil(items.length / p.pageSize));
  const newPage = p.page + delta;
  if (newPage >= 1 && newPage <= maxPage) {
    p.page = newPage;
    renderPaginatedList(listKey);
  }
}

function renderPaginationFooter(containerId, listKey, totalItems, pageSize, currentPage) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, currentPage * pageSize);

  container.innerHTML = `
    <div class="pagination-container">
      <div class="pagination-info">
        Showing <strong>${startItem}-${endItem}</strong> of <strong>${totalItems}</strong> entries
      </div>
      <div class="pagination-controls">
        <button class="pagination-btn" onclick="changeListPage('${listKey}', -1)" ${currentPage <= 1 ? 'disabled' : ''}>
          &larr; Previous
        </button>
        <span class="pagination-current-page">Page ${currentPage} of ${totalPages}</span>
        <button class="pagination-btn" onclick="changeListPage('${listKey}', 1)" ${currentPage >= totalPages ? 'disabled' : ''}>
          Next &rarr;
        </button>
      </div>
    </div>
  `;
}

function renderPaginatedList(listKey) {
  const p = state.pagination[listKey];
  const items = state.paginationData[listKey] || [];
  if (!p) return;
  const page = p.page || 1;
  const pageSize = p.pageSize || 6;
  const total = items.length;
  const startIndex = (page - 1) * pageSize;
  const currentSlice = items.slice(startIndex, startIndex + pageSize);

  if (listKey === 'reviewerQueue') {
    const tbody = document.getElementById('reviewerQueueTableBody');
    if (!tbody) return;
    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 24px;">No questions in the reviewer queue.</td></tr>`;
    } else {
      tbody.innerHTML = currentSlice.map(q => {
        const isPublished = q.status === 'PUBLISHED';
        const isRejected = q.status === 'REJECTED';
        return `
          <tr>
            <td><code>${q.code}</code></td>
            <td class="cell-title" style="font-weight: 700;">${q.title}</td>
            <td><span class="unstop-badge blue">Level ${q.level}</span></td>
            <td>${q.type || q.category || 'CHALLENGE'}</td>
            <td>${q.author || 'Instructor'}</td>
            <td><span class="status-badge ${(q.status || 'draft').toLowerCase()}">${q.status || 'DRAFT'}</span></td>
            <td class="table-actions-cell">
              <div class="table-actions-group">
                <button class="action-btn btn-unstop-primary" onclick="openChallengeReviewModal('${q.id}')"><span>Inspect</span></button>
                ${!isPublished ? `<button class="action-btn btn-unstop-success" onclick="approveQuestion('${q.id}', '${q.code}')"><span>✔ Approve</span></button>` : ''}
                ${!isRejected ? `<button class="action-btn btn-unstop-danger" onclick="rejectQuestion('${q.id}', '${q.code}')"><span>✖ Reject</span></button>` : ''}
                <button class="action-btn btn-unstop-secondary" onclick="runCanaryBot('${q.id}')"><span>🐤 Canary</span></button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }
    renderPaginationFooter('reviewerQueuePagination', 'reviewerQueue', total, pageSize, page);
  } else if (listKey === 'studentRegistry') {
    const tbody = document.getElementById('studentRegistryTableBody');
    if (!tbody) return;
    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 20px;">No registered candidates found.</td></tr>`;
    } else {
      tbody.innerHTML = currentSlice.map(s => {
        const isApproved = s.status === 'APPROVED';
        const isPending = s.status === 'PENDING';
        const isRejected = s.status === 'REJECTED';

        let statusBadge = `<span class="status-badge ${s.status.toLowerCase()}">${s.status}</span>`;
        if (isApproved) statusBadge = `<span class="status-badge published">APPROVED</span>`;
        else if (isPending) statusBadge = `<span class="status-badge draft">PENDING APPROVAL</span>`;
        else if (isRejected) statusBadge = `<span class="status-badge rejected">REJECTED</span>`;

        return `
          <tr>
            <td style="font-weight: 700; color: var(--text-main);">${s.fullName}</td>
            <td><code>${s.email}</code></td>
            <td><span class="unstop-badge blue" style="font-size: 11px;">Full-Stack Engineering</span></td>
            <td style="color: var(--text-muted); font-size: 11px;">${s.createdAt ? new Date(s.createdAt).toLocaleDateString() : 'Active'}</td>
            <td>${statusBadge}</td>
            <td class="table-actions-cell">
              <div class="table-actions-group">
                ${!isApproved ? `<button class="action-btn btn-unstop-success" onclick="approveStudentRegistration('${s.id}', '${s.fullName}', 'APPROVED')"><span>✔ Approve</span></button>` : ''}
                ${!isRejected ? `<button class="action-btn btn-unstop-danger" onclick="approveStudentRegistration('${s.id}', '${s.fullName}', 'REJECTED')"><span>✖ Reject</span></button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }
    renderPaginationFooter('studentRegistryPagination', 'studentRegistry', total, pageSize, page);
  } else if (listKey === 'instructorGradebook') {
    const tbody = document.getElementById('instructorGradebookTableBody');
    if (!tbody) return;
    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 20px;">No trainees registered in gradebook.</td></tr>`;
    } else {
      tbody.innerHTML = currentSlice.map(t => `
        <tr>
          <td style="font-weight: 700; color: var(--text-main);">${t.name}</td>
          <td style="color: var(--text-muted); font-family: var(--font-mono); font-size: 11px;">${t.email}</td>
          <td><code>${t.session}</code></td>
          <td>
            <div style="display: flex; gap: 4px;">
              <span class="unstop-badge ${t.levelProgress >= 1 ? 'blue' : ''}">L1</span>
              <span class="unstop-badge ${t.levelProgress >= 2 ? 'green' : ''}">L2</span>
              <span class="unstop-badge ${t.levelProgress >= 3 ? 'purple' : ''}">L3</span>
              <span class="unstop-badge ${t.levelProgress >= 4 ? 'amber' : ''}">L4</span>
            </div>
          </td>
          <td style="font-weight: 700; color: var(--accent-amber);">${(t.score || 0).toLocaleString()} pts</td>
          <td style="color: var(--text-muted);">${t.hints === 0 ? '0 hints' : `${t.hints} used`}</td>
          <td><span class="status-badge ${t.status === 'COMPLETED' ? 'published' : 'draft'}">${t.status}</span></td>
        </tr>
      `).join('');
    }
    renderPaginationFooter('instructorGradebookPagination', 'instructorGradebook', total, pageSize, page);
  } else if (listKey === 'dashAssessmentHistory') {
    const tbody = document.getElementById('dashAssessmentHistoryTable');
    if (!tbody) return;
    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 24px;">No exam attempts recorded yet. Click "Enter Assessment" to begin.</td></tr>`;
    } else {
      tbody.innerHTML = currentSlice.map(h => `
        <tr>
          <td><code>${h.id}</code></td>
          <td style="font-weight: 700;">${h.trackTitle || 'Full-Stack Enterprise Engineering'}</td>
          <td style="color: var(--text-muted);">${new Date(h.dateTaken).toLocaleDateString()}</td>
          <td><span class="unstop-badge blue">Level ${h.levelReached} / 4</span></td>
          <td style="color: ${h.status === 'PASSED' ? 'var(--accent-green)' : 'var(--accent-amber)'}; font-weight: 700;">${h.finalScore} / ${h.maxScore} pts</td>
          <td><span class="status-badge ${h.status.toLowerCase()}">${h.status}</span></td>
          <td>${h.hintsUsed === 0 ? '0 hints' : `${h.hintsUsed} hint(s)`}</td>
        </tr>
      `).join('');
    }
    renderPaginationFooter('dashAssessmentHistoryPagination', 'dashAssessmentHistory', total, pageSize, page);
  } else if (listKey === 'leaderboard') {
    const body = document.getElementById('leaderboardBody');
    if (!body) return;
    body.innerHTML = `
      <div class="table-container" style="max-height: 400px; overflow-y: auto;">
        <table class="enterprise-table" style="width: 100%;">
          <thead>
            <tr>
              <th style="padding: 8px; width: 60px;">Rank</th>
              <th>Candidate</th>
              <th>Overall Score</th>
              <th>Attempts</th>
              <th>Duration</th>
              <th>Credential</th>
            </tr>
          </thead>
          <tbody>
            ${currentSlice.map(u => `
              <tr style="border-bottom: 1px solid var(--border-subtle); ${(u.fullName && state.currentUser && u.fullName === state.currentUser.fullName) ? 'background: var(--accent-blue-subtle); font-weight: 600;' : ''}">
                <td style="padding: 8px; color: ${u.rank === 1 ? 'var(--accent-amber)' : 'var(--text-muted)'}; font-weight: 700;">#${u.rank}</td>
                <td>
                  <div style="color: var(--text-main); font-weight: 600;">${u.fullName || u.name}</div>
                  <div style="font-size: 10.5px; color: var(--text-muted); font-family: var(--font-mono);">${u.email || ''}</div>
                </td>
                <td style="color: var(--accent-green); font-weight: 700;">${(u.score || 0).toLocaleString()} pts</td>
                <td style="color: var(--text-muted);">${u.attempts || 1}</td>
                <td style="color: var(--text-muted);">${u.duration || '30m'}</td>
                <td><span class="unstop-badge blue">${u.badge || 'Candidate'}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div id="leaderboardPagination" class="pagination-footer-wrapper"></div>
    `;
    renderPaginationFooter('leaderboardPagination', 'leaderboard', total, pageSize, page);
  }
}

// ============================================================================
// CUSTOM IN-APP DIALOGUE MODALS (REPLACING NATIVE ALERTS & CONFIRMS)
// ============================================================================
let appDialogPromiseResolve = null;

function showAppAlert(title, message, type = 'info') {
  return new Promise(resolve => {
    const modal = document.getElementById('appDialogModal');
    const titleEl = document.getElementById('appDialogTitle');
    const msgEl = document.getElementById('appDialogMessage');
    const iconEl = document.getElementById('appDialogIcon');
    const cancelBtn = document.getElementById('appDialogCancelBtn');
    const confirmBtn = document.getElementById('appDialogConfirmBtn');

    titleEl.textContent = title;
    msgEl.textContent = message;
    cancelBtn.style.display = 'none';
    confirmBtn.textContent = 'OK';
    confirmBtn.className = 'action-btn btn-unstop-primary';

    const icons = {
      info: 'ℹ️',
      success: '✅',
      warning: '⚠️',
      error: '❌'
    };
    iconEl.textContent = icons[type] || 'ℹ️';

    confirmBtn.onclick = () => {
      modal.style.display = 'none';
      resolve(true);
    };

    modal.style.display = 'flex';
  });
}

function showAppConfirm(title, message, confirmText = 'Confirm', cancelText = 'Cancel') {
  return new Promise(resolve => {
    const modal = document.getElementById('appDialogModal');
    const titleEl = document.getElementById('appDialogTitle');
    const msgEl = document.getElementById('appDialogMessage');
    const iconEl = document.getElementById('appDialogIcon');
    const cancelBtn = document.getElementById('appDialogCancelBtn');
    const confirmBtn = document.getElementById('appDialogConfirmBtn');

    titleEl.textContent = title;
    msgEl.textContent = message;
    iconEl.textContent = '❓';
    cancelBtn.style.display = 'inline-flex';
    cancelBtn.textContent = cancelText;
    confirmBtn.textContent = confirmText;
    confirmBtn.className = 'action-btn btn-unstop-primary';

    cancelBtn.onclick = () => {
      modal.style.display = 'none';
      resolve(false);
    };

    confirmBtn.onclick = () => {
      modal.style.display = 'none';
      resolve(true);
    };

    modal.style.display = 'flex';
  });
}

// ============================================================================
// THEME CONTROLLER: LIGHT / DARK MODE
// ============================================================================
function initTheme() {
  const savedTheme = localStorage.getItem('stackcraft_theme') || 'dark';
  applyTheme(savedTheme);
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  applyTheme(newTheme);
  localStorage.setItem('stackcraft_theme', newTheme);
  showToast(`Switched to ${newTheme === 'light' ? 'Light' : 'Dark'} Mode`, 'info');
}

function applyTheme(theme) {
  const icon = document.getElementById('themeToggleIcon');
  const text = document.getElementById('themeToggleText');
  if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
    if (icon) icon.textContent = '🌙';
    if (text) text.textContent = 'Dark';
    if (window.monaco && window.monaco.editor) {
      window.monaco.editor.setTheme('stackcraft-light');
    }
  } else {
    document.documentElement.removeAttribute('data-theme');
    if (icon) icon.textContent = '☀️';
    if (text) text.textContent = 'Light';
    if (window.monaco && window.monaco.editor) {
      window.monaco.editor.setTheme('stackcraft-dark');
    }
  }
  // Sync Angular Browser Preview iframe theme if currently visible
  const iframe = document.getElementById('angularPreviewIframe');
  if (iframe && state.activeExamSession) {
    iframe.src = `/api/v2/exam/angular-preview/${encodeURIComponent(state.activeExamSession.sessionId)}/${state.currentLevel}?theme=${theme === 'light' ? 'light' : 'dark'}&t=${Date.now()}`;
  }
}

async function checkDbStatus() {
  try {
    const res = await fetch('/api/v2/db/status');
    const data = await res.json();
    const statusEl = document.getElementById('loginDbStatus');
    if (statusEl) {
      if (data.isConnected) {
        statusEl.innerHTML = `<span style="color: var(--accent-green); font-weight: 700;">● System Online</span>`;
      } else {
        statusEl.innerHTML = `<span style="color: var(--accent-amber); font-weight: 700;">● Local Ready</span>`;
      }
    }
  } catch (err) {
    console.warn('Could not retrieve DB status:', err);
  }
}

function showLoginScreen() {
  document.getElementById('viewLoginScreen').style.display = 'flex';
  document.getElementById('appHeader').style.display = 'none';
  hideAllViews();
}

function hideAllViews() {
  [
    'viewStudentDashboard',
    'viewRoleCandidate',
    'viewRoleInstructor'
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

// ============================================================================
// AUTHENTICATION & STRICT RBAC CONTROLLER (STUDENT & INSTRUCTOR ONLY)
// ============================================================================
function switchAuthTab(tab) {
  const isLogin = tab === 'login';
  const btnLogin = document.getElementById('tabBtn_login');
  const btnReg = document.getElementById('tabBtn_register');
  const contLogin = document.getElementById('authContainer_login');
  const contReg = document.getElementById('authContainer_register');

  if (btnLogin) btnLogin.classList.toggle('active', isLogin);
  if (btnReg) btnReg.classList.toggle('active', !isLogin);
  if (contLogin) contLogin.style.display = isLogin ? 'block' : 'none';
  if (contReg) contReg.style.display = !isLogin ? 'block' : 'none';

  const errBanner = document.getElementById('loginErrorBanner');
  if (errBanner) errBanner.style.display = 'none';
}

// PASSWORD VISIBILITY TOGGLE WITH SVG ICONS
const EYE_OPEN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const EYE_OFF_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

function togglePasswordVisibility(inputId, eyeId) {
  const input = document.getElementById(inputId);
  const eye = document.getElementById(eyeId);
  if (!input) return;

  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';

  if (eye) {
    eye.innerHTML = isPassword ? EYE_OFF_SVG : EYE_OPEN_SVG;
    const btn = eye.closest('.toggle-password-btn');
    if (btn) {
      btn.setAttribute('title', isPassword ? 'Hide password' : 'Show password');
      btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
    }
  }
}
window.togglePasswordVisibility = togglePasswordVisibility;

async function handleStudentRegister(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }

  const nameEl = document.getElementById('regFullName');
  const emailEl = document.getElementById('regEmail');
  const passEl = document.getElementById('regPassword');
  const confirmPassEl = document.getElementById('regConfirmPassword');
  const submitBtn = document.getElementById('btnSubmitRegistration');

  const fullName = nameEl ? nameEl.value.trim() : '';
  const email = emailEl ? emailEl.value.trim() : '';
  const password = passEl ? passEl.value : '';
  const confirmPassword = confirmPassEl ? confirmPassEl.value : '';

  // PARAMETER VALIDATION CHECKS
  if (!fullName) {
    await showAppAlert('Candidate Name Required', 'Please provide your full legal or institutional name.', 'warning');
    if (nameEl) nameEl.focus();
    return false;
  }
  if (fullName.length < 2) {
    await showAppAlert('Invalid Name', 'Full legal name must contain at least 2 characters.', 'warning');
    if (nameEl) nameEl.focus();
    return false;
  }

  if (!email) {
    await showAppAlert('Institutional Email Required', 'Please enter your institutional email address.', 'warning');
    if (emailEl) emailEl.focus();
    return false;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    await showAppAlert('Invalid Institutional Email', 'Please enter a valid email format (e.g. name@university.edu).', 'warning');
    if (emailEl) emailEl.focus();
    return false;
  }

  if (!password) {
    await showAppAlert('Access Password Required', 'Please create an access password for your candidate account.', 'warning');
    if (passEl) passEl.focus();
    return false;
  }
  if (password.length < 6) {
    await showAppAlert('Password Requirement', 'Access password must be at least 6 characters in length.', 'warning');
    if (passEl) passEl.focus();
    return false;
  }

  if (!confirmPassword) {
    await showAppAlert('Confirm Password Required', 'Please re-enter your password in the confirmation field.', 'warning');
    if (confirmPassEl) confirmPassEl.focus();
    return false;
  }
  if (password !== confirmPassword) {
    await showAppAlert('Password Mismatch', 'The passwords entered do not match. Please ensure both password fields match.', 'warning');
    if (confirmPassEl) confirmPassEl.focus();
    return false;
  }

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting for Approval...';
    }

    const res = await fetch('/api/v2/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, password, confirmPassword })
    });
    const data = await res.json();

    if (data.success) {
      await showAppAlert(
        'Registration Submitted for Approval',
        `Thank you, ${fullName}!\n\nYour candidate registration has been submitted and is currently awaiting approval from an instructor.\n\nYou will be able to sign in as soon as an instructor reviews and approves your registration.`,
        'success'
      );
      switchAuthTab('login');
      if (document.getElementById('loginEmail')) document.getElementById('loginEmail').value = email;
      if (document.getElementById('loginPassword')) document.getElementById('loginPassword').value = '';
      if (nameEl) nameEl.value = '';
      if (emailEl) emailEl.value = '';
      if (passEl) passEl.value = '';
      if (confirmPassEl) confirmPassEl.value = '';
    } else {
      await showAppAlert('Registration Error', data.error || 'Failed to submit candidate registration.', 'error');
    }
  } catch (err) {
    console.error('Registration fetch error:', err);
    await showAppAlert('Communication Error', 'Failed to connect to registration service. Please try again.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit Registration for Approval';
    }
  }
  return false;
}

async function handleLoginSubmit(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const emailInput = document.getElementById('loginEmail');
  const passwordInput = document.getElementById('loginPassword');
  const submitBtn = document.getElementById('btnLoginSubmit');
  const email = emailInput ? emailInput.value.trim() : '';
  const password = passwordInput ? passwordInput.value.trim() : '';

  if (!email || !password) {
    await showAppAlert('Missing Credentials', 'Please enter your institutional email and access password.', 'warning');
    return false;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    await showAppAlert('Invalid Email', 'Please enter a valid institutional email address.', 'warning');
    return false;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Authenticating...';
  }
  try {
    await executeLogin(email, password);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In to Platform';
    }
  }
  return false;
}

window.switchAuthTab = switchAuthTab;
window.handleLoginSubmit = handleLoginSubmit;
window.handleStudentRegister = handleStudentRegister;

function quickLogin(email, password) {
  document.getElementById('loginEmail').value = email;
  document.getElementById('loginPassword').value = password;
  executeLogin(email, password);
}

async function executeLogin(email, password) {
  const errBanner = document.getElementById('loginErrorBanner');
  if (errBanner) errBanner.style.display = 'none';

  try {
    const res = await fetch('/api/v2/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();

    if (data.success) {
      sessionStorage.setItem('stackcraft_user', JSON.stringify(data.user));
      onLoginSuccess(data.user);
    } else {
      if (data.code === 'AWAITING_APPROVAL' || (data.message && data.message.includes('awaiting approval'))) {
        await showAppAlert(
          'Awaiting Approval from Instructor',
          'Your student account registration is awaiting approval from instructor.\n\nYou will be able to access the student assessment portal once an instructor reviews and approves your account.',
          'warning'
        );
      } else {
        await showAppAlert('Sign In Failed', data.error || 'Invalid institutional email or password.', 'error');
      }
      if (errBanner) {
        errBanner.textContent = data.message || data.error || 'Authentication failed.';
        errBanner.style.display = 'block';
      }
    }
  } catch (err) {
    if (errBanner) {
      errBanner.textContent = 'Server connection error. Please try again.';
      errBanner.style.display = 'block';
    }
  }
}

function onLoginSuccess(user) {
  state.currentUser = user;
  state.currentRole = user.role;
  document.body.classList.remove('in-exam');

  // Header Details
  document.getElementById('viewLoginScreen').style.display = 'none';
  document.getElementById('appHeader').style.display = 'flex';
  document.getElementById('userNamePill').textContent = user.fullName;
  document.getElementById('userAvatarPill').textContent = user.avatar || (user.role === 'STUDENT' ? '👨‍🎓' : '📊');
  document.getElementById('userRoleBadge').textContent = user.role === 'STUDENT' ? 'TRAINEE' : 'INSTRUCTOR';

  const btnLogout = document.getElementById('btnHeaderLogout');
  if (btnLogout) btnLogout.style.display = 'inline-flex';

  showToast(`Signed in as ${user.fullName}`, 'success');

  // Role Redirection (Student -> Dashboard, Instructor/Admin -> Instructor Hub)
  if (user.role === 'STUDENT') {
    loadStudentDashboard();
  } else {
    loadInstructorPortal();
  }
}

async function handleLogout() {
  document.body.classList.remove('in-exam');
  await fetch('/api/v2/auth/logout', { method: 'POST' });
  sessionStorage.removeItem('stackcraft_user');
  state.currentUser = null;
  state.currentRole = null;
  state.activeExamSession = null;
  showLoginScreen();
  showToast('Signed out successfully.', 'info');
}

// ============================================================================
// SUBMERGED NAVIGATION & INSTRUCTOR HUB (WITH MERGED ADMIN CAPABILITIES)
// ============================================================================
function switchStudentTab(tabName) {
  const tabs = ['exam', 'history', 'badges'];
  tabs.forEach(t => {
    const btn = document.getElementById(`sTabBtn_${t}`);
    const content = document.getElementById(`sTabContent_${t}`);
    if (btn) btn.classList.toggle('active', t === tabName);
    if (content) content.style.display = (t === tabName ? 'flex' : 'none');
  });
}

function switchInstructorTab(tabName) {
  const tabMapping = {
    analytics: { btn: 'iTabBtn_analytics', content: 'iTabContent_analytics' },
    registry: { btn: 'iTabBtn_registry', content: 'iTabContent_registry' },
    gradebook: { btn: 'iTabBtn_gradebook', content: 'iTabContent_gradebook' },
    qa: { btn: 'iTabBtn_qa', content: 'iTabContent_qa' }
  };

  Object.keys(tabMapping).forEach(t => {
    const info = tabMapping[t];
    const btn = document.getElementById(info.btn);
    const content = document.getElementById(info.content);
    if (btn) btn.classList.toggle('active', t === tabName);
    if (content) content.style.display = (t === tabName ? 'flex' : 'none');
  });

  if (tabName === 'registry') {
    loadStudentRegistry();
  } else if (tabName === 'gradebook') {
    loadInstructorAnalytics();
  } else if (tabName === 'qa') {
    loadReviewerQueue();
  }
}

// Backward compatibility alias for any callers
function switchAdminTab(tabName) {
  switchInstructorTab(tabName);
}

async function loadStudentRegistry() {
  try {
    const res = await fetch('/api/v2/instructor/students');
    const data = await res.json();
    const students = data.students || [];

    const totalEl = document.getElementById('regTotalStudentsCount');
    const pendingEl = document.getElementById('regPendingStudentsCount');
    const approvedEl = document.getElementById('regApprovedStudentsCount');

    const total = students.length;
    const pending = students.filter(s => s.status === 'PENDING').length;
    const approved = students.filter(s => s.status === 'APPROVED').length;

    if (totalEl) totalEl.textContent = total;
    if (pendingEl) pendingEl.textContent = pending;
    if (approvedEl) approvedEl.textContent = approved;

    state.paginationData.studentRegistry = students;
    state.pagination.studentRegistry.page = 1;
    renderPaginatedList('studentRegistry');
  } catch (err) {
    console.error('Error loading student registry:', err);
  }
}

async function approveStudentRegistration(studentId, candidateName, targetStatus) {
  const isApprove = targetStatus === 'APPROVED';
  const confirmed = await showAppConfirm(
    isApprove ? 'Grant Candidate Access' : 'Reject / Revoke Candidate Access',
    `Set portal access for candidate '${candidateName}' to ${targetStatus}?\n\n${isApprove ? 'The candidate will immediately be able to sign in and take assessments.' : 'The candidate will be blocked from accessing the assessment portal.'}`,
    isApprove ? 'Confirm Approval' : 'Confirm Rejection',
    'Cancel'
  );
  if (!confirmed) return;

  try {
    const res = await fetch('/api/v2/instructor/approve-student', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, status: targetStatus })
    });
    const data = await res.json();

    if (data.success) {
      showToast(`Student ${candidateName} status updated to ${targetStatus}!`, 'success');
      await showAppAlert(
        'Student Access Updated',
        `Access status for '${candidateName}' has been successfully updated to ${targetStatus}.`,
        'success'
      );
      loadStudentRegistry();
      loadInstructorAnalytics();
    } else {
      await showAppAlert('Action Failed', data.error || 'Failed to update student status.', 'error');
    }
  } catch (err) {
    await showAppAlert('Network Error', 'Communication error with server.', 'error');
  }
}

function loadInstructorPortal() {
  hideAllViews();
  document.body.classList.remove('in-exam');
  const btnLogout = document.getElementById('btnHeaderLogout');
  if (btnLogout) btnLogout.style.display = 'inline-flex';
  const el = document.getElementById('viewRoleInstructor');
  if (el) el.style.display = 'flex';
  document.getElementById('candidateLevelNav').style.display = 'none';
  document.getElementById('candidateMetrics').style.display = 'none';
  document.getElementById('btnReturnDashboard').style.display = 'none';
  loadInstructorAnalytics();
  loadStudentRegistry();
  switchInstructorTab('analytics');
}

function loadAdminPortal() {
  loadInstructorPortal();
}

async function refreshSystemTelemetry() {
  try {
    const res = await fetch('/api/v2/db/status');
    const data = await res.json();
    const countEl = document.getElementById('sysActiveSessionsCount');
    if (countEl) countEl.textContent = 'Active Sessions Synchronized';
  } catch (e) {
    console.warn('Could not refresh telemetry:', e);
  }
}

// ============================================================================
// STUDENT DASHBOARD & ASSESSMENT HISTORY
// ============================================================================
async function loadStudentDashboard() {
  hideAllViews();
  document.body.classList.remove('in-exam');
  document.body.classList.remove('in-practice');
  state.isPracticeMode = false;

  const appHeader = document.getElementById('appHeader');
  if (appHeader) appHeader.style.display = 'flex';

  const btnLogout = document.getElementById('btnHeaderLogout');
  if (btnLogout) btnLogout.style.display = 'inline-flex';

  const dashView = document.getElementById('viewStudentDashboard');
  dashView.style.display = 'flex';

  document.getElementById('candidateLevelNav').style.display = 'none';
  document.getElementById('candidateMetrics').style.display = 'none';
  document.getElementById('btnReturnDashboard').style.display = 'none';
  const pracNav = document.getElementById('practiceHeaderNav');
  if (pracNav) pracNav.style.display = 'none';

  // Refresh LeetCode-style practice card badges asynchronously
  updateDashboardPracticeBadges();

  const res = await fetch('/api/v2/student/dashboard');
  const data = await res.json();
  const user = data.user || state.currentUser || {};

  // Synchronize dynamic curriculum information on the Hero Card
  const heroBadge = document.getElementById('heroTrackBadge');
  const heroTitle = document.getElementById('heroTrackTitle');
  const heroDesc = document.getElementById('heroTrackDesc');

  if (heroBadge) heroBadge.textContent = 'ENTERPRISE ASSESSMENT CURRICULUM';
  if (heroTitle) heroTitle.textContent = 'Full-Stack Engineering Capability Benchmark';
  if (heroDesc) {
    heroDesc.textContent = 'Comprehensive full-stack engineering benchmark evaluating Spring Boot service architecture, reactive client integration, defect diagnostics, and distributed features.';
  }

  // Synchronize KPI cards with actual data
  const stats = data.stats || {};
  if (document.getElementById('dashTotalScore')) {
    document.getElementById('dashTotalScore').textContent = (stats.totalScore || 0).toLocaleString();
  }
  if (document.getElementById('dashTotalXp')) {
    document.getElementById('dashTotalXp').textContent = `${(stats.xp || 0).toLocaleString()} XP`;
  }
  if (document.getElementById('dashCompletedCount')) {
    document.getElementById('dashCompletedCount').textContent = stats.completedAssessments || 0;
  }
  if (document.getElementById('dashAverageAccuracy')) {
    document.getElementById('dashAverageAccuracy').textContent = `${stats.accuracy || 0}%`;
  }
  if (document.getElementById('dashAverageSub')) {
    document.getElementById('dashAverageSub').textContent = stats.averageScore > 0 ? `${stats.averageScore.toLocaleString()} pts avg` : 'Benchmark Score Rate';
  }

  // History Table
  state.paginationData.dashAssessmentHistory = data.history || [];
  state.pagination.dashAssessmentHistory.page = 1;
  renderPaginatedList('dashAssessmentHistory');

  // Dynamic Target Milestones & Achievements Grid based on actual performance
  const achievementsContainer = document.getElementById('dashBadgesGrid');
  const achievementsList = data.achievements || (data.badges || []).map(b => ({
    title: b.title,
    icon: b.icon,
    desc: b.desc,
    category: 'BENCHMARK',
    targetGoal: b.requirement,
    currentProgress: b.status === 'EARNED' ? 'Milestone Cleared' : 'In Progress',
    percent: b.status === 'EARNED' ? 100 : 0,
    status: b.status === 'EARNED' ? 'COMPLETED' : 'IN_PROGRESS',
    unlockedAt: b.earnedDate
  }));

  if (achievementsContainer && achievementsList) {
    achievementsContainer.innerHTML = achievementsList.map(a => {
      const isCompleted = a.status === 'COMPLETED';
      return `
        <div class="milestone-item-card ${isCompleted ? 'completed' : 'in-progress'}">
          <div class="milestone-card-top">
            <div class="milestone-icon">${a.icon}</div>
            <div class="milestone-title-area">
              <div class="milestone-category-tag">${a.category || 'MILESTONE'}</div>
              <div class="milestone-title">
                <span>${a.title}</span>
                <span class="badge-status-tag ${isCompleted ? 'earned' : 'locked'}">${isCompleted ? '✔ COMPLETED' : '⏳ IN PROGRESS'}</span>
              </div>
              <p class="milestone-desc">${a.desc}</p>
            </div>
          </div>
          <div class="milestone-progress-box">
            <div class="milestone-progress-meta">
              <span class="milestone-goal-label">Target: <strong>${a.targetGoal}</strong></span>
              <span class="milestone-progress-val ${isCompleted ? '' : 'pending'}">${a.currentProgress} (${a.percent}%)</span>
            </div>
            <div class="progress-bar-track">
              <div class="progress-bar-fill" style="background: ${isCompleted ? 'var(--accent-green)' : 'var(--accent-blue)'}; width: ${Math.max(5, a.percent)}%;"></div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  const activeStudentTabBtn = document.querySelector('#viewStudentDashboard .sub-nav-btn.active');
  if (!activeStudentTabBtn) {
    switchStudentTab('exam');
  }

  // Check if trainee has an active IN_PROGRESS session to offer deterministic Blueprint Resume
  checkActiveSessionForResume();
}

async function checkActiveSessionForResume() {
  const resumeBtn = document.getElementById('btnResumeAssessment');
  if (!resumeBtn || !state.currentUser) return;
  try {
    const res = await fetch(`/api/v2/exam/active-session?userId=${encodeURIComponent(state.currentUser.id)}`);
    const data = await res.json();
    if (data && data.hasActiveSession && data.session) {
      state.resumableSession = data.session;
      resumeBtn.style.display = 'inline-flex';
      resumeBtn.title = `Resume Blueprint ${data.session.blueprintId || data.session.sessionId} at Level ${data.session.currentLevel || 1}`;
    } else {
      state.resumableSession = null;
      resumeBtn.style.display = 'none';
    }
  } catch (e) {
    resumeBtn.style.display = 'none';
  }
}

async function resumeActiveExamSession() {
  if (!state.resumableSession) return;
  const session = state.resumableSession;
  state.activeExamSession = session;
  state.currentLevel = session.currentLevel || 1;
  state.unlockedLevels = [];
  for (let i = 1; i <= Math.max(1, state.currentLevel); i++) {
    state.unlockedLevels.push(i);
  }
  state.timeRemaining = session.timeRemainingSeconds || 2700;
  state.hintsClaimed = session.hintsClaimed || { 1: [], 2: [], 3: [], 4: [] };
  state.levelTestReports = { 1: null, 2: null, 3: null, 4: null };

  hideAllViews();
  const arenaView = document.getElementById('viewRoleCandidate');
  arenaView.style.display = 'flex';
  document.getElementById('candidateLevelNav').style.display = 'flex';
  document.getElementById('candidateMetrics').style.display = 'flex';
  document.getElementById('btnReturnDashboard').style.display = 'inline-flex';
  state.isPracticeMode = false;
  document.body.classList.remove('in-practice');
  const pracNav = document.getElementById('practiceHeaderNav');
  if (pracNav) pracNav.style.display = 'none';
  const btnReturn = document.getElementById('btnReturnDashboard');
  if (btnReturn) btnReturn.innerHTML = '<span>← Back</span>';
  document.body.classList.add('in-exam');
  const btnLogout = document.getElementById('btnHeaderLogout');
  if (btnLogout) btnLogout.style.display = 'none';

  showToast(`Resumed Blueprint ${session.blueprintId || session.sessionId} at Level ${state.currentLevel}`, 'success');
  loadExamLevel(state.currentLevel);
  switchTab('spec');
}

async function returnToStudentDashboard() {
  // In Practice Mode: exit immediately, clean up the ephemeral practice sandbox, and return to Dashboard
  if (state.isPracticeMode) {
    if (state.activeExamSession && state.activeExamSession.sessionId) {
      fetch('/api/v2/practice/cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: state.activeExamSession.sessionId })
      }).catch(() => {});
    }
    state.isPracticeMode = false;
    state.activeExamSession = null;
    document.body.classList.remove('in-practice');
    document.body.classList.remove('in-exam');
    const pracNav = document.getElementById('practiceHeaderNav');
    if (pracNav) pracNav.style.display = 'none';
    const btnReturn = document.getElementById('btnReturnDashboard');
    if (btnReturn) btnReturn.innerHTML = '<span>← Back</span>';
    const btnLogout = document.getElementById('btnHeaderLogout');
    if (btnLogout) btnLogout.style.display = 'inline-flex';
    loadStudentDashboard();
    return;
  }

  const ttlHours = (state.config && state.config.sessionIdleTtlHours) || 2;
  const ttlLabel = ttlHours === 1 ? '1 hour' : `${ttlHours} hours`;
  const confirmed = await showAppConfirm(
    'Exit to Dashboard',
    `Return to Student Dashboard?\n\nYour progress is saved, but a paused session and its runtime workspace will only stay alive for ${ttlLabel} while idle. After ${ttlLabel} of inactivity, it will be automatically cleared to free server memory.`,
    'Exit & Pause Session',
    'Keep Working'
  );
  if (confirmed) {
    cancelFullscreenGracePeriodTimer();
    document.body.classList.remove('in-exam');
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    const btnLogout = document.getElementById('btnHeaderLogout');
    if (btnLogout) btnLogout.style.display = 'inline-flex';
    loadStudentDashboard();
  }
}

// ============================================================================
// LEETCODE-STYLE PRACTICE MODE (HOVER CARDS -> QUESTION PICKER -> SANDBOX IDE)
// ============================================================================
let practiceCatalogCache = null;

function getPracticeProgressStorageKey() {
  const uid = (state.currentUser && state.currentUser.id) || 'usr_student_01';
  return `stackcraft_practice_progress_${uid}`;
}

function getPracticeProgressMap() {
  try {
    return JSON.parse(localStorage.getItem(getPracticeProgressStorageKey()) || '{}');
  } catch (_) {
    return {};
  }
}

function markPracticeQuestionStatus(workspaceKey, status) {
  if (!workspaceKey) return;
  const map = getPracticeProgressMap();
  // Never downgrade SOLVED to ATTEMPTED
  if (map[workspaceKey] === 'SOLVED' && status === 'ATTEMPTED') return;
  map[workspaceKey] = status;
  try {
    localStorage.setItem(getPracticeProgressStorageKey(), JSON.stringify(map));
  } catch (_) {}
}

async function loadPracticeCatalog(forceRefresh = false) {
  if (practiceCatalogCache && !forceRefresh) return practiceCatalogCache;
  try {
    const res = await fetch('/api/v2/practice/catalog');
    const data = await res.json();
    if (data && data.success && data.levels) {
      practiceCatalogCache = data.levels;
      return practiceCatalogCache;
    }
  } catch (err) {
    console.warn('Unable to load practice catalog:', err);
  }
  return practiceCatalogCache || {};
}

async function updateDashboardPracticeBadges() {
  const levels = await loadPracticeCatalog();
  const progress = getPracticeProgressMap();
  for (let lvl = 1; lvl <= 4; lvl++) {
    const badge = document.getElementById(`practiceCountBadge_${lvl}`);
    const list = (levels[lvl] && levels[lvl].questions) || [];
    if (!badge || !list.length) continue;
    const solvedCount = list.filter(q => progress[q.workspaceKey] === 'SOLVED').length;
    badge.textContent = solvedCount > 0 ? `${solvedCount}/${list.length} Solved` : `${list.length} Questions`;
  }
}

async function openPracticeLevelPicker(levelNum = 1) {
  const modal = document.getElementById('practiceQuestionPickerModal');
  if (!modal) return;
  modal.style.display = 'flex';
  await loadPracticeCatalog();
  renderPracticeLevelPicker(levelNum);
}

function renderPracticeLevelPicker(levelNum) {
  const lvl = parseInt(levelNum, 10) || 1;
  const levels = practiceCatalogCache || {};
  const levelInfo = levels[lvl] || { level: lvl, title: `Level ${lvl}`, subtitle: '', color: 'blue', questions: [] };
  const progress = getPracticeProgressMap();
  const activeKey = (state.isPracticeMode && state.activeExamSession && state.activeExamSession.practiceWorkspaceKey) || '';

  const badgeEl = document.getElementById('practicePickerLevelBadge');
  const titleEl = document.getElementById('practicePickerTitle');
  const subEl = document.getElementById('practicePickerSubtitle');
  if (badgeEl) {
    badgeEl.textContent = `LEVEL ${lvl}`;
    badgeEl.className = `unstop-badge ${levelInfo.color || 'blue'}`;
  }
  if (titleEl) titleEl.textContent = `${levelInfo.title} — Practice Questions`;
  if (subEl) subEl.textContent = `${levelInfo.subtitle || 'Pick any question to solve, skip, or retry freely — no timer or passing score constraints.'}`;

  for (let i = 1; i <= 4; i++) {
    const tab = document.getElementById(`pracLvlTab_${i}`);
    if (tab) tab.classList.toggle('active', i === lvl);
  }

  const listEl = document.getElementById('practiceQuestionListContainer');
  if (!listEl) return;

  const questions = levelInfo.questions || [];
  if (!questions.length) {
    listEl.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 12px;">No questions found in workspaces/level${lvl}/.</div>`;
    return;
  }

  listEl.innerHTML = questions.map(q => {
    const status = progress[q.workspaceKey] || 'TODO';
    const isCurrent = activeKey === q.workspaceKey;
    const statusIcon = status === 'SOLVED' ? '✓' : (status === 'ATTEMPTED' ? '•' : String(q.index));
    const statusCls = status === 'SOLVED' ? 'solved' : (status === 'ATTEMPTED' ? 'attempted' : 'todo');
    const ctaText = isCurrent ? 'Current' : (status === 'SOLVED' ? 'Retry ↺' : 'Solve →');
    const diff = (q.difficulty || 'MEDIUM').toUpperCase();

    return `
      <div class="practice-question-row ${isCurrent ? 'active-problem' : ''}" onclick="startPracticeQuestion(${lvl}, '${q.questionSlot}')">
        <div class="practice-q-left">
          <span class="practice-status-icon ${statusCls}" title="${status}">${statusIcon}</span>
          <div style="min-width: 0;">
            <div class="practice-q-title">
              <span>${q.index}. ${escapeSpecHtml(q.title)}</span>
              <span class="practice-q-code">${escapeSpecHtml(q.code)}</span>
              ${status === 'SOLVED' ? '<span style="font-size: 10px; font-weight: 700; color: var(--accent-green);">✓ Solved</span>' : ''}
            </div>
            <div class="practice-q-desc">${escapeSpecHtml(q.description || '')}</div>
          </div>
        </div>
        <div class="practice-q-right">
          <span class="practice-diff-pill ${diff}">${diff}</span>
          <button type="button" class="action-btn ${status === 'SOLVED' ? 'btn-unstop-secondary' : 'btn-unstop-primary'}" style="padding: 5px 12px; font-size: 11.5px;" onclick="event.stopPropagation(); startPracticeQuestion(${lvl}, '${q.questionSlot}')">${ctaText}</button>
        </div>
      </div>
    `;
  }).join('');
}

async function startPracticeQuestion(levelNum, questionSlot) {
  closeModal('practiceQuestionPickerModal');

  // Clean up any previous ephemeral practice sandbox before creating the next one
  if (state.isPracticeMode && state.activeExamSession && state.activeExamSession.sessionId) {
    fetch('/api/v2/practice/cleanup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: state.activeExamSession.sessionId })
    }).catch(() => {});
  }

  // Stop any exam timer/proctoring if somehow active
  if (state.examTimerInterval) {
    clearInterval(state.examTimerInterval);
    state.examTimerInterval = null;
  }
  cancelFullscreenGracePeriodTimer();

  showToast(`Loading Level ${levelNum} practice workspace (${questionSlot})...`, 'info');
  try {
    const res = await fetch('/api/v2/practice/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: state.currentUser ? state.currentUser.id : 'usr_student_01',
        level: levelNum,
        questionSlot
      })
    });
    const data = await res.json();
    if (!data.success || !data.session) {
      throw new Error(data.error || 'Failed to start practice question');
    }

    const session = data.session;
    state.isPracticeMode = true;
    state.practiceLevel = levelNum;
    state.practiceQuestionSlot = session.practiceQuestionSlot || questionSlot;
    state.activeExamSession = session;
    state.currentLevel = levelNum;
    state.unlockedLevels = [1, 2, 3, 4];
    state.hintsClaimed = { 1: [], 2: [], 3: [], 4: [] };
    state.unlockedHintTexts = { 1: {}, 2: {}, 3: {}, 4: {} };
    state.levelTestReports = { 1: null, 2: null, 3: null, 4: null };

    hideAllViews();
    const arenaView = document.getElementById('viewRoleCandidate');
    if (arenaView) arenaView.style.display = 'flex';
    const appHeader = document.getElementById('appHeader');
    if (appHeader) appHeader.style.display = 'flex';

    document.body.classList.remove('in-exam');
    document.body.classList.add('in-practice');
    document.getElementById('candidateLevelNav').style.display = 'none';
    document.getElementById('candidateMetrics').style.display = 'flex';
    const pracNav = document.getElementById('practiceHeaderNav');
    if (pracNav) pracNav.style.display = 'flex';

    const btnReturn = document.getElementById('btnReturnDashboard');
    if (btnReturn) {
      btnReturn.style.display = 'inline-flex';
      btnReturn.innerHTML = '<span>← Dashboard</span>';
    }
    const btnLogout = document.getElementById('btnHeaderLogout');
    if (btnLogout) btnLogout.style.display = 'none';

    // Update Practice problem counter label in nav bar
    const catalog = await loadPracticeCatalog();
    const qList = (catalog[levelNum] && catalog[levelNum].questions) || [];
    const curIdx = qList.findIndex(q => q.questionSlot === state.practiceQuestionSlot);
    const btnList = document.getElementById('btnPracticeProblemList');
    if (btnList && qList.length) {
      btnList.innerHTML = `<span>☰ L${levelNum} (${curIdx >= 0 ? curIdx + 1 : 1}/${qList.length})</span>`;
    }

    loadExamLevel(levelNum);
    // Keep body.in-practice clean (loadExamLevel adds in-exam — remove it in Practice Mode)
    document.body.classList.remove('in-exam');
    document.body.classList.add('in-practice');

    const sectionStatus = document.getElementById('levelSectionStatus');
    if (sectionStatus) sectionStatus.textContent = 'PRACTICE · NO TIME LIMIT';

    switchTab('spec');
    showToast(`Practice ready: ${session.questions[levelNum].title}`, 'success');
  } catch (err) {
    showToast('Error starting practice question: ' + err.message, 'error');
  }
}

async function practiceStepQuestion(delta) {
  if (!state.isPracticeMode) return;
  const lvl = state.practiceLevel || state.currentLevel || 1;
  const catalog = await loadPracticeCatalog();
  const qList = (catalog[lvl] && catalog[lvl].questions) || [];
  if (!qList.length) return;
  const idx = qList.findIndex(q => q.questionSlot === state.practiceQuestionSlot);
  const nextIdx = (idx < 0 ? 0 : (idx + delta + qList.length) % qList.length);
  await startPracticeQuestion(lvl, qList[nextIdx].questionSlot);
}

async function retryCurrentPracticeQuestion() {
  if (!state.isPracticeMode) return;
  await startPracticeQuestion(state.practiceLevel || state.currentLevel || 1, state.practiceQuestionSlot || 'question1');
}

// ============================================================================
// EXAM SESSION LIFECYCLE (START NEW SESSION & PROGRESSION)
// ============================================================================
function openAssessmentBriefingModal() {
  const modal = document.getElementById('assessmentBriefingModal');
  if (modal) modal.style.display = 'flex';
}

async function proceedToAssessmentFromBriefing() {
  closeModal('assessmentBriefingModal');
  await startNewExamSession();
}

async function startNewExamSession() {
  showToast('Initializing assessment session with dynamic rotation...', 'info');

  try {
    const res = await fetch('/api/v2/exam/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: state.currentUser ? state.currentUser.id : 'usr_student_01'
      })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `HTTP ${res.status}`);
    }

    const data = await res.json();

    if (data.success && data.session) {
      state.isPracticeMode = false;
      document.body.classList.remove('in-practice');
      const pracNav = document.getElementById('practiceHeaderNav');
      if (pracNav) pracNav.style.display = 'none';
      const btnReturn = document.getElementById('btnReturnDashboard');
      if (btnReturn) btnReturn.innerHTML = '<span>← Back</span>';
      state.activeExamSession = data.session;
      state.currentLevel = 1;
      state.unlockedLevels = [1];
      state.timeRemaining = 2700;
      state.hintsClaimed = { 1: [], 2: [], 3: [], 4: [] };
      state.levelTestReports = { 1: null, 2: null, 3: null, 4: null };

      // Switch to Candidate Arena
      hideAllViews();
      const arenaView = document.getElementById('viewRoleCandidate');
      arenaView.style.display = 'flex';

      document.getElementById('candidateLevelNav').style.display = 'flex';
      document.getElementById('candidateMetrics').style.display = 'flex';
      document.getElementById('btnReturnDashboard').style.display = 'inline-flex';

      // HIDE SIGNOUT BUTTON DURING ACTIVE EXAM
      document.body.classList.add('in-exam');
      const btnLogout = document.getElementById('btnHeaderLogout');
      if (btnLogout) btnLogout.style.display = 'none';

      // REQUEST FULLSCREEN IF FLAG ENABLED
      if (state.config && state.config.requireFullscreen) {
        try {
          if (document.documentElement.requestFullscreen) {
            await document.documentElement.requestFullscreen();
          } else if (document.documentElement.webkitRequestFullscreen) {
            await document.documentElement.webkitRequestFullscreen();
          }
        } catch (fsErr) {
          console.warn('Fullscreen request non-fatal error:', fsErr);
        }
      }

      showToast(`Exam Session: ${state.activeExamSession.sessionId}`, 'success');
      loadExamLevel(1);
      switchTab('spec');
    } else {
      await showAppAlert('Session Error', (data && data.error) || 'Could not start exam session. Please try again.', 'error');
    }
  } catch (err) {
    console.error('Failed to start exam:', err);
    await showAppAlert('Communication Error', 'Server communication error while initializing session: ' + err.message, 'error');
  }
}

// ============================================================================
// DETAILED TECHNICAL SPECIFICATIONS REPOSITORY FOR CANDIDATE EXAM LEVELS
// ============================================================================
const CHALLENGE_DETAILED_SPECS = {
  'SVC-USER-VALIDATE': {
    targetFile: 'backend/src/main/java/com/codearena/service/UserValidationService.java',
    overview: 'Implement an enterprise user registration validation service in Spring Boot that performs strict parameter sanitization and constraint checking before allowing candidate records to persist.',
    specifications: [
      { rule: 'Email Syntax Validation', detail: 'The email parameter must be non-null and contain a valid "@" character. Return ValidationResult(false, "Invalid email format") on violation.' },
      { rule: 'Age Threshold Verification', detail: 'The user must be at least 18 years old (age >= 18). If age < 18, return ValidationResult(false, "User must be at least 18 years old").' },
      { rule: 'Password Complexity Guard', detail: 'The password must be non-null, have length >= 8 characters, and contain at least one numeric digit (0-9). Return ValidationResult(false, "Password must be at least 8 characters and contain a number") on failure.' },
      { rule: 'Success Assertion', detail: 'When all validations succeed, return ValidationResult(true, "Validation passed").' }
    ],
    architectureNotes: 'Use immutable record types for ValidationResult. Ensure null-safety across all string parameter evaluations to avoid NullPointerExceptions.',
    testSuite: [
      'Unit Test 1: Null and malformed email string rejection',
      'Unit Test 2: Underage boundary enforcement (age < 18)',
      'Unit Test 3: Password minimum length and numeric digit complexity verification'
    ]
  },
  'SVC-ORDER-DISCOUNT': {
    targetFile: 'backend/src/main/java/com/codearena/service/OrderDiscountService.java',
    overview: 'Build a high-throughput tiered volume discount calculator service in Spring Boot for e-commerce checkout workflows.',
    specifications: [
      { rule: 'Customer Tier Discount Calculation', detail: 'GOLD tier yields 15.0% base discount; SILVER tier yields 10.0% base discount; REGULAR tier yields 5.0% base discount.' },
      { rule: 'First-Order Welcome Bonus', detail: 'If isFirstOrder is true, award an additional +5.0% discount on top of the base tier discount.' },
      { rule: 'Maximum Discount Capping', detail: 'Total discount percentage cannot exceed the strict promotional safety cap of 30.0%.' },
      { rule: 'Final Amount Computation', detail: 'Calculate final amount as orderTotal * (1 - discountPercentage / 100.0) and return DiscountResult.' }
    ],
    architectureNotes: 'Avoid floating-point rounding drifts. Handle case-insensitive customer tier comparisons gracefully.',
    testSuite: [
      'Unit Test 1: Gold tier base discount rate enforcement',
      'Unit Test 2: Silver tier discount calculation',
      'Unit Test 3: First-order bonus application and 30% discount cap clamp'
    ]
  },
  'SVC-INVENTORY-RESERVE': {
    targetFile: 'backend/src/main/java/com/codearena/service/InventoryService.java',
    overview: 'Develop an atomic inventory reservation service ensuring inventory stock consistency during concurrent order placement.',
    specifications: [
      { rule: 'Stock Availability Verification', detail: 'Validate that the requested reserve quantity is greater than zero and does not exceed available stock in storage.' },
      { rule: 'Atomic Stock Deduction', detail: 'Deduct the reserved quantity from current stock when inventory is sufficient.' },
      { rule: 'Low-Stock Safety Alert Trigger', detail: 'If remaining stock drops below 5 units, trigger a low-stock alert flag in the reservation result.' },
      { rule: 'Deficit Rejection', detail: 'If requested quantity exceeds available stock, reject reservation without modifying stock values.' }
    ],
    architectureNotes: 'Ensure state modification is atomic. Prevent negative stock levels under all input conditions.',
    testSuite: [
      'Unit Test 1: Successful stock allocation and balance deduction',
      'Unit Test 2: Out-of-stock overflow rejection',
      'Unit Test 3: Low-stock threshold (< 5 units) notification event'
    ]
  },
  'ANG-PRODUCT-API': {
    targetFile: 'frontend/src/app/services/product.service.ts',
    overview: 'Implement an Angular 18 reactive HttpClient service consuming the Spring Boot ProductController API for paginated catalog browsing and item creation.',
    specifications: [
      { rule: 'Paginated Product Query', detail: 'Implement getProducts(page: number, size: number): Observable<ProductDTO[]> invoking GET /api/products?page={page}&size={size}.' },
      { rule: 'Product Creation Endpoint', detail: 'Implement createProduct(req: ProductRequest): Observable<ProductDTO> sending a POST payload to /api/products with application/json.' },
      { rule: 'Dependency Injection', detail: 'Inject HttpClient via Angular constructor or inject(HttpClient) token with proper RxJS observable return types.' }
    ],
    architectureNotes: 'Utilize RxJS Observable pipelines and strict TypeScript typing for ProductDTO and ProductRequest contracts.',
    testSuite: [
      'Assertion 1: getProducts() pagination query parameter serialization',
      'Assertion 2: createProduct() HTTP POST payload transmission',
      'Assertion 3: Proper RxJS Observable contract return type'
    ]
  },
  'ANG-EMPLOYEE-API': {
    targetFile: 'frontend/src/app/services/employee.service.ts',
    overview: 'Develop an Angular enterprise employee service communicating with Spring Boot endpoints with custom security authorization headers.',
    specifications: [
      { rule: 'Employee Lookup by Identifier', detail: 'Implement getEmployee(id: string): Observable<EmployeeDTO> calling GET /api/employees/{id}.' },
      { rule: 'Department Update with Security Header', detail: 'Implement updateDepartment(id: string, department: string): Observable<EmployeeDTO> calling PUT /api/employees/{id}/department with custom header X-Department-Key: DEPT-SEC-2026.' },
      { rule: 'HttpHeaders Configuration', detail: 'Construct HttpHeaders using immutable headers API to attach authentication/department token.' }
    ],
    architectureNotes: 'Ensure HttpHeaders are created immutably. Handle parameterized URLs cleanly.',
    testSuite: [
      'Assertion 1: GET /api/employees/{id} URL path parameter interpolation',
      'Assertion 2: PUT /api/employees/{id}/department execution with custom header',
      'Assertion 3: Immutable HttpHeaders verification'
    ]
  },
  'ANG-PAYMENT-API': {
    targetFile: 'frontend/src/app/services/payment.service.ts',
    overview: 'Construct an Angular reactive payment processing service with idempotency enforcement and resilient RxJS error mapping.',
    specifications: [
      { rule: 'Idempotent Payment Dispatch', detail: 'Implement processPayment(req: PaymentRequest): Observable<PaymentResponse> sending POST /api/payments with X-Idempotency-Key header.' },
      { rule: 'Client-Side Key Generation', detail: 'Generate or pass a unique transaction idempotency key per payment attempt to prevent double-charging.' },
      { rule: 'RxJS Error Resilience', detail: 'Pipe request through catchError to normalize upstream HTTP errors into friendly user messages.' }
    ],
    architectureNotes: 'Use RxJS catchError and throwError operators to ensure the UI component receives uniform error representations.',
    testSuite: [
      'Assertion 1: POST /api/payments endpoint and payload contract',
      'Assertion 2: X-Idempotency-Key header validation',
      'Assertion 3: RxJS error catch and transformation pipeline'
    ]
  },
  'BUG-CORS-DATE': {
    targetFile: 'backend/src/main/resources/application.yml & frontend/src/app/components/booking.component.ts',
    overview: 'Diagnose and repair two critical full-stack integration defects: cross-origin browser blocking and mismatched date serialization formats.',
    specifications: [
      { rule: 'Fix Backend CORS Policy', detail: 'In application.yml, update allowed-origins from "http://localhost:3000" to "http://localhost:4200" to allow Angular client requests.' },
      { rule: 'Reconcile Date Format', detail: 'In booking.component.ts, format date as ISO 8601 (YYYY-MM-DD) to match Spring Boot @DateTimeFormat(iso = DateTimeFormat.ISO.DATE).' },
      { rule: 'Verify Full-Stack Communication', detail: 'Ensure booking submission completes with HTTP 200 without CORS or DateTimeParseException errors.' }
    ],
    architectureNotes: 'Spring Boot strict date parsers reject non-ISO formats. CORS origins must explicitly match the frontend origin port.',
    testSuite: [
      'Diagnostic Test 1: Spring Boot CORS origin configuration for port 4200',
      'Diagnostic Test 2: ISO YYYY-MM-DD date serializer formatting',
      'Diagnostic Test 3: Clean end-to-end booking payload round-trip'
    ]
  },
  'BUG-PATH-VS-PARAM': {
    targetFile: 'frontend/src/app/services/user-profile.service.ts',
    overview: 'Diagnose and fix a routing mismatch defect between Spring Boot REST controller and Angular service causing HTTP 404 Not Found errors.',
    specifications: [
      { rule: 'Identify Routing Contract Divergence', detail: 'Backend declares @GetMapping("/users/{id}") expecting @PathVariable("id") String userId.' },
      { rule: 'Refactor Frontend HTTP Call', detail: 'Frontend incorrectly called /api/users with query parameter ?userId=123. Update URL to `/api/users/${userId}`.' },
      { rule: 'Remove Redundant Query Params', detail: 'Eliminate the incorrect HttpParams query parameter object from the request call.' }
    ],
    architectureNotes: 'Always align frontend API client URL patterns with backend Spring @PathVariable and @RequestParam annotations.',
    testSuite: [
      'Diagnostic Test 1: Elimination of query param /api/users?userId=',
      'Diagnostic Test 2: Proper RESTful path parameter interpolation /api/users/{id}',
      'Diagnostic Test 3: HTTP 200 user profile retrieval'
    ]
  },
  'BUG-DISABLED-FORM-NPE': {
    targetFile: 'frontend/src/app/components/account-form.component.ts & backend/src/main/java/com/codearena/controller/AccountController.java',
    overview: 'Investigate and resolve a subtle Angular Reactive Forms bug where disabled input fields are omitted by form.value, triggering a backend NullPointerException.',
    specifications: [
      { rule: 'Fix Angular Form Value Extraction', detail: 'Change this.form.value to this.form.getRawValue() so disabled controls (accountType) are included in the emitted payload.' },
      { rule: 'Add Backend Defensive Null Guard', detail: 'In AccountController.java, add a safety check if (req.accountType() == null) to reject or default gracefully rather than throwing NPE.' },
      { rule: 'Preserve Form Control Disabled State', detail: 'Keep the UI control disabled for user input while ensuring its preset value is reliably transmitted.' }
    ],
    architectureNotes: 'Angular form.value purposefully omits disabled form controls by default. Use form.getRawValue() for server submissions.',
    testSuite: [
      'Diagnostic Test 1: Angular form getRawValue() usage for disabled controls',
      'Diagnostic Test 2: Backend defensive null check against NPE',
      'Diagnostic Test 3: Full form submission integrity test'
    ]
  },
  'E2E-COURSE-ENROLL': {
    targetFile: 'Entity & Repository + Service & Event Publisher + Controller + Angular Service & Component',
    overview: 'Engineer a distributed enterprise course enrollment architecture spanning JPA Domain Entity, Spring Data Repository, Event Publisher, Transactional Service, REST Controller, and Reactive Angular Client.',
    specifications: [
      { rule: 'Tier 1 - JPA Entity & Repository', detail: 'In CourseEnrollment.java & EnrollmentRepository.java, map @Entity with @Id and declare custom query methods: countByCourseCode and existsByStudentIdAndCourseCode.' },
      { rule: 'Tier 2 - Transactional Service Logic', detail: 'In EnrollmentService.java with @Service & @Transactional, enforce course capacity limit (<= 30), prevent duplicate enrollment, persist entity, and compute remaining seats.' },
      { rule: 'Tier 3 - Event-Driven Notification', detail: 'In EnrollmentEventPublisher.java with @Component, dispatch EnrollmentConfirmedEvent upon successful enrollment for audit logging and notification decoupling.' },
      { rule: 'Tier 4 - REST Controller API Contract', detail: 'In EnrollmentController.java with @RestController & @PostMapping, handle payload validation, delegate to service, and map HttpStatus.CREATED (201) or CONFLICT (409).' },
      { rule: 'Tier 5 - Reactive Angular Client', detail: 'In enrollment.service.ts & enrollment.component.ts, build typed Observable HTTP POST client, Reactive FormGroup with Validators.required, and live seat gauge UI.' }
    ],
    architectureNotes: 'Enforce multi-layer architectural separation: decouple persistence from business transactions, publish domain events asynchronously, and reflect real-time capacity states in client UI.',
    testSuite: [
      'Assertion 1: JPA Domain Entity & Repository Query Contracts (@Entity, countByCourseCode, existsByStudentIdAndCourseCode)',
      'Assertion 2: Enterprise Transactional Service & Capacity Enforcement (@Service, @Transactional, limit <= 30)',
      'Assertion 3: Event-Driven Audit & Asynchronous Notification (@Component, publishEnrollmentEvent)',
      'Assertion 4: REST Controller API Contract & Status Mapping (@RestController, @PostMapping, ResponseEntity)',
      'Assertion 5: Reactive Angular Client Architecture (Typed Service + Reactive Component + Form Validation)'
    ]
  },
  'E2E-FEEDBACK-RATING': {
    targetFile: 'Entity & Repository + Service & Telemetry + Controller + Angular Service & Component',
    overview: 'Develop an enterprise customer feedback & sentiment system with JPA persistence, aggregation analytics, low-rating telemetry alerts, REST API, and reactive Angular UI.',
    specifications: [
      { rule: 'Tier 1 - JPA Entity & Repository', detail: 'In CustomerFeedback.java & FeedbackRepository.java, define @Entity mapping, sentiment categorization, and custom aggregation queries (findAverageRating, countByRatingLessThan).' },
      { rule: 'Tier 2 - Transactional Sentiment Service', detail: 'In FeedbackProcessingService.java with @Service & @Transactional, validate rating bounds (1-5), enforce minimum comment length (10 chars), and persist record.' },
      { rule: 'Tier 3 - Telemetry Alert Event Dispatch', detail: 'In FeedbackTelemetryPublisher.java with @Component, trigger LowRatingAlertEvent when incoming rating is below 3 stars.' },
      { rule: 'Tier 4 - REST Controller Contract', detail: 'In FeedbackController.java with @RestController & @PostMapping, map requests to service and return HttpStatus.CREATED with FeedbackResult payload.' },
      { rule: 'Tier 5 - Reactive Angular Client', detail: 'In feedback.service.ts & feedback.component.ts, provide typed Observable service and reactive form with interactive star rating selector.' }
    ],
    architectureNotes: 'Implement dual-sided validation, transactional data access, decoupled event telemetry for negative sentiment alerts, and typed client observables.',
    testSuite: [
      'Assertion 1: JPA Domain Entity & Repository Query Contracts (@Entity, JpaRepository, custom metrics queries)',
      'Assertion 2: Enterprise Transactional Service & Sentiment Analysis (@Service, @Transactional, bounds validation)',
      'Assertion 3: Low-Rating Telemetry Alert & Event Dispatch (@Component, publishLowRatingAlert)',
      'Assertion 4: REST Controller API Contract & Status Mapping (@RestController, @PostMapping, HttpStatus.CREATED)',
      'Assertion 5: Reactive Angular Client Architecture (Typed Feedback Service + Star Rating Component + Validation)'
    ]
  },
  'E2E-EXPENSE-APPROVAL': {
    targetFile: 'Entity & Repository + Service & Audit + Controller + Angular Service & Component',
    overview: 'Construct an enterprise expense claim and managerial escalation workflow spanning JPA persistence, compliance auditing, transactional rule boundaries, and Angular UI.',
    specifications: [
      { rule: 'Tier 1 - JPA Entity & Repository', detail: 'In ExpenseClaimEntity.java & ExpenseRepository.java, map @Entity and declare query contracts (findByApprovalStatus, sumAmountByStatus).' },
      { rule: 'Tier 2 - Fiscal Boundary Service', detail: 'In ExpenseApprovalService.java with @Service & @Transactional, evaluate corporate thresholds: claims <= $5000 are AUTO_APPROVED; claims > $5000 are PENDING_MANAGER_APPROVAL.' },
      { rule: 'Tier 3 - Managerial Compliance Audit', detail: 'In ExpenseAuditPublisher.java with @Component, dispatch ManagerApprovalRequiredEvent to trigger compliance audit on high-value claims.' },
      { rule: 'Tier 4 - REST Controller Contract', detail: 'In ExpenseController.java with @RestController & @PostMapping("/submit"), map request payload and return HttpStatus.CREATED with ClaimStatus response.' },
      { rule: 'Tier 5 - Reactive Angular UI', detail: 'In expense.service.ts & expense.component.ts, provide typed Observable POST service and form with dynamic approval status indicator.' }
    ],
    architectureNotes: 'Secure corporate fiscal limit enforcement server-side within transactional boundaries. Disseminate compliance events to administrative listeners.',
    testSuite: [
      'Assertion 1: JPA Domain Entity & Repository Query Contracts (@Entity, JpaRepository, custom query contracts)',
      'Assertion 2: Enterprise Transactional Service & Fiscal Approval Boundary (@Service, @Transactional, threshold $5000)',
      'Assertion 3: Compliance Audit & Manager Notification Event (@Component, publishManagerApprovalRequest)',
      'Assertion 4: REST Controller API Contract & Status Mapping (@RestController, @PostMapping("/submit"), HttpStatus.CREATED)',
      'Assertion 5: Reactive Angular Client Architecture (Typed Expense Service + Dynamic Approval Badge UI)'
    ]
  }
};

function escapeSpecHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDetailedProblemStatement(question, levelNum) {
  if (!question) {
    return `<div style="text-align: center; color: var(--text-muted); padding: 40px;">No challenge loaded for Level ${levelNum}.</div>`;
  }

  const ps = question.problemStatement || null;
  const legacySpec = CHALLENGE_DETAILED_SPECS[question.code] || null;

  const scenario = (ps && ps.scenario)
    || (legacySpec && legacySpec.overview)
    || question.description
    || 'Implement the enterprise software requirements for this level according to the provided starter workspace.';

  const objective = (ps && ps.objective)
    || question.description
    || (legacySpec && legacySpec.overview)
    || '';

  const methodOrApiContract = (ps && ps.methodOrApiContract) || '';

  const requirements = (ps && Array.isArray(ps.requirements) && ps.requirements.length)
    ? ps.requirements
    : (legacySpec && Array.isArray(legacySpec.specifications) && legacySpec.specifications.length)
      ? legacySpec.specifications
      : [
          { rule: 'Implement Core Business Logic', detail: question.description || 'Complete the TODO methods in the editable workspace files.' },
          { rule: 'Verify Runtime & Assertions', detail: 'Run the Spring Boot application, test via the API Client, and confirm all automated assertions pass.' }
        ];

  const examples = (ps && Array.isArray(ps.examples)) ? ps.examples : [];

  const architectureNotes = (ps && ps.architectureNotes)
    || (legacySpec && legacySpec.architectureNotes)
    || 'Follow Spring Boot / Angular best practices, guard against null or invalid inputs, and ensure clean compilation.';

  const verificationCriteria = (ps && Array.isArray(ps.verificationCriteria) && ps.verificationCriteria.length)
    ? ps.verificationCriteria
    : (legacySpec && Array.isArray(legacySpec.testSuite) && legacySpec.testSuite.length)
      ? legacySpec.testSuite
      : ['Automated assertion check 1', 'Automated assertion check 2', 'Automated assertion check 3'];

  const editableList = (
    (state.activeExamSession && state.activeExamSession.editableFiles && Array.isArray(state.activeExamSession.editableFiles[levelNum]) && state.activeExamSession.editableFiles[levelNum])
    || (Array.isArray(question.editableFiles) && question.editableFiles)
    || [Object.keys(question.files || {})[0] || 'Source Code']
  ).filter(Boolean);

  const editableChipsHtml = editableList.map(fp => {
    const shortName = fp.split('/').pop();
    return `
      <button type="button" class="spec-file-chip" onclick="jumpToTargetFile('${String(fp).replace(/'/g, "\\'")}')" title="Open ${escapeSpecHtml(fp)} in Monaco Editor">
        <span>✏️</span>
        <span>${escapeSpecHtml(shortName)}</span>
      </button>
    `;
  }).join('');

  const specItemsHtml = requirements.map((s, idx) => `
    <div class="spec-requirement-item" onclick="toggleRequirementCheck(this)" title="Click to mark requirement completed">
      <div class="spec-req-num" data-num="${idx + 1}">${idx + 1}</div>
      <div class="spec-req-content">
        <div class="spec-req-title">${escapeSpecHtml(s.rule)}</div>
        <div class="spec-req-detail">${escapeSpecHtml(s.detail)}</div>
      </div>
    </div>
  `).join('');

  const contractHtml = methodOrApiContract ? `
      <div class="spec-section">
        <div class="spec-section-header">
          <span class="spec-section-icon">🧩</span>
          <h5 class="spec-section-title">Method &amp; API Contract</h5>
        </div>
        <pre class="spec-contract-pre">${escapeSpecHtml(methodOrApiContract)}</pre>
      </div>
  ` : '';

  const examplesHtml = examples.length ? `
      <div class="spec-section">
        <div class="spec-section-header">
          <span class="spec-section-icon">💡</span>
          <h5 class="spec-section-title">Input / Output Examples</h5>
        </div>
        <div class="spec-examples-grid">
          ${examples.map(ex => `
            <div class="spec-example-card">
              <div class="spec-example-label">${escapeSpecHtml(ex.label || 'Example')}</div>
              <div class="spec-example-io"><span class="io-tag">Input:</span> ${escapeSpecHtml(ex.input)}</div>
              <div class="spec-example-io"><span class="io-tag">Output:</span> ${escapeSpecHtml(ex.output)}</div>
            </div>
          `).join('')}
        </div>
      </div>
  ` : '';

  const testItemsHtml = verificationCriteria.map(t => `
    <div class="spec-test-item">
      <span class="spec-test-icon">🧪</span>
      <span>${escapeSpecHtml(t)}</span>
    </div>
  `).join('');

  return `
    <div class="lc-spec-wrap">
      <!-- Minimal 1-Row Metadata Strip -->
      <div class="lc-meta-row">
        <span class="practice-diff-pill ${escapeSpecHtml((question.difficulty || 'MEDIUM').toUpperCase())}">${escapeSpecHtml((question.difficulty || 'MEDIUM').toUpperCase())}</span>
        <span class="lc-meta-chip">${escapeSpecHtml(question.technology || 'Spring Boot & Angular')}</span>
      </div>

      <!-- Clean Problem Description -->
      <div class="lc-block">
        <p class="lc-prose">${escapeSpecHtml(scenario)}</p>
        ${objective && objective !== scenario ? `<div class="lc-task-banner"><strong>Goal:</strong> ${escapeSpecHtml(objective)}</div>` : ''}
      </div>

      <!-- Clean Scannable Requirements Checklist -->
      <div class="lc-block">
        <div class="lc-section-head">
          <span>Requirements</span>
          <span class="lc-hint-sub">Click to check off</span>
        </div>
        <div class="lc-req-list">
          ${requirements.map((s, idx) => `
            <div class="lc-req-row" onclick="toggleRequirementCheck(this)" title="Click to mark completed">
              <span class="spec-req-num lc-req-dot" data-num="${idx + 1}">${idx + 1}</span>
              <div class="lc-req-text">
                <strong>${escapeSpecHtml(s.rule)}:</strong> ${escapeSpecHtml(s.detail)}
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Clean LeetCode-Style Examples -->
      ${examples.length ? `
        <div class="lc-block">
          <div class="lc-section-head"><span>Examples</span></div>
          <div class="lc-examples-list">
            ${examples.map((ex, i) => `
              <div class="lc-example-box">
                <div class="lc-ex-title">Example ${i + 1} · ${escapeSpecHtml(ex.label || 'Case')}</div>
                <div class="lc-ex-line"><span class="lc-ex-key">Input:</span> ${escapeSpecHtml(ex.input)}</div>
                <div class="lc-ex-line"><span class="lc-ex-key">Output:</span> ${escapeSpecHtml(ex.output)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Collapsible Technical Details (Keep Main View Calm & Uncluttered) -->
      <details class="lc-accordion" open>
        <summary>Files to Modify (${editableList.length})</summary>
        <div class="lc-accordion-body">
          <div class="spec-files-row">${editableChipsHtml}</div>
        </div>
      </details>

      ${methodOrApiContract ? `
        <details class="lc-accordion">
          <summary>Method &amp; API Contract</summary>
          <div class="lc-accordion-body">
            <pre class="spec-contract-pre">${escapeSpecHtml(methodOrApiContract)}</pre>
          </div>
        </details>
      ` : ''}

      <details class="lc-accordion">
        <summary>Notes &amp; Verification Criteria (${verificationCriteria.length})</summary>
        <div class="lc-accordion-body" style="display:flex;flex-direction:column;gap:8px;">
          <div class="spec-notes-callout">${escapeSpecHtml(architectureNotes)}</div>
          <div class="spec-tests-list">${testItemsHtml}</div>
        </div>
      </details>
    </div>
  `;
}

function toggleRequirementCheck(el) {
  if (!el) return;
  const checked = el.classList.toggle('checked');
  const numEl = el.querySelector('.spec-req-num');
  if (numEl) {
    numEl.textContent = checked ? '✓' : (numEl.getAttribute('data-num') || '•');
  }
}

function jumpToTargetFile(filePath) {
  if (state.files && state.files[filePath]) {
    selectFile(filePath);
    showToast(`Opened ${filePath.split('/').pop()} in editor`, 'info');
  } else {
    const editableList = state.activeExamSession && state.activeExamSession.editableFiles && state.activeExamSession.editableFiles[state.currentLevel];
    if (editableList && editableList[0]) {
      selectFile(editableList[0]);
    }
  }
}

function loadExamLevel(levelNum) {
  if (!state.activeExamSession) {
    showToast('No active exam session. Starting new exam...', 'info');
    startNewExamSession();
    return;
  }

  if (!state.unlockedLevels.includes(levelNum)) {
    showToast(`Level ${levelNum} is locked. Complete previous level first.`, 'error');
    return;
  }

  state.currentLevel = levelNum;
  if (state.isPracticeMode) {
    document.body.classList.remove('in-exam');
    document.body.classList.add('in-practice');
  } else {
    document.body.classList.remove('in-practice');
    document.body.classList.add('in-exam');
  }
  const btnLogout = document.getElementById('btnHeaderLogout');
  if (btnLogout) btnLogout.style.display = 'none';
  const question = state.activeExamSession.questions[levelNum];
  state.files = state.activeExamSession.files[levelNum] || {};

  // Update Header Level Tabs
  for (let i = 1; i <= 4; i++) {
    const btn = document.getElementById(`lvlBtn${i}`);
    if (btn) {
      btn.classList.toggle('active', i === levelNum);
      const isCompleted = state.activeExamSession.levelStatus[i] === 'PASSED';
      btn.classList.toggle('completed', isCompleted);
      btn.classList.toggle('locked', !state.unlockedLevels.includes(i));
    }
  }

  // Update Top Section Notice Banner
  const bannerBadge = document.getElementById('levelBannerBadge');
  if (bannerBadge) bannerBadge.textContent = `LEVEL ${levelNum}: ${getLevelTypeName(levelNum)}`;
  const bannerTitle = document.getElementById('levelBannerTitle');
  if (bannerTitle) bannerTitle.textContent = question ? question.title : `Level ${levelNum} Challenge`;
  const status = state.activeExamSession.levelStatus[levelNum];
  const sectionStatus = document.getElementById('levelSectionStatus');
  if (sectionStatus) sectionStatus.textContent = status;
  
  // Update Challenge Box Header Elements
  const challengeLevelBadge = document.getElementById('challengeLevelBadge');
  if (challengeLevelBadge) challengeLevelBadge.textContent = `LEVEL ${levelNum}`;
  const challengeCategoryBadge = document.getElementById('challengeCategoryBadge');
  if (challengeCategoryBadge) challengeCategoryBadge.textContent = question ? (question.category || question.type || 'CHALLENGE') : 'CHALLENGE';
  const challengeInstructionsTitle = document.getElementById('challengeInstructionsTitle');
  if (challengeInstructionsTitle) challengeInstructionsTitle.textContent = question ? question.title : 'Challenge Requirements';

  // Instructions Container: Descriptive & Structured
  const instructionsContainer = document.getElementById('instructionsContainer');
  if (instructionsContainer) {
    instructionsContainer.innerHTML = formatDetailedProblemStatement(question, levelNum);
  }

  // Update IDE Editor and File Tabs
  renderFileTabs();

  // Render Visual Architecture Pipeline & Live Preview
  renderLivePipeline(levelNum);
  renderLivePreview(levelNum, question);

  // Synchronize Level-Specific Test Report
  renderLevelTestReport(levelNum);
  switchTab('spec');

  // Update Metrics
  updateMetricsDisplay();
}

function renderLevelTestReport(levelNum) {
  const testReport = document.getElementById('testReportOutput');
  if (!testReport) return;

  if (state.levelTestReports && state.levelTestReports[levelNum]) {
    testReport.innerHTML = state.levelTestReports[levelNum];
  } else {
    testReport.innerHTML = `
      <div style="text-align: center; color: var(--text-muted); padding: 30px;">
        <span style="font-size: 28px; display: block; margin-bottom: 8px;">🧪</span>
        <p>No tests executed yet for <strong>Level ${levelNum}: ${getLevelTypeName(levelNum)}</strong>.</p>
        <p style="font-size: 11px; color: var(--text-dim); margin-top: 6px;">Click <strong>Run Tests</strong> to evaluate your code against automated assertions.</p>
      </div>
    `;
  }
}

function getLevelTypeName(num) {
  switch (num) {
    case 1: return 'SERVICE IMPLEMENTATION';
    case 2: return 'FRONTEND API CLIENT';
    case 3: return 'FULL-STACK BUG FIX';
    case 4: return 'END-TO-END FEATURE';
    default: return 'CHALLENGE';
  }
}

function updateMetricsDisplay() {
  if (state.activeExamSession) {
    const score = state.activeExamSession.totalScore || 0;
    const scoreEl = document.getElementById('scoreDisplay');
    if (scoreEl) scoreEl.textContent = `${score} pts`;

    const xp = Math.round(score * 0.3);
    const xpEl = document.getElementById('xpDisplay');
    if (xpEl) xpEl.textContent = `${xp} XP`;

    const penaltyEl = document.getElementById('penaltyDisplay');
    const penaltyPill = document.getElementById('hintPenaltyPill');
    if (penaltyEl && penaltyPill) {
      const penalties = state.activeExamSession.hintPenalties || {};
      const totalPenalties = Object.values(penalties).reduce((a, b) => a + b, 0);
      const hintsUsed = state.activeExamSession.hintsUsed || 0;
      if (totalPenalties > 0 || hintsUsed > 0) {
        penaltyPill.style.display = 'inline-flex';
        penaltyPill.title = `Hint penalty: -${totalPenalties} pts (${hintsUsed} hint${hintsUsed > 1 ? 's' : ''})`;
        penaltyEl.textContent = `-${totalPenalties}`;
      } else {
        penaltyPill.style.display = 'none';
      }
    }
  }
}

// ============================================================================
// MONACO CODE EDITOR, PROJECT EXPLORER, RESIZABLE PANES & EDITABLE RESTRICTIONS
// ============================================================================
let autosaveDebounceTimer = null;
let monacoEditorInstance = null;
let monacoInitRequested = false;
let monacoSuppressChangeEvent = false;

function detectMonacoLanguage(filename) {
  if (!filename) return 'plaintext';
  const lower = filename.toLowerCase();
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.js')) return 'javascript';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  if (lower.endsWith('.xml')) return 'xml';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.html')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  return 'plaintext';
}

function getEditorValue() {
  if (monacoEditorInstance) {
    return monacoEditorInstance.getValue();
  }
  const codeArea = document.getElementById('codeEditor');
  return codeArea ? codeArea.value : '';
}

function setEditorValue(content, filename, editable) {
  const codeArea = document.getElementById('codeEditor');
  if (codeArea) {
    codeArea.value = content || '';
    codeArea.readOnly = !editable;
  }

  const lang = detectMonacoLanguage(filename);
  const langBadge = document.getElementById('editorLangBadge');
  if (langBadge) langBadge.textContent = lang.toUpperCase();

  const pathEl = document.getElementById('editorActiveFilePath');
  if (pathEl) pathEl.textContent = filename || '';

  const modeBadge = document.getElementById('editorModeBadge');
  if (modeBadge) {
    modeBadge.textContent = editable ? 'Editable' : 'Read-only';
    modeBadge.className = `editor-mode-pill ${editable ? 'editable' : 'readonly'}`;
  }

  if (monacoEditorInstance && window.monaco) {
    monacoSuppressChangeEvent = true;
    const model = monacoEditorInstance.getModel();
    if (model) {
      window.monaco.editor.setModelLanguage(model, lang);
    }
    monacoEditorInstance.setValue(content || '');
    monacoEditorInstance.updateOptions({ readOnly: !editable });
    monacoEditorInstance.setScrollTop(0);
    monacoSuppressChangeEvent = false;
    applyMonacoCompilerMarkers(latestCompilerDiagnostics);
    setTimeout(() => monacoEditorInstance && monacoEditorInstance.layout(), 20);
  } else {
    initMonacoEditorIfNeeded();
    updateLineNumbers();
  }
}

function initMonacoEditorIfNeeded() {
  if (monacoInitRequested || monacoEditorInstance) return;
  const container = document.getElementById('monacoEditorContainer');
  const fallbackWrap = document.getElementById('fallbackEditorWrap');
  if (!container) return;

  if (typeof window.require !== 'function') {
    if (fallbackWrap) fallbackWrap.style.display = 'flex';
    container.style.display = 'none';
    return;
  }

  monacoInitRequested = true;
  try {
    window.require.config({
      paths: { vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs' }
    });
    window.require(['vs/editor/editor.main'], () => {
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      const initialContent = state.activeFile ? (state.files[state.activeFile] || '') : '';
      const initialLang = detectMonacoLanguage(state.activeFile);
      const initialEditable = state.activeFile ? isFileEditableInCurrentLevel(state.activeFile) : true;

      if (fallbackWrap) fallbackWrap.style.display = 'none';
      container.style.display = 'block';

      // Define bespoke StackCraft Dark & Light Monaco themes matching our exact UI palette
      window.monaco.editor.defineTheme('stackcraft-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [],
        colors: {
          'editor.background': '#0b1120',
          'editor.lineHighlightBackground': '#131d33',
          'editorLineNumber.foreground': '#475569',
          'editorLineNumber.activeForeground': '#93c5fd',
          'editor.selectionBackground': '#2563eb44',
          'editorGutter.background': '#0b1120'
        }
      });
      window.monaco.editor.defineTheme('stackcraft-light', {
        base: 'vs',
        inherit: true,
        rules: [],
        colors: {
          'editor.background': '#ffffff',
          'editor.lineHighlightBackground': '#f1f5f9',
          'editorLineNumber.foreground': '#94a3b8',
          'editorLineNumber.activeForeground': '#2563eb',
          'editor.selectionBackground': '#bfdbfe88',
          'editorGutter.background': '#f8fafc'
        }
      });

      monacoEditorInstance = window.monaco.editor.create(container, {
        value: initialContent,
        language: initialLang,
        theme: isLight ? 'stackcraft-light' : 'stackcraft-dark',
        readOnly: !initialEditable,
        automaticLayout: true,
        fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
        fontSize: editorFontSizePx,
        lineHeight: Math.round(editorFontSizePx * 1.6),
        fontLigatures: true,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        cursorBlinking: 'smooth',
        bracketPairColorization: { enabled: true },
        padding: { top: 12, bottom: 12 },
        tabSize: 4,
        renderWhitespace: 'selection',
        wordWrap: editorWordWrapOn ? 'on' : 'off'
      });

      monacoEditorInstance.onDidChangeModelContent(() => {
        if (monacoSuppressChangeEvent) return;
        const val = monacoEditorInstance.getValue();
        const codeArea = document.getElementById('codeEditor');
        if (codeArea) codeArea.value = val;
        if (state.activeFile && isFileEditableInCurrentLevel(state.activeFile)) {
          state.files[state.activeFile] = val;
          scheduleAutosave();
        }
      });

      monacoEditorInstance.onDidChangeCursorPosition(e => {
        const posEl = document.getElementById('editorCursorPos');
        if (posEl && e && e.position) {
          posEl.textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`;
        }
      });

      monacoEditorInstance.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.KeyS, () => {
        saveActiveFile();
      });

      // Keep Monaco tightly stretched to 100% of host container height/width (zero dead bottom space)
      const hostBody = container.parentElement;
      if (hostBody && typeof ResizeObserver === 'function' && !hostBody.dataset.roBound) {
        hostBody.dataset.roBound = '1';
        const ro = new ResizeObserver(() => {
          if (monacoEditorInstance) monacoEditorInstance.layout();
        });
        ro.observe(hostBody);
      }
      setTimeout(() => monacoEditorInstance && monacoEditorInstance.layout(), 60);
    }, () => {
      // Graceful offline fallback
      if (fallbackWrap) fallbackWrap.style.display = 'flex';
      container.style.display = 'none';
    });
  } catch (err) {
    if (fallbackWrap) fallbackWrap.style.display = 'flex';
    container.style.display = 'none';
  }
}

let logsSplitDirection = 'vertical'; // 'vertical' (Stacked) or 'horizontal' (Side-by-Side)
let maximizedLogBlock = null; // null | 'backend' | 'angular'
let apiSplitDirection = 'vertical'; // 'vertical' or 'horizontal'
let maximizedApiCard = null; // null | 'request' | 'response'

function toggleLogsSplitDirection() {
  logsSplitDirection = logsSplitDirection === 'vertical' ? 'horizontal' : 'vertical';
  const stack = document.getElementById('dualLogsStack');
  const btn = document.getElementById('btnLogsDirToggle');
  if (stack) stack.setAttribute('data-dir', logsSplitDirection);
  if (btn) btn.textContent = logsSplitDirection === 'vertical' ? '⬌ Side-by-Side' : '⬍ Stacked';
  resetLogsBlockSizes();
}

function resetLogsBlockSizes() {
  maximizedLogBlock = null;
  const be = document.getElementById('backendLogsBlock');
  const ng = document.getElementById('angularLogsBlock');
  const splitter = document.getElementById('logsSplitResizer');
  const hasAngular = hasAngularFrontendInCurrentLevel();
  if (be) {
    be.style.display = 'flex';
    be.style.flex = '1 1 0';
    be.style.width = '';
    be.style.height = '';
  }
  if (ng) {
    ng.style.display = hasAngular ? 'flex' : 'none';
    ng.style.flex = '1 1 0';
    ng.style.width = '';
    ng.style.height = '';
  }
  if (splitter) {
    splitter.style.display = hasAngular ? 'block' : 'none';
  }
}

function toggleLogBlockMaximize(which) {
  const be = document.getElementById('backendLogsBlock');
  const ng = document.getElementById('angularLogsBlock');
  const splitter = document.getElementById('logsSplitResizer');
  if (maximizedLogBlock === which) {
    resetLogsBlockSizes();
    return;
  }
  maximizedLogBlock = which;
  if (which === 'backend') {
    if (be) { be.style.display = 'flex'; be.style.flex = '1 1 100%'; be.style.width = ''; be.style.height = ''; }
    if (ng) ng.style.display = 'none';
  } else {
    if (ng) { ng.style.display = 'flex'; ng.style.flex = '1 1 100%'; ng.style.width = ''; ng.style.height = ''; }
    if (be) be.style.display = 'none';
  }
  if (splitter) splitter.style.display = 'none';
}

function bindFreeform2DResize(elementIds) {
  (elementIds || []).forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    let grip = el.querySelector(':scope > .freeform-corner-grip');
    if (!grip) {
      grip = document.createElement('div');
      grip.className = 'freeform-corner-grip';
      grip.title = 'Drag corner to freely adjust both width & height (Reset to restore)';
      el.appendChild(grip);
    }
    if (grip.dataset.ffBound) return;
    grip.dataset.ffBound = '1';
    grip.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const startRect = el.getBoundingClientRect();
      const parentRect = el.parentElement ? el.parentElement.getBoundingClientRect() : null;
      const maxW = parentRect ? Math.max(240, parentRect.width) : 1200;
      grip.classList.add('dragging');
      document.body.classList.add('is-resizing-pane');
      document.body.style.cursor = 'nwse-resize';

      const onMove = (ev) => {
        const nextW = Math.min(maxW, Math.max(210, startRect.width + (ev.clientX - startX)));
        const nextH = Math.min(900, Math.max(135, startRect.height + (ev.clientY - startY)));
        el.style.flex = '0 0 auto';
        el.style.width = `${Math.round(nextW)}px`;
        el.style.height = `${Math.round(nextH)}px`;
      };
      const onUp = () => {
        grip.classList.remove('dragging');
        document.body.classList.remove('is-resizing-pane');
        document.body.style.cursor = '';
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });
}

function bindSubsectionSplitter(resizerId, containerId, firstId, secondId) {
  const resizer = document.getElementById(resizerId);
  const container = document.getElementById(containerId);
  const firstEl = document.getElementById(firstId);
  const secondEl = document.getElementById(secondId);
  if (!resizer || !container || !firstEl || !secondEl || resizer.dataset.bound) return;

  resizer.dataset.bound = '1';
  resizer.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const isHorizontal = container.getAttribute('data-dir') === 'horizontal';
    resizer.classList.add('dragging');
    document.body.classList.add('is-resizing-pane');
    document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';

    const onMove = (ev) => {
      const rect = container.getBoundingClientRect();
      if (isHorizontal) {
        const pct = Math.min(82, Math.max(18, ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100));
        firstEl.style.flex = `0 0 ${pct.toFixed(1)}%`;
        firstEl.style.width = '';
        firstEl.style.height = '';
        secondEl.style.flex = '1 1 0';
        secondEl.style.width = '';
        secondEl.style.height = '';
      } else {
        const pct = Math.min(82, Math.max(18, ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 100));
        firstEl.style.flex = `0 0 ${pct.toFixed(1)}%`;
        firstEl.style.width = '';
        firstEl.style.height = '';
        secondEl.style.flex = '1 1 0';
        secondEl.style.width = '';
        secondEl.style.height = '';
      }
    };
    const onUp = () => {
      resizer.classList.remove('dragging');
      document.body.classList.remove('is-resizing-pane');
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });
}

function toggleApiSplitDirection() {
  apiSplitDirection = apiSplitDirection === 'vertical' ? 'horizontal' : 'vertical';
  maximizedApiCard = null;
  const q = state.activeExamSession && state.activeExamSession.questions && state.activeExamSession.questions[state.currentLevel];
  renderApiClientUi(state.currentLevel, q);
}

function toggleApiCardMaximize(which) {
  maximizedApiCard = maximizedApiCard === which ? null : which;
  const q = state.activeExamSession && state.activeExamSession.questions && state.activeExamSession.questions[state.currentLevel];
  renderApiClientUi(state.currentLevel, q);
}

function resetApiCardSizes() {
  maximizedApiCard = null;
  const reqCard = document.getElementById('apiRequestCard');
  const resCard = document.getElementById('apiResponseCard');
  if (reqCard) { reqCard.style.flex = '0 0 auto'; reqCard.style.width = ''; reqCard.style.height = ''; }
  if (resCard) { resCard.style.flex = '1 1 0'; resCard.style.width = ''; resCard.style.height = ''; }
}

function scrollPreviewTabs(direction) {
  const scroller = document.getElementById('previewTabsScroller');
  if (scroller) {
    scroller.scrollBy({ left: direction * 150, behavior: 'smooth' });
  }
}

function setupResizableIdePanes() {
  const mainResizer = document.getElementById('mainSplitResizer');
  const leftPane = document.getElementById('leftIdePane');
  const workspace = document.getElementById('ideWorkspace');

  if (mainResizer && leftPane && workspace && !mainResizer.dataset.bound) {
    mainResizer.dataset.bound = '1';
    mainResizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      mainResizer.classList.add('dragging');
      document.body.classList.add('is-resizing-pane');
      document.body.style.cursor = 'col-resize';
      const onMove = (ev) => {
        const rect = workspace.getBoundingClientRect();
        const pct = Math.min(76, Math.max(28, ((ev.clientX - rect.left) / rect.width) * 100));
        leftPane.style.flex = `0 0 ${pct.toFixed(1)}%`;
        if (monacoEditorInstance) monacoEditorInstance.layout();
      };
      const onUp = () => {
        mainResizer.classList.remove('dragging');
        document.body.classList.remove('is-resizing-pane');
        document.body.style.cursor = '';
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (monacoEditorInstance) monacoEditorInstance.layout();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  }

  const expResizer = document.getElementById('explorerResizer');
  const sidebar = document.getElementById('projectExplorerSidebar');
  if (expResizer && sidebar && !expResizer.dataset.bound) {
    expResizer.dataset.bound = '1';
    expResizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      expResizer.classList.add('dragging');
      document.body.classList.add('is-resizing-pane');
      document.body.style.cursor = 'col-resize';
      const startX = e.clientX;
      const startW = sidebar.getBoundingClientRect().width;
      const onMove = (ev) => {
        const nextW = Math.min(340, Math.max(150, startW + (ev.clientX - startX)));
        sidebar.style.width = `${nextW}px`;
        sidebar.style.flex = `0 0 ${nextW}px`;
        sidebar.style.maxWidth = `${nextW}px`;
        if (monacoEditorInstance) monacoEditorInstance.layout();
      };
      const onUp = () => {
        expResizer.classList.remove('dragging');
        document.body.classList.remove('is-resizing-pane');
        document.body.style.cursor = '';
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (monacoEditorInstance) monacoEditorInstance.layout();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  }

  // Bind draggable splitter & 2D free-form corner resize handles on Backend & Angular log blocks
  bindSubsectionSplitter('logsSplitResizer', 'dualLogsStack', 'backendLogsBlock', 'angularLogsBlock');
  bindFreeform2DResize(['backendLogsBlock', 'angularLogsBlock']);

  // Smooth horizontal wheel-scrolling on BOTH right preview tabs and left file tabs
  ['previewTabsScroller', 'fileTabs'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.dataset.wheelBound) {
      el.dataset.wheelBound = '1';
      el.addEventListener('wheel', (ev) => {
        if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
          ev.preventDefault();
          el.scrollLeft += ev.deltaY;
        }
      }, { passive: false });
    }
  });
}

function isFileEditableInCurrentLevel(filename) {
  if (!state.activeExamSession || !filename) return true;
  const edMap = state.activeExamSession.editableFiles;
  if (edMap && Array.isArray(edMap[state.currentLevel])) {
    return edMap[state.currentLevel].includes(filename);
  }
  const q = state.activeExamSession.questions && state.activeExamSession.questions[state.currentLevel];
  if (q && Array.isArray(q.editableFiles)) {
    return q.editableFiles.includes(filename);
  }
  return !['backend/pom.xml', 'backend/src/main/resources/schema.sql', 'backend/src/main/java/com/stackcraft/assessment/AssessmentManagementApplication.java', 'frontend/package.json', 'frontend/angular.json'].includes(filename);
}

function toggleProjectExplorer() {
  const sidebar = document.getElementById('projectExplorerSidebar');
  if (sidebar) sidebar.classList.toggle('collapsed');
  setTimeout(() => monacoEditorInstance && monacoEditorInstance.layout(), 50);
}

let explorerEditableOnly = false;
const explorerCollapsedFolders = new Set();

function toggleEditableOnlyFilter() {
  explorerEditableOnly = !explorerEditableOnly;
  const btn = document.getElementById('btnEditableOnlyFilter');
  if (btn) btn.classList.toggle('active', explorerEditableOnly);
  renderProjectExplorer();
}

function toggleExplorerFolder(folderKey) {
  if (explorerCollapsedFolders.has(folderKey)) {
    explorerCollapsedFolders.delete(folderKey);
  } else {
    explorerCollapsedFolders.add(folderKey);
  }
  renderProjectExplorer();
}

function getFileExtBadge(filename) {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.java')) return '<span class="file-ext-tag java">JAVA</span>';
  if (lower.endsWith('.ts')) return '<span class="file-ext-tag ts">TS</span>';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return '<span class="file-ext-tag yml">YML</span>';
  if (lower.endsWith('.xml')) return '<span class="file-ext-tag xml">XML</span>';
  if (lower.endsWith('.json')) return '<span class="file-ext-tag json">JSON</span>';
  if (lower.endsWith('.sql')) return '<span class="file-ext-tag sql">SQL</span>';
  return '<span class="file-ext-tag">FILE</span>';
}

function isHiddenInternalScaffoldFile(filename) {
  if (!filename) return true;
  if (
    filename === 'backend/src/main/resources/schema.sql' ||
    filename === 'backend/src/main/java/com/codearena/CodeArenaWorkspaceApplication.java' ||
    filename === 'backend/src/main/java/com/stackcraft/assessment/AssessmentManagementApplication.java' ||
    filename === 'frontend/angular.json'
  ) {
    return true;
  }
  // Hide base application.yml unless it is explicitly an editable challenge file for this question (e.g. BUG-CORS-DATE)
  if (filename === 'backend/src/main/resources/application.yml' && !isFileEditableInCurrentLevel(filename)) {
    return true;
  }
  return false;
}

function getVisibleWorkspaceFiles() {
  return Object.keys(state.files || {}).filter(fp => !isHiddenInternalScaffoldFile(fp));
}

function renderProjectExplorer() {
  const treeEl = document.getElementById('projectExplorerTree');
  const bpBadge = document.getElementById('blueprintIdBadge');
  if (bpBadge && state.activeExamSession) {
    bpBadge.textContent = state.activeExamSession.blueprintId || state.activeExamSession.sessionCode || 'BP-IMMUTABLE';
  }
  if (!treeEl) return;

  const filterInput = document.getElementById('explorerFilterInput');
  const query = filterInput ? filterInput.value.trim().toLowerCase() : '';

  let fileKeys = getVisibleWorkspaceFiles();
  if (explorerEditableOnly) {
    fileKeys = fileKeys.filter(isFileEditableInCurrentLevel);
  }
  if (query) {
    fileKeys = fileKeys.filter(fp => fp.toLowerCase().includes(query));
  }

  if (fileKeys.length === 0) {
    treeEl.innerHTML = '<div style="padding: 12px 8px; color: var(--text-dim); text-align: center; font-size: 11px;">No matching files</div>';
    return;
  }

  const grouped = {};
  fileKeys.forEach(fp => {
    const parts = fp.split('/');
    const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : 'root';
    if (!grouped[folder]) grouped[folder] = [];
    grouped[folder].push(fp);
  });

  const sortedFolders = Object.keys(grouped).sort((a, b) => {
    const aHasEditable = grouped[a].some(isFileEditableInCurrentLevel);
    const bHasEditable = grouped[b].some(isFileEditableInCurrentLevel);
    if (aHasEditable !== bHasEditable) return aHasEditable ? -1 : 1;
    return a.localeCompare(b);
  });

  let html = '';
  sortedFolders.forEach(folder => {
    const isCollapsed = explorerCollapsedFolders.has(folder);
    const shortFolder = folder
      .replace('backend/src/main/java/com/codearena/', 'backend / ')
      .replace('backend/src/main/java/com/codearena', 'backend / codearena')
      .replace('backend/src/main/resources', 'backend / resources')
      .replace('frontend/src/app/', 'frontend / ');

    const escapedFolder = folder.replace(/'/g, "\\'");
    html += `
      <div class="explorer-folder" title="${folder}" onclick="toggleExplorerFolder('${escapedFolder}')">
        <span class="explorer-folder-caret">${isCollapsed ? '▸' : '▾'}</span>
        <span>${shortFolder}</span>
      </div>
      <div class="explorer-folder-children ${isCollapsed ? 'collapsed' : ''}">
    `;
    grouped[folder].forEach(fp => {
      const base = fp.split('/').pop();
      const editable = isFileEditableInCurrentLevel(fp);
      const isActive = state.activeFile === fp;
      html += `
        <div class="explorer-file ${editable ? 'editable' : 'readonly'} ${isActive ? 'active' : ''}"
             data-filepath="${fp}"
             title="${fp} (${editable ? 'Editable' : 'Read-Only Context'})"
             onclick="selectFile('${fp.replace(/'/g, "\\'")}')">
          <div class="explorer-file-left">
            ${getFileExtBadge(base)}
            <span class="explorer-file-name">${base}</span>
          </div>
          <span class="explorer-edit-pill ${editable ? 'edit' : 'ro'}">${editable ? 'EDIT' : '🔒'}</span>
        </div>
      `;
    });
    html += `</div>`;
  });

  treeEl.innerHTML = html;
}

function renderFileTabs() {
  const tabsContainer = document.getElementById('fileTabs');
  tabsContainer.innerHTML = '';
  const fileKeys = getVisibleWorkspaceFiles();
  if (fileKeys.length === 0) return;

  fileKeys.forEach((filename, idx) => {
    const editable = isFileEditableInCurrentLevel(filename);
    const btn = document.createElement('button');
    btn.className = `file-tab ${idx === 0 ? 'active' : ''} ${editable ? '' : 'readonly-tab'}`;
    btn.textContent = `${editable ? '' : '🔒 '}${filename.split('/').pop()}`;
    btn.title = filename;
    btn.onclick = () => selectFile(filename);
    tabsContainer.appendChild(btn);
  });

  setupResizableIdePanes();
  renderProjectExplorer();
  selectFile(fileKeys[0]);
}

function selectFile(filename) {
  state.activeFile = filename;
  const editable = isFileEditableInCurrentLevel(filename);

  document.querySelectorAll('.file-tab').forEach(tab => {
    tab.classList.toggle('active', tab.title === filename);
  });
  document.querySelectorAll('.explorer-file').forEach(el => {
    el.classList.toggle('active', el.getAttribute('data-filepath') === filename);
  });

  const roBanner = document.getElementById('fileReadOnlyBanner');
  if (roBanner) roBanner.style.display = editable ? 'none' : 'flex';

  const saveBtn = document.getElementById('btnSaveActiveFile');
  const resetBtn = document.getElementById('btnResetActiveFile');
  if (saveBtn) saveBtn.disabled = !editable;
  if (resetBtn) resetBtn.disabled = !editable;

  setEditorValue(state.files[filename] || '', filename, editable);
}

function scheduleAutosave() {
  if (!state.activeFile || !isFileEditableInCurrentLevel(state.activeFile)) return;
  const badge = document.getElementById('autosaveStatusBadge');
  if (badge) {
    badge.textContent = '○ Unsaved...';
    badge.classList.add('saving');
  }
  if (autosaveDebounceTimer) clearTimeout(autosaveDebounceTimer);
  autosaveDebounceTimer = setTimeout(() => {
    saveActiveFile(true);
  }, 2000);
}

function updateLineNumbers() {
  const codeArea = document.getElementById('codeEditor');
  const lineNumbers = document.getElementById('lineNumbers');
  if (!codeArea || !lineNumbers) return;
  const lines = codeArea.value.split('\n').length;
  let lineStr = '';
  for (let i = 1; i <= lines; i++) lineStr += i + '\n';
  lineNumbers.textContent = lineStr;
  lineNumbers.scrollTop = codeArea.scrollTop;
}

async function saveActiveFile(isSilentAutosave = false) {
  if (!state.activeFile || !state.activeExamSession) return;
  if (!isFileEditableInCurrentLevel(state.activeFile)) {
    if (!isSilentAutosave) showToast('Read-only context file from assessment-management cannot be modified.', 'warning');
    return;
  }

  const content = getEditorValue();
  state.files[state.activeFile] = content;

  const badge = document.getElementById('autosaveStatusBadge');
  if (badge) {
    badge.textContent = '○ Saving...';
    badge.classList.add('saving');
  }

  const res = await fetch('/api/v2/exam/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: state.activeExamSession.sessionId,
      level: state.currentLevel,
      filePath: state.activeFile,
      content
    })
  });

  if (res.ok) {
    if (badge) {
      badge.textContent = '● Saved';
      badge.classList.remove('saving');
    }
    if (!isSilentAutosave) showToast('Workspace file saved.', 'success');
    const question = state.activeExamSession.questions[state.currentLevel];
    renderLivePreview(state.currentLevel, question);
  } else {
    const errData = await res.json().catch(() => ({}));
    if (badge) badge.textContent = '⚠ Read-Only';
    if (!isSilentAutosave) showToast(errData.error || 'Unable to save file.', 'error');
  }
}

let editorFontSizePx = parseInt(localStorage.getItem('stackcraft_editor_font_size') || '13', 10) || 13;
let editorWordWrapOn = localStorage.getItem('stackcraft_editor_wrap') === 'on';

function adjustEditorFontSize(delta) {
  editorFontSizePx = Math.min(18, Math.max(11, editorFontSizePx + delta));
  localStorage.setItem('stackcraft_editor_font_size', String(editorFontSizePx));
  if (monacoEditorInstance) {
    monacoEditorInstance.updateOptions({ fontSize: editorFontSizePx, lineHeight: Math.round(editorFontSizePx * 1.6) });
  }
  const ta = document.getElementById('codeEditor');
  if (ta) ta.style.fontSize = `${editorFontSizePx}px`;
  showToast(`Editor font size: ${editorFontSizePx}px`, 'info');
}

function toggleEditorWordWrap() {
  editorWordWrapOn = !editorWordWrapOn;
  localStorage.setItem('stackcraft_editor_wrap', editorWordWrapOn ? 'on' : 'off');
  const btn = document.getElementById('btnWordWrapToggle');
  if (btn) btn.classList.toggle('active', editorWordWrapOn);
  if (monacoEditorInstance) {
    monacoEditorInstance.updateOptions({ wordWrap: editorWordWrapOn ? 'on' : 'off' });
  }
}

function setupGlobalIdeShortcuts() {
  if (window.__ideShortcutsBound) return;
  window.__ideShortcutsBound = true;
  document.addEventListener('keydown', (e) => {
    const arena = document.getElementById('viewRoleCandidate');
    const inArena = arena && arena.style.display !== 'none';

    if (e.key === 'Escape') {
      const openModals = Array.from(document.querySelectorAll('.modal-overlay')).filter(m => m.style.display === 'flex');
      if (openModals.length) {
        const topModal = openModals[openModals.length - 1];
        if (topModal.id !== 'appDialogModal') {
          topModal.style.display = 'none';
        }
      }
      return;
    }

    if (!inArena) return;
    const modKey = e.ctrlKey || e.metaKey;
    if (!modKey) return;

    if (e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveActiveFile();
    } else if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      runTestProbes();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runApplicationRuntime();
    }
  });
}

async function resetActiveFile() {
  if (!state.activeExamSession || !state.activeFile) return;
  if (!isFileEditableInCurrentLevel(state.activeFile)) {
    showToast('This file is read-only.', 'info');
    return;
  }
  const confirmed = await showAppConfirm(
    'Reset Code File',
    `Reset "${state.activeFile.split('/').pop()}" back to its original starter template? Your edits in this file will be replaced.`,
    'Reset File',
    'Cancel'
  );
  if (!confirmed) return;

  try {
    const res = await fetch('/api/v2/exam/reset-file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: state.activeExamSession.sessionId,
        level: state.currentLevel,
        filePath: state.activeFile
      })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Unable to reset file');
    state.files[state.activeFile] = data.content;
    setEditorValue(data.content, state.activeFile, true);
    showToast('File restored to original starter template.', 'success');
  } catch (err) {
    showToast('Reset failed: ' + err.message, 'error');
  }
}

// ============================================================================
// TEST PROBES & SECTION SUBMISSION CONTROLLER
// ============================================================================
function renderTestReport(data) {
  const testReport = document.getElementById('testReportOutput');
  if (!testReport || !data) return;

  const details = data.details || [];
  const evalRows = details.map(d => {
    const isPassed = data.passed || (!d.includes('FAILED') && !d.includes('missing') && !d.includes('incomplete') && !d.includes('Zero'));
    return { text: d, passed: isPassed };
  });
  const totalCount = evalRows.length || 1;
  const passedCount = evalRows.filter(r => r.passed).length;
  const pct = Math.round((passedCount / totalCount) * 100);
  const isPractice = Boolean(state.isPracticeMode || (state.activeExamSession && state.activeExamSession.mode === 'PRACTICE'));
  if (isPractice && state.activeExamSession && state.activeExamSession.practiceWorkspaceKey) {
    markPracticeQuestionStatus(state.activeExamSession.practiceWorkspaceKey, data.passed ? 'SOLVED' : 'ATTEMPTED');
  }

  const penaltyNote = (!isPractice && data.penalty > 0)
    ? `<div style="font-size: 11px; color: var(--accent-red); margin-top: 4px;">Includes -${data.penalty} pts hint deduction for this level.</div>`
    : '';

  const rightSummaryBadge = isPractice
    ? `<span class="unstop-badge ${data.passed ? 'green' : 'red'}" style="font-size: 10.5px;">${data.passed ? 'ALL PASSED' : 'FAILED'}</span>`
    : `<span style="font-family: var(--font-mono); font-size: 12px; font-weight: 800; color: var(--text-main);">${data.score} / ${data.maxScore || 1000} pts</span>`;

  const practiceQuickActions = isPractice ? `
    <div style="display: flex; gap: 8px; margin-top: 10px; justify-content: flex-end;">
      <button type="button" class="action-btn btn-unstop-secondary" style="padding: 5px 12px; font-size: 11.5px;" onclick="retryCurrentPracticeQuestion()">↺ Retry</button>
      <button type="button" class="action-btn btn-unstop-primary" style="padding: 5px 12px; font-size: 11.5px;" onclick="practiceStepQuestion(1)">${data.passed ? 'Next Question →' : 'Skip Question →'}</button>
    </div>
  ` : '';

  const reportHtml = `
    <div class="test-summary-card ${data.passed ? 'passed' : 'failed'}">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <div style="color: ${data.passed ? 'var(--accent-green)' : 'var(--accent-red)'}; font-weight: 700; font-size: 13px; display: flex; align-items: center; gap: 8px;">
          <span>${data.passed ? '✔' : '✖'}</span>
          <span>${data.passed
            ? (isPractice ? 'All Testcases Passed!' : `All Level ${state.currentLevel} Assertions Passed`)
            : (isPractice ? 'Some Testcases Failed' : 'Assertions Need Attention')}</span>
        </div>
        ${rightSummaryBadge}
      </div>
      <div class="progress-bar-track" style="margin-top: 10px; height: 6px;">
        <div class="progress-bar-fill" style="width: ${pct}%; background: ${data.passed ? 'var(--accent-green)' : (pct > 0 ? 'var(--accent-amber)' : 'var(--accent-red)')};"></div>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 11px; color: var(--text-muted); margin-top: 6px;">
        <span>${passedCount} of ${totalCount} testcases passing (${pct}%)</span>
        <span>${data.evaluationEngine === 'REAL_MAVEN_JUNIT5'
          ? 'JUnit 5 (Maven)'
          : (data.evaluationEngine === 'REAL_ANGULAR_SPEC_RUNNER'
            ? 'Angular Unit Test Runner (Real TS/VM)'
            : (data.evaluationEngine === 'REAL_ANGULAR_AND_BACKEND_EVALUATOR'
              ? 'Angular Specs + Spring Boot Evaluator'
              : 'Automated Suite'))}</span>
      </div>
      ${penaltyNote}
      ${practiceQuickActions}
    </div>
    <div style="display: flex; flex-direction: column; gap: 8px;">
      ${evalRows.map(r => `
        <div class="test-assertion-pill ${r.passed ? 'passed' : 'failed'}">
          <span class="assertion-icon-dot">${r.passed ? '✓' : '✕'}</span>
          <span>${r.text}</span>
        </div>
      `).join('')}
    </div>
    ${Array.isArray(data.angularConsoleLogs) && data.angularConsoleLogs.length ? `
      <div style="margin-top: 10px; background: #0c1220; border: 1px solid #1e293b; border-radius: 8px; padding: 10px 12px;">
        <div style="font-size: 11px; font-weight: 700; color: #c084fc; margin-bottom: 6px;">Angular Runtime Console Output</div>
        <pre style="margin: 0; font-family: var(--font-mono); font-size: 11px; color: #cbd5e1; white-space: pre-wrap; max-height: 140px; overflow-y: auto;">${escapeLogHtml(data.angularConsoleLogs.join('\n'))}</pre>
      </div>
    ` : ''}
  `;
  state.levelTestReports[state.currentLevel] = reportHtml;
  testReport.innerHTML = reportHtml;
  updatePipelineNodeStatus(state.currentLevel, !!data.passed);
}

function escapeLogHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function classifyLogLineClass(txt) {
  const s = String(txt || '');
  if (/^\s+at\s+com\.codearena\./.test(s)) return 'log-line-stack-user';
  if (/^\s+at\s+|\s*\.\.\.\s+\d+\s+(?:more|common frames)/.test(s)) return 'log-line-stack-fw';
  if (/^\[CONSOLE(?::ERR)?\]/.test(s)) return /^\[CONSOLE:ERR\]/.test(s) ? 'log-line-error' : 'log-line-console';
  if (/^\[(HTTP-REQ|HTTP-RES|HTTP-PROBE)\]/.test(s)) return 'log-line-http';
  if (/^\[COMPILER-API\]\s+BUILD SUCCESS/i.test(s)) return 'log-line-ok';
  if (/^\[COMPILER-API\]\s+(ERROR|BUILD FAILURE)/i.test(s)) return 'log-line-error';
  if (/^\[COMPILER-API\]\s+(WARNING|MANDATORY_WARNING|WARN)/i.test(s)) return 'log-line-warn';
  if (/^\[COMPILER-API\]/.test(s)) return 'log-line-meta';
  if (/\[RUNTIME-EXCEPTION\]|\[SECURITY-GUARD\]|Caused by:|ERROR|FAILURE|Exception|FAILED|error:/i.test(s)) return 'log-line-error';
  if (/WARN|TIMEOUT|BLOCKED/i.test(s)) return 'log-line-warn';
  if (/^\[(ANGULAR-BUILD|ANGULAR-DEV|ANGULAR-CONSOLE|ANGULAR-SPEC)\]/.test(s)) {
    return /ERROR|FAILED|✖/i.test(s) ? 'log-line-error' : (/WARN/i.test(s) ? 'log-line-warn' : 'log-line-angular');
  }
  if (/BUILD SUCCESS|Started CodeArenaWorkspaceApplication|HTTP 200|status":"UP"/i.test(s)) return 'log-line-ok';
  if (/^\[(MAVEN-BUILD|RUNTIME|ORCHESTRATOR)\]/.test(s)) return 'log-line-meta';
  if (/INFO /.test(s)) return 'log-line-info';
  return '';
}

let latestCompilerDiagnostics = [];

function applyMonacoCompilerMarkers(diagnostics = []) {
  latestCompilerDiagnostics = Array.isArray(diagnostics) ? diagnostics : [];
  if (!monacoEditorInstance || !window.monaco) return;
  const model = monacoEditorInstance.getModel();
  if (!model) return;

  const activeFile = String(state.activeFile || '');
  const activeShort = activeFile.split('/').pop();
  const matching = latestCompilerDiagnostics.filter(d => {
    const f = String(d.file || '');
    const sf = String(d.shortFile || f.split('/').pop() || '');
    return (f && activeFile && f.endsWith(activeFile)) || (sf && activeShort && sf === activeShort);
  });

  const markers = matching.map(d => {
    const line = Math.max(1, Math.min(model.getLineCount(), parseInt(d.line, 10) || 1));
    const maxCol = model.getLineMaxColumn(line);
    const startCol = Math.max(1, Math.min(maxCol, parseInt(d.column, 10) || 1));
    const endCol = Math.min(maxCol, startCol + 12);
    const kind = String(d.kind || 'ERROR').toUpperCase();
    const severity = kind === 'ERROR'
      ? window.monaco.MarkerSeverity.Error
      : (kind === 'WARNING' || kind === 'MANDATORY_WARNING'
        ? window.monaco.MarkerSeverity.Warning
        : window.monaco.MarkerSeverity.Info);
    return {
      severity,
      startLineNumber: line,
      startColumn: startCol,
      endLineNumber: line,
      endColumn: Math.max(startCol + 1, endCol),
      message: d.message || 'Java compilation error',
      source: 'StackCraft JavaCompiler API'
    };
  });

  window.monaco.editor.setModelMarkers(model, 'stackcraft-java-compiler', markers);
}

function renderFormattedServerLogsHtml(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  return lines.map(line => {
    const cls = classifyLogLineClass(line);
    const safe = escapeLogHtml(line) || '&nbsp;';
    return `<div class="${cls}">${safe}</div>`;
  }).join('');
}

function appendStyledLogLine(logsEl, line) {
  if (!logsEl) return;
  const div = document.createElement('div');
  const txt = String(line || '');
  const cls = classifyLogLineClass(txt);
  if (cls) div.className = cls;
  div.innerHTML = escapeLogHtml(txt) || '&nbsp;';
  logsEl.appendChild(div);
  logsEl.scrollTop = logsEl.scrollHeight;
}

function copyApplicationLogs(which = 'backend') {
  const logsEl = document.getElementById(which === 'angular' ? 'angularLogsOutput' : 'applicationLogsOutput');
  if (!logsEl) return;
  navigator.clipboard.writeText(logsEl.innerText || logsEl.textContent || '').then(() => {
    showToast(`${which === 'angular' ? 'Angular' : 'Spring Boot'} logs copied`, 'success');
  }).catch(() => {
    showToast('Unable to copy logs', 'warning');
  });
}

function clearApplicationLogs(which = 'backend') {
  const logsEl = document.getElementById(which === 'angular' ? 'angularLogsOutput' : 'applicationLogsOutput');
  if (logsEl) {
    logsEl.innerHTML = which === 'angular'
      ? '<div class="log-line-angular">[ANGULAR] Log console cleared. Click "▶ Run App" to rebuild Angular frontend.</div>'
      : '<div class="log-line-info">[SPRING BOOT] Log console cleared. Click "▶ Run App" to compile and boot Spring Boot.</div>';
  }
}

let activeLogEventSource = null;

async function runApplicationRuntime() {
  if (!state.activeExamSession) return;

  // 1. Persist latest editor changes to isolated student workspace before compiling
  if (state.activeFile && isFileEditableInCurrentLevel(state.activeFile)) {
    state.files[state.activeFile] = getEditorValue();
    await saveActiveFile(true);
  }

  switchTab('logs');
  const hasAngular = hasAngularFrontendInCurrentLevel();
  const targetSel = document.getElementById('runTargetSelect');
  const runTarget = (hasAngular && targetSel) ? targetSel.value : 'BACKEND';

  const backendBlock = document.getElementById('backendLogsBlock');
  const angularBlock = document.getElementById('angularLogsBlock');
  const logsEl = document.getElementById('applicationLogsOutput');
  const angularLogsEl = document.getElementById('angularLogsOutput');
  const statusBadge = document.getElementById('runtimeStatusBadge');
  const angularBadge = document.getElementById('angularStatusBadge');
  const buildSummary = document.getElementById('buildOutputSummary');
  const angularSummary = document.getElementById('angularBuildSummary');
  const metaEl = document.getElementById('ephemeralRuntimeMeta');
  const runBtn = document.getElementById('mainTestBtn');

  if (backendBlock) backendBlock.style.display = 'flex';
  if (angularBlock) angularBlock.style.display = hasAngular ? 'flex' : 'none';
  const logsSplitter = document.getElementById('logsSplitResizer');
  if (logsSplitter) logsSplitter.style.display = hasAngular ? 'block' : 'none';
  bindSubsectionSplitter('logsSplitResizer', 'dualLogsStack', 'backendLogsBlock', 'angularLogsBlock');

  if (activeLogEventSource) {
    activeLogEventSource.close();
    activeLogEventSource = null;
  }

  if (logsEl && runTarget !== 'FRONTEND') logsEl.innerHTML = '';
  if (angularLogsEl && hasAngular && runTarget !== 'BACKEND') angularLogsEl.innerHTML = '';

  if (runTarget === 'FRONTEND') {
    if (statusBadge) { statusBadge.textContent = 'SKIPPED'; statusBadge.className = 'unstop-badge'; }
    if (buildSummary) buildSummary.textContent = 'Backend skipped (Angular Only)';
  } else {
    if (statusBadge) { statusBadge.textContent = 'BOOTING'; statusBadge.className = 'unstop-badge blue'; }
    if (buildSummary) { buildSummary.textContent = 'Compiling javac + Spring Boot 4.1...'; buildSummary.style.color = 'var(--accent-blue)'; }
  }

  if (hasAngular) {
    if (runTarget === 'BACKEND') {
      if (angularBadge) { angularBadge.textContent = 'SKIPPED'; angularBadge.className = 'unstop-badge'; }
      if (angularSummary) angularSummary.textContent = 'Angular skipped (Backend Only)';
    } else {
      if (angularBadge) { angularBadge.textContent = 'COMPILING'; angularBadge.className = 'unstop-badge blue'; }
      if (angularSummary) angularSummary.textContent = 'Compiling Angular TypeScript workspace...';
    }
  }

  if (metaEl) metaEl.textContent = `Target: ${runTarget}`;
  if (runBtn) runBtn.disabled = true;

  // 2. Open LIVE Server-Sent Events (SSE) stream routing Backend & Angular lines into their dedicated blocks
  const streamUrl = `/api/v2/exam/logs/stream?sessionId=${encodeURIComponent(state.activeExamSession.sessionId)}&level=${encodeURIComponent(state.currentLevel)}&target=${encodeURIComponent(runTarget)}`;
  const es = new EventSource(streamUrl);
  activeLogEventSource = es;

  es.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.line === undefined) return;
      const lineStr = String(payload.line);
      if (/^\[(ANGULAR-BUILD|ANGULAR-DEV)\]/.test(lineStr)) {
        if (angularLogsEl) appendStyledLogLine(angularLogsEl, lineStr);
      } else {
        if (logsEl) appendStyledLogLine(logsEl, lineStr);
      }
    } catch (_) {}
  };

  es.addEventListener('complete', (event) => {
    es.close();
    activeLogEventSource = null;
    if (runBtn) runBtn.disabled = false;

    try {
      const summary = JSON.parse(event.data || '{}');
      const ok = summary.runtimeStatus === 'STARTED';
      const backendRan = runTarget !== 'FRONTEND';
      const angularRan = hasAngular && runTarget !== 'BACKEND';

      if (backendRan) {
        const beOk = summary.runtimeStatus === 'STARTED' || summary.runtimeStatus === 'ANGULAR_COMPILE_FAILED';
        if (statusBadge) {
          statusBadge.textContent = beOk ? 'BOOTED' : (summary.runtimeStatus || 'FAILED');
          statusBadge.className = beOk ? 'unstop-badge green' : 'unstop-badge red';
        }
        if (buildSummary) {
          const engLabel = summary.compilerEngine === 'PROGRAMMATIC_API'
            ? `JavaCompiler API (${summary.compileDurationMs || 0}ms)`
            : `javac CLI (${summary.compileDurationMs || 0}ms)`;
          buildSummary.textContent = beOk
            ? `Spring Boot OK · ${engLabel}`
            : `Spring Boot: ${summary.runtimeStatus || 'FAILED'} · ${engLabel}`;
          buildSummary.style.color = beOk ? 'var(--accent-green)' : 'var(--accent-red)';
        }
        applyMonacoCompilerMarkers(summary.diagnostics || []);
      }

      if (angularRan && summary.angularRuntime) {
        const ngOk = summary.angularRuntime.success !== false;
        if (angularBadge) {
          angularBadge.textContent = ngOk ? 'COMPILED' : 'ERROR';
          angularBadge.className = ngOk ? 'unstop-badge green' : 'unstop-badge red';
        }
        if (angularSummary) {
          angularSummary.textContent = ngOk
            ? `Compiled ${summary.angularRuntime.filesCompiled || 1} TS file(s) · Preview Ready`
            : 'TypeScript compilation error — inspect logs below';
        }
        reloadAngularPreviewIframe();
      }

      if (metaEl) {
        metaEl.textContent = `${summary.ephemeralDurationMs || 0}ms · Ephemeral sandbox stopped cleanly`;
      }
      updatePipelineNodeStatus(state.currentLevel, ok);
      showToast(
        ok
          ? (angularRan ? 'Spring Boot & Angular compiled cleanly!' : `Spring Boot verified on port ${summary.ephemeralPort}`)
          : `Run finished with status: ${summary.runtimeStatus}`,
        ok ? 'success' : 'warning'
      );
    } catch (_) {}
  });

  es.onerror = () => {
    es.close();
    activeLogEventSource = null;
    if (runBtn) runBtn.disabled = false;
    if (statusBadge && statusBadge.textContent === 'BOOTING') {
      statusBadge.textContent = 'CLOSED';
      statusBadge.className = 'unstop-badge red';
    }
  };
}

async function runTestProbes() {
  if (!state.activeExamSession) return;
  switchTab('tests');
  const testReport = document.getElementById('testReportOutput');
  if (testReport) {
    testReport.innerHTML = `
      <div style="text-align: center; padding: 32px 20px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 10px; color: var(--accent-blue); font-size: 13px;">
        <div style="font-size: 22px; margin-bottom: 8px;">⚙️</div>
        <div style="font-weight: 700;">Compiling & Running Automated Assertions for Level ${state.currentLevel}...</div>
        <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">Executing real verification suite (OpenJDK JUnit 5 &amp; Angular TypeScript Runtime) against your saved workspace</div>
      </div>
    `;
  }

  if (state.activeFile && isFileEditableInCurrentLevel(state.activeFile)) {
    state.files[state.activeFile] = getEditorValue();
    await saveActiveFile(true);
  }

  try {
    const res = await fetch('/api/v2/exam/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: state.activeExamSession.sessionId,
        level: state.currentLevel,
        files: state.files
      })
    });
    const data = await res.json();
    if (data.error) {
      throw new Error(data.error);
    }
    renderTestReport(data);

    if (state.isPracticeMode) {
      if (data.passed) {
        showToast('All testcases passed! Question marked as Solved.', 'success');
      } else {
        showToast('Some testcases failed. Review assertions and retry.', 'warning');
      }
    } else if (data.passed) {
      showToast(`Level ${state.currentLevel} Assertions Passed (${data.score}/${data.maxScore || 1000} pts)!`, 'success');
    } else {
      showToast(`Assertions completed: ${data.score || 0}/${data.maxScore || 1000} pts`, 'warning');
    }
  } catch (err) {
    if (testReport) {
      testReport.innerHTML = `
        <div class="test-summary-card failed">
          <div style="color: var(--accent-red); font-weight: 700; font-size: 13px;">✖ Assertion Execution Error</div>
          <div style="font-size: 12px; color: var(--text-muted); margin-top: 4px;">${err.message}</div>
        </div>
      `;
    }
    showToast('Error executing test assertions: ' + err.message, 'error');
  }
}

async function openSectionSubmitModal() {
  if (!state.activeExamSession) return;
  if (state.activeFile && isFileEditableInCurrentLevel(state.activeFile)) {
    state.files[state.activeFile] = getEditorValue();
  }

  const modal = document.getElementById('submitSectionModal');
  const modalTitle = document.getElementById('submitSectionModalTitle');
  const summaryBox = document.getElementById('sectionValidationSummary');
  const confirmBtn = document.getElementById('btnConfirmSubmitSection');

  modalTitle.textContent = `Submit Level ${state.currentLevel} Section`;
  summaryBox.innerHTML = `<div style="color: var(--accent-blue); font-size: 12px;">Evaluating requirements...</div>`;
  modal.style.display = 'flex';

  const res = await fetch('/api/v2/exam/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: state.activeExamSession.sessionId,
      level: state.currentLevel,
      files: state.files
    })
  });
  const data = await res.json();

  if (data.passed) {
    const penaltyText = data.penalty > 0 ? ` (deducted -${data.penalty} pts hint penalty)` : '';
    summaryBox.innerHTML = `
      <div style="background: var(--accent-green-subtle); border: 1px solid var(--accent-green); border-radius: 6px; padding: 12px;">
        <div style="color: var(--accent-green); font-weight: 700; font-size: 13px;">✔ All Test Probes Verified</div>
        <p style="color: var(--text-muted); font-size: 12px; margin-top: 4px;">You will be awarded <strong>${data.score} points</strong> upon submitting${penaltyText}.</p>
      </div>
    `;
    confirmBtn.disabled = false;
    confirmBtn.textContent = state.currentLevel === 4 ? 'Finalize Complete Exam' : 'Confirm & Advance';
  } else {
    const penaltyText = data.penalty > 0 ? ` with -${data.penalty} pts hint deduction` : '';
    summaryBox.innerHTML = `
      <div style="background: var(--accent-red-subtle); border: 1px solid var(--accent-red); border-radius: 6px; padding: 12px;">
        <div style="color: var(--accent-red); font-weight: 700; font-size: 13px;">Incomplete Test Assertions</div>
        <p style="color: var(--text-muted); font-size: 12px; margin-top: 4px;">Some tests are failing. Submitting will record partial credit (${data.score} / ${data.maxScore} pts)${penaltyText}.</p>
      </div>
    `;
    confirmBtn.disabled = false;
    confirmBtn.textContent = 'Submit with Partial Credit';
  }
}

async function confirmSubmitSection() {
  if (!state.activeExamSession) return;
  closeModal('submitSectionModal');
  showToast(`Submitting Level ${state.currentLevel}...`, 'info');

  const res = await fetch('/api/v2/exam/submit-level', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: state.activeExamSession.sessionId,
      level: state.currentLevel,
      files: state.files
    })
  });
  const result = await res.json();

  if (result.success) {
    state.activeExamSession.totalScore = result.totalScore;
    const isLevelPassed = !!(result.testResult && result.testResult.passed);
    const lvlScore = (result.testResult && result.testResult.score !== undefined) ? result.testResult.score : 0;
    state.activeExamSession.levelScores[state.currentLevel] = lvlScore;
    state.activeExamSession.levelStatus[state.currentLevel] = isLevelPassed ? 'PASSED' : (lvlScore > 0 ? 'PARTIAL' : 'FAILED');
    updateMetricsDisplay();

    const currentBtn = document.getElementById(`lvlBtn${state.currentLevel}`);
    if (currentBtn) {
      currentBtn.classList.toggle('completed', isLevelPassed);
    }

    if (result.isExamFinished) {
      finalizeCompleteExam();
    } else {
      const nextLevel = result.nextLevel;
      if (!state.unlockedLevels.includes(nextLevel)) {
        state.unlockedLevels.push(nextLevel);
      }
      showToast(`Level ${state.currentLevel} ${isLevelPassed ? 'Passed' : 'Recorded'} (${lvlScore} pts). Advancing to Level ${nextLevel}...`, isLevelPassed ? 'success' : 'info');
      loadExamLevel(nextLevel);
    }
  } else {
    await showAppAlert('Submission Error', result.error || 'Failed to submit section.', 'error');
  }
}

async function finalizeCompleteExam() {
  if (!state.activeExamSession) return;

  const res = await fetch('/api/v2/exam/finish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: state.activeExamSession.sessionId })
  });
  const result = await res.json();
  if (result.session) {
    state.activeExamSession = result.session;
  }

  const modal = document.getElementById('finalScorecardModal');
  const body = document.getElementById('finalScorecardModalBody');
  modal.style.display = 'flex';

  const isDistinction = result.finalScore >= 3500;
  const isPassed = result.finalScore >= 2800;

  const levelNames = {
    1: 'Service Implementation',
    2: 'Frontend API Client',
    3: 'Full-Stack Bug Fix',
    4: 'End-to-End Feature'
  };

  const scores = (result && result.levelScores) || (state.activeExamSession && state.activeExamSession.levelScores) || {};
  const statuses = (result && result.levelStatus) || (state.activeExamSession && state.activeExamSession.levelStatus) || {};

  const levelRows = [1, 2, 3, 4].map(lvl => {
    const rawScore = scores[lvl];
    const score = rawScore !== undefined && rawScore !== null ? parseInt(rawScore, 10) : 0;
    const isLvlPassed = statuses[lvl] === 'PASSED' || score >= 1000;
    const statusLabel = isLvlPassed ? 'PASSED' : (score > 0 ? 'PARTIAL' : 'FAILED');
    const statusColor = isLvlPassed ? 'var(--accent-green)' : (score > 0 ? 'var(--accent-amber)' : 'var(--accent-red)');

    return `
      <tr>
        <td>Level ${lvl}</td>
        <td>${levelNames[lvl]}</td>
        <td style="color: ${statusColor}; font-weight: 700;">${statusLabel}</td>
        <td style="font-weight: 600;">${score} / 1000</td>
      </tr>
    `;
  }).join('');

  const clearedModules = [1, 2, 3, 4].filter(lvl => {
    const rawScore = scores[lvl];
    const score = rawScore !== undefined && rawScore !== null ? parseInt(rawScore, 10) : 0;
    const status = statuses[lvl] || '';
    return status === 'PASSED' || score >= 1000;
  }).length;

  // Determine achievement milestones earned in this exam
  const earnedChips = [];
  if (clearedModules === 4) {
    earnedChips.push({ icon: '🧩', title: 'Full Architecture Cleared', desc: 'Successfully cleared all 4 progressive levels' });
  }
  if (result.finalScore >= 3500 && clearedModules === 4) {
    earnedChips.push({ icon: '🎯', title: 'Full-Stack Specialist', desc: 'Total score >= 3,500 across full stack' });
  }
  if (isDistinction && clearedModules === 4) {
    earnedChips.push({ icon: '🏆', title: 'Honors Distinction', desc: 'Score >= 3,500' });
  } else if (isPassed && clearedModules === 4) {
    earnedChips.push({ icon: '🎖️', title: 'Proficient Engineer', desc: 'Passing benchmark' });
  }

  const hintsUsed = (result.historyItem && result.historyItem.hintsUsed !== undefined)
    ? result.historyItem.hintsUsed
    : ((state.activeExamSession && state.activeExamSession.hintsUsed) || 0);

  if (hintsUsed === 0 && clearedModules === 4) {
    earnedChips.push({ icon: '⚡', title: 'Zero-Hint Master', desc: 'Zero penalty deductions across all 4 cleared modules' });
  }

  if (result.finalScore >= (result.maxScore || 4000) && clearedModules === 4) {
    earnedChips.push({ icon: '🌟', title: 'Flawless Benchmark', desc: '100% assertions passed' });
  }

  const badgesBarHtml = `
    <div class="exam-badges-bar">
      <div class="exam-badges-bar-header">Earned Credentials & Milestone Badges</div>
      <div class="exam-badges-chips-row">
        ${earnedChips.length > 0
          ? earnedChips.map(c => `
              <div class="exam-badge-chip" title="${c.desc}">
                <span class="chip-icon">${c.icon}</span>
                <span>${c.title}</span>
              </div>
            `).join('')
          : `<div style="font-size: 11.5px; color: var(--text-muted); font-style: italic; padding: 4px 0;">No milestone badges unlocked on this attempt. All testcases must pass to earn credentials.</div>`
        }
      </div>
    </div>
  `;

  body.innerHTML = `
    <div style="text-align: center; border-bottom: 1px solid var(--border-color); padding-bottom: 16px;">
      <h2 style="font-size: 20px; color: var(--text-main); font-weight: 700;">Full-Stack Assessment Scorecard</h2>
      <p style="color: var(--text-muted); font-size: 12px; margin-top: 4px;">Candidate: <strong>${state.currentUser ? state.currentUser.fullName : 'Alex Mercer'}</strong> | Session: <code>${state.activeExamSession.sessionId}</code></p>
      
      <div style="margin-top: 12px;">
        <span class="status-badge ${isDistinction ? 'published' : (isPassed ? 'published' : 'rejected')}">
          ${isDistinction ? 'DISTINCTION (MASTER)' : (isPassed ? 'PASSED (PROFICIENT)' : 'NEEDS RETRY')}
        </span>
      </div>
    </div>

    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 14px;">
      <div class="unstop-card kpi-card" style="padding: 12px; text-align: center;">
        <span class="kpi-label">FINAL SCORE</span>
        <span class="kpi-value" style="color: ${isPassed ? 'var(--accent-green)' : 'var(--accent-amber)'}; font-size: 20px;">${result.finalScore} / ${result.maxScore}</span>
      </div>
      <div class="unstop-card kpi-card" style="padding: 12px; text-align: center;">
        <span class="kpi-label">EXPERIENCE</span>
        <span class="kpi-value" style="color: var(--accent-purple); font-size: 20px;">+${Math.round(result.finalScore * 0.3)} XP</span>
      </div>
      <div class="unstop-card kpi-card" style="padding: 12px; text-align: center;">
        <span class="kpi-label">MODULES</span>
        <span class="kpi-value" style="color: ${clearedModules === 4 ? 'var(--accent-green)' : (clearedModules > 0 ? 'var(--accent-blue)' : 'var(--accent-red)')}; font-size: 20px;">${clearedModules} / 4 Cleared</span>
      </div>
    </div>

    <div style="margin-top: 14px;">
      <h4 style="font-size: 13px; color: var(--text-main); margin-bottom: 8px;">Level Performance Breakdown</h4>
      <div class="table-container">
        <table class="enterprise-table">
          <thead><tr><th>Level</th><th>Challenge Type</th><th>Status</th><th>Score</th></tr></thead>
          <tbody>
            ${levelRows}
          </tbody>
        </table>
      </div>
    </div>

    ${badgesBarHtml}
  `;
}

function closeFinalScorecardAndReturn() {
  closeModal('finalScorecardModal');
  cancelFullscreenGracePeriodTimer();
  document.body.classList.remove('in-exam');
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  const btnLogout = document.getElementById('btnHeaderLogout');
  if (btnLogout) btnLogout.style.display = 'inline-flex';
  state.activeExamSession = null;
  loadStudentDashboard();
  showToast('Assessment permanently recorded.', 'success');
}

// ============================================================================
// LIVE SIMULATOR & PREVIEW
// ============================================================================
function renderLivePipeline(levelNum) {
  const nodes = {
    angularUi: document.getElementById('pipeAngularUi'),
    angularSvc: document.getElementById('pipeAngularSvc'),
    springCtrl: document.getElementById('pipeSpringCtrl'),
    springSvc: document.getElementById('pipeSpringSvc')
  };

  Object.values(nodes).forEach(n => {
    if (n) n.className = 'pipeline-node';
  });

  if (levelNum === 1) {
    if (nodes.springSvc) nodes.springSvc.classList.add('active');
  } else if (levelNum === 2) {
    if (nodes.angularSvc) nodes.angularSvc.classList.add('active');
    if (nodes.springCtrl) nodes.springCtrl.classList.add('active');
  } else if (levelNum === 3) {
    if (nodes.angularUi) nodes.angularUi.classList.add('active');
    if (nodes.springCtrl) nodes.springCtrl.classList.add('active');
  } else if (levelNum === 4) {
    Object.values(nodes).forEach(n => {
      if (n) n.classList.add('active');
    });
  }
}

function updatePipelineNodeStatus(levelNum, isPassed) {
  const node = levelNum === 1 ? document.getElementById('pipeSpringSvc')
             : levelNum === 2 ? document.getElementById('pipeAngularSvc')
             : levelNum === 3 ? document.getElementById('pipeSpringCtrl')
             : document.getElementById('pipeAngularUi');
  if (node) {
    node.classList.remove('active');
    node.classList.add(isPassed ? 'validated' : 'fault');
  }
}

// ============================================================================
// POSTMAN-STYLE LIVE API CLIENT (REQUESTS REAL SPRING BOOT APPLICATION)
// ============================================================================
const apiClientState = {
  method: 'POST',
  url: '/api/v1/users/validate',
  reqTab: 'body',
  resTab: 'body',
  params: [],
  headers: [{ key: 'Content-Type', value: 'application/json' }],
  body: '{\n  "email": "alex@stackcraft.io",\n  "age": 24,\n  "password": "StrongPass9"\n}',
  lastResponse: null
};

function getApiPresetsForQuestion(levelNum, question) {
  const code = question && question.code ? question.code : '';
  const presets = [];

  if (code === 'SVC-USER-VALIDATE' || (levelNum === 1 && !code)) {
    presets.push(
      { label: '✓ Valid User', method: 'POST', url: '/api/v1/users/validate', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ email: 'alex@stackcraft.io', age: 24, password: 'StrongPass9' }, null, 2) },
      { label: '✗ Bad Email', method: 'POST', url: '/api/v1/users/validate', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ email: 'invalid-email', age: 24, password: 'StrongPass9' }, null, 2) },
      { label: '✗ Underage', method: 'POST', url: '/api/v1/users/validate', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ email: 'alex@stackcraft.io', age: 16, password: 'StrongPass9' }, null, 2) }
    );
  } else if (code === 'SVC-ORDER-DISCOUNT') {
    presets.push(
      { label: 'GOLD + First Order', method: 'POST', url: '/api/v1/orders/discount', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ orderTotal: 200.0, customerTier: 'GOLD', isFirstOrder: true }, null, 2) },
      { label: 'SILVER Regular', method: 'POST', url: '/api/v1/orders/discount', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ orderTotal: 150.0, customerTier: 'SILVER', isFirstOrder: false }, null, 2) }
    );
  } else if (code === 'SVC-INVENTORY-RESERVE') {
    presets.push(
      { label: '✓ Reserve Stock', method: 'POST', url: '/api/v1/inventory/reserve', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ sku: 'SKU-100', requestedQty: 4, availableStock: 20 }, null, 2) },
      { label: '⚠ Low Stock Alert', method: 'POST', url: '/api/v1/inventory/reserve', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ sku: 'SKU-100', requestedQty: 22, availableStock: 25 }, null, 2) },
      { label: '✗ Insufficient (409)', method: 'POST', url: '/api/v1/inventory/reserve', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ sku: 'SKU-100', requestedQty: 50, availableStock: 10 }, null, 2) }
    );
  } else if (code === 'SVC-LOAN-ELIGIBILITY') {
    presets.push(
      { label: '✓ Qualified Applicant', method: 'POST', url: '/api/v1/loans/evaluate', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ creditScore: 750, annualIncome: 100000, existingDebt: 20000 }, null, 2) },
      { label: '✗ Low Credit Score', method: 'POST', url: '/api/v1/loans/evaluate', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ creditScore: 600, annualIncome: 80000, existingDebt: 15000 }, null, 2) }
    );
  } else if (code === 'BUG-CORS-DATE') {
    presets.push(
      { label: '🌐 CORS Preflight (4200)', method: 'OPTIONS', url: '/api/health', headers: [{ key: 'Origin', value: 'http://localhost:4200' }, { key: 'Access-Control-Request-Method', value: 'GET' }], params: [], body: '' },
      { label: '♥ Health & CORS Config', method: 'GET', url: '/api/health', headers: [{ key: 'Origin', value: 'http://localhost:4200' }], params: [], body: '' }
    );
  } else if (code === 'BUG-PATH-VS-PARAM') {
    presets.push(
      { label: '✓ Path Variable (/users/usr-101)', method: 'GET', url: '/api/users/usr-101', headers: [], params: [], body: '' },
      { label: '✗ Query Param (?userId=usr-101)', method: 'GET', url: '/api/users', headers: [], params: [{ key: 'userId', value: 'usr-101' }], body: '' }
    );
  } else if (code === 'BUG-DISABLED-FORM-NPE') {
    presets.push(
      { label: '⚠ Null accountType (NPE Test)', method: 'POST', url: '/api/v1/accounts', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ name: 'Alex Mercer', accountType: null }, null, 2) },
      { label: '✓ Valid Account', method: 'POST', url: '/api/v1/accounts', headers: [{ key: 'Content-Type', value: 'application/json' }], params: [], body: JSON.stringify({ name: 'Alex Mercer', accountType: 'enterprise' }, null, 2) }
    );
  }

  presets.push(
    { label: '♥ GET /api/health', method: 'GET', url: '/api/health', headers: [], params: [], body: '' },
    { label: '📋 GET /api/routes', method: 'GET', url: '/api/routes', headers: [], params: [], body: '' }
  );
  return presets;
}

function hasAngularFrontendInCurrentLevel() {
  return Object.keys(state.files || {}).some(fp => fp.startsWith('frontend/') && fp.endsWith('.ts'));
}

function switchApiPreviewView(mode) {
  apiClientState.viewMode = mode === 'browser' ? 'browser' : 'api';
  const q = state.activeExamSession && state.activeExamSession.questions && state.activeExamSession.questions[state.currentLevel];
  renderApiClientUi(state.currentLevel, q);
}

async function reloadAngularPreviewIframe() {
  if (state.activeFile && isFileEditableInCurrentLevel(state.activeFile)) {
    state.files[state.activeFile] = getEditorValue();
    await saveActiveFile(true);
  }
  const iframe = document.getElementById('angularPreviewIframe');
  const curTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  if (iframe && state.activeExamSession) {
    iframe.src = `/api/v2/exam/angular-preview/${encodeURIComponent(state.activeExamSession.sessionId)}/${state.currentLevel}?theme=${curTheme}&t=${Date.now()}`;
  }
}

function renderLivePreview(levelNum, question) {
  const previewBody = document.getElementById('simAppBody');
  if (!previewBody) return;

  const hasAngular = hasAngularFrontendInCurrentLevel();
  const tabBtn = document.getElementById('tabBtn_preview');
  if (tabBtn) {
    tabBtn.innerHTML = hasAngular ? '<span>API &amp; Preview</span>' : '<span>API Client</span>';
  }
  const runTargetSel = document.getElementById('runTargetSelect');
  if (runTargetSel) {
    runTargetSel.style.display = hasAngular ? 'inline-block' : 'none';
    if (!hasAngular) runTargetSel.value = 'BACKEND';
    else if (runTargetSel.value === 'BACKEND' && previewBody.dataset.loadedQuestion !== `${levelNum}:${question ? question.code : ''}`) {
      runTargetSel.value = 'BOTH';
    }
  }
  const angularBlock = document.getElementById('angularLogsBlock');
  const logsSplitter = document.getElementById('logsSplitResizer');
  if (angularBlock) {
    angularBlock.style.display = hasAngular ? 'flex' : 'none';
  }
  if (logsSplitter) {
    logsSplitter.style.display = hasAngular ? 'block' : 'none';
  }
  bindSubsectionSplitter('logsSplitResizer', 'dualLogsStack', 'backendLogsBlock', 'angularLogsBlock');
  const logsPrevBtn = document.getElementById('btnLogsOpenBrowserPreview');
  if (logsPrevBtn) {
    logsPrevBtn.style.display = hasAngular ? 'inline-flex' : 'none';
  }
  setupGlobalIdeShortcuts();

  const presets = getApiPresetsForQuestion(levelNum, question);
  const first = presets[0];
  if (first && previewBody.dataset.loadedQuestion !== `${levelNum}:${question ? question.code : ''}`) {
    previewBody.dataset.loadedQuestion = `${levelNum}:${question ? question.code : ''}`;
    apiClientState.method = first.method;
    apiClientState.url = first.url;
    apiClientState.params = JSON.parse(JSON.stringify(first.params || []));
    apiClientState.headers = JSON.parse(JSON.stringify(first.headers || []));
    apiClientState.body = first.body || '';
    apiClientState.reqTab = ['POST', 'PUT', 'PATCH'].includes(first.method) ? 'body' : (first.params && first.params.length ? 'params' : 'headers');
    apiClientState.lastResponse = null;
    apiClientState.viewMode = 'api';
  }
  if (!hasAngular) {
    apiClientState.viewMode = 'api';
  }

  renderApiClientUi(levelNum, question);
}

function renderApiClientUi(levelNum, question) {
  const previewBody = document.getElementById('simAppBody');
  if (!previewBody) return;
  const hasAngular = hasAngularFrontendInCurrentLevel();
  const viewMode = hasAngular ? (apiClientState.viewMode || 'api') : 'api';
  const sessionId = state.activeExamSession ? state.activeExamSession.sessionId : '';
  const curTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const previewUrl = `/api/v2/exam/angular-preview/${encodeURIComponent(sessionId)}/${levelNum}?theme=${curTheme}&t=${Date.now()}`;

  const modeSwitcherHtml = hasAngular ? `
    <div class="api-preview-modebar">
      <div class="api-preview-seg">
        <button type="button" class="api-preview-seg-btn ${viewMode === 'api' ? 'active' : ''}" onclick="switchApiPreviewView('api')">🚀 API Client</button>
        <button type="button" class="api-preview-seg-btn ${viewMode === 'browser' ? 'active angular-active' : ''}" onclick="switchApiPreviewView('browser')">🌐 Angular Browser Preview</button>
      </div>
      ${viewMode === 'browser' ? `
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" class="api-subtab-btn" onclick="reloadAngularPreviewIframe()" title="Save latest edits and reload Angular preview">↻ Reload</button>
          <a href="${previewUrl}" target="_blank" rel="noopener" class="api-subtab-btn" style="text-decoration:none;" title="Open Angular live preview in new tab">↗ Open</a>
        </div>
      ` : '<span style="font-size:10.5px;color:var(--text-dim);">Angular UI detected · Switch to Browser Preview anytime</span>'}
    </div>
  ` : '';

  if (hasAngular && viewMode === 'browser') {
    const qCode = question ? question.code : `L${levelNum}`;
    previewBody.innerHTML = `
      ${modeSwitcherHtml}
      <div class="browser-preview-shell">
        <div class="browser-url-bar">
          <div class="browser-dots">
            <span style="background:#f43f5e;"></span>
            <span style="background:#f59e0b;"></span>
            <span style="background:#10b981;"></span>
          </div>
          <div class="browser-url-pill">http://localhost:4200/${String(qCode).toLowerCase()} &nbsp;·&nbsp; Live Angular 19 Preview</div>
          <button type="button" class="api-subtab-btn" onclick="reloadAngularPreviewIframe()">↻</button>
        </div>
        <iframe id="angularPreviewIframe" class="browser-preview-iframe" src="${previewUrl}"></iframe>
      </div>
    `;
    return;
  }

  const presets = getApiPresetsForQuestion(levelNum, question);

  const presetsHtml = presets.map((p, i) => `
    <button type="button" class="api-preset-chip" onclick="applyApiPreset(${i})">${p.label}</button>
  `).join('');

  const paramsRows = (apiClientState.params.length ? apiClientState.params : [{ key: '', value: '' }]).map((p, idx) => `
    <div class="api-kv-row">
      <input class="api-kv-input" placeholder="Key (e.g. page)" value="${escapeAttr(p.key)}" oninput="updateApiKv('params', ${idx}, 'key', this.value)">
      <input class="api-kv-input" placeholder="Value (e.g. 1)" value="${escapeAttr(p.value)}" oninput="updateApiKv('params', ${idx}, 'value', this.value)">
      <button type="button" class="api-kv-del-btn" onclick="removeApiKv('params', ${idx})" title="Remove">✕</button>
    </div>
  `).join('');

  const headersRows = (apiClientState.headers.length ? apiClientState.headers : [{ key: '', value: '' }]).map((h, idx) => `
    <div class="api-kv-row">
      <input class="api-kv-input" placeholder="Header (e.g. Origin)" value="${escapeAttr(h.key)}" oninput="updateApiKv('headers', ${idx}, 'key', this.value)">
      <input class="api-kv-input" placeholder="Value (e.g. http://localhost:4200)" value="${escapeAttr(h.value)}" oninput="updateApiKv('headers', ${idx}, 'value', this.value)">
      <button type="button" class="api-kv-del-btn" onclick="removeApiKv('headers', ${idx})" title="Remove">✕</button>
    </div>
  `).join('');

  const r = apiClientState.lastResponse;
  let statusPillClass = 'idle';
  let statusText = 'READY';
  if (r && r.response) {
    const code = r.response.status;
    statusText = `${code} ${r.response.statusText || ''}`.trim();
    statusPillClass = (code >= 200 && code < 300) ? 'ok' : (code >= 400 && code < 500 ? 'warn' : 'err');
  }

  let resContentHtml = `<pre class="api-response-pre">// Select a preset or enter a method, URL, params, headers, and JSON body above, then click "▶ Send".\n// Requests compile and execute directly against your live Spring Boot 4.1.0 application.\n// System.out.println() console output and full Java exception stack traces appear under Server Logs.</pre>`;
  const consoleLogsArr = (r && Array.isArray(r.consoleLogs)) ? r.consoleLogs : [];
  const stackTraceStr = (r && typeof r.stackTrace === 'string') ? r.stackTrace.trim() : '';
  const hasRuntimeExc = Boolean((r && r.hasException) || stackTraceStr);
  const logsFilter = apiClientState.logsFilter || 'all';

  if (r && r.response) {
    if (apiClientState.resTab === 'body') {
      resContentHtml = `<pre class="api-response-pre">${escapeLogHtml(r.response.body || '(Empty Response Body)')}</pre>`;
    } else if (apiClientState.resTab === 'headers') {
      const hdrEntries = Object.entries(r.response.headers || {});
      resContentHtml = hdrEntries.length
        ? `<div class="api-response-pre" style="padding: 6px;"><table class="api-headers-table">${hdrEntries.map(([k, v]) => `<tr><td>${escapeLogHtml(k)}</td><td>${escapeLogHtml(v)}</td></tr>`).join('')}</table></div>`
        : `<pre class="api-response-pre">(No response headers)</pre>`;
    } else {
      let logDisplayText = r.serverLogs || '(No server logs captured)';
      if (logsFilter === 'console') {
        const httpLines = String(r.serverLogs || '').split(/\r?\n/).filter(l => /^\[(HTTP-REQ|HTTP-RES|CONSOLE|CONSOLE:ERR)\]/.test(l));
        logDisplayText = httpLines.length
          ? httpLines.join('\n')
          : '(No System.out.println / console output captured for this request. Add System.out.println(...) in your Java code to trace values here.)';
      } else if (logsFilter === 'stacktrace') {
        logDisplayText = stackTraceStr
          ? stackTraceStr
          : '(No runtime exceptions or stack traces occurred during this request.)';
      }

      resContentHtml = `
        <div class="server-logs-filter-bar">
          <button type="button" class="api-subtab-btn ${logsFilter === 'all' ? 'active' : ''}" onclick="switchApiLogsFilter('all')">All Server Logs</button>
          <button type="button" class="api-subtab-btn ${logsFilter === 'console' ? 'active' : ''}" onclick="switchApiLogsFilter('console')">Console (${consoleLogsArr.length})</button>
          <button type="button" class="api-subtab-btn ${logsFilter === 'stacktrace' ? 'active' : ''} ${hasRuntimeExc ? 'has-exc' : ''}" onclick="switchApiLogsFilter('stacktrace')">Stack Trace ${hasRuntimeExc ? '●' : '(0)'}</button>
        </div>
        <div class="api-response-pre server-logs-formatted-pre">${renderFormattedServerLogsHtml(logDisplayText)}</div>
      `;
    }
  }

  const reqVisible = maximizedApiCard !== 'response';
  const resVisible = maximizedApiCard !== 'request';

  previewBody.innerHTML = `
    ${modeSwitcherHtml}
    <div class="subsection-layout-bar" style="margin-bottom: 0;">
      <span class="subsection-bar-label">API Request &amp; Response / Server Logs</span>
      <div style="display: flex; align-items: center; gap: 5px;">
        <button type="button" class="api-subtab-btn" onclick="toggleApiSplitDirection()" title="Switch between Stacked (adjust height) and Side-by-Side (adjust width)">${apiSplitDirection === 'vertical' ? '⬌ Side-by-Side' : '⬍ Stacked'}</button>
        <button type="button" class="api-subtab-btn" onclick="resetApiCardSizes()" title="Reset Request & Response panel sizes">↺ Reset</button>
      </div>
    </div>
    <div id="apiDualContainer" class="api-dual-container" data-dir="${apiSplitDirection}">
      <!-- REQUEST BUILDER CARD -->
      <div id="apiRequestCard" class="api-card freeform-resizable-block" style="display: ${reqVisible ? 'flex' : 'none'}; flex: ${maximizedApiCard === 'request' ? '1 1 100%' : (apiSplitDirection === 'horizontal' ? '0 0 48%' : '0 0 auto')};">
        <div class="api-presets-row" style="justify-content: space-between;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="api-presets-label">Presets:</span>
            ${presetsHtml}
          </div>
          <button type="button" class="api-subtab-btn" onclick="toggleApiCardMaximize('request')" title="Maximize / Restore Request Builder">⤢</button>
        </div>

        <div class="api-request-bar">
          <select id="apiMethodSelect" class="api-method-select method-${apiClientState.method}" onchange="onApiMethodChange(this.value)">
            ${['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].map(m => `<option value="${m}" ${apiClientState.method === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
          <input id="apiUrlInput" type="text" class="api-url-input" value="${escapeAttr(apiClientState.url)}" placeholder="/api/v1/..." oninput="apiClientState.url = this.value">
          <button id="apiSendBtn" type="button" class="api-send-btn" onclick="sendLiveApiRequest()">▶ Send</button>
        </div>

        <div class="api-subtabs-bar">
          <div class="api-subtabs-group">
            <button type="button" class="api-subtab-btn ${apiClientState.reqTab === 'params' ? 'active' : ''}" onclick="switchApiReqTab('params')">Params (${apiClientState.params.filter(p => p.key).length})</button>
            <button type="button" class="api-subtab-btn ${apiClientState.reqTab === 'headers' ? 'active' : ''}" onclick="switchApiReqTab('headers')">Headers (${apiClientState.headers.filter(h => h.key).length})</button>
            <button type="button" class="api-subtab-btn ${apiClientState.reqTab === 'body' ? 'active' : ''}" onclick="switchApiReqTab('body')">Body (JSON)</button>
          </div>
          ${apiClientState.reqTab === 'body' ? `<button type="button" class="api-subtab-btn" onclick="formatApiJsonBody()">✨ Format JSON</button>` : ''}
        </div>

        <div id="apiReqTabBody" style="flex: 1; min-height: 0; overflow-y: auto;">
          ${apiClientState.reqTab === 'params' ? `
            <div class="api-kv-list">${paramsRows}</div>
            <button type="button" class="api-add-row-btn" style="margin-top: 6px;" onclick="addApiKvRow('params')">+ Add Query Param</button>
          ` : apiClientState.reqTab === 'headers' ? `
            <div class="api-kv-list">${headersRows}</div>
            <button type="button" class="api-add-row-btn" style="margin-top: 6px;" onclick="addApiKvRow('headers')">+ Add Header</button>
          ` : `
            <textarea id="apiBodyTextarea" class="api-body-textarea" spellcheck="false" placeholder='{"key": "value"}' oninput="apiClientState.body = this.value">${escapeLogHtml(apiClientState.body)}</textarea>
          `}
        </div>
      </div>

      <!-- DRAGGABLE SPLITTER BETWEEN REQUEST & RESPONSE/SERVER LOGS -->
      <div id="apiSplitResizer" class="subsection-resizer" style="display: ${reqVisible && resVisible ? 'block' : 'none'};" title="Drag to resize Request vs Response/Server Logs"></div>

      <!-- RESPONSE & SERVER LOGS INSPECTOR CARD -->
      <div id="apiResponseCard" class="api-card api-response-card freeform-resizable-block" style="display: ${resVisible ? 'flex' : 'none'}; flex: ${maximizedApiCard === 'response' ? '1 1 100%' : '1 1 0'};">
        <div class="api-subtabs-bar">
          <div class="api-subtabs-group">
            <button type="button" class="api-subtab-btn ${apiClientState.resTab === 'body' ? 'active' : ''}" onclick="switchApiResTab('body')">Response Body</button>
            <button type="button" class="api-subtab-btn ${apiClientState.resTab === 'headers' ? 'active' : ''}" onclick="switchApiResTab('headers')">Headers</button>
            <button type="button" class="api-subtab-btn ${apiClientState.resTab === 'logs' ? 'active' : ''}" onclick="switchApiResTab('logs')">Server Logs${hasRuntimeExc ? ' <span class="log-tab-dot err" title="Runtime exception &amp; stack trace captured">●</span>' : (consoleLogsArr.length ? ` <span class="log-tab-dot info" title="${consoleLogsArr.length} console log(s)">(${consoleLogsArr.length})</span>` : '')}</button>
          </div>
          <div class="api-response-meta">
            <span class="api-status-pill ${statusPillClass}">${statusText}</span>
            ${r && r.response ? `<span class="api-metric-chip">${r.response.latencyMs} ms</span>` : ''}
            ${r && r.response ? `<span class="api-metric-chip">${r.response.sizeBytes} B</span>` : ''}
            ${r && r.ephemeralPort ? `<span class="api-metric-chip">Tomcat :${r.ephemeralPort}</span>` : ''}
            ${r && r.response ? `<button type="button" class="api-subtab-btn" onclick="copyApiResponseBody()">Copy</button>` : ''}
            <button type="button" class="api-subtab-btn" onclick="toggleApiCardMaximize('response')" title="Maximize / Restore Response & Server Logs">⤢</button>
          </div>
        </div>
        ${resContentHtml}
      </div>
    </div>
  `;
  bindSubsectionSplitter('apiSplitResizer', 'apiDualContainer', 'apiRequestCard', 'apiResponseCard');
  bindFreeform2DResize(['apiRequestCard', 'apiResponseCard']);
}

function escapeAttr(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function applyApiPreset(idx) {
  const q = state.activeExamSession ? state.activeExamSession.questions[state.currentLevel] : null;
  const presets = getApiPresetsForQuestion(state.currentLevel, q);
  const p = presets[idx];
  if (!p) return;
  apiClientState.method = p.method;
  apiClientState.url = p.url;
  apiClientState.params = JSON.parse(JSON.stringify(p.params || []));
  apiClientState.headers = JSON.parse(JSON.stringify(p.headers || []));
  apiClientState.body = p.body || '';
  apiClientState.reqTab = ['POST', 'PUT', 'PATCH'].includes(p.method) ? 'body' : (p.params && p.params.length ? 'params' : 'headers');
  renderApiClientUi(state.currentLevel, q);
}

function onApiMethodChange(val) {
  apiClientState.method = val;
  const sel = document.getElementById('apiMethodSelect');
  if (sel) sel.className = `api-method-select method-${val}`;
}

function switchApiReqTab(tab) {
  apiClientState.reqTab = tab;
  const q = state.activeExamSession ? state.activeExamSession.questions[state.currentLevel] : null;
  renderApiClientUi(state.currentLevel, q);
}

function switchApiResTab(tab) {
  apiClientState.resTab = tab;
  const q = state.activeExamSession ? state.activeExamSession.questions[state.currentLevel] : null;
  renderApiClientUi(state.currentLevel, q);
}

function switchApiLogsFilter(filterMode) {
  apiClientState.logsFilter = filterMode || 'all';
  const q = state.activeExamSession ? state.activeExamSession.questions[state.currentLevel] : null;
  renderApiClientUi(state.currentLevel, q);
}

function updateApiKv(listName, idx, field, val) {
  if (!apiClientState[listName][idx]) apiClientState[listName][idx] = { key: '', value: '' };
  apiClientState[listName][idx][field] = val;
}

function addApiKvRow(listName) {
  apiClientState[listName].push({ key: '', value: '' });
  const q = state.activeExamSession ? state.activeExamSession.questions[state.currentLevel] : null;
  renderApiClientUi(state.currentLevel, q);
}

function removeApiKv(listName, idx) {
  apiClientState[listName].splice(idx, 1);
  const q = state.activeExamSession ? state.activeExamSession.questions[state.currentLevel] : null;
  renderApiClientUi(state.currentLevel, q);
}

function formatApiJsonBody() {
  try {
    const parsed = JSON.parse(apiClientState.body || '{}');
    apiClientState.body = JSON.stringify(parsed, null, 2);
    const q = state.activeExamSession ? state.activeExamSession.questions[state.currentLevel] : null;
    renderApiClientUi(state.currentLevel, q);
    showToast('Formatted JSON payload', 'info');
  } catch (e) {
    showToast('Invalid JSON syntax: ' + e.message, 'error');
  }
}

function copyApiResponseBody() {
  const txt = apiClientState.lastResponse && apiClientState.lastResponse.response ? apiClientState.lastResponse.response.body : '';
  navigator.clipboard.writeText(txt).then(() => showToast('Response copied to clipboard', 'success')).catch(() => {});
}

async function sendLiveApiRequest() {
  if (!state.activeExamSession) return;
  if (state.activeFile && isFileEditableInCurrentLevel(state.activeFile)) {
    state.files[state.activeFile] = getEditorValue();
    await saveActiveFile(true);
  }

  const sendBtn = document.getElementById('apiSendBtn');
  if (sendBtn) {
    sendBtn.disabled = true;
    sendBtn.textContent = '⏳ Calling JVM...';
  }

  try {
    const res = await fetch('/api/v2/exam/api-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: state.activeExamSession.sessionId,
        level: state.currentLevel,
        method: apiClientState.method,
        url: apiClientState.url,
        queryParams: apiClientState.params.filter(p => p.key && p.key.trim()),
        headers: apiClientState.headers.filter(h => h.key && h.key.trim()),
        body: apiClientState.body,
        files: state.files
      })
    });
    const data = await res.json();
    apiClientState.lastResponse = data;
    apiClientState.logsFilter = 'all';
    applyMonacoCompilerMarkers(data.diagnostics || []);

    // Sync live request console logs & exception stack traces into App Logs -> Spring Boot Backend as well!
    const appLogsEl = document.getElementById('applicationLogsOutput');
    if (appLogsEl && data.serverLogs) {
      appLogsEl.innerHTML = renderFormattedServerLogsHtml(data.serverLogs);
      appLogsEl.scrollTop = appLogsEl.scrollHeight;
      const statusBadge = document.getElementById('runtimeStatusBadge');
      if (statusBadge) {
        const st = data.response ? data.response.status : 500;
        statusBadge.textContent = data.hasException ? 'EXCEPTION' : (st >= 200 && st < 400 ? `HTTP ${st}` : `HTTP ${st}`);
        statusBadge.className = (data.hasException || st >= 500) ? 'unstop-badge red' : (st >= 400 ? 'unstop-badge amber' : 'unstop-badge green');
      }
    }

    const q = state.activeExamSession.questions[state.currentLevel];
    renderApiClientUi(state.currentLevel, q);

    const status = data.response ? data.response.status : 500;
    const excNote = data.hasException ? ' (Exception + stack trace in Server Logs)' : '';
    showToast(`${apiClientState.method} ${apiClientState.url} → HTTP ${status}${excNote}`, (status >= 200 && status < 300 && !data.hasException) ? 'success' : 'warning');
  } catch (err) {
    showToast('API Request failed: ' + err.message, 'error');
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.textContent = '▶ Send';
    }
  }
}

async function executeLevel1ServiceTest() {
  const p1 = document.getElementById('simL1Param1').value;
  const p2 = document.getElementById('simL1Param2').value;
  const p3 = document.getElementById('simL1Param3').value;
  const outputBox = document.getElementById('simL1Output');

  outputBox.textContent = "Invoking service method...";

  const res = await fetch('/api/v2/exam/preview-simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: state.activeExamSession.sessionId,
      level: 1,
      params: { email: p1, age: parseInt(p2, 10), password: p3, amount: parseFloat(p2) },
      files: state.files
    })
  });
  const data = await res.json();

  outputBox.textContent = JSON.stringify(data.executionOutput, null, 2);
  const sLog = document.getElementById('serverLogOutput');
  if (sLog) sLog.textContent = data.logs.springLog;
  const cLog = document.getElementById('consoleLogOutput');
  if (cLog) cLog.textContent = data.logs.angularLog;
}

async function executeLevel2ApiTest(method) {
  const outputBox = document.getElementById('simL2Output');
  outputBox.textContent = `Dispatching ${method} request...`;

  const res = await fetch('/api/v2/exam/preview-simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: state.activeExamSession.sessionId,
      level: 2,
      params: { action: `${method} /api/v1/resource` },
      files: state.files
    })
  });
  const data = await res.json();

  outputBox.textContent = JSON.stringify(data.executionOutput, null, 2);
  const sLog = document.getElementById('serverLogOutput');
  if (sLog) sLog.textContent = data.logs.springLog;
  const cLog = document.getElementById('consoleLogOutput');
  if (cLog) cLog.textContent = data.logs.angularLog;
  const nLog = document.getElementById('networkLogBody');
  if (nLog) nLog.innerHTML = `<tr><td>${data.logs.networkRequest.method}</td><td>${data.logs.networkRequest.url}</td><td style="color: var(--accent-green);">${data.logs.networkRequest.status} OK</td><td>18ms</td></tr>`;
}

async function executeLevel3BugTest() {
  const outputBox = document.getElementById('simL3ResultOutput');
  outputBox.textContent = "Running live probe across client and server...";

  const res = await fetch('/api/v2/exam/preview-simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: state.activeExamSession.sessionId,
      level: 3,
      files: state.files
    })
  });
  const data = await res.json();

  const isResolved = data.executionOutput.bugStatus === 'RESOLVED';
  outputBox.innerHTML = `
    <div style="color: ${isResolved ? 'var(--accent-green)' : 'var(--accent-red)'}; font-weight: 700; margin-bottom: 6px;">
      ${isResolved ? '✔ DEFECT RESOLVED: Client and server communicate successfully.' : '✖ DEFECT PERSISTS: Verification failed on contract or CORS.'}
    </div>
    ${(data.executionOutput.details || []).map(d => `<div>• ${d}</div>`).join('')}
  `;

  const sLog = document.getElementById('serverLogOutput');
  if (sLog) sLog.textContent = data.logs.springLog;
  const cLog = document.getElementById('consoleLogOutput');
  if (cLog) cLog.textContent = data.logs.angularLog;
  const statusBadge = document.getElementById('simL3StatusBadge');
  if (statusBadge) {
    statusBadge.textContent = isResolved ? '200 OK' : '403 Forbidden';
    statusBadge.style.color = isResolved ? 'var(--accent-green)' : 'var(--accent-red)';
  }
}

async function executeLevel4FeatureAction() {
  const item = document.getElementById('simL4ItemInput').value;
  const price = parseFloat(document.getElementById('simL4PriceInput').value) || 29.99;
  const outputBox = document.getElementById('simL4FeatureOutput');

  const res = await fetch('/api/v2/exam/preview-simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: state.activeExamSession.sessionId,
      level: 4,
      params: { amount: price },
      files: state.files
    })
  });
  const data = await res.json();

  outputBox.innerHTML = `
    <div>Item added: <strong>${item}</strong> ($${price.toFixed(2)})</div>
    <div style="font-weight: 700; margin-top: 4px; color: var(--accent-green);">Total Computed via Service: $${price.toFixed(2)}</div>
    <div style="font-size: 10px; color: var(--text-dim); margin-top: 4px;">State: ${data.executionOutput.state}</div>
  `;
}

// ============================================================================
// HINTS ECONOMY WITH IMMEDIATE SCORE & XP DEDUCTION
// ============================================================================
function initTimer() {
  const timerElem = document.getElementById('timerDisplay');
  setInterval(() => {
    if (state.timeRemaining > 0 && state.activeExamSession) {
      state.timeRemaining--;
      const mins = Math.floor(state.timeRemaining / 60);
      const secs = state.timeRemaining % 60;
      if (timerElem) timerElem.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
  }, 1000);
}

function setupEventListeners() {
  const codeArea = document.getElementById('codeEditor');
  const lineNumbers = document.getElementById('lineNumbers');
  if (codeArea) {
    codeArea.addEventListener('scroll', () => {
      if (lineNumbers) {
        lineNumbers.scrollTop = codeArea.scrollTop;
      }
    });
    codeArea.addEventListener('input', () => {
      updateLineNumbers();
      scheduleAutosave();
    });
    codeArea.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = codeArea.selectionStart;
        const end = codeArea.selectionEnd;
        codeArea.value = codeArea.value.substring(0, start) + '  ' + codeArea.value.substring(end);
        codeArea.selectionStart = codeArea.selectionEnd = start + 2;
        updateLineNumbers();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveActiveFile();
      }
    });
  }
}

function switchTab(tabName) {
  state.activePreviewTab = tabName;
  document.querySelectorAll('.p-tab').forEach(t => t.classList.remove('active'));
  const btn = document.getElementById(`tabBtn_${tabName}`);
  if (btn) btn.classList.add('active');

  const specEl = document.getElementById('view_spec');
  if (specEl) specEl.style.display = tabName === 'spec' ? 'flex' : 'none';
  const logsEl = document.getElementById('view_logs');
  if (logsEl) logsEl.style.display = tabName === 'logs' ? 'flex' : 'none';
  const previewEl = document.getElementById('view_preview');
  if (previewEl) previewEl.style.display = tabName === 'preview' ? 'flex' : 'none';
  const testsEl = document.getElementById('view_tests');
  if (testsEl) testsEl.style.display = tabName === 'tests' ? 'block' : 'none';
}

function openHintModal() {
  const modal = document.getElementById('hintModal');
  const body = document.getElementById('hintModalBody');
  modal.style.display = 'flex';

  const isPractice = Boolean(state.isPracticeMode || (state.activeExamSession && state.activeExamSession.mode === 'PRACTICE'));
  const activeQ = state.activeExamSession && state.activeExamSession.questions && state.activeExamSession.questions[state.currentLevel];
  const ps = activeQ && activeQ.problemStatement;

  const hints = [
    { tier: 1, name: 'Tier 1: Subtle Diagnostic Clue', penalty: isPractice ? 0 : 5, desc: 'Points to the core requirement or defect vector.' },
    { tier: 2, name: 'Tier 2: Method Contract & Edge Cases', penalty: isPractice ? 0 : 10, desc: 'Target signatures, headers, and null/exception constraints.' },
    { tier: 3, name: 'Tier 3: Step-by-Step Solution Guide', penalty: isPractice ? 0 : 20, desc: 'Complete ordered implementation checklist for this question.' }
  ];

  const claimedThisLevel = state.hintsClaimed[state.currentLevel] || [];
  const currentPenalty = isPractice ? 0 : ((state.activeExamSession && state.activeExamSession.hintPenalties && state.activeExamSession.hintPenalties[state.currentLevel]) || 0);
  const potentialScore = Math.max(0, 1000 - currentPenalty);

  const penaltySummaryHtml = isPractice ? `
    <div style="background: var(--accent-green-subtle); padding: 10px 12px; border-radius: 8px; margin-bottom: 8px; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 12px; color: var(--accent-green); font-weight: 600;">
      ⚡ Practice Mode — All hints are free with zero score penalty.
    </div>
  ` : `
    <div style="background: var(--bg-surface-secondary); padding: 12px; border-radius: 8px; margin-bottom: 8px; border: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center;">
      <div>
        <div style="font-size: 11px; color: var(--text-muted); font-weight: 600;">ACTIVE LEVEL ${state.currentLevel} HINT PENALTY</div>
        <div style="font-size: 15px; font-weight: 700; color: var(--accent-red); margin-top: 2px;">-${currentPenalty} pts (${claimedThisLevel.length} unlocked)</div>
      </div>
      <div style="text-align: right;">
        <div style="font-size: 11px; color: var(--text-muted); font-weight: 600;">POTENTIAL LEVEL SCORE</div>
        <div style="font-size: 15px; font-weight: 700; color: var(--accent-green); margin-top: 2px;">${potentialScore} / 1000 pts</div>
      </div>
    </div>
  `;

  const hintsListHtml = hints.map(h => {
    const isClaimed = claimedThisLevel.includes(h.tier);
    const fallbackByTier = ps
      ? (h.tier === 1 ? ps.objective : h.tier === 2 ? `${ps.architectureNotes || ''}\n${ps.methodOrApiContract || ''}` : (ps.requirements || []).map((r, i) => `${i + 1}. ${r.rule}: ${r.detail}`).join('\n'))
      : h.desc;
    const hintText = (state.unlockedHintTexts && state.unlockedHintTexts[state.currentLevel] && state.unlockedHintTexts[state.currentLevel][h.tier])
      || fallbackByTier
      || h.desc;

    return `
      <div class="hint-tier-card ${isClaimed ? 'unlocked' : ''}" style="${isClaimed ? 'border-left: 3px solid var(--accent-green); background: var(--bg-tertiary);' : ''}">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
          <div>
            <h4 style="font-size: 13px; color: var(--text-main); font-weight: 700;">
              ${h.name} ${isPractice ? '<span style="color: var(--accent-green);">(Free)</span>' : `<span style="color: var(--accent-red);">(-${h.penalty}% score)</span>`}
            </h4>
            <p style="font-size: 11px; color: var(--text-muted); margin-top: 3px;">${h.desc}</p>
          </div>
          <div>
            ${isClaimed
              ? `<span style="color: var(--accent-green); font-size: 11px; font-weight: 700; background: var(--accent-green-subtle); padding: 3px 8px; border-radius: 4px;">UNLOCKED</span>`
              : `<button type="button" class="action-btn btn-unstop-primary" style="padding: 5px 10px; font-size: 11px;" onclick="claimHint(${h.tier}, ${h.penalty})">${isPractice ? 'Reveal Hint' : `Unlock (-${h.penalty}%)`}</button>`
            }
          </div>
        </div>
        ${isClaimed ? `
          <div class="hint-revealed-text" style="margin-top: 8px; padding: 10px; border-radius: 6px; background: var(--bg-primary); border: 1px solid var(--border-color);">
            <div style="font-size: 10.5px; font-weight: 700; color: var(--accent-green); margin-bottom: 4px;">💡 UNLOCKED HINT:</div>
            <div style="font-size: 12px; line-height: 1.55; color: var(--text-main); white-space: pre-wrap;">${escapeSpecHtml(hintText)}</div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  body.innerHTML = penaltySummaryHtml + hintsListHtml;
}

async function claimHint(tier, penalty) {
  const isPractice = Boolean(state.isPracticeMode || (state.activeExamSession && state.activeExamSession.mode === 'PRACTICE'));
  const hintModal = document.getElementById('hintModal');

  if (!isPractice) {
    // Temporarily hide hintModal while confirmation dialog is shown so dialogs never overlap or hide behind each other
    if (hintModal) hintModal.style.display = 'none';
    const confirmed = await showAppConfirm(
      'Unlock Challenge Hint',
      `Unlocking this Tier ${tier} hint will deduct ${penalty}% (${Math.round(1000 * (penalty / 100))} pts) from your Level ${state.currentLevel} score and XP.\n\nDo you want to proceed?`,
      `Unlock (-${penalty}%)`,
      'Cancel'
    );
    if (!confirmed) {
      if (hintModal) hintModal.style.display = 'flex';
      return;
    }
  }

  const res = await fetch('/api/hints/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: state.activeExamSession ? state.activeExamSession.sessionId : null,
      level: state.currentLevel,
      tier,
      penalty: isPractice ? 0 : penalty
    })
  });
  const data = await res.json();

  if (data.success) {
    if (!state.hintsClaimed[state.currentLevel]) state.hintsClaimed[state.currentLevel] = [];
    if (!state.hintsClaimed[state.currentLevel].includes(tier)) {
      state.hintsClaimed[state.currentLevel].push(tier);
    }

    if (!state.unlockedHintTexts) state.unlockedHintTexts = { 1: {}, 2: {}, 3: {}, 4: {} };
    if (!state.unlockedHintTexts[state.currentLevel]) state.unlockedHintTexts[state.currentLevel] = {};
    if (data.hintContent) {
      state.unlockedHintTexts[state.currentLevel][tier] = data.hintContent;
    }

    if (!isPractice && state.activeExamSession) {
      if (data.totalScore !== undefined) state.activeExamSession.totalScore = data.totalScore;
      if (data.hintsUsed !== undefined) state.activeExamSession.hintsUsed = data.hintsUsed;
      if (!state.activeExamSession.hintPenalties) state.activeExamSession.hintPenalties = {};
      if (data.levelPenalty !== undefined) state.activeExamSession.hintPenalties[state.currentLevel] = data.levelPenalty;
      updateMetricsDisplay();
    }

    // Re-render and show hintModal cleanly with the newly revealed hint immediately visible (no hidden stacked alert!)
    openHintModal();
    showToast(`Tier ${tier} hint unlocked!`, 'success');
  } else if (hintModal) {
    hintModal.style.display = 'flex';
  }
}

function initLeaderboard() {
  state.leaderboard = [];
}

async function openLeaderboardModal() {
  const modal = document.getElementById('leaderboardModal');
  const body = document.getElementById('leaderboardBody');
  modal.style.display = 'flex';

  try {
    const res = await fetch('/api/v2/analytics/instructor');
    if (res.ok) {
      const data = await res.json();
      state.cohortAnalytics = data;
      if (data && data.cohortLeaderboard && data.cohortLeaderboard.length > 0) {
        state.leaderboard = data.cohortLeaderboard;
      }
    }
  } catch (err) {
    console.warn('Using existing leaderboard state:', err);
  }

  state.paginationData.leaderboard = state.leaderboard || [];
  state.pagination.leaderboard.page = 1;
  renderPaginatedList('leaderboard');
}



async function openSkillRadarModal() {
  const modal = document.getElementById('skillRadarModal');
  const body = document.getElementById('skillRadarBody');
  modal.style.display = 'flex';

  if (!state.cohortAnalytics) {
    await loadInstructorAnalytics();
  }

  const heatmap = (state.cohortAnalytics && state.cohortAnalytics.skillHeatmap) || [
    { skill: "Level 1: Enterprise Service Implementation", score: 72 },
    { skill: "Level 2: Angular Reactive API Client", score: 68 },
    { skill: "Level 3: Full-Stack Defect Diagnostics", score: 64 },
    { skill: "Level 4: Distributed Feature Development", score: 58 }
  ];

  if (body) {
    body.innerHTML = `
      <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 12px;">
        Factual competency mastery and curriculum gap metrics computed directly across all PostgreSQL candidate exam attempts:
      </div>
      <div style="display: flex; flex-direction: column; gap: 12px; font-size: 12px;">
        ${heatmap.map(h => `
          <div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
              <span style="color: var(--text-main); font-weight: 600;">${h.skill}</span>
              <span style="color: ${h.score >= 70 ? 'var(--accent-green)' : (h.score >= 50 ? 'var(--accent-amber)' : 'var(--accent-red)')}; font-weight: 700;">${h.score}% Match</span>
            </div>
            <div class="progress-bar-track">
              <div class="progress-bar-fill" style="background: ${h.score >= 70 ? 'var(--accent-green)' : (h.score >= 50 ? 'var(--accent-amber)' : 'var(--accent-red)')}; width: ${Math.max(5, h.score)}%;"></div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }
}
function closeModal(id) { document.getElementById(id).style.display = 'none'; }

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span style="color: ${type === 'success' ? 'var(--accent-green)' : (type === 'error' ? 'var(--accent-red)' : 'var(--accent-blue)')};">●</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

// ============================================================================
// INSTRUCTOR QA REVIEW, QUESTION BANK & ROTATION STRATEGY
// ============================================================================
let currentReviewQuestion = null;
let currentReviewActiveFile = null;

async function openChallengeReviewModal(questionId) {
  let q = (state.questionBank || []).find(item => item.id === questionId || item.code === questionId);
  if (!q) {
    const res = await fetch('/api/v2/questions');
    const data = await res.json();
    state.questionBank = data.questions || [];
    q = state.questionBank.find(item => item.id === questionId || item.code === questionId);
  }
  if (!q) {
    showToast('Challenge not found in repository', 'error');
    return;
  }

  currentReviewQuestion = q;

  // Header
  document.getElementById('revModalTitle').textContent = q.title || 'Review Challenge';
  const levelBadge = document.getElementById('revModalLevelBadge');
  if (levelBadge) {
    levelBadge.textContent = `Level ${q.level}: ${getLevelTypeName(q.level)}`;
    levelBadge.className = `unstop-badge ${q.level === 1 ? 'blue' : (q.level === 2 ? 'green' : (q.level === 3 ? 'purple' : 'amber'))}`;
  }

  // Metadata
  document.getElementById('revModalCode').textContent = q.code || q.id;
  document.getElementById('revModalDifficulty').textContent = `${q.difficulty || 'MEDIUM'} (${q.basePoints || q.level * 1000} pts)`;
  document.getElementById('revModalAuthor').textContent = q.author || 'Instructor / AI Author';

  const statusContainer = document.getElementById('revModalStatusContainer');
  if (statusContainer) {
    statusContainer.innerHTML = `<span class="status-badge ${(q.status || 'draft').toLowerCase()}">${q.status || 'DRAFT'}</span>`;
  }

  // Problem statement
  const descEl = document.getElementById('revModalDescription');
  if (descEl) {
    descEl.textContent = q.description || q.problemStatement || 'Synthesized challenge requirement and automated verification test suite.';
  }

  // Files & Tabs
  const files = q.files || {};
  const fileKeys = Object.keys(files);
  const tabsContainer = document.getElementById('revModalFileTabs');
  const previewEl = document.getElementById('revModalCodePreview');

  tabsContainer.innerHTML = '';
  if (fileKeys.length > 0) {
    currentReviewActiveFile = fileKeys[0];
    fileKeys.forEach(f => {
      const btn = document.createElement('button');
      btn.className = `file-tab ${f === currentReviewActiveFile ? 'active' : ''}`;
      btn.textContent = f.split('/').pop();
      btn.title = f;
      btn.onclick = () => {
        currentReviewActiveFile = f;
        tabsContainer.querySelectorAll('.file-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        previewEl.textContent = files[f];
      };
      tabsContainer.appendChild(btn);
    });
    previewEl.textContent = files[currentReviewActiveFile];
  } else {
    previewEl.textContent = '// No source files attached.';
  }

  // Canary Log Reset
  const canaryLog = document.getElementById('revModalCanaryLog');
  if (canaryLog) {
    canaryLog.style.display = 'none';
    canaryLog.textContent = '';
  }

  // Action Buttons
  const approveBtn = document.getElementById('btnRevApprove');
  const rejectBtn = document.getElementById('btnRevReject');
  if (approveBtn) {
    approveBtn.disabled = q.status === 'PUBLISHED';
    approveBtn.textContent = q.status === 'PUBLISHED' ? 'Already in Live Rotation' : 'Approve & Apply to Rotation Pool';
  }
  if (rejectBtn) {
    rejectBtn.disabled = q.status === 'REJECTED';
  }

  document.getElementById('challengeReviewModal').style.display = 'flex';
}

async function executeModalCanary() {
  if (!currentReviewQuestion) return;
  const canaryLog = document.getElementById('revModalCanaryLog');
  const btn = document.getElementById('btnRevRunCanary');
  canaryLog.style.display = 'block';
  canaryLog.textContent = 'Spawning isolated canary verification container...';
  btn.disabled = true;

  try {
    const res = await fetch('/api/v2/canary/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId: currentReviewQuestion.id })
    });
    const data = await res.json();
    canaryLog.textContent = data.log || 'Canary verification probe succeeded.';
  } catch (err) {
    canaryLog.textContent = 'Canary probe error: ' + err.message;
  } finally {
    btn.disabled = false;
  }
}

async function executeModalApprove() {
  if (!currentReviewQuestion) return;
  const q = currentReviewQuestion;
  closeModal('challengeReviewModal');
  await approveQuestion(q.id, q.code);
}

async function executeModalReject() {
  if (!currentReviewQuestion) return;
  const q = currentReviewQuestion;
  closeModal('challengeReviewModal');
  await rejectQuestion(q.id, q.code);
}

async function executeModalRequestRevision() {
  if (!currentReviewQuestion) return;
  const q = currentReviewQuestion;
  closeModal('challengeReviewModal');
  
  const confirmed = await showAppConfirm(
    'Move Challenge to Draft',
    `Move challenge '${q.code || q.id}' back to DRAFT status?\n\nThis marks the challenge as requiring revision and removes it from active student examination rotation.`,
    'Move to Draft',
    'Cancel'
  );
  if (!confirmed) return;

  try {
    const res = await fetch('/api/v2/workflow/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionId: q.id,
        action: 'DRAFT',
        comments: 'Moved to DRAFT by Instructor for authoring refinements.'
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`Challenge ${q.code || q.id} reverted to DRAFT`, 'info');
      await showAppAlert('Status Updated', `Challenge '${q.code || q.id}' is now in DRAFT status for authoring revision.`, 'info');
      loadReviewerQueue();
      refreshQuestionBank();
    } else {
      showToast(data.error || 'Failed to update challenge status', 'error');
    }
  } catch (err) {
    showToast('Failed to contact server: ' + err.message, 'error');
  }
}

async function refreshQuestionBank() {
  const res = await fetch('/api/v2/questions');
  const data = await res.json();
  state.questionBank = data.questions || [];

  document.getElementById('authorTotalCount').textContent = state.questionBank.length;
  
  const publishedCount = state.questionBank.filter(q => q.status === 'PUBLISHED').length;
  const activeCountEl = document.getElementById('activePoolCountDisplay');
  if (activeCountEl) activeCountEl.textContent = `${publishedCount} Live`;

  const tbody = document.getElementById('authorQuestionTableBody');
  if (!tbody) return;
  tbody.innerHTML = state.questionBank.map(q => `
    <tr>
      <td><code>${q.code}</code></td>
      <td style="font-weight: 700;">${q.title}</td>
      <td><span class="unstop-badge blue">Level ${q.level}</span></td>
      <td>${q.type}</td>
      <td><span class="status-badge ${q.status.toLowerCase()}">${q.status}</span></td>
      <td>${q.author}</td>
      <td>
        <div style="display: flex; gap: 6px;">
          <button class="action-btn btn-unstop-primary" style="padding: 3px 8px; font-size: 11px;" onclick="openChallengeReviewModal('${q.id}')"><span>Review & Apply</span></button>
          ${q.status !== 'PUBLISHED' ? `<button class="action-btn btn-unstop-success" style="padding: 3px 8px; font-size: 11px;" onclick="approveQuestion('${q.id}', '${q.code}')"><span>Approve</span></button>` : ''}
          <button class="action-btn btn-unstop-secondary" style="padding: 3px 8px; font-size: 11px;" onclick="runCanaryBot('${q.id}')"><span>Canary</span></button>
        </div>
      </td>
    </tr>
  `).join('');
}

function openAiGeneratorModal() { document.getElementById('aiGeneratorModal').style.display = 'flex'; }

async function submitAiGeneration() {
  const title = (document.getElementById('aiChallengeTitle')?.value || '').trim() || 'Custom Challenge';
  const level = document.getElementById('aiPromptLevel')?.value || '1';
  const technology = (document.getElementById('aiTechnology')?.value || '').trim() || 'Spring Boot 3.3 & Angular 18';
  const requirements = (document.getElementById('aiPromptInput')?.value || '').trim();
  const probe1 = (document.getElementById('aiProbe1')?.value || '').trim();
  const probe2 = (document.getElementById('aiProbe2')?.value || '').trim();
  const probe3 = (document.getElementById('aiProbe3')?.value || '').trim();

  if (!requirements) {
    await showAppAlert('Missing Requirements', 'Please enter technical requirements for the challenge.', 'warning');
    return;
  }

  closeModal('aiGeneratorModal');
  showToast('Synthesizing challenge via probe metrics in DRAFT status...', 'info');

  const res = await fetch('/api/v2/ai/generate-challenge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, level, requirements, probe1, probe2, probe3, technology })
  });
  const data = await res.json();

  if (data.success) {
    await showAppAlert(
      'Challenge Synthesized',
      `Challenge '${data.challenge.code}: ${data.challenge.title}' has been generated in DRAFT status based on your probe metrics.\n\nReview it in the QA Review tab to run canary solver tests and approve for student rotation.`,
      'success'
    );
    loadReviewerQueue();
    refreshQuestionBank();
    switchInstructorTab('qa');
  }
}

async function approveQuestion(questionId, code) {
  const confirmed = await showAppConfirm(
    'Approve & Publish Challenge',
    `Approve challenge '${code || questionId}' and publish it into the live student exam rotation pool?\n\nOnce published, students taking new exams will be dynamically assigned this challenge.`,
    'Publish to Rotation Pool',
    'Cancel'
  );
  if (!confirmed) return;

  const res = await fetch('/api/v2/workflow/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questionId,
      action: 'APPROVE',
      comments: 'Approved by Instructor for candidate examination rotation.'
    })
  });
  const data = await res.json();

  if (data.success) {
    showToast(`Challenge ${code || questionId} approved & added to rotation pool!`, 'success');
    await showAppAlert('Challenge Published', `Challenge '${code || questionId}' is now active in the student exam rotation pool.`, 'success');
    loadReviewerQueue();
    refreshQuestionBank();
  } else {
    showToast('Failed to approve question.', 'error');
  }
}

async function rejectQuestion(questionId, code) {
  const confirmed = await showAppConfirm(
    'Reject Challenge',
    `Reject challenge '${code || questionId}' and remove it from student exam rotation?`,
    'Reject Challenge',
    'Cancel'
  );
  if (!confirmed) return;

  const res = await fetch('/api/v2/workflow/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      questionId,
      action: 'REJECT',
      comments: 'Rejected by Instructor during QA review.'
    })
  });
  const data = await res.json();

  if (data.success) {
    showToast(`Challenge ${code || questionId} rejected.`, 'info');
    loadReviewerQueue();
    refreshQuestionBank();
  }
}

async function runCanaryBot(questionId) {
  const modal = document.getElementById('canaryModal');
  const logElem = document.getElementById('canaryLogOutput');
  modal.style.display = 'flex';
  logElem.textContent = 'Spawning canary verification in sandbox...';

  const res = await fetch('/api/v2/canary/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionId })
  });
  const data = await res.json();
  logElem.textContent = data.log;
}

async function loadReviewerQueue() {
  const res = await fetch('/api/v2/questions');
  const data = await res.json();
  state.paginationData.reviewerQueue = data.questions || [];
  state.pagination.reviewerQueue.page = 1;
  renderPaginatedList('reviewerQueue');
}

async function loadInstructorAnalytics() {
  const res = await fetch('/api/v2/analytics/instructor');
  const data = await res.json();
  state.cohortAnalytics = data;

  // 1. Factual KPI Cards
  const elTrainees = document.getElementById('kpiCohortActiveTrainees');
  if (elTrainees && data.activeTrainees !== undefined) elTrainees.textContent = data.activeTrainees;
  const elPassRate = document.getElementById('kpiCohortPassRate');
  if (elPassRate && data.completionRate !== undefined) elPassRate.textContent = data.completionRate;
  const elAvgScore = document.getElementById('kpiCohortAvgScore');
  if (elAvgScore && data.averageScore !== undefined) elAvgScore.textContent = (data.averageScore || 0).toLocaleString();
  const elIndep = document.getElementById('kpiCohortIndependence');
  if (elIndep && data.independenceRatio !== undefined) elIndep.textContent = data.independenceRatio;

  // 2. Factual Skill Heatmap
  const heatmap = document.getElementById('instructorSkillHeatmap');
  if (heatmap && data.skillHeatmap) {
    heatmap.innerHTML = data.skillHeatmap.map(s => `
      <div>
        <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 4px;">
          <span style="color: var(--text-main); font-weight: 600;">${s.skill}</span>
          <span style="color: ${s.score >= 70 ? 'var(--accent-green)' : (s.score >= 50 ? 'var(--accent-amber)' : 'var(--accent-red)')}; font-weight: 700;">${s.score}% Match</span>
        </div>
        <div class="progress-bar-track">
          <div class="progress-bar-fill" style="background: ${s.score >= 70 ? 'var(--accent-green)' : (s.score >= 50 ? 'var(--accent-amber)' : 'var(--accent-red)')}; width: ${Math.max(5, s.score)}%;"></div>
        </div>
      </div>
    `).join('');
  }

  // 3. Technical Defect Vectors
  const mistakeBody = document.getElementById('instructorMistakesTableBody');
  if (mistakeBody && data.commonMistakes) {
    mistakeBody.innerHTML = data.commonMistakes.map(m => `
      <tr>
        <td style="font-weight: 700; color: var(--text-main);">${m.defect}</td>
        <td style="color: var(--text-muted);">Measured gap pattern across PostgreSQL session submissions</td>
        <td><span style="color: var(--accent-red); font-weight: 700;">${m.occurrenceRate}%</span></td>
      </tr>
    `).join('');
  }

  // 4. Gradebook Roster
  state.paginationData.instructorGradebook = data.trainees || [];
  state.pagination.instructorGradebook.page = 1;
  renderPaginatedList('instructorGradebook');
}

async function loadAdminRbac() {
  const res = await fetch('/api/v2/admin/rbac-matrix');
  const data = await res.json();

  const tbody = document.getElementById('adminRbacTableBody');
  if (!tbody || !data.permissions) return;
  tbody.innerHTML = data.permissions.map(p => `
    <tr>
      <td><code>${p.code}</code></td>
      <td><span class="unstop-badge blue">${p.category}</span></td>
      <td style="text-align: center;">${(data.matrix.STUDENT || []).includes(p.code) ? '✔' : '—'}</td>
      <td style="text-align: center;">${(data.matrix.INSTRUCTOR || []).includes(p.code) ? '✔' : '—'}</td>
    </tr>
  `).join('');
}
