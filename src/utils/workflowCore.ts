import type { ActionPlanStep, ModelConfig, RiskLevel } from '../types';

/**
 * Shared deterministic workflow engine, integrity hashing, and telemetry math.
 * Used identically by Express API handlers and the browser store.
 */

export function estimateTokens(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return Math.max(1, Math.ceil(clean.length / 3.8));
}

export function computeModelCostUsd(
  promptTokens: number,
  completionTokens: number,
  model?: Pick<ModelConfig, 'costPer1kInput' | 'costPer1kOutput'>
): number {
  if (!model) return 0;
  const inputCost = (Math.max(0, promptTokens) / 1000) * Math.max(0, model.costPer1kInput);
  const outputCost = (Math.max(0, completionTokens) / 1000) * Math.max(0, model.costPer1kOutput);
  return Number((inputCost + outputCost).toFixed(6));
}

export function fnv1aDigest(input: string): string {
  let hashLo = 0x811c9dc5;
  let hashHi = 0xcbf29ce4;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    hashLo ^= code;
    hashLo = Math.imul(hashLo, 0x01000193);
    hashHi ^= code >>> 4;
    hashHi = Math.imul(hashHi, 0x01000193);
  }
  const hex = `${(hashHi >>> 0).toString(16).padStart(8, '0')}${(hashLo >>> 0).toString(16).padStart(8, '0')}`;
  return `${hex.slice(0, 12)}...`;
}

export async function sha256Digest(input: string): Promise<string> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return fnv1aDigest(input);
    const bytes = new TextEncoder().encode(input);
    const digest = await subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 16)}...`;
  } catch {
    return fnv1aDigest(input);
  }
}

export function extractJsonPayload(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    const parsed: unknown = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const sliced: unknown = JSON.parse(cleaned.slice(start, end + 1));
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function buildWorkflowPlan(prompt: string): ActionPlanStep[] {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();
  const steps: ActionPlanStep[] = [];

  if (/invoice|pdf|download|file|doc|repo|code/.test(lower)) {
    steps.push({
      stepNumber: 1,
      title: 'Inspect allowlisted local workspace files & context',
      toolId: 'tool-fs-search',
      toolName: 'filesystem.find_files',
      connectionProvider: 'Local Filesystem',
      arguments: { directory: '~/Downloads', query: clean.slice(0, 60) },
      riskLevel: 'safe',
      status: 'pending',
      requiresApproval: false,
    });
  } else {
    steps.push({
      stepNumber: 1,
      title: 'Gather context & verify docs via read-only lookup',
      toolId: 'tool-brave-search',
      toolName: 'brave_search.query',
      connectionProvider: 'Brave Search MCP',
      arguments: { query: clean.slice(0, 80), mode: 'read_only' },
      riskLevel: 'safe',
      status: 'pending',
      requiresApproval: false,
    });
  }

  const isRepoFlow = /github|pr|commit|release/.test(lower);
  steps.push({
    stepNumber: 2,
    title: isRepoFlow
      ? 'Analyze repository changes & summarize pull requests'
      : 'Extract structured fields & validate schema',
    toolId: 'tool-analyzer',
    toolName: isRepoFlow ? 'github.list_pull_requests' : 'omniflow.parse_payload',
    connectionProvider: isRepoFlow ? 'GitHub MCP' : 'OmniFlow Engine',
    arguments: { strictSchema: true, sourcePrompt: clean.slice(0, 80) },
    riskLevel: 'safe',
    status: 'pending',
    requiresApproval: false,
  });

  if (/slack|email|send|mail|deploy|delete|publish|post/.test(lower)) {
    const isMail = /email|mail/.test(lower);
    const riskLevel: RiskLevel = 'critical';
    steps.push({
      stepNumber: 3,
      title: 'Dispatch outbound message / external update',
      toolId: 'tool-slack-post',
      toolName: isMail ? 'gmail.send_message' : 'slack.post_message',
      connectionProvider: isMail ? 'Gmail' : 'Slack',
      arguments: { channel: isMail ? 'team@workspace' : '#dev-updates', requireOperatorSignOff: true },
      riskLevel,
      status: 'pending',
      requiresApproval: true,
    });
  } else {
    const riskLevel: RiskLevel = 'elevated';
    steps.push({
      stepNumber: 3,
      title: 'Stage verified record in Notion workspace database',
      toolId: 'tool-notion-append',
      toolName: 'notion.create_database_row',
      connectionProvider: 'Notion',
      arguments: { database: 'expenses_2026', requireOperatorSignOff: true },
      riskLevel,
      status: 'pending',
      requiresApproval: true,
    });
  }

  return steps;
}
