import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { relations } from 'drizzle-orm';

/**
 * Repositories table - tracks installed GitHub repositories
 */
export const repositories = sqliteTable('repositories', {
  id: text('id').primaryKey(), // UUID
  githubId: text('github_id').notNull().unique(),
  owner: text('owner').notNull(),
  name: text('name').notNull(),
  fullName: text('full_name').notNull(),
  config: text('config', { mode: 'json' }).$type<Record<string, unknown>>(),
  installationId: text('installation_id'),
  installedAt: integer('installed_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

/**
 * Pull requests table - tracks PRs that have been reviewed
 */
export const pullRequests = sqliteTable('pull_requests', {
  id: text('id').primaryKey(), // UUID
  repoId: text('repo_id')
    .notNull()
    .references(() => repositories.id),
  prNumber: integer('pr_number').notNull(),
  headSha: text('head_sha').notNull(),
  baseSha: text('base_sha').notNull(),
  title: text('title').notNull(),
  state: text('state').notNull().$type<'open' | 'closed' | 'merged'>(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

/**
 * Reviews table - tracks each review session
 */
export const reviews = sqliteTable('reviews', {
  id: text('id').primaryKey(), // UUID
  prId: text('pr_id')
    .notNull()
    .references(() => pullRequests.id),
  sha: text('sha').notNull(),
  totalIssues: integer('total_issues').notNull().default(0),
  criticalCount: integer('critical_count').notNull().default(0),
  warningCount: integer('warning_count').notNull().default(0),
  infoCount: integer('info_count').notNull().default(0),
  healthScore: real('health_score').notNull().default(100),
  summary: text('summary'),
  completedAt: integer('completed_at', { mode: 'timestamp' }).notNull(),
});

/**
 * Issues table - individual findings from reviews
 */
export const issues = sqliteTable('issues', {
  id: text('id').primaryKey(), // UUID
  reviewId: text('review_id')
    .notNull()
    .references(() => reviews.id),
  filePath: text('file_path').notNull(),
  lineStart: integer('line_start').notNull(),
  lineEnd: integer('line_end'),
  severity: text('severity').notNull().$type<'critical' | 'warning' | 'info'>(),
  category: text('category').notNull(),
  message: text('message').notNull(),
  suggestion: text('suggestion'),
  commentId: text('comment_id'), // GitHub comment ID
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

/**
 * Feedback table - tracks user reactions to issues
 */
export const feedback = sqliteTable('feedback', {
  id: text('id').primaryKey(), // UUID
  issueId: text('issue_id')
    .notNull()
    .references(() => issues.id),
  action: text('action').notNull().$type<'accepted' | 'rejected' | 'resolved'>(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// Relations
export const repositoriesRelations = relations(repositories, ({ many }) => ({
  pullRequests: many(pullRequests),
}));

export const pullRequestsRelations = relations(pullRequests, ({ one, many }) => ({
  repository: one(repositories, {
    fields: [pullRequests.repoId],
    references: [repositories.id],
  }),
  reviews: many(reviews),
}));

export const reviewsRelations = relations(reviews, ({ one, many }) => ({
  pullRequest: one(pullRequests, {
    fields: [reviews.prId],
    references: [pullRequests.id],
  }),
  issues: many(issues),
}));

export const issuesRelations = relations(issues, ({ one, many }) => ({
  review: one(reviews, {
    fields: [issues.reviewId],
    references: [reviews.id],
  }),
  feedback: many(feedback),
}));

export const feedbackRelations = relations(feedback, ({ one }) => ({
  issue: one(issues, {
    fields: [feedback.issueId],
    references: [issues.id],
  }),
}));

// Type exports for use in application
export type Repository = typeof repositories.$inferSelect;
export type NewRepository = typeof repositories.$inferInsert;
export type PullRequest = typeof pullRequests.$inferSelect;
export type NewPullRequest = typeof pullRequests.$inferInsert;
export type Review = typeof reviews.$inferSelect;
export type NewReview = typeof reviews.$inferInsert;
export type Issue = typeof issues.$inferSelect;
export type NewIssue = typeof issues.$inferInsert;
export type Feedback = typeof feedback.$inferSelect;
export type NewFeedback = typeof feedback.$inferInsert;
