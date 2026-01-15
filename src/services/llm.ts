import type { Env, LLMReviewResult, CodeIssue, Category, Severity } from '../types';
import { SYSTEM_PROMPT, createReviewPrompt } from '../prompts/review';

interface LLMResponse {
  issues: Array<{
    file: string;
    line: number;
    severity: string;
    category: string;
    message: string;
    suggestion?: string;
  }>;
  summary: string;
  healthScore: number;
}

export class LLMService {
  constructor(private env: Env) {}

  /**
   * Review code changes using Workers AI (Llama 3)
   */
  async reviewCode(
    prTitle: string,
    prDescription: string,
    files: Array<{ filename: string; patch?: string }>,
    focusAreas: string[] = []
  ): Promise<LLMReviewResult> {
    const userPrompt = createReviewPrompt(prTitle, prDescription, files, focusAreas);

    try {
      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 2048,
        temperature: 0.3, // Lower temperature for more consistent output
      });

      return this.parseResponse(response);
    } catch (error) {
      console.error('LLM review error:', error);
      return {
        issues: [],
        summary: 'Unable to complete AI review due to an error.',
        healthScore: 0,
      };
    }
  }

  /**
   * Parse LLM response into structured format
   */
  private parseResponse(response: unknown): LLMReviewResult {
    try {
      // Handle different response formats from Workers AI
      let text = '';
      if (typeof response === 'string') {
        text = response;
      } else if (response && typeof response === 'object' && 'response' in response) {
        text = (response as { response: string }).response;
      } else {
        throw new Error('Unexpected response format');
      }

      // Extract JSON from response (may be wrapped in markdown code blocks)
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed: LLMResponse = JSON.parse(jsonMatch[0]);

      // Validate and transform issues
      const issues: CodeIssue[] = (parsed.issues || []).map((issue) => ({
        filePath: issue.file,
        lineStart: issue.line,
        severity: this.validateSeverity(issue.severity),
        category: this.validateCategory(issue.category),
        message: issue.message,
        suggestion: issue.suggestion,
      }));

      return {
        issues,
        summary: parsed.summary || 'Review completed.',
        healthScore: Math.min(100, Math.max(0, parsed.healthScore || 50)),
      };
    } catch (error) {
      console.error('Failed to parse LLM response:', error);
      return {
        issues: [],
        summary: 'Unable to parse AI review response.',
        healthScore: 50,
      };
    }
  }

  /**
   * Validate severity level
   */
  private validateSeverity(severity: string): Severity {
    const valid: Severity[] = ['critical', 'warning', 'info'];
    const normalized = severity.toLowerCase() as Severity;
    return valid.includes(normalized) ? normalized : 'info';
  }

  /**
   * Validate category
   */
  private validateCategory(category: string): Category {
    const valid: Category[] = [
      'security',
      'performance',
      'bug',
      'style',
      'maintainability',
      'best-practices',
      'custom',
    ];
    const normalized = category.toLowerCase().replace(/\s+/g, '-') as Category;
    return valid.includes(normalized) ? normalized : 'best-practices';
  }
}

/**
 * Create LLM service instance
 */
export function createLLMService(env: Env): LLMService {
  return new LLMService(env);
}
