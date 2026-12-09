/**
 * STACKCRAFT WARM PROGRAMMATIC JAVA COMPILER CLIENT & DAEMON MANAGER
 *
 * Manages the warm local `ProgrammaticCompilerServer` JVM (javax.tools.JavaCompiler) on 127.0.0.1:<port>:
 *   - Auto-compiles ProgrammaticCompilerServer.java once into compiler-engine/bin/
 *   - Starts & health-checks the warm daemon lazily or at server boot (single-flight lock)
 *   - Sends POST /compile JSON requests and formats structured diagnostics (file, line, col, sourceLine, ^ caret)
 *   - Cleanly terminates the daemon on Node process exit / SIGINT / SIGTERM (zero orphaned JVMs)
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn, execSync } = require('child_process');
const config = require('./config');
const sandboxSecurity = require('./sandbox_security');

const ENGINE_DIR = path.join(__dirname, 'compiler-engine');
const ENGINE_SRC = path.join(ENGINE_DIR, 'ProgrammaticCompilerServer.java');
const ENGINE_BIN = path.join(ENGINE_DIR, 'bin');
const ENGINE_CLASS = path.join(ENGINE_BIN, 'com', 'stackcraft', 'compiler', 'ProgrammaticCompilerServer.class');

let daemonProc = null;
let daemonStartPromise = null;
let cleanupRegistered = false;

function getDaemonPort() {
  return parseInt(config.JAVA_COMPILER_DAEMON_PORT, 10) || 3099;
}

function killDaemonTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch (_) {
    try { process.kill(pid, 'SIGKILL'); } catch (__) {}
  }
}

function registerExitCleanup() {
  if (cleanupRegistered) return;
  cleanupRegistered = true;
  const shutdown = () => {
    if (daemonProc && daemonProc.pid) {
      const pid = daemonProc.pid;
      daemonProc = null;
      killDaemonTree(pid);
    }
  };
  process.on('exit', shutdown);
  process.on('SIGINT', () => { shutdown(); process.exit(0); });
  process.on('SIGTERM', () => { shutdown(); process.exit(0); });
}

function httpJsonRequest(port, reqPath, method = 'GET', payload = null, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const bodyStr = payload !== null ? JSON.stringify(payload) : null;
    const headers = {};
    if (bodyStr !== null) {
      headers['Content-Type'] = 'application/json; charset=UTF-8';
      headers['Content-Length'] = Buffer.byteLength(bodyStr, 'utf8');
    }

    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
      method,
      headers,
      timeout: timeoutMs
    }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, data: parsed });
        } catch (err) {
          reject(new Error(`Invalid JSON from compiler daemon (HTTP ${res.statusCode}): ${data.slice(0, 200)}`));
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Compiler daemon request timed out after ${timeoutMs}ms`));
    });

    if (bodyStr !== null) req.write(bodyStr);
    req.end();
  });
}

async function checkDaemonHealth(port = getDaemonPort()) {
  try {
    const res = await httpJsonRequest(port, '/health', 'GET', null, 1200);
    if (res.status === 200 && res.data && res.data.status === 'UP') {
      return res.data;
    }
  } catch (_) {}
  return null;
}

/**
 * Ensures ProgrammaticCompilerServer.java is compiled to compiler-engine/bin/ once.
 */
function ensureCompilerClassCompiled(runtimeEnv) {
  if (!fs.existsSync(ENGINE_SRC)) {
    throw new Error(`Programmatic compiler source missing: ${ENGINE_SRC}`);
  }
  const srcMtime = fs.statSync(ENGINE_SRC).mtimeMs;
  if (fs.existsSync(ENGINE_CLASS) && fs.statSync(ENGINE_CLASS).mtimeMs >= srcMtime) {
    return;
  }

  fs.mkdirSync(ENGINE_BIN, { recursive: true });
  const env = sandboxSecurity.buildSanitizedChildEnv(runtimeEnv.javaHome);
  execSync(`"${runtimeEnv.javacBin}" -encoding UTF-8 -d "${ENGINE_BIN}" "${ENGINE_SRC}"`, {
    cwd: ENGINE_DIR,
    env,
    stdio: 'pipe',
    timeout: 20000
  });
}

/**
 * Ensures the warm ProgrammaticCompilerServer JVM is running and healthy on 127.0.0.1:<port>.
 */
async function ensureWarmCompilerDaemon(runtimeEnv) {
  const port = getDaemonPort();
  const alreadyUp = await checkDaemonHealth(port);
  if (alreadyUp) return alreadyUp;

  if (daemonStartPromise) return daemonStartPromise;

  daemonStartPromise = (async () => {
    try {
      ensureCompilerClassCompiled(runtimeEnv);
      registerExitCleanup();

      const heapMb = parseInt(config.JAVA_COMPILER_DAEMON_HEAP_MB, 10) || 256;
      const tmpDir = path.join(ENGINE_DIR, '.tmp');
      fs.mkdirSync(tmpDir, { recursive: true });

      const child = spawn(
        runtimeEnv.javaBin,
        [
          `-Xmx${heapMb}m`,
          '-XX:+ExitOnOutOfMemoryError',
          `-Djava.io.tmpdir=${tmpDir}`,
          '-cp', ENGINE_BIN,
          'com.stackcraft.compiler.ProgrammaticCompilerServer',
          '--port', String(port)
        ],
        {
          cwd: ENGINE_DIR,
          env: sandboxSecurity.buildSanitizedChildEnv(runtimeEnv.javaHome, tmpDir),
          stdio: ['ignore', 'pipe', 'pipe']
        }
      );

      daemonProc = child;
      let bootStderr = '';
      child.stdout.on('data', d => {
        const line = d.toString().trim();
        if (line) console.log(line);
      });
      child.stderr.on('data', d => {
        bootStderr += d.toString();
      });
      child.on('exit', () => {
        if (daemonProc === child) daemonProc = null;
      });

      // Poll /health until ready (typically ~300-600ms)
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        const h = await checkDaemonHealth(port);
        if (h) return h;
        if (child.exitCode !== null) {
          throw new Error(`Programmatic compiler daemon exited early (code ${child.exitCode}): ${bootStderr.trim()}`);
        }
        await new Promise(r => setTimeout(r, 120));
      }
      throw new Error(`Timed out waiting for ProgrammaticCompilerServer on port ${port}`);
    } finally {
      daemonStartPromise = null;
    }
  })();

  return daemonStartPromise;
}

/**
 * Formats structured javax.tools.Diagnostic objects into clean, readable compiler log lines
 * (stripping internal server paths and adding source snippet + ^ caret pointer).
 */
function formatDiagnosticsToLogLines(diagnostics = []) {
  const lines = [];
  for (const d of diagnostics) {
    const kind = (d.kind || 'ERROR').toUpperCase();
    const fileLabel = d.shortFile || d.file || 'Source.java';
    const loc = d.line > 0 ? `:${d.line}${d.column > 0 ? `:${d.column}` : ''}` : '';
    const firstMsgLine = String(d.message || 'Compilation error').split(/\r?\n/)[0];
    lines.push(`[COMPILER-API] ${kind} ${fileLabel}${loc} — ${firstMsgLine}`);

    const restMsg = String(d.message || '').split(/\r?\n/).slice(1).filter(Boolean);
    restMsg.forEach(extra => lines.push(`    ${extra}`));

    if (d.sourceLine) {
      const linePrefix = `    ${d.line} | `;
      lines.push(`${linePrefix}${d.sourceLine}`);
      if (d.column > 0) {
        const spaces = ' '.repeat(linePrefix.length + Math.max(0, d.column - 1));
        lines.push(`${spaces}^`);
      }
    }
  }
  return lines;
}

/**
 * Compiles a student's backend workspace via the warm javax.tools.JavaCompiler HTTP service.
 */
async function compileViaWarmProgrammaticApi({
  backendDir,
  classesDir,
  cpFile,
  depClasspath,
  javaFiles,
  runtimeEnv,
  onLogLine
}) {
  const buildLines = [];
  const emit = (line) => {
    buildLines.push(line);
    if (onLogLine) onLogLine(line);
  };

  const port = getDaemonPort();
  const health = await ensureWarmCompilerDaemon(runtimeEnv);

  emit(`[COMPILER-API] Engine: PROGRAMMATIC_API (Warm javax.tools.JavaCompiler on 127.0.0.1:${port}, JDK ${health.jdk})`);
  emit(`[COMPILER-API] Compiling ${javaFiles.length} Java source file(s) in-memory via CompilationTask...`);

  const compileTimeoutMs = Math.max(15000, config.RUN_TIMEOUT_MS || 20000);
  const res = await httpJsonRequest(
    port,
    '/compile',
    'POST',
    {
      outputDir: classesDir,
      classpathFile: fs.existsSync(cpFile) ? cpFile : '',
      workspaceRoot: backendDir,
      sourceFiles: javaFiles
    },
    compileTimeoutMs
  );

  const payload = res.data || {};
  const diagnostics = Array.isArray(payload.diagnostics) ? payload.diagnostics : [];
  const durationMs = payload.durationMs || 0;

  if (diagnostics.length > 0) {
    formatDiagnosticsToLogLines(diagnostics).forEach(emit);
  }
  if (payload.error) {
    emit(`[COMPILER-API] ERROR: ${payload.error}`);
  }

  if (payload.success) {
    emit(`[COMPILER-API] BUILD SUCCESS (${javaFiles.length} source files compiled in ${durationMs}ms via warm JavaCompiler API)`);
  } else {
    const errCount = diagnostics.filter(d => (d.kind || '').toUpperCase() === 'ERROR').length;
    emit(`[COMPILER-API] BUILD FAILURE (${errCount || 1} error(s) detected in ${durationMs}ms)`);
  }

  return {
    success: Boolean(payload.success),
    exitCode: payload.success ? 0 : 1,
    buildOutput: buildLines.join('\n'),
    classesDir,
    depClasspath,
    compilerEngine: 'PROGRAMMATIC_API',
    compileDurationMs: durationMs,
    diagnostics
  };
}

async function getCompilerStatus() {
  const configured = String(config.JAVA_COMPILER_ENGINE || 'JAVAC_CLI').toUpperCase();
  const port = getDaemonPort();
  const health = configured === 'PROGRAMMATIC_API' ? await checkDaemonHealth(port) : null;
  return {
    configuredEngine: configured,
    availableEngines: ['JAVAC_CLI', 'PROGRAMMATIC_API'],
    daemonPort: port,
    daemonWarm: Boolean(health),
    daemonInfo: health || null
  };
}

function stopWarmCompilerDaemon() {
  if (daemonProc && daemonProc.pid) {
    const pid = daemonProc.pid;
    daemonProc = null;
    killDaemonTree(pid);
  }
}

module.exports = {
  ensureWarmCompilerDaemon,
  compileViaWarmProgrammaticApi,
  checkDaemonHealth,
  getCompilerStatus,
  stopWarmCompilerDaemon
};
