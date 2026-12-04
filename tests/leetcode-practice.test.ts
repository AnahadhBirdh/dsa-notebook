// LeetCode format in Practice and Explain my code (docs/STL_V4.md "LeetCode format"): an answer
// written as `class Solution { public: … };` with vectors is judged like any other answer (the
// method is found by its name, the inputs go to its parameters in order), and Explain my code
// explains the method.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { judge } from '../src/lib/practice/judge';
import { parseForExplain } from '../src/lib/explain/explain';
import type { CodeSpec } from '../src/types/practice';

const bank = JSON.parse(readFileSync(join(process.cwd(), 'src', 'practice', 'class-06.json'), 'utf8')) as { questions: { id: string; code?: CodeSpec }[] };
const spec = bank.questions.find((q) => q.id === 'c06-q6')?.code as CodeSpec;

describe('LeetCode-style answers', () => {
  it('Practice: sumArray as a method of class Solution with vector<int>& is accepted', { timeout: 120_000 }, () => {
    const answer = 'class Solution {\npublic:\n    long long sumArray(vector<int>& nums, int n) {\n        long long s = 0;\n        for (int x : nums) {\n            s += x;\n        }\n        return s;\n    }\n};';
    const j = judge(answer, spec);
    expect(j.verdict.kind, JSON.stringify(j.verdict)).toBe('accepted');
  });
  it('Practice: a wrong LeetCode-style answer is still caught', { timeout: 120_000 }, () => {
    const answer = 'class Solution {\npublic:\n    long long sumArray(vector<int>& nums, int n) {\n        long long s = 0;\n        for (int i = 1; i < nums.size(); i++) {\n            s += nums[i];\n        }\n        return s;\n    }\n};';
    expect(judge(answer, spec).verdict.kind).toBe('wrong');
  });
  it('Explain my code finds the method by its own name', () => {
    const p = parseForExplain('class Solution {\npublic:\n    int maxSubArray(vector<int>& nums) {\n        int best = nums[0], cur = 0;\n        for (int x : nums) {\n            cur = max(cur + x, x);\n            best = max(best, cur);\n        }\n        return best;\n    }\n};', 'maxSubArray');
    expect(p.kind === 'ok' ? p.entry : null).toBe('Solution::maxSubArray');
  });
});
