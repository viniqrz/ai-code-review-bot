import { describe, it, expect } from 'vitest';
import { RulesEngine } from '../src/services/rules';
import type { RepoConfig, PRFile, CustomRule } from '../src/types';

describe('RulesEngine', () => {
  const createConfig = (rules: CustomRule[] = []): RepoConfig => ({
    enabled: true,
    autoApprove: false,
    languages: ['typescript'],
    blockOn: 'critical',
    rules,
    exclude: ['**/node_modules/**', '**/*.test.ts'],
    llm: {
      model: 'llama-3-8b',
      focus: ['security'],
    },
  });

  describe('applyRules', () => {
    it('should detect console.log statements', () => {
      const config = createConfig();
      const engine = new RulesEngine({
        ...config,
        rules: RulesEngine.getDefaultRules(),
      });

      const files: PRFile[] = [
        {
          filename: 'src/index.ts',
          status: 'modified',
          additions: 2,
          deletions: 0,
          patch: `@@ -1,5 +1,7 @@
 import { foo } from './foo';
 
+console.log('debug');
+
 export function main() {
   return foo();
 }`,
        },
      ];

      const issues = engine.applyRules(files);

      expect(issues.length).toBeGreaterThan(0);
      expect(issues.some((i) => i.message.includes('debug logging'))).toBe(true);
    });

    it('should detect hardcoded secrets', () => {
      const config = createConfig();
      const engine = new RulesEngine({
        ...config,
        rules: RulesEngine.getDefaultRules(),
      });

      const files: PRFile[] = [
        {
          filename: 'src/config.ts',
          status: 'added',
          additions: 3,
          deletions: 0,
          patch: `@@ -0,0 +1,3 @@
+const api_key = "sk-1234567890abcdef";
+const password = "mysecretpassword";
+export { api_key, password };`,
        },
      ];

      const issues = engine.applyRules(files);

      expect(issues.length).toBeGreaterThanOrEqual(2);
      expect(issues.some((i) => i.severity === 'critical')).toBe(true);
      expect(issues.some((i) => i.category === 'security')).toBe(true);
    });

    it('should apply custom rules', () => {
      const config = createConfig([
        {
          pattern: 'DEPRECATED',
          message: 'Usage of deprecated code',
          severity: 'warning',
          category: 'maintainability',
        },
      ]);
      const engine = new RulesEngine(config);

      const files: PRFile[] = [
        {
          filename: 'src/legacy.ts',
          status: 'modified',
          additions: 1,
          deletions: 0,
          patch: `@@ -5,6 +5,8 @@
 export function oldMethod() {
+  // DEPRECATED: use newMethod instead
+  return legacyCall();
 }`,
        },
      ];

      const issues = engine.applyRules(files);

      expect(issues.some((i) => i.message === 'Usage of deprecated code')).toBe(true);
    });

    it('should exclude files matching exclude patterns', () => {
      const config = createConfig();
      const engine = new RulesEngine({
        ...config,
        rules: RulesEngine.getDefaultRules(),
      });

      const files: PRFile[] = [
        {
          filename: 'src/index.test.ts',
          status: 'modified',
          additions: 1,
          deletions: 0,
          patch: `@@ -1,3 +1,4 @@
 import { test } from 'vitest';
+console.log('test debug');
 
 test('example', () => {});`,
        },
      ];

      const issues = engine.applyRules(files);

      expect(issues.length).toBe(0);
    });

    it('should skip files without patches', () => {
      const config = createConfig();
      const engine = new RulesEngine({
        ...config,
        rules: RulesEngine.getDefaultRules(),
      });

      const files: PRFile[] = [
        {
          filename: 'assets/image.png',
          status: 'added',
          additions: 0,
          deletions: 0,
          // No patch for binary files
        },
      ];

      const issues = engine.applyRules(files);

      expect(issues.length).toBe(0);
    });
  });

  describe('getDefaultRules', () => {
    it('should include security rules', () => {
      const rules = RulesEngine.getDefaultRules();

      expect(rules.some((r) => r.pattern.includes('password'))).toBe(true);
      expect(rules.some((r) => r.pattern.includes('api'))).toBe(true);
      expect(rules.some((r) => r.pattern.includes('secret'))).toBe(true);
    });

    it('should include best practices rules', () => {
      const rules = RulesEngine.getDefaultRules();

      expect(rules.some((r) => r.pattern.includes('console'))).toBe(true);
      expect(rules.some((r) => r.pattern.includes('debugger'))).toBe(true);
      expect(rules.some((r) => r.pattern.includes('TODO'))).toBe(true);
    });
  });
});
