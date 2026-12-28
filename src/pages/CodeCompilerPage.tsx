import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  Copy,
  Check,
  RotateCcw,
  Trash2,
  Download,
  Terminal,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { usePrepViax } from '../store/PrepViaxContext';
import { apiRequest } from '../data/apiClient';
import { runJavaScriptPlayground } from '../domain/jsRunner';
import { createUniqueId } from '../domain/safeUrl';
import { toISTDateKey } from '../domain/core';

type CompilerLang = 'python' | 'java' | 'cpp' | 'javascript';

interface CompilerMeta {
  id: CompilerLang;
  label: string;
  version: string;
  extension: string;
  filename: string;
  requiresAuth: boolean;
  defaultStdin: string;
  templates: Array<{ name: string; code: string; stdin?: string }>;
}

interface CompilerOutput {
  ok: boolean;
  stdout: string;
  stderr: string;
  statusLabel: string;
  execTimeMs?: number;
  engineLabel?: string;
}

interface CompilerHistoryItem {
  id: string;
  language: CompilerLang;
  statusLabel: string;
  ok: boolean;
  execTimeMs?: number;
  code: string;
  stdin: string;
  stdout: string;
  stderr: string;
  ranAt: string;
}

const HISTORY_STORAGE_KEY = 'prepviax_compiler_history_v1';

const COMPILERS: Record<CompilerLang, CompilerMeta> = {
  python: {
    id: 'python',
    label: 'Python',
    version: 'Python 3.12',
    extension: 'py',
    filename: 'main.py',
    requiresAuth: true,
    defaultStdin: 'PrepViax Learner\n5',
    templates: [
      {
        name: 'Input & Greeting',
        stdin: 'PrepViax Learner\n5',
        code: `name = input().strip()
n = int(input().strip())

print(f"Hello, {name}!")
print("Squares:", [i * i for i in range(1, n + 1)])`,
      },
      {
        name: 'Fibonacci Sequence',
        stdin: '8',
        code: `n = int(input().strip())
a, b = 0, 1
seq = []
for _ in range(n):
    seq.append(a)
    a, b = b, a + b
print("Fibonacci:", seq)`,
      },
      {
        name: 'Word Frequency',
        stdin: 'python sql python git react sql python',
        code: `from collections import Counter
words = input().strip().split()
counts = Counter(words)
for word, freq in counts.most_common():
    print(f"{word}: {freq}")`,
      },
    ],
  },
  java: {
    id: 'java',
    label: 'Java',
    version: 'OpenJDK 22',
    extension: 'java',
    filename: 'Main.java',
    requiresAuth: true,
    defaultStdin: 'PrepViax Learner\n5',
    templates: [
      {
        name: 'Input & Greeting',
        stdin: 'PrepViax Learner\n5',
        code: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String name = sc.nextLine().trim();
        int n = sc.nextInt();

        System.out.println("Hello, " + name + "!");
        System.out.print("Squares:");
        for (int i = 1; i <= n; i++) {
            System.out.print(" " + (i * i));
        }
        System.out.println();
    }
}`,
      },
      {
        name: 'Fibonacci Sequence',
        stdin: '8',
        code: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int a = 0, b = 1;
        List<Integer> seq = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            seq.add(a);
            int next = a + b;
            a = b;
            b = next;
        }
        System.out.println("Fibonacci: " + seq);
    }
}`,
      },
      {
        name: 'Palindrome Check',
        stdin: 'racecar',
        code: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String s = sc.nextLine().trim().toLowerCase();
        String rev = new StringBuilder(s).reverse().toString();
        System.out.println(s + " -> " + (s.equals(rev) ? "Palindrome" : "Not a palindrome"));
    }
}`,
      },
    ],
  },
  cpp: {
    id: 'cpp',
    label: 'C++',
    version: 'GCC 13',
    extension: 'cpp',
    filename: 'main.cpp',
    requiresAuth: true,
    defaultStdin: 'PrepViax Learner\n5',
    templates: [
      {
        name: 'Input & Greeting',
        stdin: 'PrepViax Learner\n5',
        code: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string name;
    getline(cin, name);
    int n;
    cin >> n;

    cout << "Hello, " << name << "!\\n";
    cout << "Squares:";
    for (int i = 1; i <= n; ++i) {
        cout << " " << (i * i);
    }
    cout << "\\n";
    return 0;
}`,
      },
      {
        name: 'Fibonacci Sequence',
        stdin: '8',
        code: `#include <iostream>
using namespace std;

int main() {
    int n;
    cin >> n;
    long long a = 0, b = 1;
    cout << "Fibonacci:";
    for (int i = 0; i < n; ++i) {
        cout << " " << a;
        long long next = a + b;
        a = b;
        b = next;
    }
    cout << "\\n";
    return 0;
}`,
      },
      {
        name: 'Sort & Binary Search',
        stdin: '5\n42 7 19 3 25\n19',
        code: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    int n, target;
    cin >> n;
    vector<int> arr(n);
    for (int i = 0; i < n; ++i) cin >> arr[i];
    cin >> target;

    sort(arr.begin(), arr.end());
    cout << "Sorted:";
    for (int x : arr) cout << " " << x;
    cout << "\\nFound " << target << ": " << (binary_search(arr.begin(), arr.end(), target) ? "Yes" : "No") << "\\n";
    return 0;
}`,
      },
    ],
  },
  javascript: {
    id: 'javascript',
    label: 'JavaScript',
    version: 'ES2023 (In-Browser)',
    extension: 'js',
    filename: 'main.js',
    requiresAuth: false,
    defaultStdin: 'PrepViax Learner\n5',
    templates: [
      {
        name: 'Input & Greeting',
        stdin: 'PrepViax Learner\n5',
        code: `// Use input() to read lines from Custom Input (stdin)
const name = input().trim();
const n = Number(input().trim());

console.log(\`Hello, \${name}!\`);
const squares = Array.from({ length: n }, (_, i) => (i + 1) ** 2);
console.log('Squares:', squares.join(' '));`,
      },
      {
        name: 'Fibonacci Sequence',
        stdin: '8',
        code: `const n = Number(input().trim());
const seq = [];
let a = 0, b = 1;
for (let i = 0; i < n; i++) {
  seq.push(a);
  [a, b] = [b, a + b];
}
console.log('Fibonacci:', seq.join(', '));`,
      },
      {
        name: 'Array Frequency Map',
        stdin: 'js react node js sql react js',
        code: `const words = input().trim().split(/\\s+/);
const counts = {};
for (const w of words) counts[w] = (counts[w] || 0) + 1;
console.log(counts);`,
      },
    ],
  },
};

const LANG_ORDER: CompilerLang[] = ['python', 'java', 'cpp', 'javascript'];

export function CodeCompilerPage() {
  const { user } = usePrepViax();
  const [activeLang, setActiveLang] = useState<CompilerLang>('python');
  const [buffers, setBuffers] = useState<Record<CompilerLang, string>>({
    python: COMPILERS.python.templates[0].code,
    java: COMPILERS.java.templates[0].code,
    cpp: COMPILERS.cpp.templates[0].code,
    javascript: COMPILERS.javascript.templates[0].code,
  });
  const [stdinBuffers, setStdinBuffers] = useState<Record<CompilerLang, string>>({
    python: COMPILERS.python.defaultStdin,
    java: COMPILERS.java.defaultStdin,
    cpp: COMPILERS.cpp.defaultStdin,
    javascript: COMPILERS.javascript.defaultStdin,
  });
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<CompilerOutput | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<CompilerHistoryItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed.slice(0, 20) as CompilerHistoryItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 20)));
    } catch {
      // ignore quota errors
    }
  }, [history]);

  const meta = COMPILERS[activeLang];
  const currentCode = buffers[activeLang];
  const currentStdin = stdinBuffers[activeLang];

  const updateCode = (val: string) => {
    setBuffers((prev) => ({ ...prev, [activeLang]: val }));
  };

  const updateStdin = (val: string) => {
    setStdinBuffers((prev) => ({ ...prev, [activeLang]: val }));
  };

  const loadTemplate = (idx: number) => {
    const tpl = meta.templates[idx];
    if (!tpl) return;
    setBuffers((prev) => ({ ...prev, [activeLang]: tpl.code }));
    if (tpl.stdin !== undefined) {
      setStdinBuffers((prev) => ({ ...prev, [activeLang]: tpl.stdin! }));
    }
    setOutput(null);
  };

  const handleRun = async () => {
    if (!currentCode.trim()) {
      setOutput({
        ok: false,
        stdout: '',
        stderr: 'Write some code before running.',
        statusLabel: 'Empty Code',
      });
      return;
    }

    setRunning(true);
    setOutput(null);

    try {
      let res: CompilerOutput;
      if (activeLang === 'javascript') {
        const jsRes = await runJavaScriptPlayground(currentCode, currentStdin, 2000);
        res = {
          ok: jsRes.ok,
          stdout: jsRes.stdout,
          stderr: jsRes.stderr,
          statusLabel: jsRes.statusLabel,
          execTimeMs: jsRes.execTimeMs,
          engineLabel: jsRes.engineLabel,
        };
      } else {
        if (!user) {
          setOutput({
            ok: false,
            stdout: '',
            stderr: `Sign in to compile and run ${meta.label} code in the isolated remote sandbox. JavaScript runs immediately without signing in.`,
            statusLabel: 'Sign In Required',
          });
          return;
        }
        res = await apiRequest<CompilerOutput>('/api/coding/execute', {
          method: 'POST',
          body: {
            language: activeLang,
            code: currentCode,
            stdin: currentStdin,
          },
        });
      }

      setOutput(res);
      const entry: CompilerHistoryItem = {
        id: createUniqueId('run'),
        language: activeLang,
        statusLabel: res.statusLabel,
        ok: res.ok,
        execTimeMs: res.execTimeMs,
        code: currentCode,
        stdin: currentStdin,
        stdout: res.stdout,
        stderr: res.stderr,
        ranAt: new Date().toISOString(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 20));
    } catch (err) {
      setOutput({
        ok: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Execution failed. Please try again.',
        statusLabel: 'Execution Error',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleDownload = () => {
    const blob = new Blob([currentCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = meta.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const restoreHistory = (item: CompilerHistoryItem) => {
    setActiveLang(item.language);
    setBuffers((prev) => ({ ...prev, [item.language]: item.code }));
    setStdinBuffers((prev) => ({ ...prev, [item.language]: item.stdin }));
    setOutput({
      ok: item.ok,
      stdout: item.stdout,
      stderr: item.stderr,
      statusLabel: item.statusLabel,
      execTimeMs: item.execTimeMs,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Code Compilers &amp; Practice Playground
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Separate standalone compilers for Python, Java, C++, and JavaScript with custom input (stdin) and saved run history.
          </p>
        </div>
        <Link
          to="/coding"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Coding Challenges
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Dedicated language compiler tabs */}
      <div
        role="tablist"
        aria-label="Choose compiler language"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {LANG_ORDER.map((id) => {
          const item = COMPILERS[id];
          const active = activeLang === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveLang(id);
                setOutput(null);
              }}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                active
                  ? 'border-blue-600 bg-blue-50 text-blue-950 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-100'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800/70'
              }`}
            >
              <div>
                <div className="text-sm font-semibold">{item.label} Compiler</div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {item.version} · {item.filename}
                </div>
              </div>
              <Terminal
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-blue-700 dark:text-blue-400' : 'text-slate-400'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Editor + Input/Output Workspace */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="flex flex-col space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Templates:
              </span>
              {meta.templates.map((tpl, idx) => (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => loadTemplate(idx)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {tpl.name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy()}
                aria-label="Copy code"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                aria-label={`Download ${meta.filename}`}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                {meta.filename}
              </button>
              <button
                type="button"
                onClick={() => loadTemplate(0)}
                aria-label="Reset to starter template"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  updateCode('');
                  setOutput(null);
                }}
                aria-label="Clear code editor"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>
          </div>

          <textarea
            aria-label={`${meta.label} code editor`}
            rows={17}
            spellCheck={false}
            value={currentCode}
            onChange={(e) => updateCode(e.target.value)}
            placeholder={`Write your ${meta.label} program here...`}
            className="w-full flex-1 rounded-lg border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 focus:border-blue-500 focus:outline-none dark:border-slate-700"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {meta.requiresAuth && !user
                ? `Sign in required to execute ${meta.label}. JavaScript runs instantly in-browser.`
                : `${meta.version} · Isolated sandbox execution`}
            </span>
            <button
              type="button"
              onClick={() => void handleRun()}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Running...' : `Run ${meta.label}`}
            </button>
          </div>
        </section>

        <section className="flex flex-col space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
            <label
              htmlFor="compiler-stdin"
              className="block text-xs font-semibold text-slate-900 dark:text-white"
            >
              Custom Input (stdin)
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {activeLang === 'javascript'
                ? 'Each line is returned by calling input() in your code.'
                : 'Passed directly to standard input when your program runs.'}
            </p>
            <textarea
              id="compiler-stdin"
              rows={4}
              spellCheck={false}
              value={currentStdin}
              onChange={(e) => updateStdin(e.target.value)}
              placeholder="Enter program input lines here..."
              className="mt-2 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-1 flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                Output Console
              </h2>
              {output && (
                <div className="flex items-center gap-2 text-[11px]">
                  <span
                    className={`font-semibold ${
                      output.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {output.statusLabel}
                  </span>
                  {typeof output.execTimeMs === 'number' && (
                    <span className="inline-flex items-center gap-1 font-mono text-slate-500 dark:text-slate-400">
                      <Clock className="h-3 w-3" />
                      {output.execTimeMs} ms
                    </span>
                  )}
                </div>
              )}
            </div>

            {!output ? (
              <div className="mt-3 flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                Click <strong>Run {meta.label}</strong> to compile and view program output here.
              </div>
            ) : (
              <div className="mt-3 flex-1 space-y-3">
                {output.stdout && (
                  <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      stdout
                    </div>
                    <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-300">
                      {output.stdout}
                    </pre>
                  </div>
                )}
                {output.stderr && (
                  <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
                      {output.statusLabel === 'Compile Error' ? 'Compile Error' : 'stderr / Error'}
                    </div>
                    <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-red-200 bg-red-50/70 p-3 font-mono text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
                      {output.stderr}
                    </pre>
                  </div>
                )}
                {output.statusLabel === 'Sign In Required' && (
                  <Link
                    to="/auth"
                    className="inline-flex items-center rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
                  >
                    Sign in to run {meta.label}
                  </Link>
                )}
                {output.ok && !output.stdout && !output.stderr && (
                  <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                    Program finished with no output.
                  </div>
                )}
                {output.engineLabel && (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    Executed on {output.engineLabel}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Saved Recent Compiler Runs */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Compiler Runs ({history.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saved locally so you can reopen any program and input you practiced.
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
            >
              Clear history
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            No compiler runs yet. Pick a language above and run your first program.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Language</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Preview</th>
                  <th className="py-2 pr-3 font-medium">Runtime</th>
                  <th className="py-2 pr-3 font-medium">Ran (IST)</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.slice(0, 12).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 font-mono font-medium uppercase text-slate-700 dark:text-slate-200">
                      {item.language === 'cpp' ? 'C++' : item.language}
                    </td>
                    <td
                      className={`py-2.5 pr-3 font-medium ${
                        item.ok
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {item.statusLabel}
                    </td>
                    <td className="max-w-xs truncate py-2.5 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {(item.stdout || item.stderr || item.code).split('\n')[0]}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                      {typeof item.execTimeMs === 'number' ? `${item.execTimeMs} ms` : '--'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                      {toISTDateKey(item.ranAt)}{' '}
                      {new Date(item.ranAt).toLocaleTimeString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => restoreHistory(item)}
                        className="font-medium text-blue-700 hover:underline dark:text-blue-400"
                      >
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
