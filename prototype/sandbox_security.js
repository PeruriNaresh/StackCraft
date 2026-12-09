/**
 * STACKCRAFT EXECUTION SANDBOX & CODE SECURITY MODULE
 *
 * Defense-in-depth protections for untrusted candidate code execution:
 *   1. Strict Path Containment (prevents ../, absolute path, drive-letter, and null-byte escapes)
 *   2. Minimal Allowlisted Child Process Environment (strips PGPASSWORD, DB creds, and host secrets)
 *   3. Pre-Compile Java & YAML Static Security Scanner (blocks RCE, filesystem, sockets, reflection,
 *      env theft, thread bombs, SpEL injection, and Unicode-escape obfuscation before javac/mvn runs)
 *   4. Pluggable Hardened Docker Sandbox Driver (--network=none, --read-only, --cap-drop=ALL,
 *      --security-opt=no-new-privileges, --user 65534:65534, --cpus, --memory, --pids-limit)
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const config = require('./config');

// ============================================================================
// 1. STRICT PATH CONTAINMENT
// ============================================================================

/**
 * Resolves `relPath` strictly inside `rootDir`. Throws an Error if traversal or escape is detected.
 */
function resolveSafePath(rootDir, relPath) {
  if (!rootDir || typeof rootDir !== 'string') {
    throw new Error('SECURITY_PATH_ERROR: Invalid sandbox root directory.');
  }
  if (!relPath || typeof relPath !== 'string') {
    throw new Error('SECURITY_PATH_ERROR: Empty or invalid file path.');
  }
  if (relPath.includes('\0')) {
    throw new Error('SECURITY_PATH_ERROR: Null byte detected in file path.');
  }
  // Reject absolute paths, drive letters (C:), or UNC paths
  if (path.isAbsolute(relPath) || /^[a-zA-Z]:/.test(relPath) || relPath.startsWith('\\\\') || relPath.startsWith('//')) {
    throw new Error(`SECURITY_PATH_ERROR: Absolute path not permitted: ${relPath}`);
  }

  const normalizedRel = relPath.replace(/\\/g, '/');
  const segments = normalizedRel.split('/');
  if (segments.some(seg => seg === '..')) {
    throw new Error(`SECURITY_PATH_ERROR: Path traversal ('..') blocked: ${relPath}`);
  }

  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, normalizedRel);

  const cmpRoot = process.platform === 'win32' ? resolvedRoot.toLowerCase() : resolvedRoot;
  const cmpTarget = process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;
  const prefix = cmpRoot.endsWith(path.sep) ? cmpRoot : cmpRoot + path.sep;

  if (cmpTarget !== cmpRoot && !cmpTarget.startsWith(prefix)) {
    throw new Error(`SECURITY_PATH_ERROR: Resolved path escapes sandbox root: ${relPath}`);
  }

  return resolvedTarget;
}

// ============================================================================
// 2. SANITIZED CHILD PROCESS ENVIRONMENT (ZERO HOST SECRETS LEAKED)
// ============================================================================

/**
 * Constructs a minimal allowlisted environment for child javac / java / mvn processes.
 * Host secrets (PGPASSWORD, PGUSER, PGHOST, API keys, tokens, etc.) are NEVER passed.
 */
function buildSanitizedChildEnv(javaHome, isolatedTmpDir = null) {
  const isWin = process.platform === 'win32';
  const safePathEntries = [];

  if (javaHome) {
    safePathEntries.push(path.join(javaHome, 'bin'));
  }

  if (isWin) {
    const sysRoot = process.env.SystemRoot || process.env.SYSTEMROOT || 'C:\\Windows';
    safePathEntries.push(path.join(sysRoot, 'System32'));
    safePathEntries.push(sysRoot);
  } else {
    safePathEntries.push('/usr/local/bin', '/usr/bin', '/bin');
  }

  let tmpDir = isolatedTmpDir;
  if (tmpDir) {
    try { fs.mkdirSync(tmpDir, { recursive: true }); } catch (_) { }
  } else {
    tmpDir = isWin ? (process.env.TEMP || 'C:\\Windows\\Temp') : '/tmp';
  }

  const env = {
    PATH: safePathEntries.join(path.delimiter),
    TEMP: tmpDir,
    TMP: tmpDir,
    TMPDIR: tmpDir,
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
    MAVEN_OPTS: `-Xmx${config.JVM_MAX_HEAP_MB || 384}m -XX:+ExitOnOutOfMemoryError -Djava.io.tmpdir=${tmpDir}`
  };

  if (javaHome) {
    env.JAVA_HOME = javaHome;
  }

  if (isWin) {
    env.SystemRoot = process.env.SystemRoot || process.env.SYSTEMROOT || 'C:\\Windows';
    env.COMSPEC = process.env.ComSpec || process.env.COMSPEC || 'C:\\Windows\\System32\\cmd.exe';
    // Required by Maven to locate offline ~/.m2/repository cache on Windows
    if (process.env.USERPROFILE) env.USERPROFILE = process.env.USERPROFILE;
    if (process.env.HOMEDRIVE) env.HOMEDRIVE = process.env.HOMEDRIVE;
    if (process.env.HOMEPATH) env.HOMEPATH = process.env.HOMEPATH;
  } else if (process.env.HOME) {
    env.HOME = process.env.HOME;
  }

  return env;
}

// ============================================================================
// 3. PRE-COMPILE JAVA & YAML STATIC SECURITY SCANNER
// ============================================================================

/**
 * Decodes Java lexical Unicode escapes (\uXXXX) so obfuscated payloads like
 * `java.lang.R\u0075ntime` are normalized before inspection.
 */
function decodeJavaUnicodeEscapes(src) {
  return String(src || '').replace(/\\u+([0-9a-fA-F]{4})/g, (_, hex) => {
    try {
      return String.fromCharCode(parseInt(hex, 16));
    } catch (_) {
      return '';
    }
  });
}

/**
 * Strips Java line/block comments while preserving line numbers so legitimate comments
 * do not cause false positives, while keeping string literals intact for inspection.
 */
function stripJavaCommentsPreserveLines(src) {
  let out = '';
  let i = 0;
  const len = src.length;
  let inStr = null; // '"' or "'"

  while (i < len) {
    const ch = src[i];
    const next = src[i + 1];

    if (inStr) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === inStr) inStr = null;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inStr = ch;
      out += ch;
      i++;
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < len && src[i] !== '\n') i++;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n';
        i++;
      }
      i += 2;
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

const JAVA_FORBIDDEN_RULES = [
  {
    id: 'RCE_PROCESS_EXEC',
    severity: 'CRITICAL',
    pattern: /\b(ProcessBuilder|ProcessHandle|Runtime\s*\.\s*getRuntime|java\s*\.\s*lang\s*\.\s*Runtime|java\s*\.\s*lang\s*\.\s*Process)\b/,
    message: 'OS command/process execution APIs (Runtime / ProcessBuilder / ProcessHandle) are forbidden in assessment sandboxes.'
  },
  {
    id: 'FILESYSTEM_ACCESS',
    severity: 'CRITICAL',
    pattern: /\b(?:java\s*\.\s*nio\s*\.\s*file|java\s*\.\s*io\s*\.\s*(?:File|FileInputStream|FileOutputStream|FileReader|FileWriter|RandomAccessFile|PrintWriter)|Files\s*\.|Paths\s*\.\s*get|Path\s*\.\s*of|new\s+File\s*\()/,
    message: 'Direct host filesystem access (java.io.File / java.nio.file.Files / Paths) is forbidden in assessment sandboxes.'
  },
  {
    id: 'NETWORK_SOCKET_SSRF',
    severity: 'CRITICAL',
    pattern: /\b(?:java\s*\.\s*net\s*\.|java\s*\.\s*nio\s*\.\s*channels\s*\.\s*(?:SocketChannel|ServerSocketChannel|DatagramChannel)|(?:HttpClient|HttpURLConnection|URLConnection|RestTemplate|WebClient|RestClient)\b|new\s+(?:URL|Socket|ServerSocket|DatagramSocket)\s*\()/,
    message: 'Direct outbound/internal network sockets and HTTP clients (java.net / Socket / URL / HttpClient) are forbidden.'
  },
  {
    id: 'REFLECTION_CLASSLOADER',
    severity: 'CRITICAL',
    pattern: /\b(?:java\s*\.\s*lang\s*\.\s*reflect|java\s*\.\s*lang\s*\.\s*invoke|Class\s*\.\s*forName|getDeclaredMethod|getDeclaredField|getMethod\s*\(|setAccessible\s*\(|ClassLoader|URLClassLoader|defineClass|sun\s*\.\s*misc\s*\.\s*Unsafe|jdk\s*\.\s*internal)/,
    message: 'Reflection, dynamic class loading, and sun.misc.Unsafe are forbidden in assessment sandboxes.'
  },
  {
    id: 'SCRIPT_ENGINE_NATIVE',
    severity: 'CRITICAL',
    pattern: /\b(?:javax\s*\.\s*script|ScriptEngine|ScriptEngineManager|System\s*\.\s*load(?:Library)?\s*\(|Runtime\s*\.\s*getRuntime\s*\(\s*\)\s*\.\s*load|native\s+[A-Za-z0-9_<>\[\]]+\s+[A-Za-z0-9_]+\s*\()/,
    message: 'Script engines (javax.script) and JNI native library loading are forbidden.'
  },
  {
    id: 'ENV_AND_JVM_CONTROL',
    severity: 'HIGH',
    pattern: /\b(?:System\s*\.\s*(?:getenv|getProperties|getProperty|setProperty|clearProperty|exit|halt|setSecurityManager)|java\s*\.\s*lang\s*\.\s*management|ManagementFactory|java\s*\.\s*sql\s*\.\s*DriverManager)\b/,
    message: 'Host environment inspection, System.exit/halt, JMX management, and direct JDBC DriverManager access are forbidden.'
  },
  {
    id: 'THREAD_FORK_BOMB',
    severity: 'HIGH',
    pattern: /\b(?:new\s+Thread\s*\(|Thread\s*\.\s*ofVirtual|Thread\s*\.\s*ofPlatform|ThreadFactory\b|Executors\s*\.|ForkJoinPool\b|ThreadPoolExecutor\b|ScheduledThreadPoolExecutor\b|CompletableFuture\s*\.\s*(?:runAsync|supplyAsync)\b)/,
    message: 'Spawning unmanaged OS/virtual threads or thread pools is forbidden inside ephemeral assessment sandboxes.'
  },
  {
    id: 'SPEL_INJECTION',
    severity: 'CRITICAL',
    pattern: /\b(?:SpelExpressionParser\b|ExpressionParser\b|T\s*\(\s*java\s*\.\s*lang\s*\.\s*(?:Runtime|ProcessBuilder|System|Class)\s*\))/,
    message: 'Dynamic Spring Expression Language (SpEL) code execution is forbidden.'
  }
];

const YAML_FORBIDDEN_RULES = [
  {
    id: 'YAML_DATASOURCE_ESCAPE',
    severity: 'CRITICAL',
    pattern: /(jdbc:(postgresql|mysql|mariadb|oracle|sqlserver)|spring\.datasource\.url\s*:\s*jdbc:(?!h2:mem:))/i,
    message: 'External database URLs in application.yml are forbidden (only in-memory H2 is permitted).'
  },
  {
    id: 'YAML_SPEL_EXEC',
    severity: 'CRITICAL',
    pattern: /T\s*\(\s*java\s*\.\s*lang\s*\.\s*(Runtime|ProcessBuilder|System)/i,
    message: 'SpEL command/system expressions inside configuration files are forbidden.'
  }
];

function findLineNumber(text, matchIndex) {
  if (matchIndex <= 0) return 1;
  return text.slice(0, matchIndex).split('\n').length;
}

/**
 * Scans all candidate workspace files before compilation or execution.
 * Returns { safe: boolean, violations: Array<{ file, rule, severity, line, message }> }.
 */
function scanCandidateFilesForSecurity(filesMap) {
  if (!config.ENABLE_JAVA_SECURITY_SCANNER) {
    return { safe: true, violations: [], skipped: true };
  }

  const violations = [];
  const maxFileBytes = config.SANDBOX_MAX_FILE_BYTES || 262144;
  let totalBytes = 0;

  for (const [relPath, rawContent] of Object.entries(filesMap || {})) {
    const content = String(rawContent || '');
    const byteLen = Buffer.byteLength(content, 'utf8');
    totalBytes += byteLen;

    // 1. Path sanity check
    try {
      resolveSafePath('/sandbox-check', relPath);
    } catch (pathErr) {
      violations.push({
        file: relPath,
        rule: 'PATH_TRAVERSAL',
        severity: 'CRITICAL',
        line: 1,
        message: pathErr.message
      });
      continue;
    }

    // 2. Per-file size limit
    if (byteLen > maxFileBytes) {
      violations.push({
        file: relPath,
        rule: 'FILE_SIZE_QUOTA',
        severity: 'HIGH',
        line: 1,
        message: `File size (${byteLen} bytes) exceeds sandbox limit (${maxFileBytes} bytes).`
      });
      continue;
    }

    // Skip read-only reference files from assessment-management & pom.xml
    if (relPath.includes('com/stackcraft/assessment/') || relPath === 'backend/pom.xml') {
      continue;
    }

    // 3. Java source code checks
    if (relPath.endsWith('.java')) {
      // Flag sneaky Unicode escape sequences used to hide ASCII identifiers (e.g., \u0072untime)
      if (/\\u00[4-7][0-9a-fA-F]/i.test(content)) {
        const m = content.match(/\\u00[4-7][0-9a-fA-F]/i);
        violations.push({
          file: relPath,
          rule: 'UNICODE_OBFUSCATION',
          severity: 'CRITICAL',
          line: findLineNumber(content, m ? m.index : 0),
          message: 'ASCII Unicode escape obfuscation (\\u00XX) in Java source is forbidden.'
        });
      }

      const decoded = decodeJavaUnicodeEscapes(content);
      const codeOnly = stripJavaCommentsPreserveLines(decoded);

      for (const rule of JAVA_FORBIDDEN_RULES) {
        const match = codeOnly.match(rule.pattern);
        if (match) {
          violations.push({
            file: relPath,
            rule: rule.id,
            severity: rule.severity,
            line: findLineNumber(codeOnly, match.index),
            message: `${rule.message} (matched: '${match[0].trim()}')`
          });
        }
      }
    }

    // 4. YAML / properties checks
    if (relPath.endsWith('.yml') || relPath.endsWith('.yaml') || relPath.endsWith('.properties')) {
      for (const rule of YAML_FORBIDDEN_RULES) {
        const match = content.match(rule.pattern);
        if (match) {
          violations.push({
            file: relPath,
            rule: rule.id,
            severity: rule.severity,
            line: findLineNumber(content, match.index),
            message: rule.message
          });
        }
      }
    }
  }

  const maxTotalBytes = maxFileBytes * 8;
  if (totalBytes > maxTotalBytes) {
    violations.push({
      file: '(workspace)',
      rule: 'WORKSPACE_SIZE_QUOTA',
      severity: 'HIGH',
      line: 1,
      message: `Total workspace size (${totalBytes} bytes) exceeds limit (${maxTotalBytes} bytes).`
    });
  }

  return {
    safe: violations.length === 0,
    violations
  };
}

function formatSecurityBlockReport(violations) {
  const lines = [
    '[SECURITY-GUARD] ⛔ EXECUTION BLOCKED BY SANDBOX SECURITY POLICY',
    `[SECURITY-GUARD] Detected ${violations.length} prohibited API/pattern violation(s) before compilation:`
  ];
  violations.forEach((v, idx) => {
    lines.push(`  ${idx + 1}. [${v.severity}] ${v.rule} in ${v.file}:${v.line} — ${v.message}`);
  });
  lines.push('[SECURITY-GUARD] Remove restricted host/OS/network/reflection APIs and retry.');
  return lines.join('\n');
}

// ============================================================================
// 4. PLUGGABLE HARDENED DOCKER SANDBOX DRIVER
// ============================================================================

let cachedDockerAvailable = null;

function checkDockerAvailable() {
  if (cachedDockerAvailable !== null) return cachedDockerAvailable;
  try {
    execSync('docker info --format "{{.ServerVersion}}"', {
      stdio: 'ignore',
      timeout: 3000
    });
    cachedDockerAvailable = true;
  } catch (_) {
    cachedDockerAvailable = false;
  }
  return cachedDockerAvailable;
}

/**
 * Resolves the active execution driver ('DOCKER' or 'LOCAL') from config:
 *   - DOCKER: always use Docker container isolation (errors clearly if Docker daemon is unavailable)
 *   - AUTO:   use Docker if daemon is reachable, otherwise fall back to hardened LOCAL sandbox
 *   - LOCAL:  use hardened local JVM sandbox (sanitized env, path guard, static scanner, timeouts)
 */
function resolveExecutionDriver() {
  const configured = String(config.EXECUTION_SANDBOX_MODE || 'LOCAL').toUpperCase();
  if (configured === 'DOCKER') {
    return {
      configuredMode: 'DOCKER',
      activeDriver: 'DOCKER',
      dockerAvailable: checkDockerAvailable()
    };
  }
  if (configured === 'AUTO') {
    const hasDocker = checkDockerAvailable();
    return {
      configuredMode: 'AUTO',
      activeDriver: hasDocker ? 'DOCKER' : 'LOCAL',
      dockerAvailable: hasDocker
    };
  }
  return {
    configuredMode: 'LOCAL',
    activeDriver: 'LOCAL',
    dockerAvailable: checkDockerAvailable()
  };
}

/**
 * Converts a host Windows or POSIX path to Docker bind-mount friendly format.
 */
function toDockerMountPath(hostPath) {
  return path.resolve(hostPath);
}

/**
 * Builds hardened `docker run` CLI arguments for executing javac / java / mvn inside a
 * disposable unprivileged container with strict CPU, memory, PID, capability, and network limits.
 */
function buildDockerRunArgs({
  backendDir,
  commandArgs,
  networkMode = 'none',
  publishPort = null,
  mountM2ReadOnly = false,
  containerName = null
}) {
  const image = config.SANDBOX_DOCKER_IMAGE || 'eclipse-temurin:25-jdk';
  const cpus = String(config.SANDBOX_DOCKER_CPUS || 1);
  const memMb = parseInt(config.SANDBOX_DOCKER_MEMORY_MB, 10) || 512;
  const pidsLimit = parseInt(config.SANDBOX_DOCKER_PIDS_LIMIT, 10) || 64;

  const args = [
    'run',
    '--rm',
    '--init',
    '--read-only',
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
    '--user', '65534:65534',
    '--cap-drop=ALL',
    '--security-opt', 'no-new-privileges:true',
    '--cpus', cpus,
    '--memory', `${memMb}m`,
    '--memory-swap', `${memMb}m`,
    '--pids-limit', String(pidsLimit),
    '--network', networkMode,
    '-w', '/workspace',
    '-v', `${toDockerMountPath(backendDir)}:/workspace:rw`,
    '-e', 'HOME=/tmp',
    '-e', `MAVEN_OPTS=-Xmx${config.JVM_MAX_HEAP_MB || 384}m -Djava.io.tmpdir=/tmp`
  ];

  if (containerName) {
    args.push('--name', containerName);
  }

  if (publishPort && networkMode !== 'none') {
    args.push('-p', `127.0.0.1:${publishPort}:${publishPort}`);
  }

  if (mountM2ReadOnly) {
    const m2Repo = path.join(process.env.USERPROFILE || process.env.HOME || '', '.m2', 'repository');
    if (fs.existsSync(m2Repo)) {
      args.push('-v', `${toDockerMountPath(m2Repo)}:/m2repo:ro`);
    }
  }

  args.push(image, ...commandArgs);
  return args;
}

function getSandboxSecurityPosture() {
  const driver = resolveExecutionDriver();
  return {
    configuredSandboxMode: driver.configuredMode,
    activeDriver: driver.activeDriver,
    dockerDaemonAvailable: driver.dockerAvailable,
    javaStaticSecurityScanner: !!config.ENABLE_JAVA_SECURITY_SCANNER,
    childEnvScrubbed: true,
    strictPathContainment: true,
    editableFileServerEnforcement: true,
    limits: {
      jvmMaxHeapMb: config.JVM_MAX_HEAP_MB || 384,
      runTimeoutMs: config.RUN_TIMEOUT_MS || 20000,
      maxFileBytes: config.SANDBOX_MAX_FILE_BYTES || 262144,
      dockerImage: config.SANDBOX_DOCKER_IMAGE || 'eclipse-temurin:25-jdk',
      dockerCpus: config.SANDBOX_DOCKER_CPUS || 1,
      dockerMemoryMb: config.SANDBOX_DOCKER_MEMORY_MB || 512,
      dockerPidsLimit: config.SANDBOX_DOCKER_PIDS_LIMIT || 64
    },
    productionRecommendation: driver.activeDriver === 'DOCKER'
      ? 'Container isolation active (--read-only, --cap-drop=ALL, --pids-limit, non-root user).'
      : 'Hardened LOCAL mode active (env scrubbed, path guard, static scanner). Set EXECUTION_SANDBOX_MODE=DOCKER with Docker/gVisor on Linux workers before public production deployment.'
  };
}

module.exports = {
  resolveSafePath,
  buildSanitizedChildEnv,
  scanCandidateFilesForSecurity,
  formatSecurityBlockReport,
  checkDockerAvailable,
  resolveExecutionDriver,
  buildDockerRunArgs,
  getSandboxSecurityPosture
};
