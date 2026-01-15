import type { CustomRule, CodeIssue, RepoConfig, PRFile } from '../types';
import { minimatch } from 'minimatch';

export class RulesEngine {
  constructor(private config: RepoConfig) {}

  /**
   * Apply custom rules to files
   */
  applyRules(files: PRFile[]): CodeIssue[] {
    const issues: CodeIssue[] = [];

    for (const file of files) {
      // Skip excluded files
      if (this.isExcluded(file.filename)) {
        continue;
      }

      // Skip files without patches (e.g., binary files)
      if (!file.patch) {
        continue;
      }

      // Apply each rule to the file
      for (const rule of this.config.rules) {
        const ruleIssues = this.applyRule(rule, file);
        issues.push(...ruleIssues);
      }
    }

    return issues;
  }

  /**
   * Check if a file should be excluded
   */
  private isExcluded(filename: string): boolean {
    return this.config.exclude.some((pattern) => minimatch(filename, pattern));
  }

  /**
   * Apply a single rule to a file
   */
  private applyRule(rule: CustomRule, file: PRFile): CodeIssue[] {
    const issues: CodeIssue[] = [];
    const lines = file.patch!.split('\n');
    let currentLine = 0;

    // Parse diff to find line numbers in the new file
    for (const line of lines) {
      // Parse hunk header to get line numbers
      const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (hunkMatch) {
        currentLine = parseInt(hunkMatch[1], 10) - 1;
        continue;
      }

      // Track line numbers (only for additions and context)
      if (line.startsWith('+') && !line.startsWith('+++')) {
        currentLine++;

        // Check if line matches the pattern
        const regex = new RegExp(rule.pattern, 'gi');
        if (regex.test(line.substring(1))) {
          issues.push({
            filePath: file.filename,
            lineStart: currentLine,
            severity: rule.severity,
            category: rule.category || 'custom',
            message: rule.message,
          });
        }
      } else if (!line.startsWith('-')) {
        currentLine++;
      }
    }

    return issues;
  }

  /**
   * Get default pattern rules for common issues
   */
  static getDefaultRules(): CustomRule[] {
    return [
      {
        pattern: 'console\\.log',
        message: 'Remove debug logging before merge',
        severity: 'warning',
        category: 'best-practices',
      },
      {
        pattern: 'debugger',
        message: 'Remove debugger statement',
        severity: 'warning',
        category: 'best-practices',
      },
      {
        pattern: 'TODO|FIXME|HACK|XXX',
        message: 'Unresolved TODO/FIXME found',
        severity: 'info',
        category: 'maintainability',
      },
      {
        pattern: 'password\\s*=\\s*["\'][^"\']+["\']',
        message: 'Potential hardcoded password detected',
        severity: 'critical',
        category: 'security',
      },
      {
        pattern: 'api[_-]?key\\s*=\\s*["\'][^"\']+["\']',
        message: 'Potential hardcoded API key detected',
        severity: 'critical',
        category: 'security',
      },
      {
        pattern: 'secret\\s*=\\s*["\'][^"\']+["\']',
        message: 'Potential hardcoded secret detected',
        severity: 'critical',
        category: 'security',
      },
    ];
  }
}

/**
 * Create rules engine instance
 */
export function createRulesEngine(config: RepoConfig): RulesEngine {
  // Merge default rules with custom rules
  const mergedConfig: RepoConfig = {
    ...config,
    rules: [...RulesEngine.getDefaultRules(), ...config.rules],
  };
  return new RulesEngine(mergedConfig);
}
