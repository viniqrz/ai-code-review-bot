import type { Env, PRData, CodeIssue, ReviewResult, RepoConfig } from '../types';
import { GitHubService } from './github';
import { LLMService } from './llm';
import { RulesEngine, createRulesEngine } from './rules';
import { createDb, generateId, type Database } from '../db/client';
import { repositories, pullRequests, reviews, issues } from '../db/schema';
import { eq, and } from 'drizzle-orm';

export class ReviewService {
  private db: Database;
  private github: GitHubService;
  private llm: LLMService;

  constructor(
    private env: Env,
    installationId: number
  ) {
    this.db = createDb(env.DB);
    this.github = new GitHubService(env, installationId);
    this.llm = new LLMService(env);
  }

  /**
   * Perform a complete review of a pull request
   */
  async reviewPR(owner: string, repo: string, prNumber: number): Promise<ReviewResult> {
    // Fetch PR data
    const prData = await this.github.fetchPRData(owner, repo, prNumber);

    // Load repository configuration
    const config = await this.github.loadRepoConfig(owner, repo, prData.headSha);

    if (!config.enabled) {
      return {
        prId: `${owner}/${repo}#${prNumber}`,
        sha: prData.headSha,
        issues: [],
        summary: 'Code review is disabled for this repository.',
        healthScore: 100,
        reviewedAt: new Date(),
      };
    }

    // Create check run
    const checkRunId = await this.github.createCheckRun(
      owner,
      repo,
      prData.headSha,
      'Code Review Bot',
      'in_progress'
    );

    try {
      // Run analysis pipeline
      const allIssues = await this.runAnalysisPipeline(prData, config);

      // Deduplicate issues
      const deduplicatedIssues = this.deduplicateIssues(allIssues);

      // Calculate health score
      const healthScore = this.calculateHealthScore(deduplicatedIssues);

      // Generate summary
      const summary = this.generateSummary(deduplicatedIssues, healthScore, prData);

      // Post comments
      await this.postReviewComments(owner, repo, prNumber, prData.headSha, deduplicatedIssues);

      // Post summary
      await this.github.postSummaryComment(owner, repo, prNumber, summary);

      // Update check run
      const conclusion = this.getConclusion(deduplicatedIssues, config.blockOn);
      await this.github.updateCheckRun(owner, repo, checkRunId, 'completed', conclusion, {
        title: `Found ${deduplicatedIssues.length} issue(s)`,
        summary,
      });

      // Save to database
      const result = await this.saveReview(prData, deduplicatedIssues, healthScore, summary);

      return result;
    } catch (error) {
      // Update check run with error
      await this.github.updateCheckRun(owner, repo, checkRunId, 'completed', 'failure', {
        title: 'Review Failed',
        summary: `An error occurred during review: ${error instanceof Error ? error.message : 'Unknown error'}`,
      });
      throw error;
    }
  }

  /**
   * Run the full analysis pipeline
   */
  private async runAnalysisPipeline(
    prData: PRData,
    config: RepoConfig
  ): Promise<CodeIssue[]> {
    const allIssues: CodeIssue[] = [];

    // 1. Pattern-based rules
    const rulesEngine = createRulesEngine(config);
    const ruleIssues = rulesEngine.applyRules(prData.files);
    allIssues.push(...ruleIssues);

    // 2. LLM-based review
    const llmResult = await this.llm.reviewCode(
      prData.title,
      prData.body,
      prData.files,
      config.llm.focus
    );
    allIssues.push(...llmResult.issues);

    return allIssues;
  }

  /**
   * Deduplicate issues (same file, same line, similar message)
   */
  private deduplicateIssues(issues: CodeIssue[]): CodeIssue[] {
    const seen = new Map<string, CodeIssue>();

    for (const issue of issues) {
      const key = `${issue.filePath}:${issue.lineStart}:${issue.category}`;

      if (!seen.has(key)) {
        seen.set(key, issue);
      } else {
        // Keep the more severe issue
        const existing = seen.get(key)!;
        if (this.compareSeverity(issue.severity, existing.severity) > 0) {
          seen.set(key, issue);
        }
      }
    }

    return Array.from(seen.values());
  }

  /**
   * Compare severity levels (higher = more severe)
   */
  private compareSeverity(a: CodeIssue['severity'], b: CodeIssue['severity']): number {
    const order = { critical: 3, warning: 2, info: 1 };
    return order[a] - order[b];
  }

  /**
   * Calculate health score based on issues
   */
  private calculateHealthScore(issues: CodeIssue[]): number {
    let score = 100;

    for (const issue of issues) {
      switch (issue.severity) {
        case 'critical':
          score -= 15;
          break;
        case 'warning':
          score -= 5;
          break;
        case 'info':
          score -= 1;
          break;
      }
    }

    return Math.max(0, score);
  }

  /**
   * Generate summary comment
   */
  private generateSummary(
    issues: CodeIssue[],
    healthScore: number,
    prData: PRData
  ): string {
    const critical = issues.filter((i) => i.severity === 'critical').length;
    const warning = issues.filter((i) => i.severity === 'warning').length;
    const info = issues.filter((i) => i.severity === 'info').length;

    const emoji = healthScore >= 90 ? '✅' : healthScore >= 70 ? '⚠️' : '🚨';
    const status =
      healthScore >= 90
        ? 'Excellent'
        : healthScore >= 70
          ? 'Good'
          : healthScore >= 50
            ? 'Needs Improvement'
            : 'Needs Attention';

    let summary = `## ${emoji} Code Review Summary\n\n`;
    summary += `**Health Score**: ${healthScore}/100 (${status})\n\n`;

    if (issues.length === 0) {
      summary += '🎉 No issues found! Great job!\n';
    } else {
      summary += `### Issues Found\n\n`;
      summary += `| Severity | Count |\n`;
      summary += `|----------|-------|\n`;
      if (critical > 0) summary += `| 🔴 Critical | ${critical} |\n`;
      if (warning > 0) summary += `| 🟡 Warning | ${warning} |\n`;
      if (info > 0) summary += `| 🔵 Info | ${info} |\n`;
      summary += `\n`;

      // Group by file
      const byFile = new Map<string, CodeIssue[]>();
      for (const issue of issues) {
        const existing = byFile.get(issue.filePath) || [];
        existing.push(issue);
        byFile.set(issue.filePath, existing);
      }

      summary += `### Files Reviewed\n\n`;
      for (const [file, fileIssues] of byFile) {
        summary += `- \`${file}\`: ${fileIssues.length} issue(s)\n`;
      }
    }

    summary += `\n---\n*Reviewed by [Code Review Bot](https://github.com/apps/code-review-bot)*`;

    return summary;
  }

  /**
   * Post inline review comments
   */
  private async postReviewComments(
    owner: string,
    repo: string,
    prNumber: number,
    commitSha: string,
    issues: CodeIssue[]
  ): Promise<void> {
    for (const issue of issues) {
      const emoji =
        issue.severity === 'critical' ? '🔴' : issue.severity === 'warning' ? '🟡' : '🔵';

      let body = `${emoji} **${issue.severity.toUpperCase()}** (${issue.category})\n\n${issue.message}`;

      if (issue.suggestion) {
        body += `\n\n\`\`\`suggestion\n${issue.suggestion}\n\`\`\``;
      }

      try {
        await this.github.postReviewComment(
          owner,
          repo,
          prNumber,
          commitSha,
          body,
          issue.filePath,
          issue.lineStart
        );
      } catch (error) {
        console.error(`Failed to post comment on ${issue.filePath}:${issue.lineStart}:`, error);
      }
    }
  }

  /**
   * Determine check run conclusion
   */
  private getConclusion(
    issues: CodeIssue[],
    blockOn: 'critical' | 'warning' | 'info'
  ): 'success' | 'failure' | 'neutral' {
    const severityLevel = { info: 1, warning: 2, critical: 3 };
    const threshold = severityLevel[blockOn];

    const hasBlockingIssue = issues.some(
      (issue) => severityLevel[issue.severity] >= threshold
    );

    if (hasBlockingIssue) {
      return 'failure';
    }

    return issues.length > 0 ? 'neutral' : 'success';
  }

  /**
   * Save review to database
   */
  private async saveReview(
    prData: PRData,
    issueList: CodeIssue[],
    healthScore: number,
    summary: string
  ): Promise<ReviewResult> {
    const now = new Date();
    const repoFullName = `${prData.owner}/${prData.repo}`;

    // Ensure repository exists
    let [repoRecord] = await this.db
      .select()
      .from(repositories)
      .where(eq(repositories.fullName, repoFullName));

    if (!repoRecord) {
      const repoId = generateId();
      await this.db.insert(repositories).values({
        id: repoId,
        githubId: repoFullName,
        owner: prData.owner,
        name: prData.repo,
        fullName: repoFullName,
        installedAt: now,
        updatedAt: now,
      });
      [repoRecord] = await this.db
        .select()
        .from(repositories)
        .where(eq(repositories.id, repoId));
    }

    // Ensure PR exists
    let [prRecord] = await this.db
      .select()
      .from(pullRequests)
      .where(and(eq(pullRequests.repoId, repoRecord.id), eq(pullRequests.prNumber, prData.number)));

    if (!prRecord) {
      const prId = generateId();
      await this.db.insert(pullRequests).values({
        id: prId,
        repoId: repoRecord.id,
        prNumber: prData.number,
        headSha: prData.headSha,
        baseSha: prData.baseSha,
        title: prData.title,
        state: 'open',
        createdAt: now,
        updatedAt: now,
      });
      [prRecord] = await this.db
        .select()
        .from(pullRequests)
        .where(eq(pullRequests.id, prId));
    } else {
      // Update existing PR
      await this.db
        .update(pullRequests)
        .set({
          headSha: prData.headSha,
          title: prData.title,
          updatedAt: now,
        })
        .where(eq(pullRequests.id, prRecord.id));
    }

    // Create review record
    const reviewId = generateId();
    const critical = issueList.filter((i) => i.severity === 'critical').length;
    const warning = issueList.filter((i) => i.severity === 'warning').length;
    const info = issueList.filter((i) => i.severity === 'info').length;

    await this.db.insert(reviews).values({
      id: reviewId,
      prId: prRecord.id,
      sha: prData.headSha,
      totalIssues: issueList.length,
      criticalCount: critical,
      warningCount: warning,
      infoCount: info,
      healthScore,
      summary,
      completedAt: now,
    });

    // Create issue records
    for (const issue of issueList) {
      await this.db.insert(issues).values({
        id: generateId(),
        reviewId,
        filePath: issue.filePath,
        lineStart: issue.lineStart,
        lineEnd: issue.lineEnd,
        severity: issue.severity,
        category: issue.category,
        message: issue.message,
        suggestion: issue.suggestion,
        createdAt: now,
      });
    }

    return {
      prId: `${prData.owner}/${prData.repo}#${prData.number}`,
      sha: prData.headSha,
      issues: issueList,
      summary,
      healthScore,
      reviewedAt: now,
    };
  }
}

/**
 * Create review service instance
 */
export function createReviewService(env: Env, installationId: number): ReviewService {
  return new ReviewService(env, installationId);
}
