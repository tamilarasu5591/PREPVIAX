export type RemoteCodingLanguage = 'python' | 'java' | 'cpp';

export const JUDGE0_LANGUAGE_IDS: Record<RemoteCodingLanguage, number> = {
  python: 71, // Python (3.8.1)
  java: 62,   // Java (OpenJDK 13.0.1)
  cpp: 54,    // C++ (GCC 9.2.0)
};

export const WANDBOX_COMPILERS: Record<RemoteCodingLanguage, string> = {
  python: 'cpython-3.12.16',
  java: 'openjdk-jdk-22+36',
  cpp: 'gcc-13.2.0',
};

/** Wandbox saves Java source as prog.java, so the public entry class must be named prog. */
export function adaptJavaForWandbox(sourceCode: string): string {
  return sourceCode.replace(/public\s+class\s+[A-Za-z_]\w*\b/, 'public class prog');
}

export interface ParsedTestCaseResult {
  inputLabel: string;
  expected: string;
  actual: string;
  passed: boolean;
}

const CHALLENGE_LABELS: Record<string, string[]> = {
  'code-two-sum': [
    'nums = [2, 7, 11, 15], target = 9',
    'nums = [3, 2, 4], target = 6',
    'nums = [3, 3], target = 6',
  ],
  'code-valid-palindrome': [
    's = "A man, a plan, a canal: Panama"',
    's = "race a car"',
    's = " "',
  ],
  'code-max-subarray': [
    'nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4]',
    'nums = [5, 4, -1, 7, 8]',
    'nums = [-3, -1, -2]',
  ],
};

const RESULT_PREFIX = '__PREPVIAX_CASE__|';

export function buildTestHarnessSource(
  challengeId: string,
  language: RemoteCodingLanguage,
  userCode: string
): string | null {
  if (!CHALLENGE_LABELS[challengeId]) return null;

  if (language === 'python') {
    const cases =
      challengeId === 'code-two-sum'
        ? [
            'run_case(0, two_sum([2, 7, 11, 15], 9), [0, 1])',
            'run_case(1, two_sum([3, 2, 4], 6), [1, 2])',
            'run_case(2, two_sum([3, 3], 6), [0, 1])',
          ].join('\n')
        : challengeId === 'code-valid-palindrome'
        ? [
            'run_case(0, is_palindrome("A man, a plan, a canal: Panama"), True)',
            'run_case(1, is_palindrome("race a car"), False)',
            'run_case(2, is_palindrome(" "), True)',
          ].join('\n')
        : [
            'run_case(0, max_sub_array([-2, 1, -3, 4, -1, 2, 1, -5, 4]), 6)',
            'run_case(1, max_sub_array([5, 4, -1, 7, 8]), 23)',
            'run_case(2, max_sub_array([-3, -1, -2]), -1)',
          ].join('\n');

    return `${userCode}\n\nimport json as _pvx_json\ndef run_case(_i, _actual, _expected):\n    _a = _pvx_json.dumps(_actual, separators=(',', ':'))\n    _e = _pvx_json.dumps(_expected, separators=(',', ':'))\n    print("${RESULT_PREFIX}" + str(_i) + "|" + ("PASS" if _a == _e else "FAIL") + "|" + _e + "|" + _a)\n${cases}\n`;
  }

  if (language === 'java') {
    // Strip user package declarations and avoid duplicate public class conflicts; keep Solution inside same file
    const cleaned = userCode
      .replace(/^\s*package\s+[^;]+;\s*$/gm, '')
      .replace(/public\s+class\s+Solution\b/g, 'class Solution');

    const body =
      challengeId === 'code-two-sum'
        ? `
    int[] r0 = sol.twoSum(new int[]{2, 7, 11, 15}, 9);
    printArr(0, r0, "[0,1]");
    int[] r1 = sol.twoSum(new int[]{3, 2, 4}, 6);
    printArr(1, r1, "[1,2]");
    int[] r2 = sol.twoSum(new int[]{3, 3}, 6);
    printArr(2, r2, "[0,1]");`
        : challengeId === 'code-valid-palindrome'
        ? `
    printBool(0, sol.isPalindrome("A man, a plan, a canal: Panama"), "true");
    printBool(1, sol.isPalindrome("race a car"), "false");
    printBool(2, sol.isPalindrome(" "), "true");`
        : `
    printInt(0, sol.maxSubArray(new int[]{-2, 1, -3, 4, -1, 2, 1, -5, 4}), "6");
    printInt(1, sol.maxSubArray(new int[]{5, 4, -1, 7, 8}), "23");
    printInt(2, sol.maxSubArray(new int[]{-3, -1, -2}), "-1");`;

    return `import java.util.*;\n${cleaned}\n\npublic class Main {\n  static void printArr(int idx, int[] a, String exp) {\n    String act = Arrays.toString(a).replace(" ", "");\n    System.out.println("${RESULT_PREFIX}" + idx + "|" + (act.equals(exp) ? "PASS" : "FAIL") + "|" + exp + "|" + act);\n  }\n  static void printBool(int idx, boolean b, String exp) {\n    String act = b ? "true" : "false";\n    System.out.println("${RESULT_PREFIX}" + idx + "|" + (act.equals(exp) ? "PASS" : "FAIL") + "|" + exp + "|" + act);\n  }\n  static void printInt(int idx, int v, String exp) {\n    String act = String.valueOf(v);\n    System.out.println("${RESULT_PREFIX}" + idx + "|" + (act.equals(exp) ? "PASS" : "FAIL") + "|" + exp + "|" + act);\n  }\n  public static void main(String[] args) {\n    Solution sol = new Solution();\n${body}\n  }\n}\n`;
  }

  // C++
  const cppBody =
    challengeId === 'code-two-sum'
      ? `
    auto _pvx_arr = [](int idx, const std::vector<int>& a, const std::string& exp) {
      std::string act = "[";
      for (size_t i = 0; i < a.size(); ++i) { if (i) act += ","; act += std::to_string(a[i]); }
      act += "]";
      std::cout << "${RESULT_PREFIX}" << idx << "|" << (act == exp ? "PASS" : "FAIL") << "|" << exp << "|" << act << "\\n";
    };
    { std::vector<int> v = {2, 7, 11, 15}; _pvx_arr(0, twoSum(v, 9), "[0,1]"); }
    { std::vector<int> v = {3, 2, 4}; _pvx_arr(1, twoSum(v, 6), "[1,2]"); }
    { std::vector<int> v = {3, 3}; _pvx_arr(2, twoSum(v, 6), "[0,1]"); }`
      : challengeId === 'code-valid-palindrome'
      ? `
    auto _pvx_bool = [](int idx, bool b, const std::string& exp) {
      std::string act = b ? "true" : "false";
      std::cout << "${RESULT_PREFIX}" << idx << "|" << (act == exp ? "PASS" : "FAIL") << "|" << exp << "|" << act << "\\n";
    };
    _pvx_bool(0, isPalindrome("A man, a plan, a canal: Panama"), "true");
    _pvx_bool(1, isPalindrome("race a car"), "false");
    _pvx_bool(2, isPalindrome(" "), "true");`
      : `
    auto _pvx_int = [](int idx, int v, const std::string& exp) {
      std::string act = std::to_string(v);
      std::cout << "${RESULT_PREFIX}" << idx << "|" << (act == exp ? "PASS" : "FAIL") << "|" << exp << "|" << act << "\\n";
    };
    { std::vector<int> v = {-2, 1, -3, 4, -1, 2, 1, -5, 4}; _pvx_int(0, maxSubArray(v), "6"); }
    { std::vector<int> v = {5, 4, -1, 7, 8}; _pvx_int(1, maxSubArray(v), "23"); }
    { std::vector<int> v = {-3, -1, -2}; _pvx_int(2, maxSubArray(v), "-1"); }`;

  return `#include <iostream>\n#include <vector>\n#include <string>\n#include <unordered_map>\n#include <algorithm>\n#include <cctype>\n${userCode}\n\nint main() {\n${cppBody}\n  return 0;\n}\n`;
}

export function parseHarnessStdout(
  challengeId: string,
  stdout: string
): ParsedTestCaseResult[] {
  const labels = CHALLENGE_LABELS[challengeId] || [];
  const results: ParsedTestCaseResult[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith(RESULT_PREFIX)) continue;
    const parts = line.slice(RESULT_PREFIX.length).split('|');
    if (parts.length < 4) continue;
    const idx = Number(parts[0]);
    const status = parts[1];
    const expected = parts[2];
    const actual = parts.slice(3).join('|');
    if (!Number.isInteger(idx) || idx < 0 || idx >= labels.length) continue;
    results.push({
      inputLabel: labels[idx],
      expected,
      actual,
      passed: status === 'PASS',
    });
  }
  return results;
}
