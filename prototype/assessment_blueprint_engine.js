/**
 * ENTERPRISE ASSESSMENT BLUEPRINT, HIERARCHY & ROTATION ENGINE
 *
 * All paths & policies are loaded exclusively from config.js (.env / platform.properties / process.env).
 *
 * Canonical Workspace Hierarchy under WORKSPACES_ROOT_DIR:
 *   workspaces/
 *     level1/ -> question1, question2, question3, question4
 *     level2/ -> question1, question2, question3, question4
 *     level3/ -> question1, question2, question3, question4
 *     level4/ -> question1, question2, question3, question4
 *
 * Ephemeral student session sandboxes are isolated under SESSIONS_RUNTIME_DIR
 * so master workspaces/level{1..4}/question{1..4} folders are NEVER mutated.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const sandboxSecurity = require('./sandbox_security');

const ASSESSMENT_MGMT_DIR = config.ASSESSMENT_MGMT_DIR;
const CANONICAL_TEMPLATES_DIR = config.TEMPLATES_DIR;
const BASE_SPRINGBOOT_DIR = config.BASE_SPRINGBOOT_TEMPLATE_DIR;
const WORKSPACES_ROOT_DIR = config.WORKSPACES_ROOT_DIR;
const SESSIONS_RUNTIME_DIR = config.SESSIONS_RUNTIME_DIR;

/**
 * Recursively collects all source files inside a question workspace directory (excluding question.json).
 */
function readQuestionFilesFromDir(questionDir, baseDir = questionDir) {
  const files = {};
  if (!fs.existsSync(questionDir)) return files;
  for (const entry of fs.readdirSync(questionDir, { withFileTypes: true })) {
    if (entry.name === 'target' || entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(questionDir, entry.name);
    if (entry.isDirectory()) {
      Object.assign(files, readQuestionFilesFromDir(full, baseDir));
    } else if (entry.name !== 'question.json') {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      files[rel] = fs.readFileSync(full, 'utf8');
    }
  }
  return files;
}

/**
 * Dynamically scans WORKSPACES_ROOT_DIR/level{1..N}/question* on disk and builds the live rotation pool.
 */
function loadQuestionHierarchyFromWorkspaces() {
  const hierarchy = {};
  const levelCount = config.LEVEL_COUNT || 4;

  for (let lvl = 1; lvl <= levelCount; lvl++) {
    const levelKey = `level${lvl}`;
    const levelDir = path.join(WORKSPACES_ROOT_DIR, levelKey);
    hierarchy[levelKey] = [];

    if (!fs.existsSync(levelDir)) continue;

    const qDirs = fs.readdirSync(levelDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && /^question\d+$/i.test(d.name))
      .sort((a, b) => {
        const na = parseInt(a.name.replace(/\D/g, ''), 10) || 0;
        const nb = parseInt(b.name.replace(/\D/g, ''), 10) || 0;
        return na - nb;
      });

    for (const qDirEntry of qDirs) {
      const qDir = path.join(levelDir, qDirEntry.name);
      const manifestPath = path.join(qDir, 'question.json');
      let meta = {};
      if (fs.existsSync(manifestPath)) {
        try { meta = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch (_) {}
      }
      const files = readQuestionFilesFromDir(qDir);
      const editableFiles = Array.isArray(meta.editableFiles) && meta.editableFiles.length
        ? meta.editableFiles
        : Object.keys(files);

      hierarchy[levelKey].push({
        id: meta.id || `L${lvl}-${qDirEntry.name.toUpperCase()}`,
        code: meta.code || `L${lvl}-${qDirEntry.name.toUpperCase()}`,
        level: lvl,
        questionSlot: qDirEntry.name,
        workspaceKey: `${levelKey}/${qDirEntry.name}`,
        workspaceDir: qDir,
        title: meta.title || `Level ${lvl} ${qDirEntry.name}`,
        category: meta.category || 'ASSESSMENT_CHALLENGE',
        technology: meta.technology || 'Spring Boot 4.1 & Angular 19',
        difficulty: meta.difficulty || 'MEDIUM',
        basePoints: meta.basePoints || config.MAX_LEVEL_SCORE || 1000,
        description: meta.description || '',
        problemStatement: meta.problemStatement || null,
        editableFiles,
        files
      });
    }
  }

  return hierarchy;
}

/**
 * Reads/persists the per-level rotation cursor in SESSIONS_RUNTIME_DIR/.rotation-state.json
 * so consecutive exam preparations rotate cleanly through question1 -> question2 -> question3 -> question4
 * for each level without polluting workspaces/.
 */
function getRotationStateFile() {
  fs.mkdirSync(SESSIONS_RUNTIME_DIR, { recursive: true });
  return path.join(SESSIONS_RUNTIME_DIR, '.rotation-state.json');
}

function loadRotationState() {
  const file = getRotationStateFile();
  if (!fs.existsSync(file)) {
    return { setCounter: 0, cursors: { 1: 0, 2: 0, 3: 0, 4: 0 } };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      setCounter: parsed.setCounter || 0,
      cursors: parsed.cursors || { 1: 0, 2: 0, 3: 0, 4: 0 }
    };
  } catch (_) {
    return { setCounter: 0, cursors: { 1: 0, 2: 0, 3: 0, 4: 0 } };
  }
}

function saveRotationState(state) {
  try {
    fs.writeFileSync(getRotationStateFile(), JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('Warning: unable to persist rotation cursor:', err.message);
  }
}

/**
 * Prepares a rotated 4-level assessment set directly from the workspaces/level{1..4}/question* hierarchy.
 * Supports configurable ROTATION_STRATEGY: ROUND_ROBIN (default), DETERMINISTIC_HASH, or RANDOM.
 */
function prepareRotatedAssessmentSet(studentId, fallbackPools = {}) {
  const hierarchy = loadQuestionHierarchyFromWorkspaces();
  const strategy = (config.ROTATION_STRATEGY || 'ROUND_ROBIN').toUpperCase();
  const levelCount = config.LEVEL_COUNT || 4;
  const rotState = loadRotationState();
  const seed = computeDeterministicSeed(studentId);

  const preparedSet = {};
  const rotationSummary = {};

  for (let lvl = 1; lvl <= levelCount; lvl++) {
    const levelKey = `level${lvl}`;
    const pool = (hierarchy[levelKey] && hierarchy[levelKey].length > 0)
      ? hierarchy[levelKey]
      : (fallbackPools[levelKey] || []);

    if (!pool.length) continue;

    let selectedIndex = 0;
    if (strategy === 'DETERMINISTIC_HASH') {
      const subHash = crypto.createHash('sha256').update(`${seed}:L${lvl}`).digest('hex');
      selectedIndex = parseInt(subHash.slice(0, 8), 16) % pool.length;
    } else if (strategy === 'RANDOM') {
      selectedIndex = Math.floor(Math.random() * pool.length);
    } else {
      // ROUND_ROBIN: rotates cleanly through question1 -> question2 -> question3 -> question4 for every level
      const currentCursor = rotState.cursors[lvl] || 0;
      selectedIndex = currentCursor % pool.length;
      rotState.cursors[lvl] = (currentCursor + 1) % pool.length;
    }

    const picked = pool[selectedIndex];
    preparedSet[lvl] = picked;
    rotationSummary[levelKey] = {
      selectedSlot: picked.questionSlot || `question${selectedIndex + 1}`,
      workspaceKey: picked.workspaceKey || `${levelKey}/question${selectedIndex + 1}`,
      questionId: picked.id,
      code: picked.code,
      poolSize: pool.length,
      rotationIndex: selectedIndex
    };
  }

  rotState.setCounter = (rotState.setCounter || 0) + 1;
  saveRotationState(rotState);

  return {
    setNumber: rotState.setCounter,
    strategy,
    preparedSet,
    rotationSummary
  };
}

/**
 * Safely reads a real project file directly from the configured assessment-management directory.
 */
function readCanonicalProjectFile(relPath) {
  const fullPath = path.join(ASSESSMENT_MGMT_DIR, relPath);
  if (fs.existsSync(fullPath)) {
    return fs.readFileSync(fullPath, 'utf8');
  }
  return null;
}

/**
 * Loads only essential read-only project context files (pom.xml / package.json)
 * matching the technologies present in the question workspace.
 * Internal runner files (CodeArenaWorkspaceApplication.java, base application.yml, schema.sql, angular.json)
 * are kept out of the student's exam explorer and injected automatically at compile/run time by real_springboot_runner.js.
 */
function loadRealProjectScaffold(levelNum, rawFiles = {}) {
  const scaffold = {};
  const filePaths = Object.keys(rawFiles || {});
  const hasBackend = filePaths.length === 0 || filePaths.some(fp => fp.startsWith('backend/'));
  const hasFrontend = filePaths.some(fp => fp.startsWith('frontend/'));

  if (hasBackend) {
    const pomPath = path.join(BASE_SPRINGBOOT_DIR, 'pom.xml');
    if (fs.existsSync(pomPath)) scaffold['backend/pom.xml'] = fs.readFileSync(pomPath, 'utf8');
  }

  if (hasFrontend) {
    const ngStarterDir = path.join(CANONICAL_TEMPLATES_DIR, 'angular-template', 'starter');
    const pkgPath = path.join(ngStarterDir, 'package.json');
    if (fs.existsSync(pkgPath)) scaffold['frontend/package.json'] = fs.readFileSync(pkgPath, 'utf8');
  }

  return scaffold;
}

function computeDeterministicSeed(studentId, assessmentCode = 'FS-ENT-2026') {
  return crypto
    .createHash('sha256')
    .update(`${String(studentId || 'student')}:${assessmentCode}`)
    .digest('hex');
}

function selectDeterministicVariant(pool, seedHex, levelNum) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  const subHash = crypto
    .createHash('sha256')
    .update(`${seedHex}:L${levelNum}`)
    .digest('hex');
  const numeric = parseInt(subHash.slice(0, 8), 16);
  return pool[numeric % pool.length];
}

function hydrateFullApplicationWorkspace(levelNum, question) {
  const rawFiles = (question && question.files) ? { ...question.files } : {};
  const editableFiles = Array.isArray(question && question.editableFiles) && question.editableFiles.length > 0
    ? [...question.editableFiles]
    : Object.keys(rawFiles);

  const hydratedFiles = {};
  Object.entries(rawFiles).forEach(([fp, content]) => {
    hydratedFiles[fp] = content;
  });

  const scaffoldFiles = loadRealProjectScaffold(levelNum, rawFiles);
  const readOnlyFiles = [];

  Object.entries(scaffoldFiles).forEach(([fp, content]) => {
    if (!(fp in hydratedFiles)) {
      hydratedFiles[fp] = content;
    }
    if (!editableFiles.includes(fp)) {
      readOnlyFiles.push(fp);
    }
  });

  Object.keys(rawFiles).forEach(fp => {
    if (!editableFiles.includes(fp) && !readOnlyFiles.includes(fp)) {
      readOnlyFiles.push(fp);
    }
  });

  return {
    files: hydratedFiles,
    editableFiles,
    readOnlyFiles,
    workspaceKey: question && question.workspaceKey ? question.workspaceKey : `level${levelNum}/question1`,
    sourceRepository: 'assessment-management'
  };
}

function generateImmutableBlueprint(studentId, sessionId, questionsMap, editableMap, readOnlyMap, rotationMeta = {}) {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const seed = computeDeterministicSeed(studentId);
  const shortSig = crypto
    .createHash('sha256')
    .update(`${sessionId}:${studentId}:${seed}`)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();

  const blueprintId = `BP-${ymd}-${shortSig.slice(0, 6)}`;
  const sessionCode = `SESSION-${ymd}-${sessionId.replace(/[^0-9]/g, '').slice(-4).padStart(4, '0')}`;

  const levelCount = config.LEVEL_COUNT || 4;
  const levels = [];
  for (let lvl = 1; lvl <= levelCount; lvl++) {
    const q = questionsMap[lvl] || {};
    levels.push({
      level: lvl,
      workspaceKey: q.workspaceKey || `level${lvl}/question1`,
      questionSlot: q.questionSlot || 'question1',
      questionId: q.id || `L${lvl}-Q1`,
      questionCode: q.code || `Q-${lvl}`,
      title: q.title || `Level ${lvl} Challenge`,
      templateId: resolveTemplateIdForLevel(lvl),
      templateVersion: '2.0.0',
      editableFiles: editableMap[lvl] || [],
      readOnlyFiles: readOnlyMap[lvl] || [],
      evaluationStrategy: resolveEvaluationStrategy(lvl)
    });
  }

  return {
    blueprintId,
    sessionCode,
    sessionId,
    studentId,
    immutable: true,
    rotationSetNumber: rotationMeta.setNumber || 1,
    rotationStrategy: rotationMeta.strategy || config.ROTATION_STRATEGY,
    deterministicSeed: seed.slice(0, 16),
    integrityHash: shortSig,
    navigationStrategy: 'SEQUENTIAL_LEVEL_LOCKING',
    runtimeModel: 'EPHEMERAL_ON_DEMAND',
    workspacesRoot: WORKSPACES_ROOT_DIR,
    durationSeconds: config.EXAM_DURATION_SECONDS || 2700,
    createdAt: now.toISOString(),
    levels
  };
}

function resolveTemplateIdForLevel(levelNum) {
  switch (parseInt(levelNum, 10)) {
    case 1: return 'java-validation-template';
    case 2: return 'angular-template';
    case 3: return 'debugging-template';
    case 4: return 'feature-template';
    default: return 'springboot-template';
  }
}

function resolveEvaluationStrategy(levelNum) {
  switch (parseInt(levelNum, 10)) {
    case 1: return 'HIDDEN_JUNIT_TESTS';
    case 2: return 'ANGULAR_CONTRACT_VALIDATION';
    case 3: return 'RUNTIME_HEALTH_AND_DIAGNOSTICS';
    case 4: return 'FULLSTACK_INTEGRATION_SUITE';
    default: return 'HIDDEN_JUNIT_TESTS';
  }
}

function isFileEditable(session, levelNum, filePath) {
  if (!session || !filePath) return false;
  const num = parseInt(levelNum, 10);

  const forbiddenPatterns = ['hidden-tests/', 'assessment.json', 'question.json', '.git/', '..'];
  if (forbiddenPatterns.some(pat => filePath.includes(pat))) {
    return false;
  }

  if (session.editableFiles && Array.isArray(session.editableFiles[num])) {
    return session.editableFiles[num].includes(filePath);
  }

  const readOnlyDefaults = [
    'backend/pom.xml',
    'backend/src/main/resources/schema.sql',
    'backend/src/main/java/com/codearena/CodeArenaWorkspaceApplication.java',
    'frontend/package.json',
    'frontend/angular.json'
  ];
  if (readOnlyDefaults.includes(filePath)) return false;
  return true;
}

function syncWorkspaceToDisk(sessionSandboxRoot, levelNum, filesObj) {
  if (!sessionSandboxRoot || !filesObj) return;
  const levelDir = path.join(sessionSandboxRoot, `level${levelNum}`);
  fs.mkdirSync(levelDir, { recursive: true });
  Object.entries(filesObj).forEach(([relPath, content]) => {
    try {
      const fullPath = sandboxSecurity.resolveSafePath(levelDir, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, String(content || ''), 'utf8');
    } catch (_) {
      // Reject any path traversal or illegal escape silently during bulk sync
    }
  });
  return levelDir;
}

function syncSingleFileToDisk(sessionSandboxRoot, levelNum, relPath, content) {
  if (!sessionSandboxRoot || !relPath) return;
  const levelDir = path.join(sessionSandboxRoot, `level${levelNum}`);
  const fullPath = sandboxSecurity.resolveSafePath(levelDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, String(content || ''), 'utf8');
}

function createWorkspaceSnapshot(sessionSandboxRoot, sessionId, levelNum, filesObj, reason = 'AUTOSAVE') {
  if (!sessionSandboxRoot) return null;
  const snapId = `SNAP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const snapDir = path.join(sessionSandboxRoot, '.snapshots');
  fs.mkdirSync(snapDir, { recursive: true });
  const payload = {
    snapshotId: snapId,
    sessionId,
    levelNum,
    reason,
    createdAt: new Date().toISOString(),
    files: filesObj
  };
  fs.writeFileSync(path.join(snapDir, `${snapId}.json`), JSON.stringify(payload, null, 2), 'utf8');
  return { snapshotId: snapId, reason, createdAt: payload.createdAt };
}

function listAssessmentManagementFiles(dir = ASSESSMENT_MGMT_DIR, base = ASSESSMENT_MGMT_DIR) {
  let out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'target' || entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out = out.concat(listAssessmentManagementFiles(full, base));
    } else {
      out.push(path.relative(base, full).replace(/\\/g, '/'));
    }
  }
  return out;
}

function getWorkspaceHierarchySummary() {
  const hierarchy = loadQuestionHierarchyFromWorkspaces();
  const rotState = loadRotationState();
  const summary = {};
  Object.entries(hierarchy).forEach(([lvlKey, items]) => {
    summary[lvlKey] = items.map(q => ({
      slot: q.questionSlot,
      workspaceKey: q.workspaceKey,
      id: q.id,
      code: q.code,
      title: q.title,
      editableFiles: q.editableFiles
    }));
  });
  return {
    workspacesRoot: WORKSPACES_ROOT_DIR,
    sessionsRuntimeDir: SESSIONS_RUNTIME_DIR,
    rotationStrategy: config.ROTATION_STRATEGY,
    setCounter: rotState.setCounter,
    nextCursors: rotState.cursors,
    levels: summary
  };
}

function enrichSessionWithProblemStatements(session) {
  if (!session || !session.questions) return session;
  const hierarchy = loadQuestionHierarchyFromWorkspaces();
  const byCode = {};
  const byWorkspaceKey = {};
  Object.values(hierarchy).forEach(list => {
    (list || []).forEach(q => {
      if (q.code) byCode[q.code] = q;
      if (q.workspaceKey) byWorkspaceKey[q.workspaceKey] = q;
    });
  });

  Object.keys(session.questions).forEach(lvl => {
    const q = session.questions[lvl];
    if (!q) return;
    const match = (q.workspaceKey && byWorkspaceKey[q.workspaceKey]) || (q.code && byCode[q.code]);
    if (match && match.problemStatement) {
      q.problemStatement = match.problemStatement;
      if (match.description) q.description = match.description;
      if (!q.workspaceKey && match.workspaceKey) q.workspaceKey = match.workspaceKey;
      if (!q.questionSlot && match.questionSlot) q.questionSlot = match.questionSlot;
    }
  });
  return session;
}

module.exports = {
  ASSESSMENT_MGMT_DIR,
  CANONICAL_TEMPLATES_DIR,
  WORKSPACES_ROOT_DIR,
  SESSIONS_RUNTIME_DIR,
  loadQuestionHierarchyFromWorkspaces,
  prepareRotatedAssessmentSet,
  enrichSessionWithProblemStatements,
  getWorkspaceHierarchySummary,
  readCanonicalProjectFile,
  loadRealProjectScaffold,
  listAssessmentManagementFiles,
  computeDeterministicSeed,
  selectDeterministicVariant,
  hydrateFullApplicationWorkspace,
  generateImmutableBlueprint,
  resolveTemplateIdForLevel,
  resolveEvaluationStrategy,
  isFileEditable,
  syncWorkspaceToDisk,
  syncSingleFileToDisk,
  createWorkspaceSnapshot
};
