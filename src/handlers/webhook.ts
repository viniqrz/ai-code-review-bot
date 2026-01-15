import type { Context } from 'hono';
import { Webhooks } from '@octokit/webhooks';
import type { Env, PRWebhookPayload } from '../types';
import { createReviewService } from '../services/review';

/**
 * Handle GitHub webhook events
 */
export async function handleWebhook(c: Context<{ Bindings: Env }>) {
  const env = c.env;

  // Get webhook signature and payload
  const signature = c.req.header('x-hub-signature-256');
  const event = c.req.header('x-github-event');
  const deliveryId = c.req.header('x-github-delivery');

  if (!signature || !event) {
    return c.json({ error: 'Missing required headers' }, 400);
  }

  // Get raw body for signature verification
  const rawBody = await c.req.text();

  // Verify webhook signature
  const webhooks = new Webhooks({
    secret: env.GITHUB_WEBHOOK_SECRET,
  });

  const isValid = await webhooks.verify(rawBody, signature);
  if (!isValid) {
    return c.json({ error: 'Invalid signature' }, 401);
  }

  // Parse payload
  const payload = JSON.parse(rawBody) as PRWebhookPayload;

  // Only handle PR events
  if (event !== 'pull_request') {
    return c.json({ message: 'Event ignored', event }, 200);
  }

  // Only handle specific actions
  const validActions = ['opened', 'synchronize', 'reopened'];
  if (!validActions.includes(payload.action)) {
    return c.json({ message: 'Action ignored', action: payload.action }, 200);
  }

  // Get installation ID
  const installationId = payload.installation?.id;
  if (!installationId) {
    return c.json({ error: 'Missing installation ID' }, 400);
  }

  // Log the event
  console.log(`Processing PR #${payload.number} (${payload.action}) for ${payload.repository.full_name}`);

  // Queue the review (in Workers, we process synchronously but respond quickly)
  c.executionCtx.waitUntil(
    processReview(env, installationId, payload).catch((error) => {
      console.error('Review processing error:', error);
    })
  );

  return c.json({
    message: 'Review queued',
    pr: payload.number,
    repo: payload.repository.full_name,
    deliveryId,
  }, 202);
}

/**
 * Process the review asynchronously
 */
async function processReview(
  env: Env,
  installationId: number,
  payload: PRWebhookPayload
): Promise<void> {
  const reviewService = createReviewService(env, installationId);

  const owner = payload.repository.owner.login;
  const repo = payload.repository.name;
  const prNumber = payload.number;

  try {
    const result = await reviewService.reviewPR(owner, repo, prNumber);
    console.log(`Review completed for ${owner}/${repo}#${prNumber}:`, {
      issues: result.issues.length,
      healthScore: result.healthScore,
    });
  } catch (error) {
    console.error(`Review failed for ${owner}/${repo}#${prNumber}:`, error);
    throw error;
  }
}
