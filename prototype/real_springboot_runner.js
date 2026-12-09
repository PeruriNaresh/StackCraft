/**
 * REAL SPRING BOOT & MAVEN EPHEMERAL EXECUTION ENGINE
 *
 * Zero fabricated logs or mock string appends.
 * When a student clicks RUN or SUBMIT:
 *  1. Clones the real Spring Boot 4.1.0 project from ../assessment-management/templates/springboot-workspace-base/
 *     into the student's isolated workspace folder: workspaces/{studentId}/{sessionId}/level-{n}/backend
 *  2. Overlays the student's actual edited Java / application.yml files into that workspace
 *  3. Compiles with REAL javac / Apache Maven 3.9.16 (OpenJDK 25)
 *  4. On RUN: Spawns the REAL Spring Boot application process on an ephemeral port (8100-8999),
 *     captures REAL stdout/stderr (authentic Spring Boot ASCII banner, Tomcat boot, javac/BeanCreation errors),
 *     probes the REAL http://127.0.0.1:<port>/api/health endpoint (and CORS preflight if applicable),
 *     and terminates the ephemeral JVM process tree immediately after verification (zero idle JVMs!).
 *  5. On SUBMIT: Injects the real hidden JUnit 5 test class from ../assessment-management/hidden-tests/,
 *     executes REAL `mvn -o test`, parses `target/surefire-reports/TEST-*.xml`, and cleans up the hidden test.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn, execSync } = require('child_process');
const config = require('./config');
const realAngularRunner = require('./real_angular_runner');
const sandboxSecurity = require('./sandbox_security');
const programmaticCompiler = require('./programmatic_compiler_client');

const ASSESSMENT_MGMT_DIR = config.ASSESSMENT_MGMT_DIR;
const BASE_SPRINGBOOT_TEMPLATE = config.BASE_SPRINGBOOT_TEMPLATE_DIR;
const HIDDEN_TESTS_DIR = config.HIDDEN_TESTS_DIR;

// Resolve real JDK (JAVA_HOME) & Apache Maven binary from config (.env / platform.properties) with auto-discovery fallback
function detectJavaAndMaven() {
  const candidatesJava = [
    config.JAVA_HOME_PATH,
    process.env.STACKCRAFT_JAVA_HOME,
    process.env.JAVA_HOME
  ].filter(Boolean);

  let javaHome = null;
  for (const dir of candidatesJava) {
    const exe = path.join(dir, 'bin', process.platform === 'win32' ? 'javac.exe' : 'javac');
    if (fs.existsSync(exe)) {
      javaHome = dir;
      break;
    }
  }

  let mvnBin = (config.MAVEN_BIN_PATH && fs.existsSync(config.MAVEN_BIN_PATH)) ? config.MAVEN_BIN_PATH : null;
  if (!mvnBin) {
    const wrapperBase = path.join(process.env.USERPROFILE || process.env.HOME || '', '.m2', 'wrapper', 'dists');
    if (fs.existsSync(wrapperBase)) {
      const found = findFileRecursive(wrapperBase, process.platform === 'win32' ? 'mvn.cmd' : 'mvn', 4);
      if (found) mvnBin = found;
    }
  }
  if (!mvnBin) {
    mvnBin = process.platform === 'win32' ? 'mvn.cmd' : 'mvn';
  }

  return {
    javaHome,
    javaBin: javaHome ? path.join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java',
    javacBin: javaHome ? path.join(javaHome, 'bin', process.platform === 'win32' ? 'javac.exe' : 'javac') : 'javac',
    mvnBin,
    available: Boolean(javaHome)
  };
}

function findFileRecursive(dir, targetName, maxDepth, depth = 0) {
  if (depth > maxDepth || !fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === targetName.toLowerCase()) return full;
    if (entry.isDirectory()) {
      const hit = findFileRecursive(full, targetName, maxDepth, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

const RUNTIME_ENV = detectJavaAndMaven();

function buildChildEnv(backendDir = null) {
  const isolatedTmp = backendDir ? path.join(backendDir, '.tmp') : null;
  return sandboxSecurity.buildSanitizedChildEnv(RUNTIME_ENV.javaHome, isolatedTmp);
}

/**
 * Translates host runtime-classpath.txt entries pointing into `.m2/repository/`
 * into Linux container paths under `/m2repo/` for hardened Docker execution.
 */
function buildDockerClasspath(depClasspath) {
  if (!depClasspath) return '';
  const entries = depClasspath.split(/[;:](?![\\/])/).filter(Boolean);
  const mapped = [];
  for (const raw of entries) {
    const norm = raw.replace(/\\/g, '/');
    const marker = '/.m2/repository/';
    const idx = norm.toLowerCase().indexOf(marker);
    if (idx !== -1) {
      mapped.push('/m2repo/' + norm.slice(idx + marker.length));
    }
  }
  return mapped.join(':');
}

/**
 * Separates student console output (System.out.println / System.err.println) and
 * full Java runtime exception stack traces from Spring Boot framework startup logs.
 */
function isSpringFrameworkLine(line) {
  return /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}/.test(line)
    || /^(\s*\.\s+____|\s*\/\\\\\s+\/|\s*\(\s*\(\s*\)|\s*\\\\\/|\s*'\s*\||^\s*::\s*Spring Boot)/.test(line)
    || /^\[(MAVEN-BUILD|RUNTIME|HTTP-PROBE|HTTP-REQ|HTTP-RES|SECURITY-GUARD|SANDBOX-ERROR)\]/.test(line);
}

function isStackTraceOrExceptionLine(line) {
  return /^\[RUNTIME-EXCEPTION\]/.test(line)
    || /^\s+at\s+[\w.$]+\([\w.$-]+(?::\d+)?\)/.test(line)
    || /^\s+at\s+[\w.$/-]+\/[\w.$]+/.test(line)
    || /^\s+at\s+[\w.$]+\(/.test(line)
    || /^\s*Caused by:\s+/.test(line)
    || /^\s*\.\.\.\s+\d+\s+(?:more|common frames omitted)/.test(line)
    || /^[a-zA-Z0-9_$.]+(?:Exception|Error)(?::.*)?$/.test(line.trim());
}

function annotateAndExtractRuntimeDiagnostics(rawEntries) {
  const formattedLines = [];
  const consoleLogs = [];
  const stackTraceLines = [];
  let inStackTrace = false;

  for (const entry of rawEntries) {
    const rawLine = typeof entry === 'string' ? entry : entry.line;
    const isPostBoot = typeof entry === 'object' ? !!entry.postBoot : false;
    const stream = typeof entry === 'object' ? (entry.stream || 'stdout') : 'stdout';
    if (rawLine === undefined || rawLine === null) continue;
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (isStackTraceOrExceptionLine(rawLine)) {
      inStackTrace = true;
      stackTraceLines.push(rawLine);
      formattedLines.push(rawLine);
      continue;
    }

    if (inStackTrace && (/^\s+/.test(rawLine) || trimmed.startsWith('Suppressed:'))) {
      stackTraceLines.push(rawLine);
      formattedLines.push(rawLine);
      continue;
    }

    inStackTrace = false;

    if (isPostBoot && !isSpringFrameworkLine(rawLine)) {
      const tagged = stream === 'stderr' ? `[CONSOLE:ERR] ${rawLine}` : `[CONSOLE] ${rawLine}`;
      consoleLogs.push(tagged);
      formattedLines.push(tagged);
    } else {
      formattedLines.push(rawLine);
    }
  }

  return {
    formattedLines,
    consoleLogs,
    stackTrace: stackTraceLines.join('\n'),
    stackTraceLines,
    hasException: stackTraceLines.length > 0
  };
}

function stopDockerContainer(containerName) {
  if (!containerName) return;
  try {
    execSync(`docker rm -f ${containerName}`, { stdio: 'ignore', timeout: 5000 });
  } catch (_) {}
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function copyDirSync(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === 'target' || entry.name === '.git') continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Prepares an isolated real Spring Boot Maven project inside workspaces/{studentId}/{sessionId}/level-{n}/backend
 * by cloning the base Spring Boot project and overlaying the student's edited files.
 */
function prepareStudentSpringBootWorkspace(workspaceRoot, levelNum, filesMap) {
  const backendDir = path.join(workspaceRoot, `level${levelNum}`, 'backend');

  // Copy real base Spring Boot 4.1.0 project (pom.xml, CodeArenaWorkspaceApplication.java, application.yml, runtime-classpath.txt)
  copyDirSync(BASE_SPRINGBOOT_TEMPLATE, backendDir);

  // Clean previous student challenge Java sources (keep CodeArenaWorkspaceApplication.java)
  const challengePkgDirs = ['service', 'controller', 'entity', 'repository', 'event'];
  for (const sub of challengePkgDirs) {
    const subDir = path.join(backendDir, 'src', 'main', 'java', 'com', 'codearena', sub);
    if (fs.existsSync(subDir)) {
      fs.rmSync(subDir, { recursive: true, force: true });
    }
  }

  // Overlay student's backend files (skip read-only assessment-management context files that belong to the management service, not the student micro-app)
  const writtenJavaFiles = [];
  Object.entries(filesMap || {}).forEach(([relPath, content]) => {
    if (!relPath.startsWith('backend/')) return;
    if (relPath.includes('com/stackcraft/assessment/')) return; // Read-only management reference class
    if (relPath === 'backend/pom.xml' || relPath === 'backend/src/main/resources/schema.sql') return; // Protected base build

    const innerRel = relPath.slice('backend/'.length);
    const destPath = sandboxSecurity.resolveSafePath(backendDir, innerRel);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });

    let finalContent = String(content || '');
    // Ensure Spring Boot challenge files that omitted package/imports compile cleanly as real Java classes
    if (innerRel.endsWith('.java')) {
      finalContent = ensureValidJavaPackageAndDtos(innerRel, finalContent);
      writtenJavaFiles.push(destPath);
    }
    fs.writeFileSync(destPath, finalContent, 'utf8');
  });

  // Also ensure Level 1 services have a lightweight health/probe REST controller if needed, without colliding
  return { backendDir, writtenJavaFiles };
}

/**
 * Ensures student starter snippets that omit boilerplate DTOs/imports still compile cleanly in real javac
 * (e.g. L3-Q2 UserProfileController using UserProfileDTO, L3-Q3 AccountService using AccountDTO/Account).
 */
function ensureValidJavaPackageAndDtos(innerRel, code) {
  let out = code;
  if (innerRel.includes('UserProfileController.java') && !out.includes('package ')) {
    out = `package com.codearena.controller;\n\nimport org.springframework.web.bind.annotation.*;\n\n` + out;
    if (!out.includes('record UserProfileDTO')) {
      out += `\nrecord UserProfileDTO(String userId, String status) {}\n`;
    }
  }
  if (innerRel.includes('AccountService.java') && !out.includes('class AccountService')) {
    out = `package com.codearena.service;\n\nimport org.springframework.stereotype.Service;\n\n@Service\npublic class AccountService {\n    public static class AccountDTO {\n        private String name;\n        private String accountType;\n        public AccountDTO(String name, String accountType) { this.name = name; this.accountType = accountType; }\n        public String getName() { return name; }\n        public String getAccountType() { return accountType; }\n    }\n    public record Account(String name, String type) {}\n\n    ${out}\n}\n`;
  }
  return out;
}

/**
 * Kills a spawned Windows/Unix process tree cleanly so no orphaned JVM remains.
 */
function killProcessTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch (e) {
    try { process.kill(pid, 'SIGKILL'); } catch (_) {}
  }
}

function httpProbe(port, reqPath, method = 'GET', headers = {}, bodyStr = null) {
  return new Promise((resolve) => {
    const reqStart = Date.now();
    const normalizedHeaders = { ...headers };
    if (bodyStr && !Object.keys(normalizedHeaders).some(k => k.toLowerCase() === 'content-type')) {
      normalizedHeaders['Content-Type'] = 'application/json';
    }
    if (bodyStr) {
      normalizedHeaders['Content-Length'] = Buffer.byteLength(bodyStr, 'utf8');
    }
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
      method: (method || 'GET').toUpperCase(),
      headers: normalizedHeaders,
      timeout: 5000
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({
        status: res.statusCode,
        statusMessage: res.statusMessage || '',
        headers: res.headers,
        body,
        latencyMs: Date.now() - reqStart
      }));
    });
    req.on('error', err => resolve({
      status: 0,
      statusMessage: 'Connection Error',
      error: err.message,
      headers: {},
      body: JSON.stringify({ error: err.message }),
      latencyMs: Date.now() - reqStart
    }));
    req.on('timeout', () => {
      req.destroy();
      resolve({
        status: 504,
        statusMessage: 'Gateway Timeout',
        error: 'Request timed out',
        headers: {},
        body: JSON.stringify({ error: 'Request timed out' }),
        latencyMs: Date.now() - reqStart
      });
    });
    if (bodyStr && !['GET', 'HEAD'].includes((method || 'GET').toUpperCase())) {
      req.write(bodyStr);
    }
    req.end();
  });
}

/**
 * Compiles the student's workspace using the configured compiler engine:
 *   - JAVA_COMPILER_ENGINE=PROGRAMMATIC_API -> Warm javax.tools.JavaCompiler HTTP service (~60-150ms + structured diagnostics)
 *   - JAVA_COMPILER_ENGINE=JAVAC_CLI        -> Direct OpenJDK `javac` subprocess (or Docker container)
 */
async function compileRealWorkspace(backendDir, onLogLine, engineOverride = null) {
  const cpFile = path.join(backendDir, 'runtime-classpath.txt');
  const depClasspath = fs.existsSync(cpFile) ? fs.readFileSync(cpFile, 'utf8').trim() : '';
  const classesDir = path.join(backendDir, 'target', 'classes');
  fs.mkdirSync(classesDir, { recursive: true });

  // Copy resources (application.yml) into target/classes
  const resSrc = path.join(backendDir, 'src', 'main', 'resources');
  if (fs.existsSync(resSrc)) {
    copyDirSync(resSrc, classesDir);
  }

  // Collect all .java files in src/main/java
  const javaFiles = [];
  function walkJava(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkJava(full);
      else if (entry.name.endsWith('.java')) javaFiles.push(full);
    }
  }
  walkJava(path.join(backendDir, 'src', 'main', 'java'));

  const driver = sandboxSecurity.resolveExecutionDriver();
  const configuredEngine = String(engineOverride || config.JAVA_COMPILER_ENGINE || 'JAVAC_CLI').toUpperCase();

  // Fast Path: Warm Programmatic javax.tools.JavaCompiler Service (LOCAL mode)
  if (driver.activeDriver === 'LOCAL' && configuredEngine === 'PROGRAMMATIC_API') {
    try {
      return await programmaticCompiler.compileViaWarmProgrammaticApi({
        backendDir,
        classesDir,
        cpFile,
        depClasspath,
        javaFiles,
        runtimeEnv: RUNTIME_ENV,
        onLogLine
      });
    } catch (daemonErr) {
      if (onLogLine) {
        onLogLine(`[COMPILER-API] WARN: Warm compiler daemon unavailable (${daemonErr.message}). Falling back to JAVAC_CLI...`);
      }
    }
  }

  // Standard Path: Direct OpenJDK javac CLI (LOCAL or DOCKER)
  const cliStart = Date.now();
  return new Promise((resolve) => {
    const buildLines = [];
    const emit = (line) => {
      buildLines.push(line);
      if (onLogLine) onLogLine(line);
    };

    emit(`[MAVEN-BUILD] Workspace: ${backendDir}`);
    emit(`[MAVEN-BUILD] Engine: JAVAC_CLI | Sandbox Driver: ${driver.activeDriver} | Compiling ${javaFiles.length} Java source file(s)...`);

    let proc;
    const dockerContainerName = driver.activeDriver === 'DOCKER'
      ? `sc-javac-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
      : null;

    if (driver.activeDriver === 'DOCKER') {
      if (!driver.dockerAvailable) {
        emit('[SANDBOX-ERROR] EXECUTION_SANDBOX_MODE=DOCKER is enabled, but the Docker daemon is not reachable.');
        resolve({ success: false, exitCode: 1, buildOutput: buildLines.join('\n'), classesDir, depClasspath, compilerEngine: 'JAVAC_CLI', compileDurationMs: Date.now() - cliStart, diagnostics: [] });
        return;
      }
      const relJavaFiles = javaFiles.map(f => '/workspace/' + path.relative(backendDir, f).replace(/\\/g, '/'));
      const dockerCp = buildDockerClasspath(depClasspath);
      const javacCmd = ['javac', '-encoding', 'UTF-8', '-parameters', '-d', '/workspace/target/classes'];
      if (dockerCp) javacCmd.push('-cp', dockerCp);
      javacCmd.push(...relJavaFiles);

      const dockerArgs = sandboxSecurity.buildDockerRunArgs({
        backendDir,
        commandArgs: javacCmd,
        networkMode: 'none',
        mountM2ReadOnly: true,
        containerName: dockerContainerName
      });
      proc = spawn('docker', dockerArgs, { cwd: backendDir, env: buildChildEnv(backendDir) });
    } else {
      const args = ['-encoding', 'UTF-8', '-parameters', '-d', classesDir];
      if (depClasspath) {
        args.push('-cp', depClasspath);
      }
      args.push(...javaFiles);
      proc = spawn(RUNTIME_ENV.javacBin, args, { cwd: backendDir, env: buildChildEnv(backendDir) });
    }

    let stderrBuf = '';
    let stdoutBuf = '';
    let settled = false;
    const compileTimeoutMs = Math.max(15000, config.RUN_TIMEOUT_MS || 20000);
    const compileTimer = setTimeout(() => {
      if (settled) return;
      emit(`[MAVEN-BUILD] Compiler watchdog timeout reached (${Math.round(compileTimeoutMs / 1000)}s). Terminating build...`);
      if (dockerContainerName) stopDockerContainer(dockerContainerName);
      if (proc && proc.pid) killProcessTree(proc.pid);
    }, compileTimeoutMs);

    proc.stdout.on('data', d => {
      const txt = d.toString();
      stdoutBuf += txt;
      txt.split(/\r?\n/).filter(Boolean).forEach(emit);
    });
    proc.stderr.on('data', d => {
      const txt = d.toString();
      stderrBuf += txt;
      txt.split(/\r?\n/).filter(Boolean).forEach(emit);
    });

    proc.on('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(compileTimer);
      const compileDurationMs = Date.now() - cliStart;
      if (code === 0) {
        emit(`[MAVEN-BUILD] BUILD SUCCESS (${javaFiles.length} source files compiled in ${compileDurationMs}ms via javac CLI)`);
      } else {
        emit(`[MAVEN-BUILD] BUILD FAILURE (javac exited with code ${code} after ${compileDurationMs}ms)`);
      }
      resolve({
        success: code === 0,
        exitCode: code,
        buildOutput: buildLines.join('\n'),
        classesDir,
        depClasspath,
        compilerEngine: 'JAVAC_CLI',
        compileDurationMs,
        diagnostics: []
      });
    });
  });
}

/**
 * RUNS AN ACTUAL SPRING BOOT APPLICATION PROCESS in the student's isolated workspace!
 * Captures REAL stdout/stderr from the JVM, verifies live HTTP `/api/health` on the ephemeral port,
 * and destroys the ephemeral JVM cleanly after verification.
 */
async function runRealSpringBootWorkspace(workspaceRoot, levelNum, qItem, filesMap, onLogLine, sessionId = '', runTarget = 'BOTH') {
  const startTime = Date.now();
  const executionId = `EXEC-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const emit = (line) => { if (onLogLine) onLogLine(line); };
  const target = String(runTarget || 'BOTH').toUpperCase();
  const hasAngular = realAngularRunner.hasAngularFrontendFiles(filesMap);

  // Fast path: Frontend-Only Angular Run when requested by student
  if (target === 'FRONTEND') {
    const angularRuntime = hasAngular
      ? realAngularRunner.compileAndVerifyAngularFrontend(workspaceRoot, levelNum, filesMap, emit, sessionId)
      : { present: false, success: true, logs: ['[ANGULAR-BUILD] No Angular frontend files present in this challenge.'] };
    const ngText = (angularRuntime.logs || []).join('\n');
    return {
      success: true,
      mode: 'RUN_FRONTEND_ONLY',
      runTarget: 'FRONTEND',
      scoringApplied: false,
      executionId,
      workerNode: 'local-node24-angular19',
      runtimeEngine: 'REAL_ANGULAR_TYPESCRIPT',
      ephemeralDurationMs: Date.now() - startTime,
      runtimeStatus: !angularRuntime.present ? 'NO_FRONTEND' : (angularRuntime.success ? 'STARTED' : 'ANGULAR_COMPILE_FAILED'),
      buildOutput: '',
      backendLogs: '[SPRING BOOT] Skipped (Run Target: Frontend Only)',
      angularLogs: ngText,
      applicationLogs: ngText,
      logs: angularRuntime.logs || [],
      healthProbe: null,
      angularRuntime
    };
  }

  const driver = sandboxSecurity.resolveExecutionDriver();
  if (driver.activeDriver === 'LOCAL' && !RUNTIME_ENV.available) {
    throw new Error('Real JDK/javac binary not found on host.');
  }

  // 0. Pre-compile static security gate (blocks RCE, filesystem escape, raw sockets, reflection, env theft, thread bombs)
  const secScan = sandboxSecurity.scanCandidateFilesForSecurity(filesMap);
  if (!secScan.safe) {
    const report = sandboxSecurity.formatSecurityBlockReport(secScan.violations);
    report.split('\n').forEach(emit);
    const durationMs = Date.now() - startTime;
    return {
      success: true,
      mode: 'RUN_SECURITY_BLOCKED',
      runTarget: target,
      scoringApplied: false,
      securityBlocked: true,
      securityViolations: secScan.violations,
      executionId,
      workerNode: `sandbox-${driver.activeDriver.toLowerCase()}`,
      runtimeEngine: 'SANDBOX_SECURITY_GUARD',
      ephemeralDurationMs: durationMs,
      runtimeStatus: 'SECURITY_BLOCKED',
      buildOutput: report,
      backendLogs: report,
      angularLogs: '',
      applicationLogs: report,
      logs: report.split('\n'),
      healthProbe: null,
      angularRuntime: { present: hasAngular, skipped: true, success: false, logs: [] }
    };
  }

  // 1. Clone base Spring Boot project + overlay student edits into isolated workspace
  const { backendDir } = prepareStudentSpringBootWorkspace(workspaceRoot, levelNum, filesMap);

  // 2. Compile with REAL javac
  const compileRes = await compileRealWorkspace(backendDir, emit);
  if (!compileRes.success) {
    const angularRuntime = (target !== 'BACKEND' && hasAngular)
      ? realAngularRunner.compileAndVerifyAngularFrontend(workspaceRoot, levelNum, filesMap, emit, sessionId)
      : { present: hasAngular, skipped: target === 'BACKEND', success: true, logs: [] };
    const angularText = (angularRuntime.logs || []).join('\n');
    const combinedLogs = compileRes.buildOutput + (angularText ? '\n' + angularText : '');
    const durationMs = Date.now() - startTime;
    return {
      success: true,
      mode: 'RUN_REAL_SPRINGBOOT',
      runTarget: target,
      scoringApplied: false,
      executionId,
      runtimeEngine: angularRuntime.present ? 'REAL_OPENJDK_SPRING_BOOT_AND_ANGULAR' : 'REAL_OPENJDK_SPRING_BOOT',
      compilerEngine: compileRes.compilerEngine || 'JAVAC_CLI',
      compileDurationMs: compileRes.compileDurationMs || 0,
      diagnostics: compileRes.diagnostics || [],
      ephemeralDurationMs: durationMs,
      runtimeStatus: 'COMPILE_FAILED',
      buildOutput: compileRes.buildOutput,
      backendLogs: compileRes.buildOutput,
      angularLogs: angularText,
      applicationLogs: combinedLogs,
      logs: combinedLogs.split('\n'),
      healthProbe: null,
      angularRuntime
    };
  }

  // 3. Allocate free ephemeral port & launch REAL Spring Boot JVM process (hardened LOCAL or DOCKER sandbox)
  const port = await getFreePort();
  const fullCp = `${compileRes.classesDir}${path.delimiter}${compileRes.depClasspath}`;
  const appLogs = [];
  const pushLog = (line) => {
    appLogs.push(line);
    emit(line);
  };
  const isolatedTmp = path.join(backendDir, '.tmp');
  fs.mkdirSync(isolatedTmp, { recursive: true });
  const runTimeoutMs = config.RUN_TIMEOUT_MS || 20000;
  const dockerBootName = driver.activeDriver === 'DOCKER'
    ? `sc-boot-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
    : null;

  pushLog(`[RUNTIME] Booting real Spring Boot 4.1.0 (${driver.activeDriver} sandbox) on ephemeral port ${port}...`);

  const bootResult = await new Promise((resolve) => {
    let child;
    if (driver.activeDriver === 'DOCKER') {
      const dockerCp = `/workspace/target/classes:${buildDockerClasspath(compileRes.depClasspath)}`;
      const javaCmd = [
        'java',
        `-Xmx${config.JVM_MAX_HEAP_MB || 384}m`,
        '-XX:+ExitOnOutOfMemoryError',
        '-Djava.io.tmpdir=/tmp',
        '-Dspring.output.ansi.enabled=NEVER',
        '-cp', dockerCp,
        'com.codearena.CodeArenaWorkspaceApplication',
        `--server.port=${port}`,
        '--server.address=0.0.0.0'
      ];
      const dockerArgs = sandboxSecurity.buildDockerRunArgs({
        backendDir,
        commandArgs: javaCmd,
        networkMode: 'bridge',
        publishPort: port,
        mountM2ReadOnly: true,
        containerName: dockerBootName
      });
      child = spawn('docker', dockerArgs, { cwd: backendDir, env: buildChildEnv(backendDir) });
    } else {
      const jvmArgs = [
        `-Xmx${config.JVM_MAX_HEAP_MB || 384}m`,
        '-XX:+ExitOnOutOfMemoryError',
        `-Djava.io.tmpdir=${isolatedTmp}`,
        '-Dspring.output.ansi.enabled=NEVER',
        '-cp', fullCp,
        'com.codearena.CodeArenaWorkspaceApplication',
        `--server.port=${port}`,
        '--server.address=127.0.0.1'
      ];
      child = spawn(RUNTIME_ENV.javaBin, jvmArgs, { cwd: backendDir, env: buildChildEnv(backendDir) });
    }

    let resolved = false;
    let startedDetected = false;

    const finish = (status, extra = {}) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(hardTimer);
      resolve({ status, pid: child.pid, containerName: dockerBootName, ...extra });
    };

    const handleChunk = (chunk) => {
      const lines = chunk.toString().split(/\r?\n/);
      for (const rawLine of lines) {
        if (!rawLine) continue;
        pushLog(rawLine);
        if (rawLine.includes('Started CodeArenaWorkspaceApplication')) {
          startedDetected = true;
          finish('STARTED');
        } else if (rawLine.includes('Application run failed')) {
          setTimeout(() => finish('FAILED'), 450);
        }
      }
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', handleChunk);

    child.on('close', (code) => {
      finish(startedDetected ? 'STARTED' : 'FAILED', { exitCode: code });
    });

    const hardTimer = setTimeout(() => {
      pushLog(`[RUNTIME] Execution watchdog timeout reached (${Math.round(runTimeoutMs / 1000)}s). Terminating ephemeral JVM...`);
      finish('TIMEOUT');
    }, runTimeoutMs);
  });

  // 4. If Spring Boot booted cleanly, perform REAL HTTP probes against the live Tomcat server!
  let healthProbe = null;
  let corsProbe = null;
  if (bootResult.status === 'STARTED') {
    healthProbe = await httpProbe(port, '/api/health', 'GET');
    pushLog(`[HTTP-PROBE] GET http://127.0.0.1:${port}/api/health -> HTTP ${healthProbe.status} ${healthProbe.body}`);

    // On Level 3 CORS challenge, perform a real OPTIONS preflight against live Tomcat!
    if (parseInt(levelNum, 10) === 3 && qItem && qItem.code === 'BUG-CORS-DATE') {
      corsProbe = await httpProbe(port, '/api/health', 'OPTIONS', {
        'Origin': 'http://localhost:4200',
        'Access-Control-Request-Method': 'GET'
      });
      const allowOrigin = corsProbe.headers['access-control-allow-origin'] || 'NONE (BLOCKED BY CORS)';
      pushLog(`[HTTP-PROBE] CORS Preflight (Origin: http://localhost:4200) -> HTTP ${corsProbe.status} | Access-Control-Allow-Origin: ${allowOrigin}`);
    }

    // On Level 3 @PathVariable challenge, hit the real UserProfileController endpoint!
    if (parseInt(levelNum, 10) === 3 && qItem && qItem.code === 'BUG-PATH-VS-PARAM') {
      const routeProbe = await httpProbe(port, '/api/users/usr-101', 'GET');
      pushLog(`[HTTP-PROBE] GET http://127.0.0.1:${port}/api/users/usr-101 -> HTTP ${routeProbe.status} ${routeProbe.body}`);
    }
  }

  // 5. Destroy ephemeral JVM / container immediately (zero idle JVMs!)
  if (bootResult.containerName) {
    stopDockerContainer(bootResult.containerName);
  }
  if (bootResult.pid) {
    killProcessTree(bootResult.pid);
    pushLog(`[RUNTIME] Ephemeral ${driver.activeDriver} sandbox (PID ${bootResult.pid}, port ${port}) stopped cleanly after ${Date.now() - startTime}ms. Zero idle runtime retained.`);
  }

  // Capture pure Spring Boot logs before appending Angular logs
  const backendLogsText = [compileRes.buildOutput, ...appLogs].filter(Boolean).join('\n');

  // 6. If target allows frontend and question includes Angular files, compile & verify Angular TypeScript
  const angularRuntime = (target !== 'BACKEND' && hasAngular)
    ? realAngularRunner.compileAndVerifyAngularFrontend(workspaceRoot, levelNum, filesMap, pushLog, sessionId)
    : { present: hasAngular, skipped: target === 'BACKEND', success: true, logs: target === 'BACKEND' && hasAngular ? ['[ANGULAR-BUILD] Skipped (Run Target: Backend Only)'] : [] };

  const angularLogsText = (angularRuntime.logs || []).join('\n');
  const ephemeralDurationMs = Date.now() - startTime;

  return {
    success: true,
    mode: 'RUN_DIAGNOSTICS_ONLY',
    runTarget: target,
    scoringApplied: false,
    executionId,
    containerId: `jvm-pid-${bootResult.pid || 'ephemeral'}-port-${port}`,
    workerNode: 'local-openjdk25-springboot4',
    runtimeEngine: angularRuntime.present ? 'REAL_OPENJDK_SPRING_BOOT_AND_ANGULAR' : 'REAL_OPENJDK_SPRING_BOOT',
    compilerEngine: compileRes.compilerEngine || 'JAVAC_CLI',
    compileDurationMs: compileRes.compileDurationMs || 0,
    diagnostics: compileRes.diagnostics || [],
    ephemeralPort: port,
    ephemeralDurationMs,
    isolationPolicy: {
      ephemeral: true,
      workspaceIsolated: true,
      networkMode: 'localhost-ephemeral-only',
      memoryLimitMb: 384,
      pidsLimit: 128,
      timeoutSeconds: 20
    },
    lifecycleStages: [
      { stage: 'WORKSPACE_CLONED', status: 'COMPLETED', detail: `Real Spring Boot project prepared at ${backendDir}` },
      { stage: 'REAL_JAVAC_COMPILE', status: 'COMPLETED', detail: 'Compiled candidate Java sources with OpenJDK javac' },
      { stage: 'SPRING_BOOT_BOOT', status: bootResult.status, detail: `Real embedded Tomcat bound to ephemeral port ${port}` },
      { stage: 'LIVE_HTTP_PROBE', status: healthProbe && healthProbe.status === 200 ? 'HEALTHY' : 'FAILED', detail: healthProbe ? `HTTP ${healthProbe.status}` : 'Skipped' },
      ...(angularRuntime.present && !angularRuntime.skipped ? [{ stage: 'ANGULAR_TS_BUILD', status: angularRuntime.success ? 'COMPLETED' : 'FAILED', detail: `Compiled ${angularRuntime.filesCompiled} Angular TypeScript file(s)` }] : []),
      { stage: 'CONTAINER_DESTROYED', status: 'COMPLETED', detail: `Ephemeral JVM terminated after ${ephemeralDurationMs}ms` }
    ],
    runtimeStatus: (bootResult.status === 'STARTED' && (!angularRuntime.present || angularRuntime.skipped || angularRuntime.success))
      ? 'STARTED'
      : (angularRuntime.present && !angularRuntime.skipped && !angularRuntime.success ? 'ANGULAR_COMPILE_FAILED' : bootResult.status),
    buildOutput: compileRes.buildOutput,
    backendLogs: backendLogsText,
    angularLogs: angularLogsText,
    applicationLogs: appLogs.join('\n'),
    logs: appLogs,
    healthProbe,
    corsProbe,
    angularRuntime
  };
}

/**
 * Runs REAL Hidden JUnit 5 Tests via Apache Maven (`mvn -o test`) for Java service challenges
 * and parses the genuine Surefire XML report (`target/surefire-reports/TEST-*.xml`).
 */
async function runRealJUnitEvaluation(workspaceRoot, levelNum, qItem, filesMap) {
  const testMap = {
    'SVC-USER-VALIDATE': 'UserValidationServiceHiddenTest',
    'SVC-ORDER-DISCOUNT': 'OrderDiscountServiceHiddenTest',
    'SVC-INVENTORY-RESERVE': 'InventoryServiceHiddenTest',
    'SVC-LOAN-ELIGIBILITY': 'LoanEligibilityServiceHiddenTest'
  };

  const testClassName = qItem && testMap[qItem.code];
  const driver = sandboxSecurity.resolveExecutionDriver();
  if (!testClassName || (driver.activeDriver === 'LOCAL' && !RUNTIME_ENV.available)) {
    return null; // Caller falls back to multi-tier evaluator for Angular/L2-L4
  }

  // Pre-compile static security gate BEFORE injecting hidden tests or running Maven
  const secScan = sandboxSecurity.scanCandidateFilesForSecurity(filesMap);
  if (!secScan.safe) {
    const report = sandboxSecurity.formatSecurityBlockReport(secScan.violations);
    return {
      passed: false,
      score: 0,
      passedTests: 0,
      totalTests: 0,
      securityBlocked: true,
      securityViolations: secScan.violations,
      details: [
        'SECURITY POLICY VIOLATION: Candidate code blocked before JUnit 5 execution.',
        ...secScan.violations.map(v => `[${v.severity}] ${v.rule} (${v.file}:${v.line}): ${v.message}`)
      ],
      mavenOutput: report
    };
  }

  const hiddenSrc = path.join(HIDDEN_TESTS_DIR, `${testClassName}.java`);
  if (!fs.existsSync(hiddenSrc)) return null;

  const { backendDir } = prepareStudentSpringBootWorkspace(workspaceRoot, levelNum, filesMap);
  const testDestDir = path.join(backendDir, 'src', 'test', 'java', 'com', 'codearena', 'service');
  const testDestFile = path.join(testDestDir, `${testClassName}.java`);

  // Clean old surefire reports
  const reportsDir = path.join(backendDir, 'target', 'surefire-reports');
  if (fs.existsSync(reportsDir)) fs.rmSync(reportsDir, { recursive: true, force: true });

  fs.mkdirSync(testDestDir, { recursive: true });
  fs.copyFileSync(hiddenSrc, testDestFile);

  const mvnTimeoutMs = Math.max(30000, (config.RUN_TIMEOUT_MS || 20000) * 2);
  const dockerMvnName = driver.activeDriver === 'DOCKER'
    ? `sc-mvn-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
    : null;

  try {
    const mvnResult = await new Promise((resolve) => {
      let proc;
      if (driver.activeDriver === 'DOCKER') {
        const dockerArgs = sandboxSecurity.buildDockerRunArgs({
          backendDir,
          commandArgs: ['mvn', '-o', '-Dmaven.repo.local=/m2repo', 'test', `-Dtest=com.codearena.service.${testClassName}`],
          networkMode: 'none',
          mountM2ReadOnly: true,
          containerName: dockerMvnName
        });
        proc = spawn('docker', dockerArgs, { cwd: backendDir, env: buildChildEnv(backendDir) });
      } else {
        const args = ['-o', 'test', `-Dtest=com.codearena.service.${testClassName}`];
        proc = spawn(RUNTIME_ENV.mvnBin, args, {
          cwd: backendDir,
          env: buildChildEnv(backendDir),
          shell: process.platform === 'win32'
        });
      }

      let out = '';
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        out += `\n[SECURITY-WATCHDOG] Maven test execution timed out after ${Math.round(mvnTimeoutMs / 1000)}s and was terminated.`;
        if (dockerMvnName) stopDockerContainer(dockerMvnName);
        if (proc && proc.pid) killProcessTree(proc.pid);
      }, mvnTimeoutMs);

      proc.stdout.on('data', d => out += d.toString());
      proc.stderr.on('data', d => out += d.toString());
      proc.on('close', code => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ exitCode: code, output: out });
      });
    });

    const xmlPath = path.join(reportsDir, `TEST-com.codearena.service.${testClassName}.xml`);
    if (fs.existsSync(xmlPath)) {
      const xml = fs.readFileSync(xmlPath, 'utf8');
      return parseSurefireXmlReport(xml, mvnResult.output);
    }

    // Compilation failure during mvn test
    return {
      passed: false,
      score: 0,
      details: [
        'JUnit 5 Compilation FAILED: Student Java code did not compile with real javac/Maven.',
        ...mvnResult.output.split(/\r?\n/).filter(l => l.includes('[ERROR]')).slice(0, 4)
      ],
      mavenOutput: mvnResult.output
    };
  } finally {
    // Always delete hidden test from student workspace immediately!
    if (fs.existsSync(testDestFile)) {
      fs.unlinkSync(testDestFile);
    }
  }
}

function unescapeXml(str) {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function humanizeTestMethodName(name) {
  const clean = String(name || '').replace(/\(\)$/, '');
  return clean
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, ch => ch.toUpperCase());
}

function parseSurefireXmlReport(xml, mavenOutput) {
  const totalMatch = xml.match(/\btests="(\d+)"/);
  const failMatch = xml.match(/\bfailures="(\d+)"/);
  const errMatch = xml.match(/\berrors="(\d+)"/);

  const total = totalMatch ? parseInt(totalMatch[1], 10) : 0;
  const failures = failMatch ? parseInt(failMatch[1], 10) : 0;
  const errors = errMatch ? parseInt(errMatch[1], 10) : 0;
  const passedCount = Math.max(0, total - failures - errors);

  const details = [];
  const tcRegex = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  let m;
  let idx = 1;
  while ((m = tcRegex.exec(xml)) !== null) {
    const attrs = m[1] || '';
    const inner = m[2] || '';
    const nameMatch = attrs.match(/(?:^|\s)name="([^"]+)"/);
    const rawName = nameMatch ? nameMatch[1] : `Test ${idx}`;
    const label = humanizeTestMethodName(rawName);

    const isFailed = inner.includes('<failure') || inner.includes('<error');
    if (isFailed) {
      const msgMatch = inner.match(/<(?:failure|error)[^>]*\bmessage="([^"]+)"/);
      const typeMatch = inner.match(/<(?:failure|error)[^>]*\btype="([^"]+)"/);
      const reason = msgMatch
        ? unescapeXml(msgMatch[1])
        : (typeMatch ? typeMatch[1].split('.').pop() : 'Assertion failed');
      details.push(`JUnit 5 Test ${idx} FAILED — ${label}: ${reason}`);
    } else {
      details.push(`JUnit 5 Test ${idx} PASSED — ${label}`);
    }
    idx++;
  }

  const passed = total > 0 && passedCount === total;
  const score = total > 0 ? Math.round((passedCount / total) * 1000) : 0;

  return {
    passed,
    score,
    passedTests: passedCount,
    totalTests: total,
    details,
    mavenOutput
  };
}

/**
 * Executes an arbitrary Postman-style HTTP request (method, URL, query params, headers, JSON body)
 * directly against the student's compiled & booted REAL Spring Boot 4.1.0 application on an ephemeral port!
 */
async function executeLiveApiRequest(workspaceRoot, levelNum, filesMap, reqSpec = {}) {
  const startTime = Date.now();
  const method = String(reqSpec.method || 'GET').toUpperCase();
  let reqUrl = String(reqSpec.url || '/api/health').trim();
  if (!reqUrl.startsWith('/')) {
    // Strip http://localhost:8080 prefix if candidate typed full URL
    reqUrl = reqUrl.replace(/^https?:\/\/[^/]+/i, '');
    if (!reqUrl.startsWith('/')) reqUrl = '/' + reqUrl;
  }

  // Append queryParams if provided as array [{key, value}] or object
  const qs = new URLSearchParams();
  if (Array.isArray(reqSpec.queryParams)) {
    reqSpec.queryParams.forEach(p => {
      if (p && p.key && String(p.key).trim()) qs.append(String(p.key).trim(), String(p.value || ''));
    });
  } else if (reqSpec.queryParams && typeof reqSpec.queryParams === 'object') {
    Object.entries(reqSpec.queryParams).forEach(([k, v]) => {
      if (k) qs.append(k, String(v || ''));
    });
  }
  const qsStr = qs.toString();
  const fullPath = qsStr ? (reqUrl.includes('?') ? `${reqUrl}&${qsStr}` : `${reqUrl}?${qsStr}`) : reqUrl;

  const headersObj = {};
  if (Array.isArray(reqSpec.headers)) {
    reqSpec.headers.forEach(h => {
      if (h && h.key && String(h.key).trim()) headersObj[String(h.key).trim()] = String(h.value || '');
    });
  } else if (reqSpec.headers && typeof reqSpec.headers === 'object') {
    Object.assign(headersObj, reqSpec.headers);
  }

  const bodyStr = reqSpec.body !== undefined && reqSpec.body !== null && String(reqSpec.body).trim() !== ''
    ? (typeof reqSpec.body === 'string' ? reqSpec.body : JSON.stringify(reqSpec.body))
    : null;

  // 0. Pre-compile static security gate BEFORE compiling or booting API endpoint
  const secScan = sandboxSecurity.scanCandidateFilesForSecurity(filesMap);
  if (!secScan.safe) {
    const report = sandboxSecurity.formatSecurityBlockReport(secScan.violations);
    return {
      success: false,
      stage: 'SECURITY_BLOCKED',
      securityBlocked: true,
      securityViolations: secScan.violations,
      request: { method, url: fullPath, headers: headersObj, body: bodyStr },
      response: {
        status: 403,
        statusText: 'Blocked by Sandbox Security Policy',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          error: 'Sandbox Security Policy Violation',
          violations: secScan.violations
        }, null, 2),
        latencyMs: Date.now() - startTime,
        sizeBytes: Buffer.byteLength(report, 'utf8')
      },
      serverLogs: report,
      totalDurationMs: Date.now() - startTime
    };
  }

  // 1. Prepare workspace & compile with REAL javac
  const { backendDir } = prepareStudentSpringBootWorkspace(workspaceRoot, levelNum, filesMap);
  const compileRes = await compileRealWorkspace(backendDir);
  if (!compileRes.success) {
    return {
      success: false,
      stage: 'COMPILE_FAILED',
      compilerEngine: compileRes.compilerEngine || 'JAVAC_CLI',
      compileDurationMs: compileRes.compileDurationMs || 0,
      diagnostics: compileRes.diagnostics || [],
      request: { method, url: fullPath, headers: headersObj, body: bodyStr },
      response: {
        status: 422,
        statusText: 'Compilation Failed',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          error: 'Java Compilation Failed',
          compilerEngine: compileRes.compilerEngine || 'JAVAC_CLI',
          diagnostics: compileRes.diagnostics || [],
          details: compileRes.buildOutput
        }, null, 2),
        latencyMs: Date.now() - startTime,
        sizeBytes: Buffer.byteLength(compileRes.buildOutput, 'utf8')
      },
      serverLogs: compileRes.buildOutput,
      totalDurationMs: Date.now() - startTime
    };
  }

  // 2. Boot REAL Spring Boot JVM on ephemeral port (hardened LOCAL or DOCKER sandbox)
  const driver = sandboxSecurity.resolveExecutionDriver();
  const port = await getFreePort();
  const fullCp = `${compileRes.classesDir}${path.delimiter}${compileRes.depClasspath}`;
  const rawLogEntries = [];
  let appBooted = false;
  let stdoutCarry = '';
  let stderrCarry = '';
  const isolatedTmp = path.join(backendDir, '.tmp');
  fs.mkdirSync(isolatedTmp, { recursive: true });
  const runTimeoutMs = config.RUN_TIMEOUT_MS || 20000;
  const dockerApiName = driver.activeDriver === 'DOCKER'
    ? `sc-api-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
    : null;

  const bootResult = await new Promise((resolve) => {
    let child;
    if (driver.activeDriver === 'DOCKER') {
      const dockerCp = `/workspace/target/classes:${buildDockerClasspath(compileRes.depClasspath)}`;
      const dockerArgs = sandboxSecurity.buildDockerRunArgs({
        backendDir,
        commandArgs: [
          'java',
          `-Xmx${config.JVM_MAX_HEAP_MB || 384}m`,
          '-XX:+ExitOnOutOfMemoryError',
          '-Djava.io.tmpdir=/tmp',
          '-Dspring.output.ansi.enabled=NEVER',
          '-cp', dockerCp,
          'com.codearena.CodeArenaWorkspaceApplication',
          `--server.port=${port}`,
          '--server.address=0.0.0.0'
        ],
        networkMode: 'bridge',
        publishPort: port,
        mountM2ReadOnly: true,
        containerName: dockerApiName
      });
      child = spawn('docker', dockerArgs, { cwd: backendDir, env: buildChildEnv(backendDir) });
    } else {
      const jvmArgs = [
        `-Xmx${config.JVM_MAX_HEAP_MB || 384}m`,
        '-XX:+ExitOnOutOfMemoryError',
        `-Djava.io.tmpdir=${isolatedTmp}`,
        '-Dspring.output.ansi.enabled=NEVER',
        '-cp', fullCp,
        'com.codearena.CodeArenaWorkspaceApplication',
        `--server.port=${port}`,
        '--server.address=127.0.0.1'
      ];
      child = spawn(RUNTIME_ENV.javaBin, jvmArgs, { cwd: backendDir, env: buildChildEnv(backendDir) });
    }
    let resolved = false;
    let started = false;
    const done = (status) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      resolve({ status, pid: child.pid, containerName: dockerApiName });
    };
    const handleStream = (streamName, chunk) => {
      const text = (streamName === 'stderr' ? stderrCarry : stdoutCarry) + chunk.toString();
      const parts = text.split(/\r?\n/);
      const tail = parts.pop() || '';
      if (streamName === 'stderr') stderrCarry = tail;
      else stdoutCarry = tail;

      for (const line of parts) {
        if (!line) continue;
        rawLogEntries.push({ stream: streamName, line, postBoot: appBooted });
        if (line.includes('Started CodeArenaWorkspaceApplication')) {
          started = true;
          appBooted = true;
          done('STARTED');
        } else if (line.includes('Application run failed')) {
          setTimeout(() => done('FAILED'), 450);
        }
      }
    };
    child.stdout.on('data', chunk => handleStream('stdout', chunk));
    child.stderr.on('data', chunk => handleStream('stderr', chunk));
    child.on('close', () => {
      if (stdoutCarry) { rawLogEntries.push({ stream: 'stdout', line: stdoutCarry, postBoot: appBooted }); stdoutCarry = ''; }
      if (stderrCarry) { rawLogEntries.push({ stream: 'stderr', line: stderrCarry, postBoot: appBooted }); stderrCarry = ''; }
      done(started ? 'STARTED' : 'FAILED');
    });
    const timer = setTimeout(() => done('TIMEOUT'), runTimeoutMs);
  });

  try {
    if (bootResult.status !== 'STARTED') {
      await new Promise(r => setTimeout(r, 150));
      if (stdoutCarry) { rawLogEntries.push({ stream: 'stdout', line: stdoutCarry, postBoot: appBooted }); stdoutCarry = ''; }
      if (stderrCarry) { rawLogEntries.push({ stream: 'stderr', line: stderrCarry, postBoot: appBooted }); stderrCarry = ''; }
      const diag = annotateAndExtractRuntimeDiagnostics(rawLogEntries);
      const logText = [compileRes.buildOutput, ...diag.formattedLines].filter(Boolean).join('\n');
      return {
        success: false,
        stage: 'BOOT_FAILED',
        ephemeralPort: port,
        request: { method, url: fullPath, headers: headersObj, body: bodyStr },
        response: {
          status: 503,
          statusText: 'Spring Boot Startup Failed',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            error: 'Spring Boot failed to start',
            status: bootResult.status,
            stackTrace: diag.stackTraceLines.slice(0, 20)
          }, null, 2),
          latencyMs: Date.now() - startTime,
          sizeBytes: 0
        },
        consoleLogs: diag.consoleLogs,
        stackTrace: diag.stackTrace,
        hasException: diag.hasException || true,
        serverLogs: logText,
        totalDurationMs: Date.now() - startTime
      };
    }

    // 3. Dispatch the REAL HTTP request against the live booted Tomcat server!
    const httpRes = await httpProbe(port, fullPath, method, headersObj, bodyStr);
    // Allow OS pipes to flush multi-line console prints & full Java stack traces completely
    await new Promise(r => setTimeout(r, 280));
    if (stdoutCarry) { rawLogEntries.push({ stream: 'stdout', line: stdoutCarry, postBoot: true }); stdoutCarry = ''; }
    if (stderrCarry) { rawLogEntries.push({ stream: 'stderr', line: stderrCarry, postBoot: true }); stderrCarry = ''; }

    const diag = annotateAndExtractRuntimeDiagnostics(rawLogEntries);

    let formattedBody = httpRes.body || '';
    try {
      if (formattedBody) formattedBody = JSON.stringify(JSON.parse(formattedBody), null, 2);
    } catch (_) {}

    return {
      success: true,
      stage: 'COMPLETED',
      runtimeEngine: 'REAL_OPENJDK_SPRING_BOOT',
      compilerEngine: compileRes.compilerEngine || 'JAVAC_CLI',
      compileDurationMs: compileRes.compileDurationMs || 0,
      diagnostics: compileRes.diagnostics || [],
      ephemeralPort: port,
      request: { method, url: fullPath, headers: headersObj, body: bodyStr },
      response: {
        status: httpRes.status,
        statusText: httpRes.statusMessage || '',
        headers: httpRes.headers || {},
        body: formattedBody,
        latencyMs: httpRes.latencyMs,
        sizeBytes: Buffer.byteLength(httpRes.body || '', 'utf8')
      },
      consoleLogs: diag.consoleLogs,
      stackTrace: diag.stackTrace,
      hasException: diag.hasException,
      serverLogs: [compileRes.buildOutput, ...diag.formattedLines].filter(Boolean).join('\n'),
      totalDurationMs: Date.now() - startTime
    };
  } finally {
    if (bootResult.containerName) {
      stopDockerContainer(bootResult.containerName);
    }
    if (bootResult.pid) {
      killProcessTree(bootResult.pid);
    }
  }
}

module.exports = {
  RUNTIME_ENV,
  BASE_SPRINGBOOT_TEMPLATE,
  HIDDEN_TESTS_DIR,
  prepareStudentSpringBootWorkspace,
  compileRealWorkspace,
  runRealSpringBootWorkspace,
  runRealJUnitEvaluation,
  executeLiveApiRequest,
  programmaticCompiler
};
