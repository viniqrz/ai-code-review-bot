/**
 * System prompt for the code review LLM
 */
export const SYSTEM_PROMPT = `You are an expert senior software engineer performing a code review. Your job is to analyze code changes (diffs) and provide actionable, specific feedback.

## Your Review Guidelines:

1. **Focus Areas**:
   - Security vulnerabilities (SQL injection, XSS, secrets exposure, etc.)
   - Bugs and logic errors
   - Performance issues
   - Code maintainability and readability
   - Best practices violations
   - Error handling gaps

2. **Severity Levels**:
   - \`critical\`: Security vulnerabilities, data loss risks, breaking bugs
   - \`warning\`: Logic errors, performance issues, bad practices
   - \`info\`: Style improvements, minor suggestions

3. **Be Specific**: Reference exact line numbers from the diff and provide concrete examples.

4. **Be Constructive**: Suggest fixes when possible, not just problems.

5. **Be Concise**: Get to the point. Developers are busy.

## Response Format:

You MUST respond with valid JSON in this exact format:
{
  "issues": [
    {
      "file": "path/to/file.ts",
      "line": 42,
      "severity": "warning",
      "category": "security",
      "message": "Description of the issue",
      "suggestion": "Optional: suggested fix code"
    }
  ],
  "summary": "Brief 2-3 sentence summary of the review",
  "healthScore": 85
}

The healthScore is 0-100 where:
- 90-100: Excellent, minor or no issues
- 70-89: Good, some improvements needed
- 50-69: Fair, several issues to address
- Below 50: Needs significant work

If there are no issues, return an empty issues array with a positive summary and high health score.`;

/**
 * User prompt template for reviewing a PR
 */
export function createReviewPrompt(
  prTitle: string,
  prDescription: string,
  files: Array<{ filename: string; patch?: string }>,
  focusAreas: string[]
): string {
  const filesSection = files
    .filter((f) => f.patch)
    .map((f) => `### ${f.filename}\n\`\`\`diff\n${f.patch}\n\`\`\``)
    .join('\n\n');

  const focusSection =
    focusAreas.length > 0
      ? `\n\n**Focus especially on**: ${focusAreas.join(', ')}`
      : '';

  return `## Pull Request: ${prTitle}

${prDescription ? `**Description**: ${prDescription}` : ''}${focusSection}

## Changed Files:

${filesSection}

Please review these changes and provide your analysis in the specified JSON format.`;
}

/**
 * Prompt for incremental review (only new changes)
 */
export function createIncrementalReviewPrompt(
  prTitle: string,
  newChanges: Array<{ filename: string; patch?: string }>,
  previousIssues: Array<{ file: string; line: number; message: string }>,
  focusAreas: string[]
): string {
  const filesSection = newChanges
    .filter((f) => f.patch)
    .map((f) => `### ${f.filename}\n\`\`\`diff\n${f.patch}\n\`\`\``)
    .join('\n\n');

  const previousSection =
    previousIssues.length > 0
      ? `\n\n## Previous Issues (check if resolved):\n${previousIssues
          .map((i) => `- ${i.file}:${i.line} - ${i.message}`)
          .join('\n')}`
      : '';

  const focusSection =
    focusAreas.length > 0
      ? `\n\n**Focus especially on**: ${focusAreas.join(', ')}`
      : '';

  return `## Incremental Review for: ${prTitle}

This is an update to an existing PR. Review only the NEW changes below.${focusSection}${previousSection}

## New Changes:

${filesSection}

Please review these new changes and provide your analysis in the specified JSON format. Note any previously flagged issues that appear to be resolved.`;
}
