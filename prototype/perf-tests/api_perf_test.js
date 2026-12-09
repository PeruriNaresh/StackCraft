#!/usr/bin/env node
/**
 * STACKCRAFT FULL-STACK ASSESSMENT PLATFORM — COMPLETE API PERFORMANCE TEST SUITE
 *
 * Benchmarks EVERY API endpoint exposed by prototype/server.js (42 routes across Platform,
 * Auth/RBAC, Student Dashboard, Practice Sandbox, Exam Lifecycle, Real JVM/Compiler/SSE/Maven
 * Execution, and Instructor/Admin/Workflow), plus a concurrent burst load check.
 *
 * Generates a uniquely named plain-text report on every run:
 *   prototype/perf-tests/reports/api-perf-report_YYYY-MM-DD_HH-mm-ss-SSS_<rand>.txt
 *
 * Usage:
 *   node perf-tests/api_perf_test.js
 *   node perf-tests/api_perf_test.js --iterations 15 --heavy-iterations 2 --concurrency 5
 *   node perf-tests/api_perf_test.js --base-url http://localhost:3000
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const https = require('https');

// ============================================================================
// CLI ARGUMENT PARSING
// ============================================================================
function parseCliArgs(argv) {
  const opts = {
    baseUrl: 'http://127.0.0.1:3000',
    iterations: 8,
    heavyIterations: 2,
    concurrency: 4,
    burstRequests: 24,
    outDir: path.join(__dirname, 'reports')
  };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--base-url' && v) { opts.baseUrl = v.replace(/\/+$/, ''); i++; }
    else if (k === '--iterations' && v) { opts.iterations = Math.max(1, parseInt(v, 10) || 8); i++; }
    else if (k === '--heavy-iterations' && v) { opts.heavyIterations = Math.max(1, parseInt(v, 10) || 2); i++; }
    else if (k === '--concurrency' && v) { opts.concurrency = Math.max(1, parseInt(v, 10) || 4); i++; }
    else if (k === '--burst-requests' && v) { opts.burstRequests = Math.max(4, parseInt(v, 10) || 24); i++; }
    else if (k === '--out-dir' && v) { opts.outDir = path.resolve(v); i++; }
  }
  return opts;
}

const OPTS = parseCliArgs(process.argv);

// ============================================================================
// UNIQUE TIMESTAMPED REPORT FILENAME GENERATOR
// ============================================================================
function generateUniqueReportFile(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const now = new Date();
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_`
    + `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}-${pad(now.getMilliseconds(), 3)}`;
  const rand = crypto.randomBytes(2).toString('hex');
  const fileName = `api-perf-report_${stamp}_${rand}.txt`;
  return {
    runId: `PERF-${stamp}-${rand.toUpperCase()}`,
    fileName,
    fullPath: path.join(outDir, fileName),
    isoTimestamp: now.toISOString()
  };
}

// ============================================================================
// LOW-LEVEL HTTP & SSE TIMING HELPERS (HIGH-RESOLUTION hrtime)
// ============================================================================
function timedHttpRequest(method, reqPath, body = null, headers = {}, timeoutMs = 45000) {
  return new Promise((resolve) => {
    const fullUrl = new URL(reqPath, OPTS.baseUrl);
    const isHttps = fullUrl.protocol === 'https:';
    const mod = isHttps ? https : http;
    const bodyStr = body !== null && body !== undefined
      ? (typeof body === 'string' ? body : JSON.stringify(body))
      : null;

    const reqHeaders = { ...headers };
    if (bodyStr !== null) {
      if (!reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(bodyStr, 'utf8');
    }

    const startNs = process.hrtime.bigint();
    const req = mod.request({
      hostname: fullUrl.hostname,
      port: fullUrl.port || (isHttps ? 443 : 80),
      path: fullUrl.pathname + fullUrl.search,
      method,
      headers: reqHeaders,
      timeout: timeoutMs
    }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        const buf = Buffer.concat(chunks);
        const text = buf.toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (_) {}
        resolve({
          ok: true,
          status: res.statusCode,
          durationMs,
          bytes: buf.length,
          text,
          json,
          error: null
        });
      });
    });

    req.on('error', (err) => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      resolve({ ok: false, status: 0, durationMs, bytes: 0, text: '', json: null, error: err.message });
    });

    req.on('timeout', () => {
      req.destroy();
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      resolve({ ok: false, status: 504, durationMs, bytes: 0, text: '', json: null, error: `Timeout after ${timeoutMs}ms` });
    });

    if (bodyStr !== null) req.write(bodyStr);
    req.end();
  });
}

function timedSseStream(reqPath, timeoutMs = 45000) {
  return new Promise((resolve) => {
    const fullUrl = new URL(reqPath, OPTS.baseUrl);
    const mod = fullUrl.protocol === 'https:' ? https : http;
    const startNs = process.hrtime.bigint();
    let totalBytes = 0;
    let eventCount = 0;
    let statusCode = 0;
    let completeEventSeen = false;

    const req = mod.request({
      hostname: fullUrl.hostname,
      port: fullUrl.port || 80,
      path: fullUrl.pathname + fullUrl.search,
      method: 'GET',
      headers: { Accept: 'text/event-stream' },
      timeout: timeoutMs
    }, (res) => {
      statusCode = res.statusCode;
      res.on('data', chunk => {
        totalBytes += chunk.length;
        const s = chunk.toString('utf8');
        const matches = s.match(/data:/g);
        if (matches) eventCount += matches.length;
        if (s.includes('event: complete')) completeEventSeen = true;
      });
      res.on('end', () => {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        resolve({
          ok: statusCode === 200 && completeEventSeen,
          status: statusCode,
          durationMs,
          bytes: totalBytes,
          events: eventCount,
          error: completeEventSeen ? null : 'SSE ended without complete event'
        });
      });
    });

    req.on('error', (err) => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      resolve({ ok: false, status: 0, durationMs, bytes: totalBytes, events: eventCount, error: err.message });
    });
    req.on('timeout', () => {
      req.destroy();
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      resolve({ ok: false, status: 504, durationMs, bytes: totalBytes, events: eventCount, error: `SSE timeout after ${timeoutMs}ms` });
    });
    req.end();
  });
}

// ============================================================================
// STATISTICS ENGINE
// ============================================================================
function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarizeSamples(meta, samples) {
  const durations = samples.map(s => s.durationMs).sort((a, b) => a - b);
  const totalMs = durations.reduce((a, b) => a + b, 0);
  const avgMs = durations.length ? totalMs / durations.length : 0;
  const minMs = durations.length ? durations[0] : 0;
  const maxMs = durations.length ? durations[durations.length - 1] : 0;
  const p50Ms = percentile(durations, 50);
  const p95Ms = percentile(durations, 95);
  const p99Ms = percentile(durations, 99);
  const avgBytes = samples.length ? Math.round(samples.reduce((a, s) => a + (s.bytes || 0), 0) / samples.length) : 0;
  const passCount = samples.filter(s => s.passed).length;
  const failCount = samples.length - passCount;
  const rps = totalMs > 0 ? (samples.length / (totalMs / 1000)) : 0;
  const statuses = [...new Set(samples.map(s => s.status))].join(',');
  const errors = [...new Set(samples.map(s => s.error).filter(Boolean))];

  return {
    ...meta,
    count: samples.length,
    passCount,
    failCount,
    statuses,
    minMs,
    avgMs,
    p50Ms,
    p95Ms,
    p99Ms,
    maxMs,
    rps,
    avgBytes,
    errors
  };
}

async function benchEndpoint(meta, fn, iterations) {
  const expected = Array.isArray(meta.expectStatus) ? meta.expectStatus : [meta.expectStatus || 200];
  const samples = [];
  for (let i = 0; i < iterations; i++) {
    const res = await fn(i);
    const passed = res.status !== 0 && expected.includes(res.status) && !res.error;
    samples.push({
      durationMs: res.durationMs,
      status: res.status,
      bytes: res.bytes || 0,
      passed,
      error: passed ? null : (res.error || `Unexpected HTTP ${res.status} (expected ${expected.join('/')})`),
      raw: res
    });
  }
  const summary = summarizeSamples(meta, samples);
  const tag = summary.failCount === 0 ? 'PASS' : 'FAIL';
  console.log(
    `  [${tag}] ${meta.method.padEnd(4)} ${meta.name.padEnd(40)} | n=${String(summary.count).padStart(2)} | `
    + `avg=${summary.avgMs.toFixed(1).padStart(7)}ms | p95=${summary.p95Ms.toFixed(1).padStart(7)}ms | HTTP ${summary.statuses}`
  );
  return { summary, lastResponse: samples.length ? samples[samples.length - 1].raw : null };
}

async function runConcurrentBurst(endpoints, totalRequests, concurrency) {
  const results = [];
  let cursor = 0;
  const wallStart = process.hrtime.bigint();

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= totalRequests) break;
      const ep = endpoints[idx % endpoints.length];
      const r = await timedHttpRequest(ep.method, ep.path);
      results.push({
        durationMs: r.durationMs,
        status: r.status,
        bytes: r.bytes,
        passed: r.status === 200 && !r.error,
        error: r.error
      });
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const wallMs = Number(process.hrtime.bigint() - wallStart) / 1e6;
  const sum = summarizeSamples({ name: 'Concurrent Read Burst', method: 'MIX', category: 'CONCURRENCY' }, results);
  return {
    ...sum,
    wallMs,
    concurrency,
    aggregateRps: wallMs > 0 ? (results.length / (wallMs / 1000)) : 0
  };
}

// ============================================================================
// REPORT FORMATTING (CLEAN ALIGNED PLAIN-TEXT REPORT)
// ============================================================================
function padR(str, len) {
  const s = String(str);
  return s.length >= len ? s.slice(0, len) : s + ' '.repeat(len - s.length);
}
function padL(str, len) {
  const s = String(str);
  return s.length >= len ? s.slice(0, len) : ' '.repeat(len - s.length) + s;
}

function buildTextReport({ reportMeta, posture, results, burstStats, totalSuiteMs }) {
  const lines = [];
  const hr = '='.repeat(124);
  const sub = '-'.repeat(124);

  const totalEndpoints = results.length;
  const totalRequests = results.reduce((a, r) => a + r.count, 0);
  const totalPassed = results.reduce((a, r) => a + r.passCount, 0);
  const totalFailed = results.reduce((a, r) => a + r.failCount, 0);
  const passRate = totalRequests > 0 ? ((totalPassed / totalRequests) * 100).toFixed(2) : '0.00';

  const fastResults = results.filter(r => !r.heavy);
  const heavyResults = results.filter(r => r.heavy);
  const fastAvg = fastResults.length
    ? (fastResults.reduce((a, r) => a + r.avgMs, 0) / fastResults.length)
    : 0;
  const heavyAvg = heavyResults.length
    ? (heavyResults.reduce((a, r) => a + r.avgMs, 0) / heavyResults.length)
    : 0;

  lines.push(hr);
  lines.push('  STACKCRAFT FULL-STACK ASSESSMENT PLATFORM — API PERFORMANCE TEST REPORT');
  lines.push(hr);
  lines.push(`  Run ID               : ${reportMeta.runId}`);
  lines.push(`  Generated At (ISO)   : ${reportMeta.isoTimestamp}`);
  lines.push(`  Report File          : ${reportMeta.fileName}`);
  lines.push(`  Target Base URL      : ${OPTS.baseUrl}`);
  lines.push(`  Standard Iterations  : ${OPTS.iterations} req/endpoint | Heavy (JVM/Maven) Iterations: ${OPTS.heavyIterations} req/endpoint`);
  if (posture) {
    const comp = posture.compiler || {};
    lines.push(`  Sandbox Mode         : ${posture.configuredSandboxMode || 'N/A'} (Active Driver: ${posture.activeDriver || 'N/A'})`);
    lines.push(`  Java Compiler Engine : ${comp.configuredEngine || 'N/A'} (Warm Daemon: ${comp.daemonWarm ? `YES on :${comp.daemonPort} JDK ${comp.daemonInfo && comp.daemonInfo.jdk}` : 'NO'})`);
  }
  lines.push(hr);
  lines.push('');

  lines.push('1. EXECUTIVE SUMMARY');
  lines.push(sub);
  lines.push(`  Endpoints Benchmarked : ${totalEndpoints}`);
  lines.push(`  Total HTTP/SSE Calls  : ${totalRequests}  (Passed: ${totalPassed}, Failed: ${totalFailed}, Success Rate: ${passRate}%)`);
  lines.push(`  Total Suite Duration  : ${(totalSuiteMs / 1000).toFixed(2)} s`);
  lines.push(`  Avg Latency (Fast API): ${fastAvg.toFixed(2)} ms across ${fastResults.length} REST endpoints`);
  lines.push(`  Avg Latency (JVM/Exec): ${heavyAvg.toFixed(2)} ms across ${heavyResults.length} real compile/boot/test endpoints`);
  lines.push(`  Concurrent Burst (${burstStats.concurrency}x): ${burstStats.count} reqs in ${burstStats.wallMs.toFixed(1)} ms -> ${burstStats.aggregateRps.toFixed(1)} req/s (P95: ${burstStats.p95Ms.toFixed(1)} ms)`);
  lines.push(`  Overall Suite Verdict : ${totalFailed === 0 ? 'PASS (100% APIs healthy)' : `ATTENTION (${totalFailed} request failure(s) recorded)`}`);
  lines.push('');

  lines.push('2. PER-ENDPOINT PERFORMANCE BREAKDOWN');
  const categories = [...new Set(results.map(r => r.category))];
  const header =
    `${padR('METHOD', 6)} `
    + `${padR('ENDPOINT', 42)} `
    + `${padL('N', 3)} `
    + `${padL('OK/ERR', 7)} `
    + `${padL('HTTP', 7)} `
    + `${padL('MIN ms', 8)} `
    + `${padL('AVG ms', 8)} `
    + `${padL('P50 ms', 8)} `
    + `${padL('P95 ms', 8)} `
    + `${padL('MAX ms', 8)} `
    + `${padL('REQ/S', 7)} `
    + `${padL('BYTES', 7)}`;

  for (const cat of categories) {
    lines.push('');
    lines.push(`  [Category: ${cat}]`);
    lines.push('  ' + sub);
    lines.push('  ' + header);
    lines.push('  ' + sub);
    for (const r of results.filter(x => x.category === cat)) {
      const row =
        `${padR(r.method, 6)} `
        + `${padR(r.name, 42)} `
        + `${padL(r.count, 3)} `
        + `${padL(`${r.passCount}/${r.failCount}`, 7)} `
        + `${padL(r.statuses, 7)} `
        + `${padL(r.minMs.toFixed(1), 8)} `
        + `${padL(r.avgMs.toFixed(1), 8)} `
        + `${padL(r.p50Ms.toFixed(1), 8)} `
        + `${padL(r.p95Ms.toFixed(1), 8)} `
        + `${padL(r.maxMs.toFixed(1), 8)} `
        + `${padL(r.rps.toFixed(1), 7)} `
        + `${padL(r.avgBytes, 7)}`;
      lines.push('  ' + row);
      if (r.errors.length) {
        lines.push(`         -> ERRORS: ${r.errors.join(' | ')}`);
      }
    }
  }

  lines.push('');
  lines.push('3. LATENCY RANKINGS');
  lines.push(sub);
  const bySlow = [...results].sort((a, b) => b.avgMs - a.avgMs);
  lines.push('  Top 5 Slowest Endpoints (by Avg Latency):');
  bySlow.slice(0, 5).forEach((r, idx) => {
    lines.push(`    ${idx + 1}. ${r.method.padEnd(4)} ${r.name.padEnd(42)} avg=${r.avgMs.toFixed(1)} ms | p95=${r.p95Ms.toFixed(1)} ms | max=${r.maxMs.toFixed(1)} ms`);
  });

  const byFast = [...results].sort((a, b) => a.avgMs - b.avgMs);
  lines.push('');
  lines.push('  Top 5 Fastest Endpoints (by Avg Latency):');
  byFast.slice(0, 5).forEach((r, idx) => {
    lines.push(`    ${idx + 1}. ${r.method.padEnd(4)} ${r.name.padEnd(42)} avg=${r.avgMs.toFixed(2)} ms | p95=${r.p95Ms.toFixed(2)} ms`);
  });

  lines.push('');
  lines.push('4. CONCURRENT LOAD BURST SUMMARY');
  lines.push(sub);
  lines.push(`  Workers (Concurrency) : ${burstStats.concurrency}`);
  lines.push(`  Total Burst Requests  : ${burstStats.count} (Passed: ${burstStats.passCount}, Failed: ${burstStats.failCount})`);
  lines.push(`  Total Wall Time       : ${burstStats.wallMs.toFixed(1)} ms`);
  lines.push(`  Aggregate Throughput  : ${burstStats.aggregateRps.toFixed(1)} req/s`);
  lines.push(`  Latency Distribution  : min=${burstStats.minMs.toFixed(1)}ms | avg=${burstStats.avgMs.toFixed(1)}ms | p50=${burstStats.p50Ms.toFixed(1)}ms | p95=${burstStats.p95Ms.toFixed(1)}ms | max=${burstStats.maxMs.toFixed(1)}ms`);

  lines.push('');
  lines.push('5. PERFORMANCE OBSERVATIONS & SLA CHECK');
  lines.push(sub);
  const slowFastApis = fastResults.filter(r => r.p95Ms > 250);
  if (slowFastApis.length === 0) {
    lines.push('  [OK]   All standard REST APIs stayed under 250ms P95 latency.');
  } else {
    slowFastApis.forEach(r => {
      lines.push(`  [WARN] Standard API ${r.method} ${r.name} exceeded 250ms P95 (${r.p95Ms.toFixed(1)} ms).`);
    });
  }
  const slowHeavy = heavyResults.filter(r => r.p95Ms > 15000);
  if (slowHeavy.length === 0) {
    lines.push('  [OK]   All real JVM / Spring Boot / Maven execution APIs completed within 15s P95.');
  } else {
    slowHeavy.forEach(r => {
      lines.push(`  [WARN] Heavy execution API ${r.method} ${r.name} exceeded 15s P95 (${r.p95Ms.toFixed(1)} ms).`);
    });
  }
  if (totalFailed > 0) {
    lines.push(`  [FAIL] ${totalFailed} request(s) returned unexpected status codes or errors — inspect details above.`);
  } else {
    lines.push('  [OK]   Zero unexpected HTTP errors or timeouts across all tested endpoints.');
  }

  lines.push(hr);
  lines.push(`  END OF REPORT (${reportMeta.runId})`);
  lines.push(hr);
  lines.push('');

  return lines.join('\n');
}

// ============================================================================
// MAIN SUITE RUNNER (ALL 42 APIs)
// ============================================================================
async function main() {
  const suiteStart = process.hrtime.bigint();
  const reportMeta = generateUniqueReportFile(OPTS.outDir);

  console.log('========================================================================');
  console.log(' STACKCRAFT API PERFORMANCE TEST SUITE');
  console.log(` Base URL : ${OPTS.baseUrl}`);
  console.log(` Report   : ${reportMeta.fullPath}`);
  console.log('========================================================================');

  // Verify server reachability first
  const probe = await timedHttpRequest('GET', '/api/v2/security/posture', null, {}, 5000);
  if (probe.status !== 200) {
    throw new Error(`Target server unreachable at ${OPTS.baseUrl} (HTTP ${probe.status}: ${probe.error || 'connection refused'})`);
  }
  const posture = probe.json || null;
  const results = [];
  const N = OPTS.iterations;
  const H = OPTS.heavyIterations;

  // --------------------------------------------------------------------------
  // 1. PLATFORM & CONFIGURATION APIs (6)
  // --------------------------------------------------------------------------
  console.log('\n[1/6] Benchmarking Platform & System APIs...');
  results.push((await benchEndpoint({ category: 'Platform & System', method: 'GET', name: '/api/v2/config', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/config'), N)).summary);
  results.push((await benchEndpoint({ category: 'Platform & System', method: 'GET', name: '/api/v2/security/posture', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/security/posture'), N)).summary);
  results.push((await benchEndpoint({ category: 'Platform & System', method: 'GET', name: '/api/v2/workspaces/hierarchy', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/workspaces/hierarchy'), N)).summary);
  results.push((await benchEndpoint({ category: 'Platform & System', method: 'GET', name: '/api/v2/templates', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/templates'), N)).summary);
  results.push((await benchEndpoint({ category: 'Platform & System', method: 'GET', name: '/api/v2/assessment-management/tree', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/assessment-management/tree'), N)).summary);
  results.push((await benchEndpoint({ category: 'Platform & System', method: 'GET', name: '/api/v2/db/status', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/db/status'), N)).summary);

  // --------------------------------------------------------------------------
  // 2. AUTHENTICATION & RBAC APIs (6)
  // --------------------------------------------------------------------------
  console.log('\n[2/6] Benchmarking Authentication & RBAC APIs...');
  results.push((await benchEndpoint(
    { category: 'Auth & RBAC', method: 'POST', name: '/api/v2/auth/login', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/auth/login', { email: 'student@codearena.io', password: 'password123' }),
    N
  )).summary);
  results.push((await benchEndpoint({ category: 'Auth & RBAC', method: 'GET', name: '/api/v2/user/profile', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/user/profile'), N)).summary);
  results.push((await benchEndpoint(
    { category: 'Auth & RBAC', method: 'POST', name: '/api/v2/user/switch-role (403 guard)', expectStatus: 403 },
    () => timedHttpRequest('POST', '/api/v2/user/switch-role', { role: 'ADMIN' }),
    N
  )).summary);
  results.push((await benchEndpoint({ category: 'Auth & RBAC', method: 'GET', name: '/api/v2/admin/rbac-matrix', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/admin/rbac-matrix'), N)).summary);
  // Test register validation path cleanly (HTTP 400 on existing email avoids polluting DB with fake users!)
  results.push((await benchEndpoint(
    { category: 'Auth & RBAC', method: 'POST', name: '/api/v2/auth/register (dup check)', expectStatus: [201, 400] },
    () => timedHttpRequest('POST', '/api/v2/auth/register', { fullName: 'Alex Mercer', email: 'student@codearena.io', password: 'password123', confirmPassword: 'password123' }),
    N
  )).summary);

  // --------------------------------------------------------------------------
  // 3. STUDENT DASHBOARD & PRACTICE SANDBOX APIs (5)
  // --------------------------------------------------------------------------
  console.log('\n[3/6] Benchmarking Student Dashboard & Practice Sandbox APIs...');
  results.push((await benchEndpoint({ category: 'Dashboard & Practice', method: 'GET', name: '/api/v2/student/dashboard', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/student/dashboard?userId=usr_student_01'), N)).summary);
  results.push((await benchEndpoint({ category: 'Dashboard & Practice', method: 'GET', name: '/api/v2/practice/catalog', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/practice/catalog'), N)).summary);

  const createdPracticeIds = [];
  const pracStartRes = await benchEndpoint(
    { category: 'Dashboard & Practice', method: 'POST', name: '/api/v2/practice/start', expectStatus: [200, 201] },
    async () => {
      const r = await timedHttpRequest('POST', '/api/v2/practice/start', { level: 2, questionId: 'L2-Q1', userId: 'usr_student_01' });
      if (r.json && r.json.session && r.json.session.sessionId) createdPracticeIds.push(r.json.session.sessionId);
      return r;
    },
    Math.min(4, N)
  );
  results.push(pracStartRes.summary);

  const activePracticeId = createdPracticeIds[createdPracticeIds.length - 1] || 'PRAC-NONE';
  results.push((await benchEndpoint(
    { category: 'Dashboard & Practice', method: 'GET', name: '/api/v2/exam/angular-preview/:id/2', expectStatus: 200 },
    () => timedHttpRequest('GET', `/api/v2/exam/angular-preview/${encodeURIComponent(activePracticeId)}/2`),
    N
  )).summary);

  results.push((await benchEndpoint(
    { category: 'Dashboard & Practice', method: 'POST', name: '/api/v2/practice/cleanup', expectStatus: 200 },
    (i) => timedHttpRequest('POST', '/api/v2/practice/cleanup', { sessionId: createdPracticeIds[i] || activePracticeId }),
    Math.max(1, createdPracticeIds.length)
  )).summary);

  // --------------------------------------------------------------------------
  // 4. EXAM LIFECYCLE & WORKSPACE APIs (10)
  // --------------------------------------------------------------------------
  console.log('\n[4/6] Benchmarking Exam Lifecycle & Workspace APIs...');
  const createdExamIds = [];
  let mainExamSession = null;
  const startExamRes = await benchEndpoint(
    { category: 'Exam Lifecycle', method: 'POST', name: '/api/v2/exam/start', expectStatus: 201 },
    async () => {
      const r = await timedHttpRequest('POST', '/api/v2/exam/start', { userId: 'usr_student_01' });
      if (r.json && r.json.session) {
        createdExamIds.push(r.json.session.sessionId);
        mainExamSession = r.json.session;
      }
      return r;
    },
    Math.min(3, N)
  );
  results.push(startExamRes.summary);

  const examId = mainExamSession.sessionId;
  const l1Editable = (mainExamSession.editableFiles && mainExamSession.editableFiles[1] && mainExamSession.editableFiles[1][0])
    || Object.keys(mainExamSession.files[1])[0];
  const l1StarterContent = mainExamSession.files[1][l1Editable] || '';

  results.push((await benchEndpoint({ category: 'Exam Lifecycle', method: 'GET', name: '/api/v2/exam/active-session', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/exam/active-session?userId=usr_student_01'), N)).summary);
  results.push((await benchEndpoint({ category: 'Exam Lifecycle', method: 'GET', name: '/api/v2/exam/session/:id', expectStatus: 200 }, () => timedHttpRequest('GET', `/api/v2/exam/session/${examId}`), N)).summary);
  results.push((await benchEndpoint({ category: 'Exam Lifecycle', method: 'GET', name: '/api/v2/exam/blueprint/:id', expectStatus: 200 }, () => timedHttpRequest('GET', `/api/v2/exam/blueprint/${examId}`), N)).summary);
  results.push((await benchEndpoint(
    { category: 'Exam Lifecycle', method: 'POST', name: '/api/v2/exam/save', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/exam/save', { sessionId: examId, level: 1, filePath: l1Editable, content: l1StarterContent }),
    N
  )).summary);
  results.push((await benchEndpoint(
    { category: 'Exam Lifecycle', method: 'POST', name: '/api/v2/exam/workspace/snapshot', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/exam/workspace/snapshot', { sessionId: examId, level: 1, reason: 'PERF_BENCH' }),
    Math.min(4, N)
  )).summary);
  results.push((await benchEndpoint(
    { category: 'Exam Lifecycle', method: 'POST', name: '/api/v2/exam/reset-file', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/exam/reset-file', { sessionId: examId, level: 1, filePath: l1Editable }),
    Math.min(4, N)
  )).summary);
  results.push((await benchEndpoint({ category: 'Exam Lifecycle', method: 'GET', name: '/api/v2/exam/logs/:id', expectStatus: 200 }, () => timedHttpRequest('GET', `/api/v2/exam/logs/${examId}`), N)).summary);
  results.push((await benchEndpoint(
    { category: 'Exam Lifecycle', method: 'POST', name: '/api/v2/exam/preview-simulate', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/exam/preview-simulate', { sessionId: examId, level: 1, params: { methodName: 'validateUser' } }),
    N
  )).summary);
  results.push((await benchEndpoint(
    { category: 'Exam Lifecycle', method: 'POST', name: '/api/hints/claim', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/hints/claim', { sessionId: examId, level: 1, tier: 1, penalty: 0 }),
    Math.min(4, N)
  )).summary);

  // --------------------------------------------------------------------------
  // 5. REAL JVM COMPILATION, SPRING BOOT RUNTIME, SSE & JUNIT GRADING APIs (6)
  // --------------------------------------------------------------------------
  console.log('\n[5/6] Benchmarking Real JVM Compile / Spring Boot / SSE / Maven JUnit APIs...');
  results.push((await benchEndpoint(
    { category: 'Real JVM & Grading', method: 'POST', name: '/api/v2/exam/run (compile+boot)', expectStatus: 200, heavy: true },
    () => timedHttpRequest('POST', '/api/v2/exam/run', { sessionId: examId, level: 1, target: 'BACKEND' }, {}, 60000),
    H
  )).summary);
  results.push((await benchEndpoint(
    { category: 'Real JVM & Grading', method: 'GET', name: '/api/v2/exam/logs/stream (SSE)', expectStatus: 200, heavy: true },
    () => timedSseStream(`/api/v2/exam/logs/stream?sessionId=${encodeURIComponent(examId)}&level=1&target=BACKEND`, 60000),
    H
  )).summary);
  results.push((await benchEndpoint(
    { category: 'Real JVM & Grading', method: 'POST', name: '/api/v2/exam/api-request (live HTTP)', expectStatus: 200, heavy: true },
    () => timedHttpRequest('POST', '/api/v2/exam/api-request', { sessionId: examId, level: 1, method: 'GET', url: '/api/health' }, {}, 60000),
    H
  )).summary);
  results.push((await benchEndpoint(
    { category: 'Real JVM & Grading', method: 'POST', name: '/api/v2/exam/test (Maven JUnit 5)', expectStatus: 200, heavy: true },
    () => timedHttpRequest('POST', '/api/v2/exam/test', { sessionId: examId, level: 1 }, {}, 90000),
    H
  )).summary);
  results.push((await benchEndpoint(
    { category: 'Real JVM & Grading', method: 'POST', name: '/api/v2/exam/submit-level', expectStatus: 200, heavy: true },
    () => timedHttpRequest('POST', '/api/v2/exam/submit-level', { sessionId: examId, level: 1 }, {}, 90000),
    1
  )).summary);
  results.push((await benchEndpoint(
    { category: 'Real JVM & Grading', method: 'POST', name: '/api/v2/exam/finish (cleanup)', expectStatus: 200 },
    (i) => timedHttpRequest('POST', '/api/v2/exam/finish', { sessionId: createdExamIds[i] }),
    createdExamIds.length
  )).summary);

  // --------------------------------------------------------------------------
  // 6. INSTRUCTOR, QUESTION BANK, WORKFLOW & ADMIN APIs (10)
  // --------------------------------------------------------------------------
  console.log('\n[6/6] Benchmarking Instructor, Question Bank, Workflow & Admin APIs...');
  // Authenticate as Instructor for instructor-only routes
  await timedHttpRequest('POST', '/api/v2/auth/login', { email: 'instructor@codearena.io', password: 'password123' });

  const studentsRes = await benchEndpoint({ category: 'Instructor & Admin', method: 'GET', name: '/api/v2/instructor/students', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/instructor/students'), N);
  results.push(studentsRes.summary);
  const firstStudent = studentsRes.lastResponse && studentsRes.lastResponse.json && studentsRes.lastResponse.json.students && studentsRes.lastResponse.json.students[0];

  results.push((await benchEndpoint(
    { category: 'Instructor & Admin', method: 'POST', name: '/api/v2/instructor/approve-student', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/instructor/approve-student', { studentId: firstStudent ? firstStudent.id : 'usr_student_01', status: (firstStudent && firstStudent.approvalStatus) || 'APPROVED' }),
    Math.min(4, N)
  )).summary);

  const qListRes = await benchEndpoint({ category: 'Instructor & Admin', method: 'GET', name: '/api/v2/questions', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/questions'), N);
  results.push(qListRes.summary);

  const aiGenRes = await benchEndpoint(
    { category: 'Instructor & Admin', method: 'POST', name: '/api/v2/ai/generate-challenge', expectStatus: 201 },
    () => timedHttpRequest('POST', '/api/v2/ai/generate-challenge', { title: 'Perf Bench Probe', level: 1, requirements: 'Benchmark validation', probe1: 'Signature check' }),
    1
  );
  results.push(aiGenRes.summary);
  const generatedQId = (aiGenRes.lastResponse && aiGenRes.lastResponse.json && aiGenRes.lastResponse.json.question && aiGenRes.lastResponse.json.question.id)
    || 'L1-Q1';

  results.push((await benchEndpoint(
    { category: 'Instructor & Admin', method: 'POST', name: '/api/v2/canary/execute', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/canary/execute', { questionId: generatedQId }),
    Math.min(3, N)
  )).summary);

  results.push((await benchEndpoint(
    { category: 'Instructor & Admin', method: 'POST', name: '/api/v2/workflow/decision', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/workflow/decision', { questionId: generatedQId, action: 'DRAFT', comments: 'Perf test' }),
    Math.min(3, N)
  )).summary);

  results.push((await benchEndpoint(
    { category: 'Instructor & Admin', method: 'POST', name: '/api/v2/workflow/review (alias)', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/workflow/review', { questionId: generatedQId, decision: 'DRAFT', comments: 'Perf test alias' }),
    Math.min(3, N)
  )).summary);

  results.push((await benchEndpoint({ category: 'Instructor & Admin', method: 'GET', name: '/api/v2/workflow/logs', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/workflow/logs'), N)).summary);
  results.push((await benchEndpoint({ category: 'Instructor & Admin', method: 'GET', name: '/api/v2/analytics/instructor', expectStatus: 200 }, () => timedHttpRequest('GET', '/api/v2/analytics/instructor'), N)).summary);
  results.push((await benchEndpoint(
    { category: 'Instructor & Admin', method: 'POST', name: '/api/v2/admin/reap-idle-sessions', expectStatus: 200 },
    () => timedHttpRequest('POST', '/api/v2/admin/reap-idle-sessions', { overrideTtlMs: 999999999 }),
    Math.min(4, N)
  )).summary);
  results.push((await benchEndpoint({ category: 'Auth & RBAC', method: 'POST', name: '/api/v2/auth/logout', expectStatus: 200 }, () => timedHttpRequest('POST', '/api/v2/auth/logout', {}), Math.min(4, N))).summary);

  // --------------------------------------------------------------------------
  // CONCURRENT BURST LOAD CHECK
  // --------------------------------------------------------------------------
  console.log(`\n[BURST] Running concurrent load burst (${OPTS.burstRequests} reqs @ concurrency ${OPTS.concurrency})...`);
  const burstStats = await runConcurrentBurst([
    { method: 'GET', path: '/api/v2/config' },
    { method: 'GET', path: '/api/v2/security/posture' },
    { method: 'GET', path: '/api/v2/practice/catalog' },
    { method: 'GET', path: '/api/v2/student/dashboard?userId=usr_student_01' },
    { method: 'GET', path: '/api/v2/questions' },
    { method: 'GET', path: '/api/v2/db/status' }
  ], OPTS.burstRequests, OPTS.concurrency);
  console.log(`  [BURST] ${burstStats.count} reqs in ${burstStats.wallMs.toFixed(1)}ms -> ${burstStats.aggregateRps.toFixed(1)} req/s | P95=${burstStats.p95Ms.toFixed(1)}ms`);

  const totalSuiteMs = Number(process.hrtime.bigint() - suiteStart) / 1e6;
  const reportText = buildTextReport({ reportMeta, posture, results, burstStats, totalSuiteMs });

  fs.writeFileSync(reportMeta.fullPath, reportText, 'utf8');

  console.log('\n========================================================================');
  console.log(` ✅ Performance report written to:`);
  console.log(`    ${reportMeta.fullPath}`);
  console.log('========================================================================');
}

main().catch((err) => {
  console.error('❌ Performance test suite failed:', err);
  process.exit(1);
});
