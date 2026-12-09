/**
 * REAL ANGULAR 19 TYPESCRIPT TRANSPILER, ISOLATED VM RUNTIME & UNIT TEST HARNESS
 *
 * Unlike regex/static checks, this engine:
 *  1. Transpiles candidate Angular TypeScript (.ts) files into real executable JavaScript
 *     using Node.js 24's built-in `module.stripTypeScriptTypes(..., { mode: 'transform' })`
 *     while extracting @Component / @Injectable decorator metadata.
 *  2. Executes candidate Angular Services and Components inside an isolated Node `vm.Context`
 *     (strict timeout, zero access to fs/process/require/child_process) with spec-faithful
 *     Angular 19 primitives:
 *       - RxJS: Observable, of, throwError, Subject, BehaviorSubject, pipe(map, tap, catchError, filter, finalize)
 *       - @angular/common/http: HttpClient, HttpParams, HttpHeaders + HttpTestingController spy
 *       - @angular/forms: FormBuilder, FormGroup, FormControl, Validators (with real .value vs .getRawValue())
 *       - @angular/core: Component, Injectable, signal, computed, Input, Output, EventEmitter
 *  3. Captures real console.log / console.warn / console.error and full JS runtime stack traces.
 *  4. Exports a lightweight browser-side mirror of the Angular runtime so the Live Browser Preview
 *     executes the trainee's ACTUAL compiled Angular Service/Component directly in the iframe and
 *     routes real `this.http.*` calls through `/api/v2/exam/api-request` to Spring Boot!
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const mod = require('module');

// ============================================================================
// 1. DECORATOR STRIPPING & REAL TYPESCRIPT -> EXECUTABLE JS TRANSPILATION
// ============================================================================

function stripDecoratorsBalanced(code) {
  let out = '';
  let i = 0;
  while (i < code.length) {
    if (code[i] === '@' && (i === 0 || /[\s;{}]/.test(code[i - 1]))) {
      let j = i + 1;
      while (j < code.length && /[A-Za-z0-9_$]/.test(code[j])) j++;
      if (j > i + 1) {
        let k = j;
        while (k < code.length && /\s/.test(code[k])) k++;
        if (code[k] === '(') {
          let depth = 0;
          let inStr = null;
          let escaped = false;
          while (k < code.length) {
            const ch = code[k];
            if (inStr) {
              if (escaped) escaped = false;
              else if (ch === '\\') escaped = true;
              else if (ch === inStr) inStr = null;
            } else {
              if (ch === "'" || ch === '"' || ch === '`') inStr = ch;
              else if (ch === '(') depth++;
              else if (ch === ')') {
                depth--;
                if (depth === 0) {
                  k++;
                  break;
                }
              }
            }
            k++;
          }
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
 * Transpiles a single candidate Angular TypeScript file into executable CommonJS-style JS
 * that registers all exported classes/functions onto `exports`, preserving line numbers for errors.
 */
function transpileAngularTypeScript(relPath, sourceCode) {
  const start = Date.now();
  const raw = String(sourceCode || '');

  // Collect exported class / function / const names before stripping `export`
  const exportedNames = new Set();
  const exportDeclRe = /\bexport\s+(?:default\s+)?(?:abstract\s+)?(?:class|function|const|let|var|enum)\s+([A-Za-z_$][\w$]*)/g;
  let em;
  while ((em = exportDeclRe.exec(raw)) !== null) {
    exportedNames.add(em[1]);
  }

  let preprocessed = stripDecoratorsBalanced(raw);

  // Remove ES import statements (runtime symbols & sibling workspace classes are provided in sandbox scope)
  preprocessed = preprocessed
    .replace(/^\s*import\s+type\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?/gm, (m) => '\n'.repeat((m.match(/\n/g) || []).length))
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?/gm, (m) => '\n'.repeat((m.match(/\n/g) || []).length))
    .replace(/^\s*import\s+['"][^'"]+['"]\s*;?/gm, '')
    .replace(/\bexport\s+default\s+(?=(class|function)\b)/g, '')
    .replace(/\bexport\s+(?=(abstract\s+)?(class|interface|type|const|let|var|function|enum)\b)/g, '');

  // Handle TypeScript definite-assignment assertions (e.g. `enrollForm!: FormGroup;`) cleanly if needed
  let jsCode = '';
  try {
    if (typeof mod.stripTypeScriptTypes === 'function') {
      jsCode = mod.stripTypeScriptTypes(preprocessed, { mode: 'transform' });
    } else {
      jsCode = preprocessed;
    }

    // Export declared symbols cleanly onto `__exports` and global sandbox scope so sibling files can reference them
    const exportFooter = Array.from(exportedNames)
      .map(name => `if (typeof ${name} !== 'undefined') { __exports[${JSON.stringify(name)}] = ${name}; globalThis[${JSON.stringify(name)}] = ${name}; }`)
      .join('\n');

    const wrappedJs = `${jsCode}\n;\n${exportFooter}\n`;
    // Parse-check in V8 right away to catch syntax errors with accurate filename & line numbers
    new vm.Script(wrappedJs, { filename: relPath });

    return {
      ok: true,
      file: relPath,
      durationMs: Math.max(1, Date.now() - start),
      jsCode,
      wrappedJs,
      exportedNames: Array.from(exportedNames),
      error: null
    };
  } catch (err) {
    return {
      ok: false,
      file: relPath,
      durationMs: Math.max(1, Date.now() - start),
      jsCode: '',
      wrappedJs: '',
      exportedNames: [],
      error: err.message || String(err)
    };
  }
}

// ============================================================================
// 2. SPEC-FAITHFUL ANGULAR 19 + RXJS + FORMS + HTTPCLIENT RUNTIME FACTORY
//    (Used both inside isolated Node vm.Context tests AND mirrored in Browser Preview!)
// ============================================================================

/**
 * Returns self-contained JavaScript source defining Angular 19 core primitives:
 * Observable, of, throwError, Subject, BehaviorSubject, map, tap, catchError, filter, finalize,
 * HttpParams, HttpHeaders, HttpClient, FormBuilder, FormGroup, FormControl, Validators, signal, computed.
 *
 * Designed to execute identically inside Node's isolated vm.Context AND inside the Browser Preview iframe!
 */
function getAngularRuntimeShimSource() {
  return `
(function(root) {
  // ---------------- RXJS ----------------
  class Subscription {
    constructor(teardown) { this._teardown = teardown; this.closed = false; }
    unsubscribe() {
      if (this.closed) return;
      this.closed = true;
      if (typeof this._teardown === 'function') { try { this._teardown(); } catch (_) {} }
    }
  }

  class Observable {
    constructor(subscriberFn) {
      this._subscribe = subscriberFn || (() => {});
    }
    subscribe(observerOrNext, errorFn, completeFn) {
      const observer = (observerOrNext && typeof observerOrNext === 'object')
        ? {
            next: (v) => observerOrNext.next && observerOrNext.next(v),
            error: (e) => { if (observerOrNext.error) observerOrNext.error(e); },
            complete: () => observerOrNext.complete && observerOrNext.complete()
          }
        : {
            next: (v) => typeof observerOrNext === 'function' && observerOrNext(v),
            error: (e) => { if (typeof errorFn === 'function') errorFn(e); },
            complete: () => typeof completeFn === 'function' && completeFn()
          };
      const teardown = this._subscribe(observer);
      return new Subscription(typeof teardown === 'function' ? teardown : null);
    }
    pipe(...ops) {
      return ops.reduce((acc, op) => (typeof op === 'function' ? op(acc) : acc), this);
    }
    toPromise() {
      return new Promise((resolve, reject) => {
        let lastVal;
        this.subscribe({
          next: v => { lastVal = v; },
          error: reject,
          complete: () => resolve(lastVal)
        });
      });
    }
  }

  function of(...values) {
    return new Observable(observer => {
      for (const v of values) observer.next(v);
      observer.complete();
    });
  }

  function throwError(errOrFactory) {
    return new Observable(observer => {
      const err = typeof errOrFactory === 'function' ? errOrFactory() : errOrFactory;
      observer.error(err);
    });
  }

  class Subject extends Observable {
    constructor() {
      super(observer => {
        this._observers.push(observer);
        return () => { this._observers = this._observers.filter(o => o !== observer); };
      });
      this._observers = [];
    }
    next(val) { this._observers.slice().forEach(o => o.next(val)); }
    error(err) { this._observers.slice().forEach(o => o.error(err)); }
    complete() { this._observers.slice().forEach(o => o.complete()); }
    asObservable() { return new Observable(o => this.subscribe(o)); }
  }

  class BehaviorSubject extends Subject {
    constructor(initialValue) {
      super();
      this._value = initialValue;
      const baseSub = this._subscribe;
      this._subscribe = (observer) => {
        observer.next(this._value);
        return baseSub.call(this, observer);
      };
    }
    get value() { return this._value; }
    getValue() { return this._value; }
    next(val) { this._value = val; super.next(val); }
  }

  const map = (fn) => (src) => new Observable(obs => src.subscribe({
    next: v => { try { obs.next(fn(v)); } catch (e) { obs.error(e); } },
    error: e => obs.error(e),
    complete: () => obs.complete()
  }));

  const filter = (fn) => (src) => new Observable(obs => src.subscribe({
    next: v => { try { if (fn(v)) obs.next(v); } catch (e) { obs.error(e); } },
    error: e => obs.error(e),
    complete: () => obs.complete()
  }));

  const tap = (fnOrObs) => (src) => new Observable(obs => src.subscribe({
    next: v => {
      try {
        if (typeof fnOrObs === 'function') fnOrObs(v);
        else if (fnOrObs && typeof fnOrObs.next === 'function') fnOrObs.next(v);
      } catch (_) {}
      obs.next(v);
    },
    error: e => {
      if (fnOrObs && typeof fnOrObs.error === 'function') { try { fnOrObs.error(e); } catch (_) {} }
      obs.error(e);
    },
    complete: () => {
      if (fnOrObs && typeof fnOrObs.complete === 'function') { try { fnOrObs.complete(); } catch (_) {} }
      obs.complete();
    }
  }));

  const catchError = (handler) => (src) => new Observable(obs => src.subscribe({
    next: v => obs.next(v),
    error: err => {
      try {
        const recovered = handler(err, src);
        if (recovered && typeof recovered.subscribe === 'function') {
          recovered.subscribe(obs);
        } else {
          obs.next(recovered);
          obs.complete();
        }
      } catch (e2) {
        obs.error(e2);
      }
    },
    complete: () => obs.complete()
  }));

  const finalize = (cb) => (src) => new Observable(obs => src.subscribe({
    next: v => obs.next(v),
    error: e => { try { cb(); } catch (_) {} obs.error(e); },
    complete: () => { try { cb(); } catch (_) {} obs.complete(); }
  }));

  const switchMap = (fn) => (src) => new Observable(obs => src.subscribe({
    next: v => {
      try {
        const inner = fn(v);
        if (inner && typeof inner.subscribe === 'function') inner.subscribe(obs);
        else obs.next(inner);
      } catch (e) { obs.error(e); }
    },
    error: e => obs.error(e),
    complete: () => obs.complete()
  }));

  // ---------------- @angular/common/http ----------------
  class HttpParams {
    constructor(init = {}) {
      this._map = new Map();
      if (init && init.fromObject && typeof init.fromObject === 'object') {
        Object.entries(init.fromObject).forEach(([k, v]) => {
          if (v !== undefined && v !== null) this._map.set(String(k), [String(v)]);
        });
      } else if (init && typeof init.fromString === 'string') {
        init.fromString.replace(/^\\?/, '').split('&').filter(Boolean).forEach(pair => {
          const [k, v = ''] = pair.split('=');
          this._map.set(decodeURIComponent(k), [decodeURIComponent(v)]);
        });
      }
    }
    _clone() {
      const next = new HttpParams();
      this._map.forEach((vals, k) => next._map.set(k, vals.slice()));
      return next;
    }
    set(key, value) {
      const next = this._clone();
      next._map.set(String(key), [String(value)]);
      return next;
    }
    append(key, value) {
      const next = this._clone();
      const prev = next._map.get(String(key)) || [];
      prev.push(String(value));
      next._map.set(String(key), prev);
      return next;
    }
    get(key) { const v = this._map.get(String(key)); return v && v.length ? v[0] : null; }
    getAll(key) { return this._map.get(String(key)) || null; }
    has(key) { return this._map.has(String(key)); }
    keys() { return Array.from(this._map.keys()); }
    toObject() {
      const obj = {};
      this._map.forEach((vals, k) => { obj[k] = vals.length === 1 ? vals[0] : vals.slice(); });
      return obj;
    }
    toString() {
      const parts = [];
      this._map.forEach((vals, k) => vals.forEach(v => parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v))));
      return parts.join('&');
    }
  }

  class HttpHeaders {
    constructor(init = {}) {
      this._map = new Map();
      if (init && typeof init === 'object' && !(init instanceof HttpHeaders)) {
        Object.entries(init).forEach(([k, v]) => {
          if (v !== undefined && v !== null) this._map.set(String(k).toLowerCase(), { name: String(k), values: Array.isArray(v) ? v.map(String) : [String(v)] });
        });
      } else if (init instanceof HttpHeaders) {
        init._map.forEach((entry, k) => this._map.set(k, { name: entry.name, values: entry.values.slice() }));
      }
    }
    _clone() { return new HttpHeaders(this); }
    set(name, value) {
      const next = this._clone();
      next._map.set(String(name).toLowerCase(), { name: String(name), values: Array.isArray(value) ? value.map(String) : [String(value)] });
      return next;
    }
    append(name, value) {
      const next = this._clone();
      const key = String(name).toLowerCase();
      const entry = next._map.get(key) || { name: String(name), values: [] };
      entry.values.push(String(value));
      next._map.set(key, entry);
      return next;
    }
    get(name) { const e = this._map.get(String(name).toLowerCase()); return e && e.values.length ? e.values[0] : null; }
    has(name) { return this._map.has(String(name).toLowerCase()); }
    keys() { return Array.from(this._map.values()).map(e => e.name); }
    toObject() {
      const obj = {};
      this._map.forEach((e) => { obj[e.name] = e.values.join(', '); });
      return obj;
    }
  }

  function normalizeParams(rawParams) {
    if (!rawParams) return {};
    if (rawParams instanceof HttpParams) return rawParams.toObject();
    if (typeof rawParams === 'object') {
      const out = {};
      Object.entries(rawParams).forEach(([k, v]) => { if (v !== undefined && v !== null) out[k] = String(v); });
      return out;
    }
    return {};
  }

  function normalizeHeaders(rawHeaders) {
    if (!rawHeaders) return {};
    if (rawHeaders instanceof HttpHeaders) return rawHeaders.toObject();
    if (typeof rawHeaders === 'object') {
      const out = {};
      Object.entries(rawHeaders).forEach(([k, v]) => { if (v !== undefined && v !== null) out[k] = String(v); });
      return out;
    }
    return {};
  }

  class HttpClient {
    constructor(handlerFn) {
      this._handler = handlerFn || ((req) => of({ ok: true, echo: req }));
      this.recordedRequests = [];
    }
    request(method, url, options = {}) {
      const reqRecord = {
        method: String(method || 'GET').toUpperCase(),
        url: String(url || ''),
        body: options.body !== undefined ? options.body : null,
        params: normalizeParams(options.params),
        headers: normalizeHeaders(options.headers)
      };
      return new Observable(observer => {
        this.recordedRequests.push(reqRecord);
        try {
          const result = this._handler(reqRecord);
          if (result && typeof result.subscribe === 'function') {
            return result.subscribe(observer);
          } else if (result && typeof result.then === 'function') {
            result.then(
              val => { observer.next(val); observer.complete(); },
              err => observer.error(err)
            );
          } else {
            observer.next(result);
            observer.complete();
          }
        } catch (err) {
          observer.error(err);
        }
      });
    }
    get(url, options = {}) { return this.request('GET', url, options); }
    post(url, body, options = {}) { return this.request('POST', url, { ...options, body }); }
    put(url, body, options = {}) { return this.request('PUT', url, { ...options, body }); }
    patch(url, body, options = {}) { return this.request('PATCH', url, { ...options, body }); }
    delete(url, options = {}) { return this.request('DELETE', url, options); }
  }

  // ---------------- @angular/forms ----------------
  const Validators = {
    required(control) {
      const v = control ? control.value : null;
      return (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) ? { required: true } : null;
    },
    min(minVal) {
      return (control) => {
        const v = Number(control ? control.value : NaN);
        return (!Number.isNaN(v) && v < minVal) ? { min: { min: minVal, actual: v } } : null;
      };
    },
    max(maxVal) {
      return (control) => {
        const v = Number(control ? control.value : NaN);
        return (!Number.isNaN(v) && v > maxVal) ? { max: { max: maxVal, actual: v } } : null;
      };
    },
    minLength(minLen) {
      return (control) => {
        const s = control && control.value != null ? String(control.value) : '';
        return s.length < minLen ? { minlength: { requiredLength: minLen, actualLength: s.length } } : null;
      };
    },
    maxLength(maxLen) {
      return (control) => {
        const s = control && control.value != null ? String(control.value) : '';
        return s.length > maxLen ? { maxlength: { requiredLength: maxLen, actualLength: s.length } } : null;
      };
    },
    email(control) {
      const s = control && control.value != null ? String(control.value) : '';
      return s && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(s) ? { email: true } : null;
    },
    pattern(regex) {
      const re = regex instanceof RegExp ? regex : new RegExp(regex);
      return (control) => {
        const s = control && control.value != null ? String(control.value) : '';
        return s && !re.test(s) ? { pattern: true } : null;
      };
    }
  };

  class FormControl {
    constructor(initialState = null, validators = []) {
      if (initialState && typeof initialState === 'object' && !Array.isArray(initialState) && ('value' in initialState || 'disabled' in initialState)) {
        this._value = initialState.value !== undefined ? initialState.value : null;
        this.disabled = Boolean(initialState.disabled);
      } else {
        this._value = initialState;
        this.disabled = false;
      }
      this._validators = Array.isArray(validators) ? validators : (typeof validators === 'function' ? [validators] : []);
      this.touched = false;
      this.dirty = false;
      this.errors = null;
      this.updateValueAndValidity();
    }
    get value() { return this._value; }
    get enabled() { return !this.disabled; }
    get valid() { return this.disabled || this.errors === null; }
    get invalid() { return !this.valid; }
    setValue(v) { this._value = v; this.dirty = true; this.updateValueAndValidity(); }
    patchValue(v) { this.setValue(v); }
    reset(v = null) { this._value = v; this.dirty = false; this.touched = false; this.updateValueAndValidity(); }
    disable() { this.disabled = true; this.updateValueAndValidity(); }
    enable() { this.disabled = false; this.updateValueAndValidity(); }
    markAsTouched() { this.touched = true; }
    updateValueAndValidity() {
      if (this.disabled) { this.errors = null; return; }
      let merged = null;
      for (const fn of this._validators) {
        if (typeof fn !== 'function') continue;
        const res = fn(this);
        if (res) merged = Object.assign(merged || {}, res);
      }
      this.errors = merged;
    }
  }

  class FormGroup {
    constructor(controls = {}) {
      this.controls = controls || {};
    }
    get(name) { return this.controls[name] || null; }
    // Authentic Angular behavior: .value OMITS disabled controls!
    get value() {
      const out = {};
      Object.entries(this.controls).forEach(([k, ctrl]) => {
        if (ctrl && !ctrl.disabled) out[k] = ctrl.value;
      });
      return out;
    }
    // Authentic Angular behavior: .getRawValue() INCLUDES disabled controls!
    getRawValue() {
      const out = {};
      Object.entries(this.controls).forEach(([k, ctrl]) => {
        if (ctrl) out[k] = ctrl instanceof FormGroup ? ctrl.getRawValue() : ctrl.value;
      });
      return out;
    }
    get valid() {
      return Object.values(this.controls).every(c => !c || c.valid);
    }
    get invalid() { return !this.valid; }
    patchValue(obj = {}) {
      Object.entries(obj || {}).forEach(([k, v]) => {
        if (this.controls[k]) this.controls[k].setValue(v);
      });
    }
    setValue(obj = {}) { this.patchValue(obj); }
    reset(obj = {}) {
      Object.entries(this.controls).forEach(([k, ctrl]) => {
        if (ctrl) ctrl.reset(obj && obj[k] !== undefined ? obj[k] : null);
      });
    }
    markAllAsTouched() {
      Object.values(this.controls).forEach(c => c && c.markAsTouched && c.markAsTouched());
    }
  }

  class FormBuilder {
    group(config = {}) {
      const controls = {};
      Object.entries(config || {}).forEach(([k, spec]) => {
        if (spec instanceof FormControl || spec instanceof FormGroup) {
          controls[k] = spec;
        } else if (Array.isArray(spec)) {
          controls[k] = new FormControl(spec[0], spec[1] || []);
        } else {
          controls[k] = new FormControl(spec, []);
        }
      });
      return new FormGroup(controls);
    }
    control(initialState, validators) { return new FormControl(initialState, validators); }
  }

  // ---------------- @angular/core signals & helpers ----------------
  function signal(initialValue) {
    let val = initialValue;
    const fn = () => val;
    fn.set = (next) => { val = next; };
    fn.update = (updater) => { val = updater(val); };
    return fn;
  }
  function computed(fn) { return () => fn(); }
  class EventEmitter extends Subject {
    emit(v) { this.next(v); }
  }

  Object.assign(root, {
    Observable, Subscription, of, throwError, Subject, BehaviorSubject,
    map, filter, tap, catchError, finalize, switchMap,
    HttpParams, HttpHeaders, HttpClient,
    Validators, FormControl, FormGroup, FormBuilder,
    signal, computed, EventEmitter
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
`;
}

// ============================================================================
// 3. ISOLATED ANGULAR WORKSPACE LOADER (COMPILES & MOUNTS ALL STUDENT .ts FILES)
// ============================================================================

/**
 * Compiles and loads all candidate Angular `.ts` files in dependency order
 * (services first, then components) inside an isolated Node `vm.Context`.
 *
 * Returns:
 *   {
 *     ok,
 *     compileResults,
 *     exports: { ProductService, BookingComponent, ... },
 *     sandbox,
 *     consoleLogs: [ '[ANGULAR-CONSOLE] ...' ],
 *     runtimeError: null | string,
 *     stackTrace: null | string
 *   }
 */
function loadAngularWorkspaceInSandbox(filesMap, options = {}) {
  const timeoutMs = options.timeoutMs || 3000;
  const tsEntries = Object.entries(filesMap || {})
    .filter(([fp]) => fp.startsWith('frontend/') && fp.endsWith('.ts'))
    // Load services/models BEFORE components so components can reference service classes directly
    .sort(([a], [b]) => {
      const rank = (p) => p.includes('/services/') ? 0 : (p.includes('/models/') ? 0 : 1);
      const diff = rank(a) - rank(b);
      return diff !== 0 ? diff : a.localeCompare(b);
    });

  const compileResults = [];
  const transpiled = [];
  for (const [relPath, src] of tsEntries) {
    const res = transpileAngularTypeScript(relPath, src);
    compileResults.push(res);
    if (res.ok) transpiled.push(res);
  }

  const failedCompile = compileResults.find(r => !r.ok);
  if (failedCompile) {
    return {
      ok: false,
      stage: 'COMPILE_FAILED',
      compileResults,
      exports: {},
      sandbox: null,
      consoleLogs: [],
      runtimeError: `TypeScript compile error in ${failedCompile.file}: ${failedCompile.error}`,
      stackTrace: failedCompile.error
    };
  }

  const consoleLogs = [];
  const formatArg = (a) => {
    if (typeof a === 'string') return a;
    try { return JSON.stringify(a); } catch (_) { return String(a); }
  };

  const sandboxExports = {};
  const sandbox = {
    __exports: sandboxExports,
    console: {
      log: (...args) => consoleLogs.push(`[ANGULAR-CONSOLE] ${args.map(formatArg).join(' ')}`),
      info: (...args) => consoleLogs.push(`[ANGULAR-CONSOLE] ${args.map(formatArg).join(' ')}`),
      warn: (...args) => consoleLogs.push(`[ANGULAR-CONSOLE:WARN] ${args.map(formatArg).join(' ')}`),
      error: (...args) => consoleLogs.push(`[ANGULAR-CONSOLE:ERR] ${args.map(formatArg).join(' ')}`)
    },
    setTimeout,
    clearTimeout,
    Math,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Map,
    Set,
    Error,
    TypeError,
    RangeError,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    parseFloat,
    isNaN,
    NumberFormat: Intl.NumberFormat
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;

  const ctx = vm.createContext(sandbox);

  try {
    // 1. Load Angular 19 + RxJS + Forms + HttpClient runtime into the isolated context
    new vm.Script(getAngularRuntimeShimSource(), { filename: 'angular-19-runtime.js' })
      .runInContext(ctx, { timeout: timeoutMs });

    // 2. Execute each transpiled candidate TypeScript file inside the sandbox
    for (const item of transpiled) {
      new vm.Script(item.wrappedJs, { filename: item.file })
        .runInContext(ctx, { timeout: timeoutMs });
    }

    return {
      ok: true,
      stage: 'LOADED',
      compileResults,
      transpiled,
      exports: sandboxExports,
      sandbox,
      context: ctx,
      consoleLogs,
      runtimeError: null,
      stackTrace: null
    };
  } catch (err) {
    return {
      ok: false,
      stage: 'RUNTIME_INIT_FAILED',
      compileResults,
      transpiled,
      exports: sandboxExports,
      sandbox,
      context: ctx,
      consoleLogs,
      runtimeError: err.message || String(err),
      stackTrace: err.stack || String(err)
    };
  }
}

// ============================================================================
// 4. REAL HIDDEN ANGULAR TEST SPEC RUNNER (READS assessment-management/hidden-tests/angular/*.spec.js)
// ============================================================================

const HIDDEN_ANGULAR_TESTS_DIR = path.resolve(__dirname, '..', 'assessment-management', 'hidden-tests', 'angular');

const ANGULAR_TEST_SPEC_MAP = {
  // Level 2 — Angular HttpClient & RxJS Services
  'ANG-PRODUCT-API': 'product.service.hidden.spec.js',
  'L2-Q1': 'product.service.hidden.spec.js',
  'ANG-EMPLOYEE-API': 'employee.service.hidden.spec.js',
  'L2-Q2': 'employee.service.hidden.spec.js',
  'ANG-PAYMENT-API': 'payment.service.hidden.spec.js',
  'L2-Q3': 'payment.service.hidden.spec.js',
  'ANG-CUSTOMER-API': 'customer.service.hidden.spec.js',
  'L2-Q4': 'customer.service.hidden.spec.js',
  // Level 3 — Full-Stack Bug Fixes (Frontend Angular Bugs)
  'BUG-CORS-DATE': 'booking.component.hidden.spec.js',
  'L3-Q1': 'booking.component.hidden.spec.js',
  'BUG-PATH-VS-PARAM': 'user-profile.service.hidden.spec.js',
  'L3-Q2': 'user-profile.service.hidden.spec.js',
  'BUG-DISABLED-FORM-NPE': 'account-form.component.hidden.spec.js',
  'L3-Q3': 'account-form.component.hidden.spec.js',
  // Level 4 — End-to-End Reactive Forms Components & Services
  'E2E-COURSE-ENROLL': 'enrollment.component.hidden.spec.js',
  'L4-Q1': 'enrollment.component.hidden.spec.js',
  'E2E-FEEDBACK-RATING': 'feedback.component.hidden.spec.js',
  'L4-Q2': 'feedback.component.hidden.spec.js',
  'E2E-EXPENSE-APPROVAL': 'expense.component.hidden.spec.js',
  'L4-Q3': 'expense.component.hidden.spec.js',
  'E2E-TICKET-ESCALATION': 'ticket-form.component.hidden.spec.js',
  'L4-Q4': 'ticket-form.component.hidden.spec.js'
};

/**
 * Runs the real server-side hidden Angular behavioral test suite against the trainee's
 * ACTUAL compiled & instantiated Angular Service/Component classes inside an isolated VM!
 */
async function runRealAngularHiddenTests(qItem, filesMap) {
  const startTime = Date.now();
  const qCode = qItem && qItem.code;
  const qId = qItem && qItem.id;
  const specFileName = (qCode && ANGULAR_TEST_SPEC_MAP[qCode]) || (qId && ANGULAR_TEST_SPEC_MAP[qId]);

  if (!specFileName) {
    return null; // No Angular test suite for this question (e.g., Level 1 backend-only)
  }

  const specFullPath = path.join(HIDDEN_ANGULAR_TESTS_DIR, specFileName);
  if (!fs.existsSync(specFullPath)) {
    return null;
  }

  // 1. Compile and mount candidate's real Angular TypeScript workspace inside isolated VM
  const loaded = loadAngularWorkspaceInSandbox(filesMap, { timeoutMs: 3000 });
  if (!loaded.ok) {
    return {
      passed: false,
      score: 0,
      passedTests: 0,
      totalTests: 1,
      specFile: specFileName,
      durationMs: Date.now() - startTime,
      consoleLogs: loaded.consoleLogs || [],
      details: [
        `Angular Spec FAILED (${loaded.stage}): ${loaded.runtimeError}`
      ],
      evaluationEngine: 'REAL_ANGULAR_SPEC_RUNNER'
    };
  }

  // 2. Load the hidden test suite module (trusted server-side code)
  delete require.cache[require.resolve(specFullPath)];
  const specModule = require(specFullPath);
  const testCases = typeof specModule.getTests === 'function'
    ? specModule.getTests()
    : (Array.isArray(specModule.tests) ? specModule.tests : []);

  const details = [];
  let passedTests = 0;

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    // Provide a fresh HttpClient spy + FormBuilder per test case for clean isolation
    const httpCalls = [];
    let mockResponder = (req) => loaded.sandbox.of({ ok: true, id: 1, status: 'SUCCESS', message: 'OK', remainingSeats: 29, positiveSentiment: true, approvalStatus: 'AUTO_APPROVED' });

    const httpClient = new loaded.sandbox.HttpClient((req) => {
      httpCalls.push(req);
      return mockResponder(req);
    });
    const formBuilder = new loaded.sandbox.FormBuilder();

    const helpers = {
      exports: loaded.exports,
      runtime: loaded.sandbox,
      httpClient,
      httpCalls,
      formBuilder,
      setMockResponder(fn) { mockResponder = fn; },
      assert(cond, msg) {
        if (!cond) throw new Error(msg || 'Assertion failed');
      },
      assertEqual(actual, expected, msg) {
        if (actual !== expected) {
          throw new Error(`${msg || 'Value mismatch'} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
        }
      },
      assertContains(haystack, needle, msg) {
        if (!String(haystack || '').includes(String(needle))) {
          throw new Error(`${msg || 'Substring missing'} (expected ${JSON.stringify(haystack)} to contain ${JSON.stringify(needle)})`);
        }
      }
    };

    try {
      await tc.run(helpers);
      passedTests++;
      details.push(`Angular Test ${i + 1} PASSED — ${tc.name}`);
    } catch (err) {
      details.push(`Angular Test ${i + 1} FAILED — ${tc.name}: ${err.message || String(err)}`);
    }
  }

  const totalTests = testCases.length;
  const passed = totalTests > 0 && passedTests === totalTests;
  const score = totalTests > 0 ? Math.round((passedTests / totalTests) * 1000) : 0;

  return {
    passed,
    score,
    passedTests,
    totalTests,
    specFile: specFileName,
    durationMs: Date.now() - startTime,
    consoleLogs: loaded.consoleLogs || [],
    details,
    evaluationEngine: 'REAL_ANGULAR_SPEC_RUNNER'
  };
}

module.exports = {
  HIDDEN_ANGULAR_TESTS_DIR,
  ANGULAR_TEST_SPEC_MAP,
  stripDecoratorsBalanced,
  transpileAngularTypeScript,
  getAngularRuntimeShimSource,
  loadAngularWorkspaceInSandbox,
  runRealAngularHiddenTests
};
