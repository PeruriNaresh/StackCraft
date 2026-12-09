/**
 * STACKCRAFT ENTERPRISE ASSESSMENT PLATFORM CONFIGURATION LOADER
 *
 * Precedence (highest -> lowest):
 *   1. OS Environment Variables (process.env)
 *   2. prototype/.env
 *   3. prototype/platform.properties
 *   4. Safe built-in defaults
 *
 * All filesystem paths are resolved cleanly relative to prototype/ unless absolute.
 */
const fs = require('fs');
const path = require('path');

function parseKeyValueFile(filePath) {
  const map = {};
  if (!fs.existsSync(filePath)) return map;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

const propsFile = parseKeyValueFile(path.join(__dirname, 'platform.properties'));
const envFile = parseKeyValueFile(path.join(__dirname, '.env'));

function getStr(envKey, propKey, fallback = '') {
  if (process.env[envKey] !== undefined && process.env[envKey] !== '') return process.env[envKey];
  if (envFile[envKey] !== undefined && envFile[envKey] !== '') return envFile[envKey];
  if (propKey && propsFile[propKey] !== undefined && propsFile[propKey] !== '') return propsFile[propKey];
  return fallback;
}

function getInt(envKey, propKey, fallback) {
  const raw = getStr(envKey, propKey, '');
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

function getFloat(envKey, propKey, fallback) {
  const raw = getStr(envKey, propKey, '');
  const n = parseFloat(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function getBool(envKey, propKey, fallback) {
  const raw = getStr(envKey, propKey, '').toLowerCase();
  if (raw === 'true' || raw === '1' || raw === 'yes') return true;
  if (raw === 'false' || raw === '0' || raw === 'no') return false;
  return fallback;
}

function resolvePathCfg(envKey, propKey, fallbackRel) {
  const raw = getStr(envKey, propKey, fallbackRel);
  if (!raw) return '';
  return path.isAbsolute(raw) ? raw : path.resolve(__dirname, raw);
}

const config = {
  // Server
  HOST: getStr('HOST', 'server.host', '0.0.0.0'),
  PORT: getInt('PORT', 'server.port', 3000),

  // PostgreSQL Database
  PGHOST: getStr('PGHOST', 'db.host', 'localhost'),
  PGPORT: getInt('PGPORT', 'db.port', 5432),
  PGUSER: getStr('PGUSER', 'db.user', 'postgres'),
  PGPASSWORD: getStr('PGPASSWORD', 'db.password', 'PgLocal#84River!'),
  PGDATABASE: getStr('PGDATABASE', 'db.name', 'stackcraft'),
  PG_POOL_MAX: getInt('PG_POOL_MAX', 'db.pool.max', 20),
  PG_IDLE_TIMEOUT_MS: getInt('PG_IDLE_TIMEOUT_MS', 'db.pool.idleTimeoutMs', 30000),
  PG_CONN_TIMEOUT_MS: getInt('PG_CONN_TIMEOUT_MS', 'db.pool.connectionTimeoutMs', 5000),

  // Configurable Directory Paths
  ASSESSMENT_MGMT_DIR: resolvePathCfg('ASSESSMENT_MGMT_DIR', 'paths.assessmentManagement', '../assessment-management'),
  TEMPLATES_DIR: resolvePathCfg('TEMPLATES_DIR', 'paths.templates', '../assessment-management/templates'),
  BASE_SPRINGBOOT_TEMPLATE_DIR: resolvePathCfg('BASE_SPRINGBOOT_TEMPLATE_DIR', 'paths.springbootWorkspaceBase', '../assessment-management/templates/springboot-workspace-base'),
  HIDDEN_TESTS_DIR: resolvePathCfg('HIDDEN_TESTS_DIR', 'paths.hiddenTests', '../assessment-management/hidden-tests'),
  WORKSPACES_ROOT_DIR: resolvePathCfg('WORKSPACES_ROOT_DIR', 'paths.workspacesRoot', './workspaces'),
  SESSIONS_RUNTIME_DIR: resolvePathCfg('SESSIONS_RUNTIME_DIR', 'paths.sessionsRuntime', './runtime-sessions'),
  PUBLIC_DIR: resolvePathCfg('PUBLIC_DIR', 'paths.publicDir', './public'),

  // Configurable Tooling & Ephemeral JVM Runtime
  JAVA_HOME_PATH: getStr('JAVA_HOME_PATH', 'runtime.javaHome', ''),
  MAVEN_BIN_PATH: getStr('MAVEN_BIN_PATH', 'runtime.mavenBin', ''),
  JAVA_COMPILER_ENGINE: getStr('JAVA_COMPILER_ENGINE', 'runtime.javaCompilerEngine', 'JAVAC_CLI').toUpperCase(),
  JAVA_COMPILER_DAEMON_PORT: getInt('JAVA_COMPILER_DAEMON_PORT', 'runtime.javaCompilerDaemonPort', 3099),
  JAVA_COMPILER_DAEMON_HEAP_MB: getInt('JAVA_COMPILER_DAEMON_HEAP_MB', 'runtime.javaCompilerDaemonHeapMb', 256),
  JVM_MAX_HEAP_MB: getInt('JVM_MAX_HEAP_MB', 'runtime.jvmMaxHeapMb', 384),
  RUN_TIMEOUT_MS: getInt('RUN_TIMEOUT_MS', 'runtime.runTimeoutMs', 20000),
  CORS_DEFAULT_ORIGINS: getStr('CORS_DEFAULT_ORIGINS', 'runtime.corsDefaultOrigins', 'http://localhost:4200'),
  SESSION_IDLE_TTL_HOURS: getFloat('SESSION_IDLE_TTL_HOURS', 'runtime.sessionIdleTtlHours', 2),
  SESSION_CLEANUP_INTERVAL_MS: getInt('SESSION_CLEANUP_INTERVAL_MS', 'runtime.sessionCleanupIntervalMs', 60000),

  // Assessment Rotation & Scoring Policies
  LEVEL_COUNT: getInt('LEVEL_COUNT', 'assessment.levelCount', 4),
  ROTATION_STRATEGY: getStr('ROTATION_STRATEGY', 'assessment.rotationStrategy', 'ROUND_ROBIN'),
  EXAM_DURATION_SECONDS: getInt('EXAM_DURATION_SECONDS', 'assessment.durationSeconds', 2700),
  MAX_LEVEL_SCORE: getInt('MAX_LEVEL_SCORE', 'assessment.maxLevelScore', 1000),
  PASS_SCORE_THRESHOLD: getInt('PASS_SCORE_THRESHOLD', 'assessment.passScoreThreshold', 2800),

  // Proctoring Flags
  REQUIRE_FULLSCREEN: getBool('REQUIRE_FULLSCREEN', 'proctoring.requireFullscreen', true),
  FULLSCREEN_WARNING_SECONDS: getInt('FULLSCREEN_WARNING_SECONDS', 'proctoring.fullscreenWarningSeconds', 10),
  RESTRICT_TAB_SWITCHING: getBool('RESTRICT_TAB_SWITCHING', 'proctoring.restrictTabSwitching', true),
  TAB_SWITCH_WARNING_SECONDS: getInt('TAB_SWITCH_WARNING_SECONDS', 'proctoring.tabSwitchWarningSeconds', 10),

  // Execution Sandbox & Code Security Policies
  EXECUTION_SANDBOX_MODE: getStr('EXECUTION_SANDBOX_MODE', 'security.executionSandboxMode', 'LOCAL').toUpperCase(),
  ENABLE_JAVA_SECURITY_SCANNER: getBool('ENABLE_JAVA_SECURITY_SCANNER', 'security.enableJavaSecurityScanner', true),
  SANDBOX_MAX_FILE_BYTES: getInt('SANDBOX_MAX_FILE_BYTES', 'security.maxFileBytes', 262144),
  SANDBOX_DOCKER_IMAGE: getStr('SANDBOX_DOCKER_IMAGE', 'security.dockerImage', 'eclipse-temurin:25-jdk'),
  SANDBOX_DOCKER_CPUS: getFloat('SANDBOX_DOCKER_CPUS', 'security.dockerCpus', 1),
  SANDBOX_DOCKER_MEMORY_MB: getInt('SANDBOX_DOCKER_MEMORY_MB', 'security.dockerMemoryMb', 512),
  SANDBOX_DOCKER_PIDS_LIMIT: getInt('SANDBOX_DOCKER_PIDS_LIMIT', 'security.dockerPidsLimit', 64)
};

module.exports = config;
