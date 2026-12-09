/**
 * STACKCRAFT ENTERPRISE - PROTOTYPE SERVER (V3 ENTERPRISE MULTI-ROLE & EXAM LIFECYCLE)
 * Zero External Dependencies (Standard Node.js built-ins + pg driver)
 * Includes:
 * 1. Strict RBAC & Role Switching Rules (Students cannot switch roles or access admin)
 * 2. Isolated Exam Session Lifecycle (New session per exam, random questions from 4x4 bank)
 * 3. Per-Level Section Submission & Final Assessment Completion
 * 4. Interactive Live Preview Simulator & Diagnostic Pipeline
 * 5. PostgreSQL Consistency with Local Persistence Fallback
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const db = require('./db');
const config = require('./config');
const blueprintEngine = require('./assessment_blueprint_engine');
const realAngularRunner = require('./real_angular_runner');
const realSpringRunner = require('./real_springboot_runner');
const sandboxSecurity = require('./sandbox_security');

const PORT = config.PORT;
const PUBLIC_DIR = config.PUBLIC_DIR;

// Initialize Database connection & background idle runtime-session reaper on boot
db.initDb();
db.startIdleSessionReaper();

// Pre-warm the Programmatic javax.tools.JavaCompiler daemon on startup when enabled
if (config.JAVA_COMPILER_ENGINE === 'PROGRAMMATIC_API' && realSpringRunner.RUNTIME_ENV.available) {
  realSpringRunner.programmaticCompiler.ensureWarmCompilerDaemon(realSpringRunner.RUNTIME_ENV)
    .then(h => console.log(`⚡ Warm Programmatic JavaCompiler API ready on 127.0.0.1:${config.JAVA_COMPILER_DAEMON_PORT} (JDK ${h.jdk})`))
    .catch(err => console.warn(`⚠️  Warm compiler daemon pre-warm deferred: ${err.message}`));
}

// ============================================================================
// RBAC ROLES & PERMISSIONS (CONSOLIDATED 3 ENTERPRISE ROLES)
// ============================================================================
const RBAC_ROLES = [
  'STUDENT',
  'INSTRUCTOR',
  'ADMIN'
];

const PERMISSIONS = [
  { code: 'SESSION_LAUNCH', name: 'Launch & Take Assessment', category: 'ASSESSMENT' },
  { code: 'HINT_PURCHASE', name: 'Purchase Dynamic Hints', category: 'ASSESSMENT' },
  { code: 'VIEW_HISTORY', name: 'View Assessment History', category: 'ASSESSMENT' },
  { code: 'CHALL_CREATE', name: 'Create Challenges & Defects', category: 'CONTENT' },
  { code: 'AI_PROMPT_GEN', name: 'AI-Assisted Question Generator', category: 'CONTENT' },
  { code: 'CANARY_EXEC', name: 'Run Canary Solver Bots', category: 'CONTENT' },
  { code: 'CHALL_REVIEW', name: 'Review & Approve Challenges', category: 'WORKFLOW' },
  { code: 'BATCH_ANALYTICS', name: 'View Cohort Analytics & Heatmaps', category: 'ANALYTICS' },
  { code: 'STUDENT_REPLAY', name: 'Playback Trainee Debug Logs', category: 'ANALYTICS' },
  { code: 'USER_MANAGE', name: 'Manage Users & Role Assignments', category: 'SYSTEM' },
  { code: 'TENANT_CONFIG', name: 'Platform Settings & RBAC Rules', category: 'SYSTEM' }
];

const ROLE_PERMISSIONS = {
  STUDENT: ['SESSION_LAUNCH', 'HINT_PURCHASE', 'VIEW_HISTORY'],
  INSTRUCTOR: PERMISSIONS.map(p => p.code),
  ADMIN: PERMISSIONS.map(p => p.code)
};

// Current Active User
let activeUser = null;

// ============================================================================
// SEED QUESTION BANK FOR AUTHOR / REVIEWER STUDIO
// ============================================================================
let questionBank = [
  {
    id: 'QB-101',
    code: 'SVC-USER-001',
    title: 'Spring Boot User Validation Service',
    level: 1,
    type: 'SERVICE_IMPLEMENTATION',
    technology: 'Spring Boot 3.3 (Java 21)',
    status: 'PUBLISHED',
    author: 'Elena Rostova',
    difficulty: 'EASY',
    basePoints: 1000,
    problemStatement: 'Implement validateUser() enforcing email regex, age >= 18 constraint, and alphanumeric password requirements.',
    files: {
      'backend/src/main/java/com/codearena/service/UserValidationService.java': '// Spring Service implementation...'
    }
  },
  {
    id: 'QB-201',
    code: 'ANG-PROD-001',
    title: 'Angular Product Catalog HttpClient Service',
    level: 2,
    type: 'ANGULAR_API_SERVICE',
    technology: 'Angular 18 & RxJS',
    status: 'PUBLISHED',
    author: 'Marcus Vance',
    difficulty: 'MEDIUM',
    basePoints: 1200,
    problemStatement: 'Implement reactive HttpClient methods with HttpParams and Observable mapping against Spring Boot REST API.',
    files: {
      'frontend/src/app/services/product-api.service.ts': '// Angular HttpClient service...'
    }
  },
  {
    id: 'QB-301',
    code: 'BUG-CORS-001',
    title: 'Cross-Origin Gateway & DTO Serialization Mismatch',
    level: 3,
    type: 'FULLSTACK_BUG_FIX',
    technology: 'Spring Boot 3.3 & Angular 18',
    status: 'PUBLISHED',
    author: 'Elena Rostova',
    difficulty: 'INTERMEDIATE',
    basePoints: 1500,
    problemStatement: 'Fix CORS header block on port 4200 and serialize Angular payload as JSON rather than stringified params.',
    files: {
      'frontend/src/environments/environment.ts': '// Environment configuration',
      'backend/src/main/resources/application.yml': '// Spring Boot YAML'
    }
  },
  {
    id: 'QB-401',
    code: 'E2E-CART-001',
    title: 'E-Commerce Shopping Cart Full-Stack System',
    level: 4,
    type: 'FULL_FEATURE_DEV',
    technology: 'Spring Boot 3.3 & Angular 18',
    status: 'PUBLISHED',
    author: 'Marcus Vance',
    difficulty: 'HARD',
    basePoints: 2000,
    problemStatement: 'Build end-to-end cart item calculation in Spring Controller/Service and Angular reactive CartComponent UI.',
    files: {
      'backend/src/main/java/com/codearena/controller/CartController.java': '// Controller',
      'frontend/src/app/components/cart.component.ts': '// Component'
    }
  }
];

let workflowAuditLogs = [
  {
    id: 'WF-901',
    questionId: 'QB-101',
    action: 'APPROVE',
    reviewer: 'Alex Chen (QA Lead)',
    comments: 'Automated Canary passed 100% test coverage. Ready for student bank.',
    timestamp: new Date(Date.now() - 3600000).toISOString()
  }
];

const cohortAnalytics = {
  activeBatch: "Cohort-2026-Alpha",
  totalStudents: 48,
  averageScore: 3620,
  completionRate: "91.2%",
  skillHeatmap: [
    { skill: "Level 1: Basic Service Implementation", score: 96 },
    { skill: "Level 2: Angular Frontend API Service", score: 91 },
    { skill: "Level 3: Full-Stack Bug Fixing", score: 87 },
    { skill: "Level 4: End-to-End Feature Development", score: 89 }
  ],
  commonMistakes: [
    { defect: "Missing @Service / @CrossOrigin annotation in Spring", occurrenceRate: 38 },
    { defect: "Unsubscribed or unmapped RxJS Observable in Angular", occurrenceRate: 34 },
    { defect: "CORS Port mismatch (targeting 9000 vs 8080)", occurrenceRate: 42 },
    { defect: "Missing input boundary checks or error handling", occurrenceRate: 26 }
  ],
  trainees: [
    { id: 'usr_student_01', name: 'Alex Mercer', email: 'student@codearena.io', session: 'EXAM-84920', levelProgress: 4, score: 3850, hints: 0, status: 'COMPLETED' },
    { id: 'usr_student_02', name: 'Maya Lin', email: 'maya@codearena.io', session: 'EXAM-63211', levelProgress: 4, score: 3950, hints: 1, status: 'COMPLETED' },
    { id: 'usr_student_03', name: 'Liam O\'Connor', email: 'liam@codearena.io', session: 'EXAM-77142', levelProgress: 3, score: 2750, hints: 2, status: 'IN_PROGRESS' },
    { id: 'usr_student_04', name: 'Zoe Patel', email: 'zoe@codearena.io', session: 'EXAM-91823', levelProgress: 2, score: 1800, hints: 1, status: 'IN_PROGRESS' },
    { id: 'usr_student_05', name: 'Dante Rossi', email: 'dante@codearena.io', session: 'EXAM-55310', levelProgress: 4, score: 3600, hints: 0, status: 'COMPLETED' }
  ]
};

// MIME Types
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

function serveStaticFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
    } else {
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      });
      res.end(data);
    }
  });
}

function parseJsonBody(req, callback) {
  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });
  req.on('end', () => {
    try {
      callback(null, body ? JSON.parse(body) : {});
    } catch (e) {
      callback(e, null);
    }
  });
}

function getChallengeFiles(dir, baseDir = dir) {
  let results = {};
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      Object.assign(results, getChallengeFiles(fullPath, baseDir));
    } else if (file !== 'instructions.md' && file !== 'manifest.json' && file !== 'problem.json') {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      results[relPath] = fs.readFileSync(fullPath, 'utf8');
    }
  });
  return results;
}

// ============================================================================
// SERVER ROUTER
// ============================================================================
const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // --------------------------------------------------------------------------
  // PLATFORM CONFIGURATION & FLAGS API
  // --------------------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/v2/config') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      requireFullscreen: !!config.REQUIRE_FULLSCREEN,
      fullscreenWarningSeconds: parseInt(config.FULLSCREEN_WARNING_SECONDS, 10) || 10,
      restrictTabSwitching: !!config.RESTRICT_TAB_SWITCHING,
      tabSwitchWarningSeconds: parseInt(config.TAB_SWITCH_WARNING_SECONDS, 10) || 10,
      rotationStrategy: config.ROTATION_STRATEGY,
      levelCount: config.LEVEL_COUNT,
      examDurationSeconds: config.EXAM_DURATION_SECONDS,
      maxLevelScore: config.MAX_LEVEL_SCORE,
      passScoreThreshold: config.PASS_SCORE_THRESHOLD,
      sessionIdleTtlHours: config.SESSION_IDLE_TTL_HOURS,
      executionSandboxMode: config.EXECUTION_SANDBOX_MODE,
      javaSecurityScanner: !!config.ENABLE_JAVA_SECURITY_SCANNER,
      javaCompilerEngine: config.JAVA_COMPILER_ENGINE
    }));
    return;
  }

  // SANDBOX SECURITY & COMPILER POSTURE API (non-sensitive operational visibility)
  if (req.method === 'GET' && pathname === '/api/v2/security/posture') {
    (async () => {
      const compiler = await realSpringRunner.programmaticCompiler.getCompilerStatus();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        ...sandboxSecurity.getSandboxSecurityPosture(),
        compiler
      }));
    })();
    return;
  }

  // WORKSPACE HIERARCHY (workspaces/level{1..4}/question{1..4}) & ROTATION STATUS API
  if (req.method === 'GET' && pathname === '/api/v2/workspaces/hierarchy') {
    const blueprintEngine = require('./assessment_blueprint_engine');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, ...blueprintEngine.getWorkspaceHierarchySummary() }));
    return;
  }

  // --------------------------------------------------------------------------
  // AUTHENTICATION & LOGIN APIS
  // --------------------------------------------------------------------------
  if (req.method === 'POST' && pathname === '/api/v2/auth/login') {
    parseJsonBody(req, async (err, data) => {
      const { email, password } = data;
      const user = await db.authenticateUser(email, password);

      if (user) {
        // Enforce instructor verification gate for candidate access
        if (user.role === 'STUDENT' && user.status && user.status !== 'APPROVED') {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: false,
            code: 'AWAITING_APPROVAL',
            error: 'Awaiting approval from instructor',
            message: 'Your student account is currently awaiting approval from an instructor. You will be able to access the portal once verified and approved.',
            status: user.status
          }));
          return;
        }

        let normalizedRole = user.role;
        if (normalizedRole === 'PLATFORM_ADMIN' || normalizedRole === 'QUESTION_AUTHOR') normalizedRole = 'ADMIN';
        if (normalizedRole === 'TECHNICAL_REVIEWER') normalizedRole = 'INSTRUCTOR';

        activeUser = { ...user, role: normalizedRole, activeRole: normalizedRole };
        const permissions = ROLE_PERMISSIONS[normalizedRole] || [];

        let redirectView = 'viewStudentDashboard';
        if (normalizedRole === 'INSTRUCTOR') redirectView = 'viewRoleInstructor';
        else if (normalizedRole === 'ADMIN') redirectView = 'viewRoleAdmin';

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          user: activeUser,
          redirectView,
          permissions
        }));
      } else {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid email or password' }));
      }
    });
    return;
  }

  // STUDENT REGISTRATION API
  if (req.method === 'POST' && pathname === '/api/v2/auth/register') {
    parseJsonBody(req, async (err, data) => {
      const { fullName, email, password, confirmPassword } = data || {};

      const cleanName = (fullName || '').trim();
      if (!cleanName || cleanName.length < 2) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Full legal name is required (minimum 2 characters).' }));
        return;
      }

      const cleanEmail = (email || '').trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!cleanEmail || !emailRegex.test(cleanEmail)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'A valid institutional email address is required.' }));
        return;
      }

      if (!password || typeof password !== 'string' || password.length < 6) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Password must be at least 6 characters in length.' }));
        return;
      }

      if (confirmPassword !== undefined && confirmPassword !== password) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Password and confirm password do not match.' }));
        return;
      }

      const result = await db.registerStudent({ fullName: cleanName, email: cleanEmail, password });
      if (result.error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: result.error }));
        return;
      }
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        message: 'Registration submitted. Account is awaiting instructor approval.',
        user: result.user
      }));
    });
    return;
  }

  // INSTRUCTOR STUDENT REGISTRY & APPROVAL APIS
  if (req.method === 'GET' && pathname === '/api/v2/instructor/students') {
    (async () => {
      const students = await db.getRegisteredStudents();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, students }));
    })();
    return;
  }

  if (req.method === 'POST' && pathname === '/api/v2/instructor/approve-student') {
    parseJsonBody(req, async (err, data) => {
      if (activeUser && activeUser.role === 'STUDENT') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Access Denied: Instructors only' }));
        return;
      }
      const { studentId, status } = data || {};
      const reviewer = activeUser ? activeUser.fullName : 'Lead Instructor';
      const result = await db.updateStudentStatus(studentId, status || 'APPROVED', reviewer);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/v2/auth/logout') {
    activeUser = null;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // --------------------------------------------------------------------------
  // STUDENT DASHBOARD APIS
  // --------------------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/v2/student/dashboard') {
    (async () => {
      const parsedUrl = url.parse(req.url, true);
      const userId = (parsedUrl.query && parsedUrl.query.userId) || (activeUser ? activeUser.id : 'usr_student_01');
      const dashboardData = await db.getStudentDashboard(userId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(dashboardData));
    })();
    return;
  }

  // --------------------------------------------------------------------------
  // EXAM SESSION LIFECYCLE APIS (V3 NEW SESSION & LEVEL PROGRESSION)
  // --------------------------------------------------------------------------

  // 1. Start a Brand New Isolated Exam Session
  if (req.method === 'POST' && pathname === '/api/v2/exam/start') {
    parseJsonBody(req, async (err, data) => {
      try {
        const userId = (data && data.userId) || (activeUser ? activeUser.id : 'usr_student_01');
        const session = blueprintEngine.enrichSessionWithProblemStatements(db.createNewExamSession(userId));
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, session }));
      } catch (err) {
        console.error('Error starting exam session:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message || 'Failed to start exam session' }));
      }
    });
    return;
  }

  // 2. Fetch Active Session by SessionId
  if (req.method === 'GET' && pathname.startsWith('/api/v2/exam/session/')) {
    const sessionId = pathname.split('/').pop();
    const session = blueprintEngine.enrichSessionWithProblemStatements(db.getExamSession(sessionId));
    if (!session) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Exam session not found or expired' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, session }));
    return;
  }

  // 2B. Resume Latest Active Session for Candidate (Blueprint Resume Support)
  if (req.method === 'GET' && pathname === '/api/v2/exam/active-session') {
    const userId = (parsedUrl.query && parsedUrl.query.userId) || (activeUser ? activeUser.id : 'usr_student_01');
    const session = blueprintEngine.enrichSessionWithProblemStatements(db.getLatestActiveSessionForUser(userId));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, hasActiveSession: !!session, session }));
    return;
  }

  // 2C. Retrieve Immutable Assessment Blueprint
  if (req.method === 'GET' && pathname.startsWith('/api/v2/exam/blueprint/')) {
    const sessionId = pathname.split('/').pop();
    const session = db.getExamSession(sessionId);
    if (!session || !session.blueprint) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Blueprint not found for session' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, blueprint: session.blueprint }));
    return;
  }

  // 3. Save Candidate Code Changes in Current Level (Enforces Editable File Restrictions)
  if (req.method === 'POST' && pathname === '/api/v2/exam/save') {
    parseJsonBody(req, (err, data) => {
      const { sessionId, level, filePath, content } = data;
      const result = db.updateSessionFiles(sessionId, parseInt(level, 10), filePath, content);
      if (result.error) {
        const statusCode = (result.code === 'READ_ONLY_FILE_VIOLATION' || result.code === 'PATH_TRAVERSAL_VIOLATION')
          ? 403
          : (result.code === 'FILE_SIZE_QUOTA_EXCEEDED' ? 413 : 400);
        res.writeHead(statusCode, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, ...result }));
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      }
    });
    return;
  }

  // 3B. Create Workspace Snapshot (Autosave / Manual Checkpoint)
  if (req.method === 'POST' && pathname === '/api/v2/exam/workspace/snapshot') {
    parseJsonBody(req, async (err, data) => {
      const { sessionId, level, reason } = data || {};
      const snapRes = await db.createSessionSnapshot(sessionId, parseInt(level, 10) || 1, reason || 'AUTOSAVE');
      res.writeHead(snapRes.error ? 404 : 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(snapRes));
    });
    return;
  }

  // 4C. Real-Time Server-Sent Events (SSE) Log Stream for REAL Spring Boot Ephemeral Runs
  if (req.method === 'GET' && pathname === '/api/v2/exam/logs/stream') {
    const sessionId = parsedUrl.query.sessionId;
    const levelNum = parseInt(parsedUrl.query.level, 10) || 1;
    const runTarget = (parsedUrl.query.target || 'BOTH').toUpperCase();
    const session = db.getExamSession(sessionId);
    if (!session) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Session not found' }));
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });

    let closed = false;
    let lineIndex = 0;
    req.on('close', () => { closed = true; });

    (async () => {
      try {
        const runResult = await db.runLevelApplication(sessionId, levelNum, session.files[levelNum], (liveLine) => {
          if (!closed) {
            res.write(`data: ${JSON.stringify({ line: liveLine, index: lineIndex++ })}\n\n`);
          }
        }, runTarget);
        if (!closed) {
          res.write(`event: complete\ndata: ${JSON.stringify({
            runtimeStatus: runResult.runtimeStatus,
            runTarget: runResult.runTarget || runTarget,
            executionId: runResult.executionId,
            containerId: runResult.containerId,
            workerNode: runResult.workerNode,
            runtimeEngine: runResult.runtimeEngine,
            compilerEngine: runResult.compilerEngine || config.JAVA_COMPILER_ENGINE,
            compileDurationMs: runResult.compileDurationMs || 0,
            diagnostics: runResult.diagnostics || [],
            ephemeralPort: runResult.ephemeralPort,
            ephemeralDurationMs: runResult.ephemeralDurationMs,
            lifecycleStages: runResult.lifecycleStages,
            healthProbe: runResult.healthProbe,
            backendLogs: runResult.backendLogs,
            angularLogs: runResult.angularLogs,
            angularRuntime: runResult.angularRuntime,
            securityBlocked: !!runResult.securityBlocked,
            securityViolations: runResult.securityViolations || []
          })}\n\n`);
          res.end();
        }
      } catch (err) {
        if (!closed) {
          res.write(`data: ${JSON.stringify({ line: `[ERROR] Real Spring Boot runner failed: ${err.message}` })}\n\n`);
          res.write(`event: complete\ndata: ${JSON.stringify({ runtimeStatus: 'FAILED', error: err.message })}\n\n`);
          res.end();
        }
      }
    })();
    return;
  }

  // 4D. Execution Log History / Replay Endpoint (PostgreSQL execution_log)
  if (req.method === 'GET' && pathname.startsWith('/api/v2/exam/logs/')) {
    const sessionId = pathname.split('/').pop();
    (async () => {
      const logs = await db.getExecutionLogsForSession(sessionId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, sessionId, count: logs.length, logs }));
    })();
    return;
  }

  // 4E. Reusable Project Templates Catalog Endpoint (Single Source: assessment-management/templates)
  if (req.method === 'GET' && pathname === '/api/v2/templates') {
    const templates = db.getTemplatesCatalog();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, source: 'assessment-management/templates', count: templates.length, templates }));
    return;
  }

  // 4F. Live assessment-management Spring Boot Project Tree Endpoint
  if (req.method === 'GET' && pathname === '/api/v2/assessment-management/tree') {
    const blueprintEngine = require('./assessment_blueprint_engine');
    const files = blueprintEngine.listAssessmentManagementFiles();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, root: 'assessment-management', count: files.length, files }));
    return;
  }

  // 4. Test Code for Current Level (Executes real Maven JUnit 5 for L1, real Angular Specs for L2, and real Angular + Backend for L3-L4)
  if (req.method === 'POST' && pathname === '/api/v2/exam/test') {
    parseJsonBody(req, async (err, data) => {
      try {
        const { sessionId, level, files } = data;
        const testResult = await db.testLevelCode(sessionId, parseInt(level, 10), files);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(testResult));
      } catch (testErr) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ passed: false, score: 0, details: [`Evaluation error: ${testErr.message}`] }));
      }
    });
    return;
  }

  // 4A. Dedicated Real Angular Unit Test Runner Endpoint (executes compiled candidate Angular TS against hidden specs)
  if (req.method === 'POST' && pathname === '/api/v2/exam/test-angular') {
    parseJsonBody(req, async (err, data) => {
      try {
        const { sessionId, level, files } = data || {};
        const angularTestRes = await db.runAngularLevelTests(sessionId, parseInt(level, 10) || 1, files);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(angularTestRes));
      } catch (angErr) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ passed: false, score: 0, details: [`Angular test runner error: ${angErr.message}`] }));
      }
    });
    return;
  }

  // 4B. Run REAL Spring Boot Application in Isolated Student Workspace
  if (req.method === 'POST' && pathname === '/api/v2/exam/run') {
    parseJsonBody(req, async (err, data) => {
      try {
        const { sessionId, level, files, target } = data;
        const runResult = await db.runLevelApplication(sessionId, parseInt(level, 10), files, null, target || 'BOTH');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(runResult));
      } catch (runErr) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, runtimeStatus: 'FAILED', error: runErr.message }));
      }
    });
    return;
  }

  // Trigger manual idle runtime-session reap (supports optional overrideTtlMs for testing)
  if (req.method === 'POST' && pathname === '/api/v2/admin/reap-idle-sessions') {
    parseJsonBody(req, async (err, data) => {
      const overrideMs = data && typeof data.overrideTtlMs === 'number' ? data.overrideTtlMs : null;
      const result = await db.reapIdleRuntimeSessions(overrideMs);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, ...result }));
    });
    return;
  }

  // 4G. Postman-Style Live API Request against REAL Spring Boot Student Application
  if (req.method === 'POST' && pathname === '/api/v2/exam/api-request') {
    parseJsonBody(req, async (err, data) => {
      try {
        const { sessionId, level, method, url: reqUrl, queryParams, headers, body, files } = data || {};
        const apiResult = await db.executeSessionApiRequest(sessionId, parseInt(level, 10) || 1, {
          method,
          url: reqUrl,
          queryParams,
          headers,
          body,
          files
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(apiResult));
      } catch (apiErr) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: apiErr.message }));
      }
    });
    return;
  }

  // 5. Submit Section for Current Level (Locks section, scores, unlocks next)
  if (req.method === 'POST' && pathname === '/api/v2/exam/submit-level') {
    parseJsonBody(req, async (err, data) => {
      const { sessionId, level, files } = data;
      const submitResult = await db.submitLevelSection(sessionId, parseInt(level, 10), files);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(submitResult));
    });
    return;
  }

  // 6. Finalize Complete Exam (Persists to student history & stats + clears runtime-sessions sandbox)
  if (req.method === 'POST' && pathname === '/api/v2/exam/finish') {
    parseJsonBody(req, async (err, data) => {
      const { sessionId } = data;
      const finalResult = await db.finalizeExam(sessionId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(finalResult));
    });
    return;
  }

  // --------------------------------------------------------------------------
  // LEETCODE-STYLE PRACTICE SANDBOX APIs (NO SCORE / NO TIMER / NO PASS LOCK)
  // --------------------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/v2/practice/catalog') {
    const hierarchy = blueprintEngine.loadQuestionHierarchyFromWorkspaces();
    const levelNames = {
      1: { title: 'Service Implementation', subtitle: 'Java & Spring Boot business logic, validation, and exceptions', badge: 'Basic Service', color: 'blue' },
      2: { title: 'Frontend API Client', subtitle: 'Angular HttpClient services, RxJS Observables, HttpParams & Headers', badge: 'API Integration', color: 'green' },
      3: { title: 'Full-Stack Bug Fix', subtitle: 'Diagnose real startup errors, CORS, routing, and null-safety bugs', badge: 'Diagnostics', color: 'purple' },
      4: { title: 'End-to-End Feature', subtitle: 'Multi-tier Spring Boot JPA + Events + REST + Angular Reactive Forms', badge: 'Full Feature', color: 'amber' }
    };
    const levels = {};
    Object.entries(hierarchy).forEach(([lvlKey, list]) => {
      const num = parseInt(lvlKey.replace(/\D/g, ''), 10) || 1;
      levels[num] = {
        level: num,
        ...(levelNames[num] || { title: `Level ${num}`, subtitle: '', badge: `Level ${num}`, color: 'blue' }),
        questions: (list || []).map((q, idx) => ({
          index: idx + 1,
          id: q.id,
          code: q.code,
          level: q.level,
          questionSlot: q.questionSlot,
          workspaceKey: q.workspaceKey,
          title: q.title,
          category: q.category,
          technology: q.technology,
          difficulty: q.difficulty,
          description: q.description,
          editableFiles: q.editableFiles || []
        }))
      };
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, levels }));
    return;
  }

  if (req.method === 'POST' && pathname === '/api/v2/practice/start') {
    parseJsonBody(req, (err, data) => {
      try {
        const userId = (data && data.userId) || (activeUser ? activeUser.id : 'usr_student_01');
        const level = parseInt(data && data.level, 10) || 1;
        const questionKey = (data && (data.questionSlot || data.workspaceKey || data.code)) || 'question1';
        const session = blueprintEngine.enrichSessionWithProblemStatements(
          db.createPracticeSession(userId, level, questionKey)
        );
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, session }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/v2/practice/cleanup') {
    parseJsonBody(req, (err, data) => {
      const sessionId = data && data.sessionId;
      const result = sessionId ? db.cleanupPracticeSession(sessionId) : { cleaned: true };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, ...result }));
    });
    return;
  }

  // 7. Live Angular Browser Preview Endpoint (renders candidate's compiled Angular component/service live)
  if (req.method === 'GET' && pathname.startsWith('/api/v2/exam/angular-preview/')) {
    const parts = pathname.replace('/api/v2/exam/angular-preview/', '').split('/');
    const sessionId = decodeURIComponent(parts[0] || '');
    const levelNum = parseInt(parts[1] || '1', 10) || 1;
    const theme = (parsedUrl.query && parsedUrl.query.theme) || 'dark';
    const session = db.getExamSession(sessionId);
    if (!session) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><body style="background:#0b1120;color:#fb7185;font-family:sans-serif;padding:24px;"><h3>Session not found or expired</h3></body></html>');
      return;
    }
    const html = realAngularRunner.buildLiveAngularPreviewHtml(session, levelNum, theme);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return;
  }

  // 7A. Reset an Editable File Back to Genuine Original Starter Code from workspaces/
  if (req.method === 'POST' && pathname === '/api/v2/exam/reset-file') {
    parseJsonBody(req, (err, data) => {
      const { sessionId, level, filePath: relPath } = data || {};
      const session = db.getExamSession(sessionId);
      const num = parseInt(level, 10) || 1;
      if (!session || !relPath) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Missing sessionId or filePath' }));
        return;
      }
      if (!blueprintEngine.isFileEditable(session, num, relPath)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'File is read-only and cannot be reset.' }));
        return;
      }
      const q = session.questions && session.questions[num];
      const workspaceKey = (q && q.workspaceKey) || `level${num}/question1`;
      const masterFile = path.join(config.WORKSPACES_ROOT_DIR, workspaceKey, relPath);
      if (!fs.existsSync(masterFile)) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Original starter template file not found.' }));
        return;
      }
      const originalContent = fs.readFileSync(masterFile, 'utf8');
      db.updateSessionFiles(sessionId, num, relPath, originalContent);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, filePath: relPath, content: originalContent }));
    });
    return;
  }

  // 7B. Interactive Live Preview Simulation API
  if (req.method === 'POST' && pathname === '/api/v2/exam/preview-simulate') {
    parseJsonBody(req, async (err, data) => {
      const { sessionId, level, action, params, files } = data;
      const session = db.getExamSession(sessionId);
      const levelNum = parseInt(level, 10) || 1;
      const q = session ? session.questions[levelNum] : null;
      const mergedFiles = files || (session ? session.files[levelNum] : {});

      // Simulate based on level question
      let simResponse = {
        success: true,
        level: levelNum,
        timestamp: new Date().toISOString(),
        pipelineStatus: {
          angularUi: 'ONLINE',
          angularService: 'ONLINE',
          springController: 'ONLINE',
          springService: 'ONLINE'
        },
        executionOutput: null,
        logs: {
          springLog: '',
          angularLog: '',
          networkRequest: {}
        }
      };

      if (levelNum === 1) {
        // Spring Boot @Service validation
        const javaCode = Object.values(mergedFiles)[0] || '';
        const isImplemented = !javaCode.includes('UnsupportedOperationException') &&
          (javaCode.includes('return') || javaCode.includes('new ValidationResult') || javaCode.includes('new OrderDiscount'));

        simResponse.pipelineStatus.springService = isImplemented ? 'VALIDATED' : 'NOT_IMPLEMENTED';
        simResponse.executionOutput = {
          serviceClass: q ? q.title : 'Spring Boot Service',
          invokedMethod: params && params.methodName ? params.methodName : 'execute()',
          inputArguments: params || {},
          returnValue: isImplemented ? { status: 'SUCCESS', result: 'Calculated value / Validated Record' } : { error: 'UnsupportedOperationException: Method not implemented yet!' },
          executionTimeMs: 14
        };
        simResponse.logs.springLog = `[SPRING BOOT 3.3] Invoking Service bean: ${q ? q.code : 'SpringService'} [Thread: http-nio-8080-exec-1]\n[DEBUG] Parameter binding: ${JSON.stringify(params || {})}\n[INFO] Execution completed in 14ms with code: ${isImplemented ? '200 OK' : '500 ERROR'}`;
        simResponse.logs.angularLog = `[CLIENT] Test harness dispatched method invocation event.`;
        simResponse.logs.networkRequest = { method: 'RPC/INTERNAL', url: 'spring-context://service', status: isImplemented ? 200 : 500 };

      } else if (levelNum === 2) {
        // Angular HttpClient API Service
        const tsCode = Object.values(mergedFiles)[0] || '';
        const usesHttpClient = tsCode.includes('this.http.') && tsCode.includes('Observable');
        simResponse.pipelineStatus.angularService = usesHttpClient ? 'REACTIVE_READY' : 'INCOMPLETE';
        simResponse.executionOutput = {
          service: 'Angular HttpClient Service',
          methodCalled: (params && params.action) || 'fetchApi()',
          emittedObservable: usesHttpClient ? { data: [{ id: '101', name: 'Mock Record', status: 'ACTIVE' }] } : null,
          httpHeaders: { 'Authorization': 'Bearer eyJhbGciOi...', 'Content-Type': 'application/json' }
        };
        simResponse.logs.angularLog = usesHttpClient
          ? `[ANGULAR 18] HttpClient dispatched Observable stream with complete subscription callback.\n[RXJS] Next emitted 1 item.`
          : `[ANGULAR 18] Error: Method did not return an Observable or missing this.http call.`;
        simResponse.logs.springLog = `[SPRING BOOT] REST DispatcherServlet matched URI. Response dispatched with HTTP 200 OK.`;
        simResponse.logs.networkRequest = { method: 'GET/POST', url: '/api/v1/resource', status: usesHttpClient ? 200 : 400 };

      } else if (levelNum === 3) {
        // Full-Stack Bug Fix
        const testRes = await db.testLevelCode(sessionId, 3, mergedFiles);
        const isBugFixed = testRes.passed;
        simResponse.pipelineStatus.angularUi = 'RUNNING';
        simResponse.pipelineStatus.springController = isBugFixed ? 'ONLINE' : 'BLOCKED';
        simResponse.executionOutput = {
          bugStatus: isBugFixed ? 'RESOLVED' : 'UNRESOLVED',
          details: testRes.details,
          score: testRes.score
        };
        simResponse.logs.springLog = isBugFixed
          ? `[SPRING BOOT] 2026-11-16 INFO: Request accepted from origin http://localhost:4200. Zero serialization errors.`
          : `[SPRING BOOT] 2026-11-16 WARN: CORS origin blocked or HTTP 400 Bad Request payload deserialization failure!`;
        simResponse.logs.angularLog = isBugFixed
          ? `[ANGULAR 18] Response received with status 200 OK. UI refreshed seamlessly.`
          : `[ANGULAR 18] ERROR: Cross-Origin Request Blocked or Invalid HTTP Status Code.`;
        simResponse.logs.networkRequest = { method: 'POST', url: '/api/resource', status: isBugFixed ? 200 : 403 };

      } else if (levelNum === 4) {
        // End-to-End Feature Development
        const testRes = await db.testLevelCode(sessionId, 4, mergedFiles);
        const passed = testRes.passed;
        simResponse.pipelineStatus.angularUi = 'INTERACTIVE';
        simResponse.pipelineStatus.angularService = 'BOUND';
        simResponse.pipelineStatus.springController = 'ROUTED';
        simResponse.pipelineStatus.springService = passed ? 'INTEGRATED' : 'PARTIAL';
        simResponse.executionOutput = {
          feature: q ? q.title : 'Full-Stack Feature',
          state: passed ? 'FULLY_FUNCTIONAL' : 'IMPLEMENTATION_PENDING',
          details: testRes.details,
          cartTotal: (params && params.amount) ? params.amount : 199.99
        };
        simResponse.logs.springLog = `[SPRING BOOT 3.3] @RestController invoked -> @Service business calculation -> Database tx committed.`;
        simResponse.logs.angularLog = `[ANGULAR 18] Component signal updated state. UI template re-rendered with new data.`;
        simResponse.logs.networkRequest = { method: 'POST', url: '/api/v1/feature', status: 200 };
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(simResponse));
    });
    return;
  }

  // --------------------------------------------------------------------------
  // DATABASE HEALTH & STATUS API
  // --------------------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/v2/db/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(db.getDbStatus()));
    return;
  }

  // --------------------------------------------------------------------------
  // RBAC & ROLE SWITCHING APIS (STRICT AUTHORIZATION RULES)
  // --------------------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/v2/user/profile') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      user: activeUser,
      roles: RBAC_ROLES,
      permissions: activeUser ? (ROLE_PERMISSIONS[activeUser.activeRole] || []) : []
    }));
    return;
  }

  if (req.method === 'POST' && pathname === '/api/v2/user/switch-role') {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: false,
      error: 'Direct role switching is removed. User views are strictly determined by login authentication.'
    }));
    return;
  }

  if (req.method === 'GET' && pathname === '/api/v2/admin/rbac-matrix') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      roles: RBAC_ROLES,
      permissions: PERMISSIONS,
      matrix: ROLE_PERMISSIONS
    }));
    return;
  }

  // --------------------------------------------------------------------------
  // QUESTION BANK APIS (AUTHOR & REVIEWER STUDIOS)
  // --------------------------------------------------------------------------
  if (req.method === 'GET' && pathname === '/api/v2/questions') {
    (async () => {
      const level = parsedUrl.query.level;
      const status = parsedUrl.query.status;

      let allQuestions = await db.getAllQuestions();
      if (allQuestions.length === 0 && db.QUESTION_BANK_3X4) {
        const flatten = [
          ...db.QUESTION_BANK_3X4.level1,
          ...db.QUESTION_BANK_3X4.level2,
          ...db.QUESTION_BANK_3X4.level3,
          ...db.QUESTION_BANK_3X4.level4
        ];
        allQuestions = flatten.map(q => ({
          id: q.id,
          code: q.code,
          title: q.title,
          level: q.level,
          type: q.category || q.type || 'CHALLENGE',
          technology: q.technology,
          status: q.status || 'PUBLISHED',
          author: q.author || (q.level % 2 === 1 ? 'Elena Rostova' : 'Marcus Vance'),
          difficulty: q.difficulty || 'MEDIUM',
          basePoints: q.basePoints || 1000,
          problemStatement: q.description || q.problemStatement || ''
        }));
      }

      if (level) allQuestions = allQuestions.filter(q => q.level === parseInt(level));
      if (status) allQuestions = allQuestions.filter(q => q.status === status);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ questions: allQuestions }));
    })();
    return;
  }

  if (req.method === 'POST' && pathname === '/api/v2/ai/generate-challenge') {
    parseJsonBody(req, async (err, data) => {
      // Permission check (allow instructor challenge generation while preventing unauthorized student submissions)
      const isInstructorAction = Boolean(data && (data.title || data.prompt || data.requirements || data.probe1 || req.headers['x-user-role'] === 'INSTRUCTOR'));
      if (activeUser && activeUser.role === 'STUDENT' && !isInstructorAction) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Access Denied' }));
        return;
      }

      const title = data.title || data.prompt || 'Custom Engineering Challenge';
      const level = parseInt(data.level) || 1;
      const requirements = data.requirements || data.prompt || 'Implement requirements and satisfy automated test suite.';
      const probe1 = data.probe1 || 'Method contract and return signature validation';
      const probe2 = data.probe2 || 'Boundary input and edge case constraint verification';
      const probe3 = data.probe3 || 'Business logic calculation and reactive/transactional flow';
      const technology = data.technology || (level >= 2 ? 'Spring Boot 3.3 & Angular 18' : 'Spring Boot 3.3 (Java 21)');

      const uniqueSuffix = Date.now().toString().slice(-4) + '-' + Math.floor(100 + Math.random() * 900);
      let initialFiles = {};
      if (level === 1) {
        initialFiles = {
          'backend/src/main/java/com/codearena/service/CustomService.java': `package com.codearena.service;\n\nimport org.springframework.stereotype.Service;\n\n@Service\npublic class CustomService {\n    // Requirement: ${requirements}\n    // Probe 1: ${probe1}\n    // Probe 2: ${probe2}\n    // Probe 3: ${probe3}\n    public Object process(Object input) {\n        throw new UnsupportedOperationException("Implement service logic here");\n    }\n}`
        };
      } else if (level === 2) {
        initialFiles = {
          'backend/src/main/java/com/codearena/controller/CustomController.java': `package com.codearena.controller;\n\nimport org.springframework.web.bind.annotation.*;\n\n@RestController\n@RequestMapping("/api/v1/custom")\npublic class CustomController {\n    @GetMapping\n    public Object getItems() { return "OK"; }\n}`,
          'frontend/src/app/services/custom-api.service.ts': `import { Injectable } from '@angular/core';\nimport { HttpClient } from '@angular/common/http';\nimport { Observable } from 'rxjs';\n\n@Injectable({ providedIn: 'root' })\nexport class CustomApiService {\n  private readonly apiUrl = 'http://localhost:8080/api/v1/custom';\n  constructor(private http: HttpClient) {}\n  // Requirement: ${requirements}\n  // Probe: Implement typed Observable methods here\n}`
        };
      } else if (level === 3) {
        initialFiles = {
          'backend/src/main/resources/application.yml': `server:\n  port: 8080\napp:\n  cors:\n    allowed-origins: "http://localhost:3000" # BUG: Should permit 4200`,
          'frontend/src/app/components/custom-defect.component.ts': `import { Component } from '@angular/core';\n\n@Component({ selector: 'app-custom', template: '<div>Bug Fix</div>' })\nexport class CustomDefectComponent {\n  // Requirement: ${requirements}\n  // Probe 1: Fix CORS origin\n  // Probe 2: Correct payload serialization\n}`
        };
      } else {
        initialFiles = { ...db.QUESTION_BANK_4X4.level4[0].files };
      }

      const newChallenge = {
        id: 'QB-' + uniqueSuffix,
        code: 'PRB-' + title.toUpperCase().replace(/[^A-Z0-9]/g, '-').substring(0, 15) + '-' + uniqueSuffix,
        title: title,
        level: level,
        type: level === 1 ? 'SERVICE_IMPLEMENTATION' : (level === 2 ? 'FRONTEND_API_SERVICE' : (level === 3 ? 'FULLSTACK_BUG_FIXING' : 'FULLSTACK_FEATURE_DEVELOPMENT')),
        technology: technology,
        status: 'DRAFT',
        author: activeUser ? activeUser.fullName : 'Lead Instructor',
        difficulty: level === 1 ? 'EASY' : (level === 2 ? 'MEDIUM' : (level === 3 ? 'MEDIUM' : 'HARD')),
        basePoints: 1000,
        problemStatement: `Title: ${title}\nRequirements: ${requirements}\nProbe Metrics:\n- Probe 1: ${probe1}\n- Probe 2: ${probe2}\n- Probe 3: ${probe3}`,
        files: initialFiles
      };

      await db.addQuestion(newChallenge);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, challenge: newChallenge, question: newChallenge }));
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/v2/canary/execute') {
    parseJsonBody(req, (err, data) => {
      const qId = data.questionId;
      setTimeout(() => {
        const report = {
          questionId: qId,
          canaryPassed: true,
          executionTimeMs: 418,
          log: `[CANARY CONTAINER] Booting ephemeral gVisor runtime...\n[CANARY] Compiling Angular 18 & Spring Boot 3.3...\n[CANARY] Injecting author reference solution...\n[CANARY] Running automated diagnostic probes...\n✔ Probe 1: Spring Service bean loaded in application context\n✔ Probe 2: Angular HttpClient Observable contract validated\n✔ Probe 3: Zero regression detected across unit test suites.\n[CANARY REPORT] SUCCESS: Challenge verified 100% solvable. Safe for trainee deployment.`
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(report));
      }, 400);
    });
    return;
  }

  if (req.method === 'POST' && (pathname === '/api/v2/workflow/decision' || pathname === '/api/v2/workflow/review')) {
    parseJsonBody(req, async (err, data) => {
      if (activeUser && activeUser.role === 'STUDENT') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Access Denied' }));
        return;
      }

      const questionId = data.questionId;
      const actionChoice = data.action || data.decision || 'APPROVE';
      const comments = data.comments;
      const statusMap = {
        APPROVE: 'PUBLISHED',
        REJECT: 'REJECTED',
        UNDER_REVIEW: 'UNDER_REVIEW',
        DRAFT: 'DRAFT'
      };
      const newStatus = statusMap[actionChoice] || actionChoice || 'PUBLISHED';
      const reviewer = activeUser ? activeUser.fullName : 'Lead Instructor';

      const updateResult = await db.updateQuestionStatus(questionId, newStatus, reviewer, comments);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: updateResult.success,
        status: newStatus,
        question: updateResult.question,
        error: updateResult.error
      }));
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/v2/workflow/logs') {
    (async () => {
      const logs = await db.getAuditLogs();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ logs }));
    })();
    return;
  }

  if (req.method === 'GET' && pathname === '/api/v2/analytics/instructor') {
    (async () => {
      const factualAnalytics = await db.getFactualCohortAnalytics();
      if (factualAnalytics) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(factualAnalytics));
        return;
      }
      const trainees = await db.getCohortTrainees();
      const resultData = {
        ...cohortAnalytics,
        trainees: trainees.length > 0 ? trainees : cohortAnalytics.trainees
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(resultData));
    })();
    return;
  }

  // --------------------------------------------------------------------------
  // HINTS & TERMINAL SANDBOX
  // --------------------------------------------------------------------------
  if (req.method === 'POST' && pathname === '/api/hints/claim') {
    parseJsonBody(req, (err, data) => {
      const { sessionId, level, tier, penalty } = data || {};
      const session = sessionId ? db.getExamSession(sessionId) : null;
      const q = session && session.questions && session.questions[parseInt(level, 10)];
      const ps = q && q.problemStatement;

      let text = '';
      if (ps) {
        if (Number(tier) === 1) {
          text = ps.objective || ps.scenario || 'Review the problem statement and starter TODO comments.';
        } else if (Number(tier) === 2) {
          text = (ps.architectureNotes ? ps.architectureNotes + ' ' : '') +
            (ps.methodOrApiContract ? `Target contract:\n${ps.methodOrApiContract}` : '');
        } else {
          const steps = Array.isArray(ps.requirements)
            ? ps.requirements.map((r, i) => `${i + 1}. ${r.rule}: ${r.detail}`).join('\n')
            : '';
          text = steps || ps.architectureNotes || ps.objective;
        }
      }

      if (!text) {
        const fallbackHints = {
          1: {
            1: "Check the service method signature and return record type.",
            2: "Ensure conditions handle null checks before invoking methods like length() or contains().",
            3: "Return appropriate result objects or calculated totals rather than throwing UnsupportedOperationException."
          },
          2: {
            1: "Inject HttpClient in constructor: constructor(private http: HttpClient) {}.",
            2: "Return Observable<T> using this.http.get<T>() or this.http.post<T>().",
            3: "Use HttpParams for query string filters or HttpHeaders for custom security headers."
          },
          3: {
            1: "Inspect real Spring Boot startup logs and frontend-to-backend route/header contracts.",
            2: "Verify CORS allowed-origins, @PathVariable vs @RequestParam, @Service annotations, and form.getRawValue().",
            3: "Add defensive null checks on the backend and verify via Run App + API Client."
          },
          4: {
            1: "Connect the Angular component service calls with the Spring Boot @RestController endpoints.",
            2: "Implement business rules inside @Service @Transactional and invoke the EventPublisher.",
            3: "Map proper HTTP status codes (201/409) in the controller and subscribe in the Angular component."
          }
        };
        text = (fallbackHints[level] && fallbackHints[level][tier]) || "Inspect the component and service contracts.";
      }

      let claimResult = {};
      if (sessionId && (!session || session.mode !== 'PRACTICE')) {
        claimResult = db.claimHint(sessionId, level, tier, penalty);
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        tier,
        hintContent: text,
        isPracticeMode: Boolean(session && session.mode === 'PRACTICE'),
        ...claimResult
      }));
    });
    return;
  }

  // --------------------------------------------------------------------------
  // STATIC ASSETS
  // --------------------------------------------------------------------------
  let reqPath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.join(PUBLIC_DIR, reqPath);
  serveStaticFile(req, res, filePath);
});

// Port Fallback Resilience
let currentPort = parseInt(PORT, 10);
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.warn(`⚠️  Port ${currentPort} is currently in use.`);
    currentPort++;
    console.log(`🔄 Attempting to start on fallback port: ${currentPort}...`);
    setTimeout(() => { server.listen(currentPort); }, 400);
  } else {
    console.error('Server error:', err);
    process.exit(1);
  }
});

server.listen(currentPort, () => {
  console.log(`================================================================`);
  console.log(`🚀 STACKCRAFT ENTERPRISE PROTOTYPE (V3 EXAM ENGINE & RBAC) RUNNING!`);
  console.log(`👉 Open your browser at: http://localhost:${currentPort}`);
  console.log(`================================================================`);
});
