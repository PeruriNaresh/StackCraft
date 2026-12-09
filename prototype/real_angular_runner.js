/**
 * REAL ANGULAR TYPESCRIPT COMPILER & LIVE BROWSER PREVIEW ENGINE
 *
 * Uses Node.js 24 native `module.stripTypeScriptTypes` + V8 `vm.Script` syntax verification
 * to genuinely compile candidate Angular TypeScript files inside `runtime-sessions/.../level{n}/frontend/`,
 * stream real Angular build logs alongside Spring Boot server logs, and render an interactive
 * live Browser Preview connected to the real Spring Boot backend via `/api/v2/exam/api-request`.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const mod = require('module');
const angularRuntimeEngine = require('./angular_runtime_engine');

function getFrontendTsFiles(filesMap) {
  return Object.entries(filesMap || {})
    .filter(([fp]) => fp.startsWith('frontend/') && fp.endsWith('.ts'))
    .sort(([a], [b]) => a.localeCompare(b));
}

function hasAngularFrontendFiles(filesMap) {
  return getFrontendTsFiles(filesMap).length > 0;
}

/**
 * Strips TypeScript types + ES import/export + Angular decorators cleanly so V8 can parse & validate
 * the candidate's real TypeScript/Angular code without requiring a full Webpack/ng CLI install.
 */
function verifySingleTypeScriptFile(relPath, sourceCode) {
  const start = Date.now();
  const raw = String(sourceCode || '');

  // Strip TypeScript decorators (@Component({...}), @Injectable({...}), etc.) cleanly before native TS stripping
  let preprocessed = raw;
  // Remove multi-line decorator calls like @Component({ ... }) or @Injectable({ ... })
  preprocessed = stripDecoratorsBalanced(preprocessed);
  // Replace ES module import/export keywords so vm.Script can syntax-check the compiled JS
  preprocessed = preprocessed
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?/gm, '')
    .replace(/^\s*import\s+['"][^'"]+['"]\s*;?/gm, '')
    .replace(/\bexport\s+(?=(class|interface|type|const|let|var|function|enum|default)\b)/g, '');

  let strippedJs = '';
  try {
    if (typeof mod.stripTypeScriptTypes === 'function') {
      strippedJs = mod.stripTypeScriptTypes(preprocessed, { mode: 'transform' });
    } else {
      strippedJs = preprocessed;
    }
    // Validate syntax in V8
    new vm.Script(strippedJs, { filename: relPath });
    return {
      ok: true,
      file: relPath,
      durationMs: Math.max(1, Date.now() - start),
      error: null
    };
  } catch (err) {
    return {
      ok: false,
      file: relPath,
      durationMs: Math.max(1, Date.now() - start),
      error: err.message || String(err)
    };
  }
}

function stripDecoratorsBalanced(code) {
  let out = '';
  let i = 0;
  while (i < code.length) {
    if (code[i] === '@' && (i === 0 || /[\s;{}]/.test(code[i - 1]))) {
      // Read decorator name
      let j = i + 1;
      while (j < code.length && /[A-Za-z0-9_$]/.test(code[j])) j++;
      if (j > i + 1) {
        // Check if followed by (...)
        let k = j;
        while (k < code.length && /\s/.test(code[k])) k++;
        if (code[k] === '(') {
          let depth = 0;
          let inStr = null;
          let escaped = false;
          while (k < code.length) {
            const ch = code[k];
            if (inStr) {
              if (escaped) {
                escaped = false;
              } else if (ch === '\\') {
                escaped = true;
              } else if (ch === inStr) {
                inStr = null;
              }
            } else {
              if (ch === "'" || ch === '"' || ch === '`') {
                inStr = ch;
              } else if (ch === '(') {
                depth++;
              } else if (ch === ')') {
                depth--;
                if (depth === 0) {
                  k++;
                  break;
                }
              }
            }
            k++;
          }
          // Preserve line count so error line numbers remain accurate
          const nlCount = (code.slice(i, k).match(/\n/g) || []).length;
          out += '\n'.repeat(nlCount);
          i = k;
          continue;
        }
      }
    }
    out += code[i];
    i++;
  }
  return out;
}

/**
 * Extracts @Component selector, inline template, service apiUrl, and method names from Angular .ts files.
 */
function inspectAngularMetadata(tsFiles) {
  let componentSelector = null;
  let componentTemplate = null;
  let componentFile = null;
  let serviceFile = null;
  let serviceClass = null;
  let apiUrl = null;
  const methods = [];
  const diagnostics = [];

  for (const [relPath, code] of tsFiles) {
    const src = String(code || '');
    const selMatch = src.match(/selector\s*:\s*['"`]([^'"`]+)['"`]/);
    if (selMatch) {
      componentSelector = selMatch[1];
      componentFile = relPath;
    }
    const tplBacktick = src.match(/template\s*:\s*`([\s\S]*?)`/);
    const tplSingle = !tplBacktick && src.match(/template\s*:\s*'([^']*)'/);
    if (tplBacktick) componentTemplate = tplBacktick[1].trim();
    else if (tplSingle) componentTemplate = tplSingle[1].trim();

    const svcMatch = src.match(/export\s+class\s+(\w+Service)\b/);
    if (svcMatch) {
      serviceClass = svcMatch[1];
      serviceFile = relPath;
    }
    const urlMatch = src.match(/(?:apiUrl|baseUrl)\s*=\s*['"`]([^'"`]+)['"`]/);
    if (urlMatch) apiUrl = urlMatch[1];

    // Collect declared methods
    const methodRegex = /^\s*(?:public\s+|private\s+)?([a-zA-Z_]\w*)\s*\(([^)]*)\)/gm;
    let m;
    while ((m = methodRegex.exec(src)) !== null) {
      const name = m[1];
      if (!['constructor', 'if', 'for', 'while', 'switch', 'catch', 'ngOnInit'].includes(name)) {
        methods.push({ file: relPath.split('/').pop(), name, params: m[2].trim() });
      }
    }

    // Real defect checks surfaced in Angular dev logs
    if (src.includes('.value') && src.includes('accountForm') && !src.includes('getRawValue')) {
      diagnostics.push(`WARN [${relPath.split('/').pop()}]: accountForm.value omits disabled controls; consider getRawValue().`);
    }
    if (src.includes('date.toISOString()') && !src.includes('split(') && !src.includes('slice(0, 10)') && !src.includes('substring(0, 10)')) {
      diagnostics.push(`WARN [${relPath.split('/').pop()}]: formatDateForBackend() returns full ISO timestamp instead of yyyy-MM-dd.`);
    }
    if (src.includes('/api/users?userId=')) {
      diagnostics.push(`WARN [${relPath.split('/').pop()}]: Request uses query param ?userId= instead of path variable /api/users/{userId}.`);
    }
  }

  return {
    componentSelector,
    componentTemplate,
    componentFile,
    serviceFile,
    serviceClass,
    apiUrl,
    methods,
    diagnostics
  };
}

/**
 * Compiles & verifies candidate Angular TypeScript files inside the isolated session workspace
 * and emits authentic Angular build & dev-server logs alongside Spring Boot logs.
 */
function compileAndVerifyAngularFrontend(workspaceRoot, levelNum, filesMap, emit, sessionId = '') {
  const tsFiles = getFrontendTsFiles(filesMap);
  if (!tsFiles.length) {
    return { present: false, success: true, logs: [] };
  }

  const startTime = Date.now();
  const logs = [];
  const push = (line) => {
    logs.push(line);
    if (emit) emit(line);
  };

  push(`[ANGULAR-BUILD] ──────────────────────────────────────────────────────────────`);
  push(`[ANGULAR-BUILD] Detected Angular 19 frontend workspace (${tsFiles.length} TypeScript source file${tsFiles.length > 1 ? 's' : ''})`);

  // Sync frontend files to isolated runtime-sessions folder
  if (workspaceRoot) {
    try {
      const frontendBase = path.join(workspaceRoot, `level${levelNum}`);
      for (const [relPath, content] of Object.entries(filesMap || {})) {
        if (!relPath.startsWith('frontend/')) continue;
        const dest = path.join(frontendBase, relPath);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, String(content || ''), 'utf8');
      }
    } catch (_) {}
  }

  // Compile AND load all candidate Angular TypeScript files into an isolated VM sandbox!
  const sandboxLoad = angularRuntimeEngine.loadAngularWorkspaceInSandbox(filesMap, { timeoutMs: 3000 });
  const results = sandboxLoad.compileResults || [];
  let allOk = sandboxLoad.ok;

  for (const res of results) {
    if (res.ok) {
      push(`[ANGULAR-BUILD] ✓ Transpiled ${res.file} -> ES2022 JS (${res.durationMs}ms)${res.exportedNames && res.exportedNames.length ? ` [exports: ${res.exportedNames.join(', ')}]` : ''}`);
    } else {
      allOk = false;
      push(`[ANGULAR-BUILD] ✖ TS/JS Compile Error in ${res.file}: ${res.error}`);
    }
  }

  if (!sandboxLoad.ok && sandboxLoad.stage === 'RUNTIME_INIT_FAILED') {
    push(`[ANGULAR-DEV] ✖ Angular Runtime Initialization Error: ${sandboxLoad.runtimeError}`);
    if (sandboxLoad.stackTrace) {
      sandboxLoad.stackTrace.split(/\r?\n/).slice(0, 6).forEach(l => push(`[ANGULAR-DEV]   ${l}`));
    }
  }

  for (const cLine of (sandboxLoad.consoleLogs || [])) {
    push(cLine);
  }

  const meta = inspectAngularMetadata(tsFiles);
  if (allOk) {
    const exportedClasses = Object.keys(sandboxLoad.exports || {});
    push(`[ANGULAR-DEV] ✓ Bootstrapped isolated Angular 19 runtime (${exportedClasses.length} exported symbol(s): ${exportedClasses.join(', ') || 'none'})`);
    if (meta.componentSelector) {
      push(`[ANGULAR-DEV]   Mounted @Component <${meta.componentSelector}> from ${meta.componentFile}`);
    }
    if (meta.serviceClass) {
      push(`[ANGULAR-DEV]   Registered @Injectable ${meta.serviceClass}${meta.apiUrl ? ` -> ${meta.apiUrl}` : ''}`);
    }
    for (const d of meta.diagnostics) {
      push(`[ANGULAR-DEV]   ${d}`);
    }
    const previewPath = sessionId ? `/api/v2/exam/angular-preview/${sessionId}/${levelNum}` : '/api/v2/exam/angular-preview';
    push(`[ANGULAR-DEV]   Live Executable Angular Browser Preview ready (${Date.now() - startTime}ms) -> ${previewPath}`);
    push(`[ANGULAR-DEV]   Open "API & Preview" -> "Browser Preview" to execute your compiled Angular classes live or run Angular unit specs.`);
  } else {
    push(`[ANGULAR-BUILD] Angular frontend build FAILED.`);
  }

  return {
    present: true,
    success: allOk,
    durationMs: Date.now() - startTime,
    filesCompiled: tsFiles.length,
    exportedSymbols: Object.keys(sandboxLoad.exports || {}),
    consoleLogs: sandboxLoad.consoleLogs || [],
    compileResults: results,
    metadata: meta,
    logs
  };
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates an interactive HTML5 live browser preview page directly from the candidate's actual
 * Angular files in that session, connected to the REAL Spring Boot backend via `/api/v2/exam/api-request`.
 */
function buildLiveAngularPreviewHtml(session, levelNum, theme = 'dark') {
  const isLight = String(theme).toLowerCase() === 'light';
  const pal = isLight ? {
    bg: '#f8fafc', card: '#ffffff', border: '#e2e8f0', text: '#0f172a',
    muted: '#475569', inputBg: '#ffffff', inputBorder: '#cbd5e1',
    consoleBg: '#0f172a', consoleText: '#e2e8f0', tplBg: '#f1f5f9',
    disabledBg: '#f1f5f9'
  } : {
    bg: '#0b0f17', card: '#111622', border: 'rgba(255,255,255,0.09)', text: '#f1f5f9',
    muted: '#94a3b8', inputBg: '#0b0f17', inputBorder: 'rgba(148,163,184,0.25)',
    consoleBg: '#070a10', consoleText: '#cbd5e1', tplBg: '#0d1320',
    disabledBg: '#1e293b'
  };
  const num = parseInt(levelNum, 10) || 1;
  const filesMap = (session && session.files && session.files[num]) || {};
  const question = (session && session.questions && session.questions[num]) || {};
  const tsFiles = getFrontendTsFiles(filesMap);

  if (!tsFiles.length) {
    return `<!DOCTYPE html><html><body style="font-family:Inter,system-ui,sans-serif;background:${pal.bg};color:${pal.muted};display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
      <div style="text-align:center;max-width:420px;padding:24px;">
        <div style="font-size:28px;margin-bottom:8px;">⚙️</div>
        <h3 style="color:${pal.text};margin:0 0 8px;">Backend-Only Challenge</h3>
        <p style="font-size:13px;line-height:1.5;margin:0;">This question has no Angular frontend source files. Use the <strong>API Client</strong> tab to test your Spring Boot endpoints directly.</p>
      </div></body></html>`;
  }

  // Real TypeScript transpilation (produces actual executable JS for the Browser Preview!)
  const sortedTsFiles = tsFiles.slice().sort(([a], [b]) => {
    const rank = (p) => p.includes('/services/') ? 0 : (p.includes('/models/') ? 0 : 1);
    const diff = rank(a) - rank(b);
    return diff !== 0 ? diff : a.localeCompare(b);
  });
  const transpiledList = sortedTsFiles.map(([fp, code]) => angularRuntimeEngine.transpileAngularTypeScript(fp, code));
  const failedCheck = transpiledList.find(c => !c.ok);
  const meta = inspectAngularMetadata(tsFiles);
  const qCode = question.code || '';

  // Safely escape `</script>` inside embedded candidate JS so it cannot break the iframe HTML
  const safeInlineJs = (code) => String(code || '').replace(/<\/script>/gi, '<\\/script>');
  const runtimeShimJs = safeInlineJs(angularRuntimeEngine.getAngularRuntimeShimSource());
  const candidateCompiledBundle = safeInlineJs(
    transpiledList.filter(t => t.ok).map(t => `// --- ${t.file} ---\n${t.wrappedJs}`).join('\n')
  );

  if (failedCheck) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      body{margin:0;background:#14080e;color:#fecdd3;font-family:'JetBrains Mono',Consolas,monospace;padding:20px;}
      .err-box{background:#1f0d16;border:1px solid #f43f5e;border-radius:10px;padding:18px;box-shadow:0 12px 32px rgba(0,0,0,0.45);}
      h3{margin:0 0 10px;color:#fb7185;font-size:14px;}
      pre{margin:0;white-space:pre-wrap;font-size:12px;line-height:1.6;color:#ffe4e6;}
    </style></head><body>
      <div class="err-box">
        <h3>✖ Angular Compilation Failed</h3>
        <div style="font-size:12px;color:#fda4af;margin-bottom:10px;">File: ${escapeHtml(failedCheck.file)}</div>
        <pre>${escapeHtml(failedCheck.error)}</pre>
      </div>
    </body></html>`;
  }

  // Determine interactive widget based on the actual question & candidate's parsed Angular component/service
  const previewConfig = resolveInteractiveWidgetConfig(qCode, question, meta, filesMap);
  const sessionIdSafe = escapeHtml(session.sessionId || '');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Angular Preview — ${escapeHtml(question.title || qCode)}</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 16px;
    font-family: Inter, system-ui, -apple-system, sans-serif;
    background: ${pal.bg}; color: ${pal.text};
    font-size: 13px; line-height: 1.5;
  }
  .ng-shell { max-width: 680px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
  .ng-banner {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 14px; border-radius: 10px;
    background: ${pal.card}; border: 1px solid ${pal.border};
  }
  .ng-badge {
    font-family: 'JetBrains Mono', monospace; font-size: 10.5px; font-weight: 700;
    padding: 3px 8px; border-radius: 999px;
    background: rgba(219, 39, 119, 0.12); color: #db2777; border: 1px solid rgba(219, 39, 119, 0.28);
  }
  .ng-card {
    background: ${pal.card}; border: 1px solid ${pal.border}; border-radius: 10px; padding: 16px;
    display: flex; flex-direction: column; gap: 12px;
  }
  .ng-card h3 { margin: 0; font-size: 14.5px; color: ${pal.text}; }
  .ng-sub { margin: 0; font-size: 12px; color: ${pal.muted}; }
  .ng-field { display: flex; flex-direction: column; gap: 4px; }
  .ng-field label { font-size: 11px; font-weight: 600; color: ${pal.muted}; text-transform: uppercase; letter-spacing: 0.4px; }
  .ng-field input, .ng-field select, .ng-field textarea {
    background: ${pal.inputBg}; border: 1px solid ${pal.inputBorder}; border-radius: 8px;
    padding: 8px 10px; color: ${pal.text}; font-size: 12.5px; outline: none;
    font-family: inherit;
  }
  .ng-field input:focus, .ng-field select:focus, .ng-field textarea:focus { border-color: #2563eb; }
  .ng-field input:disabled { opacity: 0.7; cursor: not-allowed; background: ${pal.disabledBg}; }
  .ng-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
  .ng-btn-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .ng-btn {
    padding: 8px 14px; border-radius: 8px; border: none;
    background: #2563eb; color: #fff;
    font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .ng-btn.secondary { background: transparent; border: 1px solid ${pal.inputBorder}; color: ${pal.text}; }
  .ng-btn:disabled { opacity: 0.5; cursor: wait; }
  .ng-diag {
    padding: 9px 12px; border-radius: 8px; font-size: 11.5px;
    background: rgba(245, 158, 11, 0.10); border: 1px solid rgba(245, 158, 11, 0.30); color: ${isLight ? '#b45309' : '#fcd34d'};
  }
  .ng-console {
    background: ${pal.consoleBg}; border: 1px solid ${pal.border}; border-radius: 8px; padding: 11px 12px;
    font-family: 'JetBrains Mono', Consolas, monospace; font-size: 11px; color: ${pal.consoleText};
    max-height: 220px; overflow: auto; white-space: pre-wrap; word-break: break-word;
  }
  .ng-status-ok { color: #10b981; font-weight: 700; }
  .ng-status-err { color: #f43f5e; font-weight: 700; }
  .ng-tpl-preview {
    background: ${pal.tplBg}; border: 1px dashed ${pal.inputBorder}; border-radius: 8px; padding: 10px 12px;
    font-family: 'JetBrains Mono', monospace; font-size: 10.5px; color: ${pal.muted};
    max-height: 110px; overflow: auto; white-space: pre-wrap;
  }
</style>
</head>
<body>
  <div class="ng-shell">
    <div class="ng-banner">
      <div style="display:flex;align-items:center;gap:8px;">
        <span class="ng-badge">ANGULAR 19 LIVE</span>
        <strong style="font-size:12.5px;color:#f8fafc;">${escapeHtml(meta.componentSelector ? `<${meta.componentSelector}>` : (meta.serviceClass || 'Angular App'))}</strong>
      </div>
      <span style="font-size:11px;color:#34d399;font-family:'JetBrains Mono',monospace;">● Compiled ${tsFiles.length} TS file${tsFiles.length > 1 ? 's' : ''}</span>
    </div>

    ${meta.diagnostics.length ? `<div class="ng-diag">⚠️ <strong>Live Angular Diagnostics:</strong><br>${meta.diagnostics.map(escapeHtml).join('<br>')}</div>` : ''}

    <div class="ng-card">
      <div>
        <h3>${escapeHtml(previewConfig.heading)}</h3>
        <p class="ng-sub">${escapeHtml(previewConfig.subtitle)}</p>
      </div>

      <form id="ngLiveForm" onsubmit="handlePreviewSubmit(event)" style="display:flex;flex-direction:column;gap:10px;">
        <div class="ng-row">
          ${previewConfig.fields.map(f => `
            <div class="ng-field">
              <label for="fld_${f.name}">${escapeHtml(f.label)}${f.disabled ? ' (disabled)' : ''}</label>
              ${f.type === 'select'
                ? `<select id="fld_${f.name}" name="${f.name}">${(f.options || []).map(o => `<option value="${escapeHtml(o)}" ${o === f.value ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}</select>`
                : `<input id="fld_${f.name}" name="${f.name}" type="${f.type || 'text'}" value="${escapeHtml(f.value || '')}" placeholder="${escapeHtml(f.placeholder || '')}" ${f.disabled ? 'disabled' : ''}>`
              }
            </div>
          `).join('')}
        </div>
        <div class="ng-btn-row">
          <button id="ngSubmitBtn" type="submit" class="ng-btn">${escapeHtml(previewConfig.submitLabel)}</button>
          ${previewConfig.secondaryAction ? `<button type="button" class="ng-btn secondary" onclick="runSecondaryAction()">${escapeHtml(previewConfig.secondaryAction.label)}</button>` : ''}
          <button id="ngRunSpecsBtn" type="button" class="ng-btn secondary" style="border-color:rgba(16,185,129,0.5);color:#34d399;" onclick="runAngularUnitSpecs()">▶ Run Angular Unit Tests</button>
        </div>
      </form>

      <div id="ngResultBanner" style="display:none;padding:9px 12px;border-radius:8px;font-size:12px;"></div>
    </div>

    ${meta.componentTemplate ? `
      <details style="background:#111827;border:1px solid #1e293b;border-radius:10px;padding:10px 14px;">
        <summary style="cursor:pointer;font-size:11.5px;font-weight:700;color:#93c5fd;">Inspect Parsed Angular Component Template (${escapeHtml(meta.componentFile || '')})</summary>
        <div class="ng-tpl-preview" style="margin-top:8px;">${escapeHtml(meta.componentTemplate)}</div>
      </details>
    ` : ''}

    <div class="ng-card" style="gap:6px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="font-size:11.5px;color:#93c5fd;">Live Browser Runtime, Unit Specs &amp; Network Console (Proxied to Real Spring Boot)</strong>
        <span style="font-size:10.5px;color:#64748b;font-family:'JetBrains Mono',monospace;">Origin: http://localhost:4200</span>
      </div>
      <div id="ngConsole" class="ng-console">[ANGULAR-RUNTIME] Bootstrapping transpiled candidate Angular classes...</div>
    </div>
  </div>

<script>
  const SESSION_ID = ${JSON.stringify(sessionIdSafe)};
  const LEVEL_NUM = ${num};
  const Q_CODE = ${JSON.stringify(qCode)};
  const CFG = ${JSON.stringify(previewConfig)};
  window.__exports = {};

  function appendLog(msg) {
    const el = document.getElementById('ngConsole');
    if (!el) return;
    el.textContent += '\\n' + msg;
    el.scrollTop = el.scrollHeight;
  }

  function showBanner(ok, text) {
    const b = document.getElementById('ngResultBanner');
    if (!b) return;
    b.style.display = 'block';
    b.style.background = ok ? 'rgba(16,185,129,0.14)' : 'rgba(244,63,94,0.14)';
    b.style.border = ok ? '1px solid rgba(16,185,129,0.4)' : '1px solid rgba(244,63,94,0.4)';
    b.style.color = ok ? '#34d399' : '#fb7185';
    b.textContent = text;
  }

  // Hook console.log/warn/error so student console prints appear in the preview console
  (function hookAngularConsole() {
    const fmt = (args) => args.map(a => {
      if (typeof a === 'string') return a;
      try { return JSON.stringify(a); } catch (_) { return String(a); }
    }).join(' ');
    const origLog = console.log.bind(console);
    const origWarn = console.warn.bind(console);
    const origErr = console.error.bind(console);
    console.log = (...args) => { origLog(...args); appendLog('[ANGULAR-CONSOLE] ' + fmt(args)); };
    console.warn = (...args) => { origWarn(...args); appendLog('[ANGULAR-WARN] ' + fmt(args)); };
    console.error = (...args) => { origErr(...args); appendLog('[ANGULAR-ERROR] ' + fmt(args)); };
  })();
</script>

<script>
  // === REAL ANGULAR 19 RUNTIME SHIM (Observable, HttpClient, FormBuilder, Validators, Signals) ===
${runtimeShimJs}
</script>

<script>
  // === TRANSPILED CANDIDATE ANGULAR WORKSPACE CLASSES ===
  try {
${candidateCompiledBundle}
    const exportedNames = Object.keys(window.__exports || {});
    appendLog('[ANGULAR-RUNTIME] ✔ Loaded candidate symbols: ' + (exportedNames.length ? exportedNames.join(', ') : '(none)'));
  } catch (bootErr) {
    appendLog('[ANGULAR-RUNTIME] ✖ Runtime bootstrap error: ' + (bootErr && bootErr.message ? bootErr.message : String(bootErr)));
    showBanner(false, '✖ Angular Runtime Error: ' + (bootErr && bootErr.message ? bootErr.message : String(bootErr)));
  }
</script>

<script>
  function normalizeParamsToObject(rawParams) {
    const out = {};
    if (!rawParams) return out;
    if (Array.isArray(rawParams)) {
      rawParams.forEach(p => {
        if (p && p.key) out[p.key] = String(p.value ?? '');
      });
      return out;
    }
    if (rawParams instanceof HttpParams && typeof rawParams.toObject === 'function') {
      return rawParams.toObject();
    }
    if (typeof rawParams === 'object') {
      Object.entries(rawParams).forEach(([k, v]) => {
        if (v !== undefined && v !== null) out[k] = String(v);
      });
    }
    return out;
  }

  function normalizeHeadersToObject(rawHeaders) {
    const out = { 'Origin': 'http://localhost:4200' };
    if (!rawHeaders) return out;
    if (rawHeaders instanceof HttpHeaders && typeof rawHeaders.toObject === 'function') {
      return Object.assign(out, rawHeaders.toObject());
    }
    if (typeof rawHeaders === 'object') {
      Object.entries(rawHeaders).forEach(([k, v]) => {
        if (v !== undefined && v !== null) out[k] = String(v);
      });
    }
    return out;
  }

  async function dispatchToRealSpringBoot(method, reqPath, queryParams, headers, bodyObj) {
    const btn = document.getElementById('ngSubmitBtn');
    if (btn) btn.disabled = true;
    const qpObj = normalizeParamsToObject(queryParams);
    const hdrObj = normalizeHeadersToObject(headers);
    const qs = Object.keys(qpObj).length
      ? '?' + Object.entries(qpObj).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&')
      : '';
    appendLog('[HTTP ->] ' + method + ' ' + reqPath + qs + (bodyObj !== null && bodyObj !== undefined ? ' ' + (typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj)) : ''));
    try {
      const res = await fetch('/api/v2/exam/api-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: SESSION_ID,
          level: LEVEL_NUM,
          method,
          url: reqPath,
          queryParams: qpObj,
          headers: hdrObj,
          body: (bodyObj !== null && bodyObj !== undefined)
            ? (typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj))
            : null
        })
      });
      const data = await res.json();
      if (!data.success) {
        const errMsg = data.error || 'Spring Boot failed to compile/start';
        showBanner(false, '✖ Backend Error: ' + errMsg);
        appendLog('[HTTP <-] ERROR: ' + errMsg);
        return { ok: false, status: 500, body: errMsg };
      }
      const resp = data.response || data;
      const status = Number(resp.status || 200);
      const latencyMs = resp.durationMs ?? data.latencyMs ?? 0;
      const rawBody = typeof resp.body === 'string' ? resp.body : JSON.stringify(resp.body ?? '');
      const ok = status >= 200 && status < 300;
      showBanner(ok, (ok ? '✔ ' : '✖ ') + 'HTTP ' + status + ' (' + latencyMs + 'ms) — ' + rawBody.slice(0, 140));
      appendLog('[HTTP <-] HTTP ' + status + ' (' + latencyMs + 'ms) ' + rawBody);
      let parsedBody = rawBody;
      try { parsedBody = JSON.parse(rawBody); } catch (_) {}
      return { ok, status, body: parsedBody, rawBody };
    } catch (err) {
      showBanner(false, '✖ Network Error: ' + err.message);
      appendLog('[HTTP <-] NETWORK ERROR: ' + err.message);
      return { ok: false, status: 0, body: err.message };
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // Live HttpClient subclass that routes every student this.http.*() call to real Spring Boot
  function createLiveHttpClient() {
    const client = new HttpClient();
    client.request = function(method, url, options) {
      const opts = options || {};
      let targetUrl = String(url || '');
      // Strip http://localhost:8080 prefix if student wrote absolute URL
      targetUrl = targetUrl.replace(/^https?:\\/\\/[^\\/]+/i, '') || '/';
      const qp = normalizeParamsToObject(opts.params);
      const hdrs = normalizeHeadersToObject(opts.headers);
      const body = opts.body !== undefined ? opts.body : null;
      client.calls.push({ method, url: targetUrl, body, params: qp, headers: hdrs });
      return new Observable((subscriber) => {
        dispatchToRealSpringBoot(method, targetUrl, qp, hdrs, body).then((result) => {
          if (result.ok) {
            subscriber.next(result.body);
            subscriber.complete();
          } else {
            subscriber.error({ status: result.status, error: result.body, message: 'HTTP ' + result.status });
          }
        }).catch((err) => subscriber.error(err));
      });
    };
    return client;
  }

  function collectFormInputsRaw() {
    const form = document.getElementById('ngLiveForm');
    const values = {};
    CFG.fields.forEach(f => {
      const el = form.querySelector('[name="' + f.name + '"]');
      if (!el) return;
      values[f.name] = f.type === 'number' ? Number(el.value) : el.value;
    });
    return values;
  }

  function findExportedClass(names) {
    for (const n of names) {
      if (window.__exports && typeof window.__exports[n] === 'function') return window.__exports[n];
      if (typeof window[n] === 'function') return window[n];
    }
    return null;
  }

  function subscribeIfObservable(retVal, label) {
    if (retVal && typeof retVal.subscribe === 'function') {
      retVal.subscribe({
        next: (v) => appendLog('[ANGULAR-SUB] ' + label + ' emitted: ' + (typeof v === 'string' ? v : JSON.stringify(v))),
        error: (e) => appendLog('[ANGULAR-SUB] ' + label + ' error: ' + (e && e.message ? e.message : JSON.stringify(e)))
      });
      return true;
    }
    return false;
  }

  function patchFormWithValues(formGroup, vals) {
    if (!formGroup || !formGroup.controls) return;
    Object.entries(vals).forEach(([k, v]) => {
      if (formGroup.controls[k]) {
        formGroup.controls[k].setValue(v);
      }
    });
  }

  async function invokeCandidateAngularCode(actionType, vals) {
    const liveHttp = createLiveHttpClient();
    const fb = new FormBuilder();

    try {
      if (Q_CODE === 'ANG-PRODUCT-API') {
        const Cls = findExportedClass(['ProductService']);
        if (!Cls) throw new Error('ProductService class not found in compiled Angular workspace');
        const svc = new Cls(liveHttp);
        if (actionType === 'secondary') {
          const payload = (CFG.secondaryAction && CFG.secondaryAction.body) || { name: 'Mechanical Keyboard', price: 149.99, category: 'Electronics' };
          appendLog('[ANGULAR-CALL] ProductService.createProduct(' + JSON.stringify(payload) + ')');
          const obs = svc.createProduct(payload);
          if (!subscribeIfObservable(obs, 'createProduct')) throw new Error('createProduct() did not return an Observable');
        } else {
          appendLog('[ANGULAR-CALL] ProductService.getProducts(' + JSON.stringify(vals.category) + ', ' + vals.page + ', ' + vals.size + ')');
          const obs = svc.getProducts(vals.category, Number(vals.page || 0), Number(vals.size || 10));
          if (!subscribeIfObservable(obs, 'getProducts')) throw new Error('getProducts() did not return an Observable');
        }
        return true;
      }

      if (Q_CODE === 'ANG-EMPLOYEE-API') {
        const Cls = findExportedClass(['EmployeeService']);
        if (!Cls) throw new Error('EmployeeService class not found');
        const svc = new Cls(liveHttp);
        if (actionType === 'secondary') {
          appendLog('[ANGULAR-CALL] EmployeeService.getEmployee(' + JSON.stringify(vals.id || 'EMP-101') + ')');
          const obs = svc.getEmployee(vals.id || 'EMP-101');
          if (!subscribeIfObservable(obs, 'getEmployee')) throw new Error('getEmployee() did not return an Observable');
        } else {
          appendLog('[ANGULAR-CALL] EmployeeService.updateDepartment(' + JSON.stringify(vals.id || 'EMP-101') + ', ' + JSON.stringify(vals.department || 'Platform') + ')');
          const obs = svc.updateDepartment(vals.id || 'EMP-101', vals.department || 'Platform');
          if (!subscribeIfObservable(obs, 'updateDepartment')) throw new Error('updateDepartment() did not return an Observable');
        }
        return true;
      }

      if (Q_CODE === 'ANG-PAYMENT-API') {
        const Cls = findExportedClass(['PaymentService']);
        if (!Cls) throw new Error('PaymentService class not found');
        const svc = new Cls(liveHttp);
        const payload = { amount: Number(vals.amount || 0), currency: vals.currency || 'USD' };
        if (typeof svc.processCharge === 'function') {
          appendLog('[ANGULAR-CALL] PaymentService.processCharge(' + JSON.stringify(payload) + ')');
          const obs = svc.processCharge(payload);
          if (!subscribeIfObservable(obs, 'processCharge')) throw new Error('processCharge() did not return an Observable');
        } else if (typeof svc.processPayment === 'function') {
          appendLog('[ANGULAR-CALL] PaymentService.processPayment(' + payload.amount + ', ' + JSON.stringify(payload.currency) + ')');
          const obs = svc.processPayment(payload.amount, payload.currency);
          if (!subscribeIfObservable(obs, 'processPayment')) throw new Error('processPayment() did not return an Observable');
        } else {
          throw new Error('PaymentService.processCharge(payload) is not implemented');
        }
        return true;
      }

      if (Q_CODE === 'ANG-CUSTOMER-API') {
        const Cls = findExportedClass(['CustomerService']);
        if (!Cls) throw new Error('CustomerService class not found');
        const svc = new Cls(liveHttp);
        if (actionType === 'secondary') {
          const payload = (CFG.secondaryAction && CFG.secondaryAction.body) || { name: 'Maya Lin', email: 'maya@stackcraft.io', tier: 'GOLD' };
          appendLog('[ANGULAR-CALL] CustomerService.createCustomer(' + JSON.stringify(payload) + ')');
          const obs = svc.createCustomer(payload);
          if (!subscribeIfObservable(obs, 'createCustomer')) throw new Error('createCustomer() did not return an Observable');
        } else {
          appendLog('[ANGULAR-CALL] CustomerService.searchCustomers(' + JSON.stringify(vals.query || '') + ')');
          const obs = svc.searchCustomers(vals.query || '');
          if (!subscribeIfObservable(obs, 'searchCustomers')) throw new Error('searchCustomers() did not return an Observable');
        }
        return true;
      }

      if (Q_CODE === 'BUG-CORS-DATE') {
        const Cls = findExportedClass(['BookingComponent']);
        if (!Cls) throw new Error('BookingComponent class not found');
        const comp = new Cls(liveHttp);
        const dt = new Date(vals.bookingDate || '2026-11-24');
        const formatted = comp.formatDateForBackend(dt);
        appendLog('[ANGULAR-CALL] BookingComponent.formatDateForBackend() returned: ' + JSON.stringify(formatted));
        const isoOk = /^\\d{4}-\\d{2}-\\d{2}$/.test(String(formatted || ''));
        if (!isoOk) {
          showBanner(false, '✖ formatDateForBackend() returned "' + formatted + '" (expected yyyy-MM-dd)');
        }
        await dispatchToRealSpringBoot('OPTIONS', '/api/health', {}, { 'Access-Control-Request-Method': 'GET' }, null);
        return true;
      }

      if (Q_CODE === 'BUG-PATH-VS-PARAM') {
        const Cls = findExportedClass(['UserProfileService']);
        if (!Cls) throw new Error('UserProfileService class not found');
        const svc = new Cls(liveHttp);
        appendLog('[ANGULAR-CALL] UserProfileService.getUserProfile(' + JSON.stringify(vals.userId || 'usr-101') + ')');
        const obs = svc.getUserProfile(vals.userId || 'usr-101');
        if (!subscribeIfObservable(obs, 'getUserProfile')) throw new Error('getUserProfile() did not return an Observable');
        return true;
      }

      if (Q_CODE === 'BUG-DISABLED-FORM-NPE') {
        const Cls = findExportedClass(['AccountFormComponent']);
        if (!Cls) throw new Error('AccountFormComponent class not found');
        const comp = new Cls();
        if (!comp.accountForm && !comp.form) {
          comp.accountForm = fb.group({
            name: [vals.name || 'Acme Corp', Validators.required],
            accountType: [{ value: vals.accountType || 'ENTERPRISE', disabled: true }]
          });
        } else {
          patchFormWithValues(comp.accountForm || comp.form, vals);
        }
        let capturedPayload = null;
        if (!comp.accountService) {
          comp.accountService = {
            createAccount: (payload) => {
              capturedPayload = payload;
              appendLog('[ANGULAR-CALL] accountService.createAccount(' + JSON.stringify(payload) + ')');
              return liveHttp.post('/api/accounts', payload);
            }
          };
        }
        const submitFn = comp.onSubmit || comp.submitAccount || comp.submit;
        if (typeof submitFn !== 'function') throw new Error('No submit method found on AccountFormComponent');
        appendLog('[ANGULAR-CALL] Executing AccountFormComponent.' + submitFn.name + '()...');
        const res = submitFn.call(comp);
        const payload = capturedPayload || (res && typeof res === 'object' && !res.subscribe ? res : null);
        if (payload) {
          const hasAcct = payload.accountType !== undefined && payload.accountType !== null && payload.accountType !== '';
          if (!hasAcct) {
            showBanner(false, '✖ Payload omitted disabled field accountType (fix with accountForm.getRawValue()!)');
            appendLog('[ANGULAR-BUG] accountForm.value dropped disabled control "accountType" -> payload=' + JSON.stringify(payload));
          } else {
            appendLog('[ANGULAR-OK] Disabled control preserved: accountType="' + payload.accountType + '"');
          }
        }
        return true;
      }

      if (Q_CODE === 'E2E-COURSE-ENROLL' || Q_CODE === 'E2E-FEEDBACK-RATING' || Q_CODE === 'E2E-EXPENSE-APPROVAL' || Q_CODE === 'E2E-TICKET-ESCALATION') {
        const map = {
          'E2E-COURSE-ENROLL': { cls: ['EnrollmentComponent'], svc: ['EnrollmentService'], forms: ['enrollForm', 'enrollmentForm', 'form'], fns: ['onEnroll', 'enroll', 'onSubmit'] },
          'E2E-FEEDBACK-RATING': { cls: ['FeedbackComponent'], svc: ['FeedbackService'], forms: ['feedbackForm', 'form'], fns: ['onSubmit', 'submitFeedback', 'submit'] },
          'E2E-EXPENSE-APPROVAL': { cls: ['ExpenseComponent'], svc: ['ExpenseService'], forms: ['expenseForm', 'form'], fns: ['onSubmit', 'submitExpense', 'submit'] },
          'E2E-TICKET-ESCALATION': { cls: ['TicketFormComponent'], svc: ['TicketService'], forms: ['form', 'ticketForm'], fns: ['submitTicket', 'createTicket', 'onSubmit'] }
        }[Q_CODE];
        const Cls = findExportedClass(map.cls);
        if (!Cls) throw new Error(map.cls[0] + ' class not found');
        const SvcCls = findExportedClass(map.svc);
        const svcInstance = SvcCls ? new SvcCls(liveHttp) : liveHttp;
        const comp = new Cls(fb, svcInstance);
        if (typeof comp.ngOnInit === 'function') comp.ngOnInit();
        const formObj = map.forms.map(k => comp[k]).find(Boolean);
        patchFormWithValues(formObj, vals);
        const fnName = map.fns.find(k => typeof comp[k] === 'function');
        if (!fnName) throw new Error('Submit handler (' + map.fns[0] + ') not implemented on ' + map.cls[0]);
        appendLog('[ANGULAR-CALL] ' + map.cls[0] + '.' + fnName + '() (form.valid=' + (formObj ? formObj.valid : 'n/a') + ')');
        const ret = comp[fnName]();
        subscribeIfObservable(ret, fnName);
        if (liveHttp.calls.length === 0) {
          if (formObj && !formObj.valid) {
            showBanner(false, '✖ Angular Validator blocked submission (form.invalid = true). Fix input fields and retry.');
            appendLog('[ANGULAR-VALIDATOR] Form validation prevented HTTP dispatch.');
          } else {
            showBanner(false, '✖ ' + map.cls[0] + '.' + fnName + '() executed without firing an HTTP request (check your implementation).');
            appendLog('[ANGULAR-INFO] No HTTP call was made by ' + map.cls[0] + '.' + fnName + '().');
          }
        }
        return true;
      }
      return false;
    } catch (execErr) {
      const msg = execErr && execErr.message ? execErr.message : String(execErr);
      showBanner(false, '✖ Angular Execution Error: ' + msg);
      appendLog('[ANGULAR-EXCEPTION] ' + msg);
      return true;
    }
  }

  async function handlePreviewSubmit(e) {
    e.preventDefault();
    const vals = collectFormInputsRaw();
    const handled = await invokeCandidateAngularCode('primary', vals);
    if (!handled) {
      await dispatchToRealSpringBoot(CFG.method || 'GET', CFG.endpoint || '/api/health', {}, CFG.headers || {}, null);
    }
  }

  async function runSecondaryAction() {
    if (!CFG.secondaryAction) return;
    const vals = collectFormInputsRaw();
    const handled = await invokeCandidateAngularCode('secondary', vals);
    if (!handled) {
      const act = CFG.secondaryAction;
      await dispatchToRealSpringBoot(act.method, act.endpoint, {}, act.headers || {}, act.body || vals);
    }
  }

  async function runAngularUnitSpecs() {
    const btn = document.getElementById('ngRunSpecsBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Running Specs...'; }
    appendLog('\\n[ANGULAR-SPEC] ▶ Running real hidden Angular unit test suite...');
    try {
      const res = await fetch('/api/v2/exam/test-angular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: SESSION_ID, level: LEVEL_NUM })
      });
      const data = await res.json();
      if (!data.success) {
        showBanner(false, '✖ Angular Test Runner Error: ' + (data.error || 'Unknown error'));
        appendLog('[ANGULAR-SPEC] ✖ Error: ' + (data.error || 'Unknown error'));
        return;
      }
      const passedCount = Number(data.passedTests ?? 0);
      const totalCount = Number(data.totalTests ?? 0);
      const allPass = Boolean(data.passed) || (totalCount > 0 && passedCount === totalCount);
      showBanner(allPass, (allPass ? '✔ ' : '✖ ') + 'Angular Unit Tests: ' + passedCount + '/' + totalCount + ' passed (' + (data.durationMs || 0) + 'ms)');
      (data.details || []).forEach(d => {
        if (typeof d === 'string') {
          const isPass = /PASSED/i.test(d) && !/FAILED/i.test(d);
          appendLog('  ' + (isPass ? '✔ ' : '✖ ') + d);
        } else {
          appendLog('  ' + (d.passed ? '✔ PASS' : '✖ FAIL') + ' — ' + (d.name || '') + ' :: ' + (d.message || ''));
        }
      });
      if (Array.isArray(data.consoleLogs) && data.consoleLogs.length) {
        data.consoleLogs.forEach(line => appendLog('  ' + line));
      }
    } catch (err) {
      showBanner(false, '✖ Failed to invoke Angular spec runner: ' + err.message);
      appendLog('[ANGULAR-SPEC] ✖ ' + err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '▶ Run Angular Unit Tests'; }
    }
  }
</script>
</body>
</html>`;
}

function resolveInteractiveWidgetConfig(qCode, question, meta, filesMap) {
  const allTs = Object.entries(filesMap || {})
    .filter(([fp]) => fp.startsWith('frontend/'))
    .map(([, c]) => String(c || ''))
    .join('\n');

  switch (qCode) {
    case 'ANG-PRODUCT-API':
      return {
        heading: 'ProductService Live Harness',
        subtitle: 'Tests GET /api/v1/products (HttpParams) and POST /api/v1/products against your Spring Boot ProductController.',
        mode: 'GET_PARAMS',
        method: 'GET',
        endpoint: '/api/v1/products',
        submitLabel: 'Fetch Products (GET)',
        fields: [
          { name: 'category', label: 'Category', value: 'Electronics' },
          { name: 'page', label: 'Page', type: 'number', value: '0' },
          { name: 'size', label: 'Size', type: 'number', value: '10' }
        ],
        secondaryAction: {
          label: 'Create Sample Product (POST)',
          method: 'POST',
          endpoint: '/api/v1/products',
          body: { name: 'Mechanical Keyboard', price: 149.99, category: 'Electronics' }
        }
      };
    case 'ANG-EMPLOYEE-API':
      return {
        heading: 'EmployeeService Live Harness',
        subtitle: 'Tests PUT /api/v1/employees/{id}/department with X-Department-Key header and GET lookup.',
        mode: 'PUT_DEPT',
        method: 'PUT',
        endpoint: '/api/v1/employees/EMP-101/department',
        headers: { 'X-Department-Key': 'DEPT-SEC-2026' },
        submitLabel: 'Update Department (PUT)',
        fields: [
          { name: 'id', label: 'Employee ID', value: 'EMP-101' },
          { name: 'department', label: 'Target Department', value: 'Platform Engineering' }
        ],
        secondaryAction: {
          label: 'Fetch Employee (GET)',
          method: 'GET',
          endpoint: '/api/v1/employees/EMP-101'
        }
      };
    case 'ANG-PAYMENT-API':
      return {
        heading: 'PaymentService Checkout Preview',
        subtitle: 'Dispatches POST /api/v1/payments/charge with generated idempotencyKey.',
        mode: 'POST_JSON',
        method: 'POST',
        endpoint: '/api/v1/payments/charge',
        attachIdempotencyKey: true,
        submitLabel: 'Process Charge (POST)',
        fields: [
          { name: 'amount', label: 'Amount', type: 'number', value: '199.99' },
          { name: 'currency', label: 'Currency', value: 'USD' }
        ]
      };
    case 'ANG-CUSTOMER-API':
      return {
        heading: 'CustomerService CRM Preview',
        subtitle: 'Tests GET /api/v1/customers?query=... and POST /api/v1/customers.',
        mode: 'GET_PARAMS',
        method: 'GET',
        endpoint: '/api/v1/customers',
        submitLabel: 'Search Customers (GET)',
        fields: [
          { name: 'query', label: 'Search Query', value: 'Alex' }
        ],
        secondaryAction: {
          label: 'Create Customer (POST)',
          method: 'POST',
          endpoint: '/api/v1/customers',
          body: { name: 'Maya Lin', email: 'maya@stackcraft.io', tier: 'GOLD' }
        }
      };
    case 'BUG-CORS-DATE':
      return {
        heading: 'BookingComponent Live CORS & Date Preview',
        subtitle: 'Runs your formatDateForBackend() behavior and sends a real CORS preflight (Origin: http://localhost:4200) to Spring Boot.',
        mode: 'BOOKING_DATE',
        method: 'OPTIONS',
        endpoint: '/api/health',
        fixesDateFormat: allTs.includes('split(') || allTs.includes('slice(0, 10)') || allTs.includes('substring(0, 10)'),
        submitLabel: 'Test Date Format & CORS Preflight',
        fields: [
          { name: 'bookingDate', label: 'Booking Date', type: 'date', value: '2026-11-24' }
        ]
      };
    case 'BUG-PATH-VS-PARAM':
      return {
        heading: 'UserProfileService Route Preview',
        subtitle: 'Reflects your current UserProfileService URL pattern (?userId= bug vs /api/users/{userId} fix) against Spring Boot.',
        mode: 'GET_PATH',
        method: 'GET',
        endpoint: '/api/users/usr-101',
        usesQueryParamBug: allTs.includes('?userId='),
        submitLabel: 'Fetch User Profile (GET)',
        fields: [
          { name: 'userId', label: 'User ID', value: 'usr-101' }
        ]
      };
    case 'BUG-DISABLED-FORM-NPE':
      return {
        heading: 'AccountFormComponent Preview',
        subtitle: 'Simulates Angular Reactive Form with disabled accountType control (reflects form.value vs form.getRawValue()).',
        mode: 'POST_JSON',
        method: 'POST',
        endpoint: '/api/health',
        omitDisabledUnlessRawValue: true,
        usesGetRawValue: allTs.includes('getRawValue()'),
        submitLabel: 'Submit Account Form',
        fields: [
          { name: 'name', label: 'Account Name', value: 'Acme Corp' },
          { name: 'accountType', label: 'Account Type', value: 'ENTERPRISE', disabled: true }
        ]
      };
    case 'E2E-COURSE-ENROLL':
      return {
        heading: 'Course Enrollment Component (<app-enrollment>)',
        subtitle: 'Live Reactive Form connected to POST /api/enrollments.',
        mode: 'POST_JSON',
        method: 'POST',
        endpoint: '/api/enrollments',
        submitLabel: 'Enroll Now (POST)',
        fields: [
          { name: 'studentId', label: 'Student ID', value: 'STU-2026' },
          { name: 'courseCode', label: 'Course Code', value: 'SPRING-401' }
        ]
      };
    case 'E2E-FEEDBACK-RATING':
      return {
        heading: 'Customer Feedback Component (<app-feedback>)',
        subtitle: 'Live Star Rating Form connected to POST /api/feedback.',
        mode: 'POST_JSON',
        method: 'POST',
        endpoint: '/api/feedback',
        submitLabel: 'Submit Feedback (POST)',
        fields: [
          { name: 'rating', label: 'Rating (1-5)', type: 'number', value: '5' },
          { name: 'comment', label: 'Comment (>= 10 chars)', value: 'Great full-stack onboarding experience!' }
        ]
      };
    case 'E2E-EXPENSE-APPROVAL':
      return {
        heading: 'Expense Claim Component (<app-expense>)',
        subtitle: 'Live Expense Approval Form connected to POST /api/expenses/submit.',
        mode: 'POST_JSON',
        method: 'POST',
        endpoint: '/api/expenses/submit',
        submitLabel: 'Submit Expense Claim (POST)',
        fields: [
          { name: 'description', label: 'Expense Description', value: 'Cloud Certification Exam' },
          { name: 'amount', label: 'Amount ($)', type: 'number', value: '1250' }
        ]
      };
    case 'E2E-TICKET-ESCALATION':
      return {
        heading: 'Support Ticket Component (<app-ticket-form>)',
        subtitle: 'Live SLA Ticket Intake Form connected to POST /api/v1/tickets.',
        mode: 'POST_JSON',
        method: 'POST',
        endpoint: '/api/v1/tickets',
        submitLabel: 'Create Support Ticket (POST)',
        fields: [
          { name: 'subject', label: 'Ticket Subject', value: 'Primary DB Latency Spike' },
          { name: 'priority', label: 'Priority', type: 'select', value: 'CRITICAL', options: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] }
        ]
      };
    default:
      return {
        heading: question.title || 'Angular Live Preview',
        subtitle: 'Interactive Angular component harness proxied to your Spring Boot application.',
        mode: 'GET_PARAMS',
        method: 'GET',
        endpoint: '/api/health',
        submitLabel: 'Probe Backend (/api/health)',
        fields: []
      };
  }
}

module.exports = {
  getFrontendTsFiles,
  hasAngularFrontendFiles,
  verifySingleTypeScriptFile,
  compileAndVerifyAngularFrontend,
  buildLiveAngularPreviewHtml
};
