export interface JsTestCase {
  inputLabel: string;
  args: unknown[];
  expected: unknown;
}

export interface JsTestCaseResult {
  inputLabel: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface JsRunResult {
  supported: boolean;
  allPassed: boolean;
  timedOut?: boolean;
  error?: string;
  results: JsTestCaseResult[];
}

const JS_TEST_SUITES: Record<string, { fnName: string; cases: JsTestCase[] }> = {
  'code-two-sum': {
    fnName: 'twoSum',
    cases: [
      { inputLabel: 'nums = [2, 7, 11, 15], target = 9', args: [[2, 7, 11, 15], 9], expected: [0, 1] },
      { inputLabel: 'nums = [3, 2, 4], target = 6', args: [[3, 2, 4], 6], expected: [1, 2] },
      { inputLabel: 'nums = [3, 3], target = 6', args: [[3, 3], 6], expected: [0, 1] },
    ],
  },
  'code-valid-palindrome': {
    fnName: 'isPalindrome',
    cases: [
      { inputLabel: 's = "A man, a plan, a canal: Panama"', args: ['A man, a plan, a canal: Panama'], expected: true },
      { inputLabel: 's = "race a car"', args: ['race a car'], expected: false },
      { inputLabel: 's = " "', args: [' '], expected: true },
    ],
  },
  'code-max-subarray': {
    fnName: 'maxSubArray',
    cases: [
      { inputLabel: 'nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4]', args: [[-2, 1, -3, 4, -1, 2, 1, -5, 4]], expected: 6 },
      { inputLabel: 'nums = [5, 4, -1, 7, 8]', args: [[5, 4, -1, 7, 8]], expected: 23 },
      { inputLabel: 'nums = [-3, -1, -2]', args: [[-3, -1, -2]], expected: -1 },
    ],
  },
};

export function hasJsTestSuite(challengeId: string): boolean {
  return Boolean(JS_TEST_SUITES[challengeId]);
}

function stableStringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * Executes user JavaScript inside an isolated Blob Web Worker with a hard timeout
 * so the main UI thread is never exposed to eval or infinite loops.
 */
export function runJavaScriptChallenge(
  challengeId: string,
  userCode: string,
  timeoutMs = 2000
): Promise<JsRunResult> {
  const suite = JS_TEST_SUITES[challengeId];
  if (!suite) {
    return Promise.resolve({
      supported: false,
      allPassed: false,
      error: 'No automated test suite available for this challenge yet.',
      results: [],
    });
  }

  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve({
      supported: true,
      allPassed: false,
      error: 'Web Worker sandbox is unavailable in this browser environment.',
      results: [],
    });
  }

  const workerSource = `
    self.onmessage = function (e) {
      var code = e.data.code;
      var fnName = e.data.fnName;
      var cases = e.data.cases;
      try {
        var factory = new Function('"use strict";\\n' + code + '\\n;return typeof ' + fnName + ' === "function" ? ' + fnName + ' : null;');
        var fn = factory();
        if (!fn) {
          self.postMessage({ error: 'Function "' + fnName + '" was not found. Keep the starter function name unchanged.', results: [] });
          return;
        }
        var results = [];
        for (var i = 0; i < cases.length; i++) {
          var tc = cases[i];
          var clonedArgs = JSON.parse(JSON.stringify(tc.args));
          var actual = fn.apply(null, clonedArgs);
          var actualStr = JSON.stringify(actual);
          var expectedStr = JSON.stringify(tc.expected);
          results.push({
            inputLabel: tc.inputLabel,
            expected: expectedStr,
            actual: actualStr === undefined ? 'undefined' : actualStr,
            passed: actualStr === expectedStr
          });
        }
        self.postMessage({ results: results });
      } catch (err) {
        self.postMessage({ error: err && err.message ? String(err.message) : String(err), results: [] });
      }
    };
  `;

  return new Promise<JsRunResult>((resolve) => {
    const blob = new Blob([workerSource], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    let settled = false;
    let worker: Worker | null = null;

    const cleanup = () => {
      if (worker) {
        worker.terminate();
        worker = null;
      }
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        supported: true,
        allPassed: false,
        timedOut: true,
        error: `Execution timed out after ${timeoutMs / 1000}s (check for infinite loops).`,
        results: [],
      });
    }, timeoutMs);

    try {
      worker = new Worker(url);
      worker.onmessage = (ev: MessageEvent<{ error?: string; results?: JsTestCaseResult[] }>) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        const data = ev.data || {};
        if (data.error) {
          resolve({
            supported: true,
            allPassed: false,
            error: data.error,
            results: [],
          });
          return;
        }
        const results = Array.isArray(data.results) ? data.results : [];
        resolve({
          supported: true,
          allPassed: results.length > 0 && results.every((r) => r.passed),
          results,
        });
      };
      worker.onerror = (ev) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          supported: true,
          allPassed: false,
          error: ev.message || 'Runtime error inside sandboxed worker.',
          results: [],
        });
      };
      worker.postMessage({
        code: userCode,
        fnName: suite.fnName,
        cases: suite.cases.map((tc) => ({
          inputLabel: tc.inputLabel,
          args: tc.args,
          expected: JSON.parse(stableStringify(tc.expected)),
        })),
      });
    } catch (err) {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          supported: true,
          allPassed: false,
          error: err instanceof Error ? err.message : 'Failed to start JavaScript worker sandbox.',
          results: [],
        });
      }
    }
  });
}

export interface JsPlaygroundResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  statusLabel: string;
  execTimeMs: number;
  timedOut?: boolean;
  engineLabel: string;
}

/**
 * Executes free-form user JavaScript inside an isolated Blob Web Worker with a hard timeout,
 * capturing console output and providing input() lines from stdin.
 */
export function runJavaScriptPlayground(
  userCode: string,
  stdin = '',
  timeoutMs = 2000
): Promise<JsPlaygroundResult> {
  const started = performance.now();
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve({
      ok: false,
      stdout: '',
      stderr: 'Web Worker sandbox is unavailable in this browser environment.',
      statusLabel: 'Unavailable',
      execTimeMs: 0,
      engineLabel: 'Isolated Web Worker',
    });
  }

  const workerSource = `
    self.onmessage = function (e) {
      var code = e.data.code || '';
      var lines = String(e.data.stdin || '').replace(/\\r\\n/g, '\\n').split('\\n');
      var lineIdx = 0;
      var out = [];
      var err = [];
      var fmt = function (args) {
        return Array.prototype.slice.call(args).map(function (a) {
          if (typeof a === 'string') return a;
          try { return JSON.stringify(a); } catch (_) { return String(a); }
        }).join(' ');
      };
      var fakeConsole = {
        log: function () { out.push(fmt(arguments)); },
        info: function () { out.push(fmt(arguments)); },
        warn: function () { err.push(fmt(arguments)); },
        error: function () { err.push(fmt(arguments)); },
      };
      var input = function () {
        if (lineIdx >= lines.length) return '';
        return lines[lineIdx++];
      };
      try {
        var fn = new Function('console', 'input', 'readline', '"use strict";\\n' + code);
        fn(fakeConsole, input, input);
        self.postMessage({ ok: true, stdout: out.join('\\n'), stderr: err.join('\\n') });
      } catch (ex) {
        self.postMessage({
          ok: false,
          stdout: out.join('\\n'),
          stderr: (err.length ? err.join('\\n') + '\\n' : '') + (ex && ex.stack ? String(ex.stack) : String(ex)),
        });
      }
    };
  `;

  return new Promise<JsPlaygroundResult>((resolve) => {
    const blob = new Blob([workerSource], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    let settled = false;
    let worker: Worker | null = null;

    const cleanup = () => {
      if (worker) {
        worker.terminate();
        worker = null;
      }
      URL.revokeObjectURL(url);
    };

    const elapsed = () => Math.max(1, Math.round(performance.now() - started));

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok: false,
        stdout: '',
        stderr: `Execution timed out after ${timeoutMs / 1000}s (check for infinite loops).`,
        statusLabel: 'Timed Out',
        execTimeMs: elapsed(),
        timedOut: true,
        engineLabel: 'Isolated Web Worker',
      });
    }, timeoutMs);

    try {
      worker = new Worker(url);
      worker.onmessage = (ev: MessageEvent<{ ok?: boolean; stdout?: string; stderr?: string }>) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        const data = ev.data || {};
        const ok = Boolean(data.ok);
        resolve({
          ok,
          stdout: (data.stdout || '').slice(0, 16000),
          stderr: (data.stderr || '').slice(0, 8000),
          statusLabel: ok ? 'Executed' : 'Runtime Error',
          execTimeMs: elapsed(),
          engineLabel: 'Isolated Web Worker',
        });
      };
      worker.onerror = (ev) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          ok: false,
          stdout: '',
          stderr: ev.message || 'Runtime error inside sandboxed worker.',
          statusLabel: 'Runtime Error',
          execTimeMs: elapsed(),
          engineLabel: 'Isolated Web Worker',
        });
      };
      worker.postMessage({ code: userCode, stdin });
    } catch (err) {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          ok: false,
          stdout: '',
          stderr: err instanceof Error ? err.message : 'Failed to start JavaScript worker sandbox.',
          statusLabel: 'Runtime Error',
          execTimeMs: elapsed(),
          engineLabel: 'Isolated Web Worker',
        });
      }
    }
  });
}
