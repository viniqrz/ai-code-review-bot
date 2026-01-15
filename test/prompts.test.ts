import { describe, it, expect } from 'vitest';
import {
  SYSTEM_PROMPT,
  createReviewPrompt,
  createIncrementalReviewPrompt,
} from '../src/prompts/review';

describe('Review Prompts', () => {
  describe('SYSTEM_PROMPT', () => {
    it('should include review guidelines', () => {
      expect(SYSTEM_PROMPT).toContain('security');
      expect(SYSTEM_PROMPT).toContain('performance');
      expect(SYSTEM_PROMPT).toContain('critical');
      expect(SYSTEM_PROMPT).toContain('warning');
      expect(SYSTEM_PROMPT).toContain('info');
    });

    it('should specify JSON response format', () => {
      expect(SYSTEM_PROMPT).toContain('JSON');
      expect(SYSTEM_PROMPT).toContain('issues');
      expect(SYSTEM_PROMPT).toContain('summary');
      expect(SYSTEM_PROMPT).toContain('healthScore');
    });
  });

  describe('createReviewPrompt', () => {
    it('should include PR title', () => {
      const prompt = createReviewPrompt('Fix login bug', '', [], []);
      expect(prompt).toContain('Fix login bug');
    });

    it('should include PR description', () => {
      const prompt = createReviewPrompt('Title', 'This fixes the issue', [], []);
      expect(prompt).toContain('This fixes the issue');
    });

    it('should include file diffs', () => {
      const files = [
        {
          filename: 'src/auth.ts',
          patch: '@@ -1,3 +1,4 @@\n+const x = 1;',
        },
      ];
      const prompt = createReviewPrompt('Title', '', files, []);

      expect(prompt).toContain('src/auth.ts');
      expect(prompt).toContain('const x = 1');
    });

    it('should include focus areas', () => {
      const prompt = createReviewPrompt('Title', '', [], ['security', 'performance']);
      expect(prompt).toContain('security');
      expect(prompt).toContain('performance');
    });
  });

  describe('createIncrementalReviewPrompt', () => {
    it('should indicate incremental review', () => {
      const prompt = createIncrementalReviewPrompt('Title', [], [], []);
      expect(prompt).toContain('Incremental Review');
    });

    it('should include previous issues', () => {
      const previousIssues = [
        { file: 'src/auth.ts', line: 42, message: 'SQL injection risk' },
      ];
      const prompt = createIncrementalReviewPrompt('Title', [], previousIssues, []);

      expect(prompt).toContain('Previous Issues');
      expect(prompt).toContain('SQL injection risk');
      expect(prompt).toContain('src/auth.ts:42');
    });
  });
});
