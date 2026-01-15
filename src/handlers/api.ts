import type { Context } from 'hono';
import type { Env } from '../types';
import { createDb } from '../db/client';
import { repositories, pullRequests, reviews, issues } from '../db/schema';
import { eq, desc } from 'drizzle-orm';

/**
 * List all installed repositories
 */
export async function listRepositories(c: Context<{ Bindings: Env }>) {
  const db = createDb(c.env.DB);

  const repos = await db
    .select()
    .from(repositories)
    .orderBy(desc(repositories.installedAt));

  return c.json({
    repositories: repos.map((repo) => ({
      id: repo.id,
      owner: repo.owner,
      name: repo.name,
      fullName: repo.fullName,
      installedAt: repo.installedAt,
    })),
  });
}

/**
 * Get review history for a repository
 */
export async function getReviewHistory(c: Context<{ Bindings: Env }>) {
  const repoId = c.req.param('id');
  const db = createDb(c.env.DB);

  // Get repository
  const [repo] = await db
    .select()
    .from(repositories)
    .where(eq(repositories.id, repoId));

  if (!repo) {
    return c.json({ error: 'Repository not found' }, 404);
  }

  // Get PRs with their latest review
  const prs = await db
    .select()
    .from(pullRequests)
    .where(eq(pullRequests.repoId, repoId))
    .orderBy(desc(pullRequests.updatedAt));

  const reviewsData = await Promise.all(
    prs.map(async (pr) => {
      const [latestReview] = await db
        .select()
        .from(reviews)
        .where(eq(reviews.prId, pr.id))
        .orderBy(desc(reviews.completedAt))
        .limit(1);

      return {
        prNumber: pr.prNumber,
        title: pr.title,
        state: pr.state,
        headSha: pr.headSha,
        latestReview: latestReview
          ? {
              id: latestReview.id,
              totalIssues: latestReview.totalIssues,
              healthScore: latestReview.healthScore,
              completedAt: latestReview.completedAt,
            }
          : null,
      };
    })
  );

  return c.json({
    repository: {
      id: repo.id,
      owner: repo.owner,
      name: repo.name,
    },
    reviews: reviewsData,
  });
}

/**
 * Get detailed review results
 */
export async function getReviewDetails(c: Context<{ Bindings: Env }>) {
  const reviewId = c.req.param('id');
  const db = createDb(c.env.DB);

  // Get review
  const [review] = await db
    .select()
    .from(reviews)
    .where(eq(reviews.id, reviewId));

  if (!review) {
    return c.json({ error: 'Review not found' }, 404);
  }

  // Get issues
  const issueList = await db
    .select()
    .from(issues)
    .where(eq(issues.reviewId, reviewId))
    .orderBy(issues.severity, issues.filePath, issues.lineStart);

  // Get PR info
  const [pr] = await db
    .select()
    .from(pullRequests)
    .where(eq(pullRequests.id, review.prId));

  // Get repo info
  const [repo] = pr
    ? await db.select().from(repositories).where(eq(repositories.id, pr.repoId))
    : [null];

  return c.json({
    review: {
      id: review.id,
      sha: review.sha,
      totalIssues: review.totalIssues,
      criticalCount: review.criticalCount,
      warningCount: review.warningCount,
      infoCount: review.infoCount,
      healthScore: review.healthScore,
      summary: review.summary,
      completedAt: review.completedAt,
    },
    pullRequest: pr
      ? {
          number: pr.prNumber,
          title: pr.title,
          state: pr.state,
        }
      : null,
    repository: repo
      ? {
          owner: repo.owner,
          name: repo.name,
        }
      : null,
    issues: issueList.map((issue) => ({
      id: issue.id,
      filePath: issue.filePath,
      lineStart: issue.lineStart,
      lineEnd: issue.lineEnd,
      severity: issue.severity,
      category: issue.category,
      message: issue.message,
      suggestion: issue.suggestion,
    })),
  });
}

/**
 * Update repository configuration
 */
export async function updateRepoConfig(c: Context<{ Bindings: Env }>) {
  const repoId = c.req.param('id');
  const db = createDb(c.env.DB);

  // Get repository
  const [repo] = await db
    .select()
    .from(repositories)
    .where(eq(repositories.id, repoId));

  if (!repo) {
    return c.json({ error: 'Repository not found' }, 404);
  }

  const config = await c.req.json();

  // Update config
  await db
    .update(repositories)
    .set({
      config,
      updatedAt: new Date(),
    })
    .where(eq(repositories.id, repoId));

  return c.json({
    message: 'Configuration updated',
    repoId,
  });
}

/**
 * Health check endpoint
 */
export async function healthCheck(c: Context<{ Bindings: Env }>) {
  return c.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
}
