import type { Ai, D1Database } from '@cloudflare/workers-types';

/**
 * Cloudflare Worker environment bindings
 */
export interface Env {
  // D1 Database
  DB: D1Database;

  // Workers AI
  AI: Ai;

  // Secrets
  GITHUB_APP_ID: string;
  GITHUB_PRIVATE_KEY: string;
  GITHUB_WEBHOOK_SECRET: string;
  OPENAI_API_KEY?: string;

  // Variables
  ENVIRONMENT: string;
}

/**
 * Review severity levels
 */
export type Severity = 'critical' | 'warning' | 'info';

/**
 * Review categories
 */
export type Category =
  | 'security'
  | 'performance'
  | 'bug'
  | 'style'
  | 'maintainability'
  | 'best-practices'
  | 'custom';

/**
 * Individual code issue found during review
 */
export interface CodeIssue {
  filePath: string;
  lineStart: number;
  lineEnd?: number;
  severity: Severity;
  category: Category;
  message: string;
  suggestion?: string;
  codeSnippet?: string;
}

/**
 * Result from LLM code review
 */
export interface LLMReviewResult {
  issues: CodeIssue[];
  summary: string;
  healthScore: number; // 0-100
}

/**
 * Custom rule definition from .codereview.yml
 */
export interface CustomRule {
  pattern: string;
  message: string;
  severity: Severity;
  category?: Category;
}

/**
 * Repository configuration from .codereview.yml
 */
export interface RepoConfig {
  enabled: boolean;
  autoApprove: boolean;
  languages: string[];
  blockOn: Severity;
  rules: CustomRule[];
  exclude: string[];
  llm: {
    model: string;
    focus: string[];
  };
}

/**
 * Default repository configuration
 */
export const DEFAULT_CONFIG: RepoConfig = {
  enabled: true,
  autoApprove: false,
  languages: ['typescript', 'javascript', 'python'],
  blockOn: 'critical',
  rules: [],
  exclude: ['**/node_modules/**', '**/*.test.*', '**/dist/**'],
  llm: {
    model: 'llama-3-8b',
    focus: ['security', 'bugs', 'best-practices'],
  },
};

/**
 * Pull request file change
 */
export interface PRFile {
  filename: string;
  status: 'added' | 'modified' | 'removed' | 'renamed';
  additions: number;
  deletions: number;
  patch?: string;
  contents?: string;
}

/**
 * Pull request data
 */
export interface PRData {
  owner: string;
  repo: string;
  number: number;
  headSha: string;
  baseSha: string;
  title: string;
  body: string;
  files: PRFile[];
}

/**
 * Complete review result
 */
export interface ReviewResult {
  prId: string;
  sha: string;
  issues: CodeIssue[];
  summary: string;
  healthScore: number;
  reviewedAt: Date;
}

/**
 * GitHub webhook event types we handle
 */
export type WebhookEventType =
  | 'pull_request.opened'
  | 'pull_request.synchronize'
  | 'pull_request.reopened';

/**
 * GitHub PR webhook payload (simplified)
 */
export interface PRWebhookPayload {
  action: 'opened' | 'synchronize' | 'reopened' | 'closed';
  number: number;
  pull_request: {
    id: number;
    number: number;
    title: string;
    body: string | null;
    head: {
      sha: string;
      ref: string;
    };
    base: {
      sha: string;
      ref: string;
    };
  };
  repository: {
    id: number;
    name: string;
    full_name: string;
    owner: {
      login: string;
    };
  };
  installation?: {
    id: number;
  };
}
