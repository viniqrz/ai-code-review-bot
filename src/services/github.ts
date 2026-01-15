import { Octokit } from '@octokit/rest';
import { createAppAuth } from '@octokit/auth-app';
import type { Env, PRData, PRFile, RepoConfig, DEFAULT_CONFIG } from '../types';
import * as yaml from 'yaml';

export class GitHubService {
  private octokit: Octokit;
  private installationId: number;

  constructor(
    private env: Env,
    installationId: number
  ) {
    this.installationId = installationId;
    this.octokit = new Octokit({
      authStrategy: createAppAuth,
      auth: {
        appId: env.GITHUB_APP_ID,
        privateKey: env.GITHUB_PRIVATE_KEY,
        installationId,
      },
    });
  }

  /**
   * Fetch pull request data including diff and files
   */
  async fetchPRData(owner: string, repo: string, prNumber: number): Promise<PRData> {
    // Get PR details
    const { data: pr } = await this.octokit.pulls.get({
      owner,
      repo,
      pull_number: prNumber,
    });

    // Get list of changed files
    const { data: files } = await this.octokit.pulls.listFiles({
      owner,
      repo,
      pull_number: prNumber,
      per_page: 100,
    });

    const prFiles: PRFile[] = files.map((file) => ({
      filename: file.filename,
      status: file.status as PRFile['status'],
      additions: file.additions,
      deletions: file.deletions,
      patch: file.patch,
    }));

    return {
      owner,
      repo,
      number: prNumber,
      headSha: pr.head.sha,
      baseSha: pr.base.sha,
      title: pr.title,
      body: pr.body || '',
      files: prFiles,
    };
  }

  /**
   * Fetch file contents at a specific ref
   */
  async fetchFileContents(
    owner: string,
    repo: string,
    path: string,
    ref: string
  ): Promise<string | null> {
    try {
      const { data } = await this.octokit.repos.getContent({
        owner,
        repo,
        path,
        ref,
      });

      if ('content' in data && data.type === 'file') {
        return Buffer.from(data.content, 'base64').toString('utf-8');
      }
      return null;
    } catch (error) {
      // File doesn't exist at this ref
      return null;
    }
  }

  /**
   * Load repository configuration from .codereview.yml
   */
  async loadRepoConfig(owner: string, repo: string, ref: string): Promise<RepoConfig> {
    const content = await this.fetchFileContents(owner, repo, '.codereview.yml', ref);

    if (!content) {
      // Return default config if no config file exists
      const { DEFAULT_CONFIG } = await import('../types');
      return DEFAULT_CONFIG;
    }

    try {
      const parsed = yaml.parse(content);
      const { DEFAULT_CONFIG } = await import('../types');
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        llm: {
          ...DEFAULT_CONFIG.llm,
          ...parsed.llm,
        },
      };
    } catch {
      const { DEFAULT_CONFIG } = await import('../types');
      return DEFAULT_CONFIG;
    }
  }

  /**
   * Post a review comment on a PR
   */
  async postReviewComment(
    owner: string,
    repo: string,
    prNumber: number,
    commitSha: string,
    body: string,
    path: string,
    line: number,
    side: 'LEFT' | 'RIGHT' = 'RIGHT'
  ): Promise<number> {
    const { data } = await this.octokit.pulls.createReviewComment({
      owner,
      repo,
      pull_number: prNumber,
      commit_id: commitSha,
      body,
      path,
      line,
      side,
    });
    return data.id;
  }

  /**
   * Post a suggestion comment (GitHub suggestion format)
   */
  async postSuggestion(
    owner: string,
    repo: string,
    prNumber: number,
    commitSha: string,
    path: string,
    line: number,
    suggestion: string,
    message: string
  ): Promise<number> {
    const body = `${message}\n\n\`\`\`suggestion\n${suggestion}\n\`\`\``;
    return this.postReviewComment(owner, repo, prNumber, commitSha, body, path, line);
  }

  /**
   * Post a summary comment on the PR
   */
  async postSummaryComment(
    owner: string,
    repo: string,
    prNumber: number,
    summary: string
  ): Promise<number> {
    const { data } = await this.octokit.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body: summary,
    });
    return data.id;
  }

  /**
   * Create a check run for the review
   */
  async createCheckRun(
    owner: string,
    repo: string,
    headSha: string,
    name: string,
    status: 'queued' | 'in_progress' | 'completed',
    conclusion?: 'success' | 'failure' | 'neutral' | 'action_required',
    output?: { title: string; summary: string; text?: string }
  ): Promise<number> {
    const { data } = await this.octokit.checks.create({
      owner,
      repo,
      name,
      head_sha: headSha,
      status,
      conclusion,
      output,
    });
    return data.id;
  }

  /**
   * Update an existing check run
   */
  async updateCheckRun(
    owner: string,
    repo: string,
    checkRunId: number,
    status: 'queued' | 'in_progress' | 'completed',
    conclusion?: 'success' | 'failure' | 'neutral' | 'action_required',
    output?: { title: string; summary: string; text?: string }
  ): Promise<void> {
    await this.octokit.checks.update({
      owner,
      repo,
      check_run_id: checkRunId,
      status,
      conclusion,
      output,
    });
  }
}

/**
 * Create a GitHub service instance
 */
export function createGitHubService(env: Env, installationId: number): GitHubService {
  return new GitHubService(env, installationId);
}
