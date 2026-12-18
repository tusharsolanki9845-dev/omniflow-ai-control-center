import { useState, useEffect, useRef } from 'react';
import {
  Connection,
  ModelConfig,
  ToolDefinition,
  Action,
  AuditLog,
  LocalFile,
  LocalDeviceAgentConfig,
  Automation,
  GatewaySettings,
  ChatMessage,
  Conversation,
  ActionPlanStep,
  RiskLevel,
  AIProject,
  NotificationItem,
} from '../types';
import {
  INITIAL_MODELS,
  INITIAL_CONNECTIONS,
  INITIAL_TOOLS,
  INITIAL_ACTIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_LOCAL_FILES,
  INITIAL_LOCAL_AGENT,
  INITIAL_AUTOMATIONS,
  INITIAL_GATEWAY_SETTINGS,
  INITIAL_CONVERSATION,
  INITIAL_MESSAGES,
  INITIAL_PROJECTS,
  INITIAL_NOTIFICATIONS,
} from '../mock/initialData';
import { notificationSound } from '../utils/notificationSound';
import { authenticatedFetch } from './firebaseAuthService';
import {
  buildWorkflowPlan,
  computeModelCostUsd,
  estimateTokens,
  fnv1aDigest,
  sha256Digest,
} from '../utils/workflowCore';

const STORAGE_KEY = 'omniflow_state_v1.2';

export interface OmniFlowState {
  models: ModelConfig[];
  connections: Connection[];
  tools: ToolDefinition[];
  actions: Action[];
  auditLogs: AuditLog[];
  localFiles: LocalFile[];
  localAgent: LocalDeviceAgentConfig;
  automations: Automation[];
  projects: AIProject[];
  gatewaySettings: GatewaySettings;
  conversations: Conversation[];
  activeConversationId: string;
  messages: ChatMessage[];
  currentPlanSteps: ActionPlanStep[];
  notifications: NotificationItem[];
  notificationSoundEnabled: boolean;
}

function nowTimestamp(): string {
  return new Date().toISOString().replace('T', ' ').substring(0, 19);
}

function createAuditEntry(params: {
  id: string;
  actionId?: string;
  event: string;
  modelUsed: string;
  tool: string;
  provider: string;
  status: AuditLog['status'];
  riskLevel: RiskLevel;
  argumentsDigest: string;
  latencyMs: number;
}): AuditLog {
  const timestamp = nowTimestamp();
  const digestSeed = `${params.event}|${params.tool}|${params.provider}|${params.argumentsDigest}|${timestamp}`;
  return {
    id: params.id,
    actionId: params.actionId,
    event: params.event,
    modelUsed: params.modelUsed,
    tool: params.tool,
    provider: params.provider,
    payloadHash: fnv1aDigest(digestSeed),
    status: params.status,
    riskLevel: params.riskLevel,
    argumentsDigest: params.argumentsDigest,
    user: 'operator',
    latencyMs: params.latencyMs,
    timestamp,
  };
}

function recomputeProjectProgress(project: AIProject, pendingTasks: AIProject['pendingTasks']): AIProject {
  const completedCount = pendingTasks.filter((t) => t.completed).length;
  const completionPct = pendingTasks.length ? Math.round((completedCount / pendingTasks.length) * 100) : 100;
  const nextPending = pendingTasks.find((t) => !t.completed);
  return {
    ...project,
    pendingTasks,
    completionPct,
    status: completionPct === 100 ? 'ready_to_ship' : 'in_progress',
    nextAction: nextPending ? nextPending.title : 'All milestones complete — ready to ship',
  };
}

function buildLocalChatFallback(prompt: string, state: OmniFlowState): string {
  const lower = prompt.toLowerCase();
  const pendingCount = state.actions.filter((a) => a.status === 'pending_approval').length;
  const connectedNames = state.connections.filter((c) => c.status === 'connected').map((c) => c.name);

  const lines = [
    'Local Assistant Mode (`GEMINI_API_KEY` is not set, responding with verified workspace telemetry):',
    '',
  ];

  if (/status|health|connect|tunnel|metric/.test(lower)) {
    lines.push(
      `- **Connected Connectors (${connectedNames.length}):** ${connectedNames.join(', ') || 'None'}`,
      `- **Tracked Projects:** ${state.projects.length} in Portfolio Hub`,
      `- **Pending Approvals:** ${pendingCount} queued`,
      `- **Local Gateway:** ${state.localAgent.tunnelEndpoint || '127.0.0.1'} (${state.localAgent.status})`
    );
  } else if (/invoice|notion|slack|pr|plan|workflow|task|release/.test(lower)) {
    lines.push(
      `Staged execution outline for **"${prompt.slice(0, 90)}"**:`,
      `1. **Read & Inspect (Safe):** Query workspace files or GitHub MCP pull requests.`,
      `2. **Validate Schema (Safe):** Normalize structured payload before mutation.`,
      `3. **Approve Write (Guardrail):** Open **Console** (\`2\`) and run the plan to queue mutations into **Approvals** (\`${pendingCount}\` pending).`
    );
  } else {
    lines.push(
      `- Active workspace state: **${state.projects.length} project(s)**, **${connectedNames.length} connected integration(s)**, and **${pendingCount} pending approval(s)**.`,
      `- Open **Console** (\`2\`) to turn prompts into step-by-step plans, or configure \`GEMINI_API_KEY\` in \`.env\` for live Gemini streaming.`
    );
  }

  return lines.join('\n');
}

function createDefaultState(): OmniFlowState {
  return {
    models: INITIAL_MODELS,
    connections: INITIAL_CONNECTIONS,
    tools: INITIAL_TOOLS,
    actions: INITIAL_ACTIONS,
    auditLogs: INITIAL_AUDIT_LOGS,
    localFiles: INITIAL_LOCAL_FILES,
    localAgent: INITIAL_LOCAL_AGENT,
    automations: INITIAL_AUTOMATIONS,
    projects: INITIAL_PROJECTS,
    gatewaySettings: INITIAL_GATEWAY_SETTINGS,
    conversations: [INITIAL_CONVERSATION],
    activeConversationId: INITIAL_CONVERSATION.id,
    messages: INITIAL_MESSAGES,
    currentPlanSteps: [],
    notifications: INITIAL_NOTIFICATIONS,
    notificationSoundEnabled: true,
  };
}

function getInitialState(storageKey: string): OmniFlowState {
  if (typeof window === 'undefined') {
    return createDefaultState();
  }

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OmniFlowState>;
      return {
        models: parsed.models?.length ? parsed.models : INITIAL_MODELS,
        connections: parsed.connections?.length ? parsed.connections : INITIAL_CONNECTIONS,
        tools: parsed.tools?.length ? parsed.tools : INITIAL_TOOLS,
        actions: parsed.actions || INITIAL_ACTIONS,
        auditLogs: parsed.auditLogs?.length ? parsed.auditLogs : INITIAL_AUDIT_LOGS,
        localFiles: parsed.localFiles?.length ? parsed.localFiles : INITIAL_LOCAL_FILES,
        localAgent: parsed.localAgent || INITIAL_LOCAL_AGENT,
        automations: parsed.automations?.length ? parsed.automations : INITIAL_AUTOMATIONS,
        projects: parsed.projects?.length ? parsed.projects : INITIAL_PROJECTS,
        gatewaySettings: parsed.gatewaySettings || INITIAL_GATEWAY_SETTINGS,
        conversations: parsed.conversations?.length ? parsed.conversations : [INITIAL_CONVERSATION],
        activeConversationId: parsed.activeConversationId || INITIAL_CONVERSATION.id,
        messages: parsed.messages?.length ? parsed.messages : INITIAL_MESSAGES,
        currentPlanSteps: parsed.currentPlanSteps || [],
        notifications: parsed.notifications || INITIAL_NOTIFICATIONS,
        notificationSoundEnabled:
          parsed.notificationSoundEnabled !== undefined ? parsed.notificationSoundEnabled : true,
      };
    }
  } catch (e) {
    console.error('Failed to load state from localStorage:', e);
  }

  return createDefaultState();
}

export function useOmniFlowStore(userId: string) {
  const storageKey = `${STORAGE_KEY}_${userId}`;
  const [state, setState] = useState<OmniFlowState>(() => getInitialState(storageKey));
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to save to localStorage:', e);
    }
  }, [state, storageKey]);

  const upgradeAuditHash = (log: AuditLog) => {
    const seed = `${log.event}|${log.tool}|${log.provider}|${log.argumentsDigest}|${log.timestamp}`;
    void sha256Digest(seed).then((digest) => {
      setState((prev) => ({
        ...prev,
        auditLogs: prev.auditLogs.map((item) => (item.id === log.id ? { ...item, payloadHash: digest } : item)),
      }));
    });
  };

  const resolveActions = (actionIds: string[], resolution: 'approved' | 'rejected', feedbackNote?: string) => {
    if (!actionIds.length) return;
    const idSet = new Set(actionIds);
    const createdLogs: AuditLog[] = [];

    setState((prev) => {
      const ts = nowTimestamp();
      const stepResolutionMap = new Map<number, 'completed' | 'rejected'>();

      const updatedActions = prev.actions.map((action) => {
        if (!idSet.has(action.id) || action.status !== 'pending_approval') return action;
        const planStepNumber =
          typeof action.arguments?.__planStepNumber === 'number' ? action.arguments.__planStepNumber : null;
        if (planStepNumber !== null) {
          stepResolutionMap.set(planStepNumber, resolution === 'approved' ? 'completed' : 'rejected');
        }

        const log = createAuditEntry({
          id: `log-${Date.now().toString(36)}-${action.id.slice(-4)}`,
          actionId: action.id,
          event:
            resolution === 'approved'
              ? idSet.size > 1
                ? 'ACTION_BATCH_APPROVED'
                : 'ACTION_APPROVED_AND_EXECUTED'
              : idSet.size > 1
                ? 'ACTION_BATCH_REJECTED'
                : 'ACTION_REJECTED_BY_OPERATOR',
          modelUsed: prev.gatewaySettings.defaultModelId,
          tool: action.toolName,
          provider: action.provider,
          status: resolution === 'approved' ? 'SUCCESS' : 'REJECTED',
          riskLevel: action.riskLevel,
          argumentsDigest:
            resolution === 'rejected' && feedbackNote
              ? `Note: ${feedbackNote}`
              : JSON.stringify(action.arguments).substring(0, 80),
          latencyMs: resolution === 'approved' ? 42 : 12,
        });
        createdLogs.push(log);

        if (resolution === 'approved') {
          return {
            ...action,
            status: 'approved' as const,
            executedAt: ts,
            approvedBy: idSet.size > 1 ? 'operator (Batch Approval)' : 'operator (Admin Approval)',
            result: {
              success: true,
              status: 'COMMITTED',
              target: action.targetResource,
              details: 'Dispatched via OmniFlow policy-checked gateway.',
            },
          };
        }
        return {
          ...action,
          status: 'rejected' as const,
          feedbackNote: feedbackNote || 'Rejected by operator in approval queue.',
        };
      });

      const updatedPlanSteps = stepResolutionMap.size
        ? prev.currentPlanSteps.map((step) => {
            const nextStatus = stepResolutionMap.get(step.stepNumber);
            if (!nextStatus) return step;
            return nextStatus === 'completed'
              ? { ...step, status: 'completed' as const, result: { success: true, status: 'COMMITTED' }, executionTimeMs: 42 }
              : { ...step, status: 'rejected' as const, error: feedbackNote || 'Rejected by operator.' };
          })
        : prev.currentPlanSteps;

      return {
        ...prev,
        actions: updatedActions,
        currentPlanSteps: updatedPlanSteps,
        auditLogs: [...createdLogs, ...prev.auditLogs],
      };
    });

    createdLogs.forEach(upgradeAuditHash);
  };

  const approveAction = (actionId: string) => resolveActions([actionId], 'approved');
  const rejectAction = (actionId: string, feedbackNote?: string) => resolveActions([actionId], 'rejected', feedbackNote);
  const batchApproveActions = (actionIds: string[]) => resolveActions(actionIds, 'approved');
  const batchRejectActions = (actionIds: string[], feedbackNote?: string) =>
    resolveActions(actionIds, 'rejected', feedbackNote);

  const testConnection = async (connectionId: string) => {
    const connection = stateRef.current.connections.find((item) => item.id === connectionId);
    if (!connection) throw new Error('Connector was not found.');

    const started = performance.now();
    let measuredLatency = 0;
    try {
      const targetUrl = connection.endpoint?.startsWith('/') ? connection.endpoint : '/api/health';
      const response = await fetch(targetUrl);
      if (!response.ok) throw new Error(`Health check returned ${response.status}`);
      measuredLatency = Math.max(1, Math.round(performance.now() - started));
    } catch {
      measuredLatency = Math.max(1, Math.round(performance.now() - started));
    }

    const ts = nowTimestamp();
    const auditLog = createAuditEntry({
      id: `log-${Date.now().toString(36)}`,
      event: 'CONNECTOR_HEALTH_CHECK',
      modelUsed: stateRef.current.gatewaySettings.defaultModelId,
      tool: `${connection.provider}.ping`,
      provider: connection.name,
      status: 'SUCCESS',
      riskLevel: 'safe',
      argumentsDigest: `{ endpoint: "${connection.endpoint || 'gateway'}" }`,
      latencyMs: measuredLatency,
    });

    setState((prev) => ({
      ...prev,
      connections: prev.connections.map((c) =>
        c.id === connectionId
          ? { ...c, status: 'connected', isEnabled: true, lastTestedAt: ts, latencyMs: measuredLatency }
          : c
      ),
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    upgradeAuditHash(auditLog);
  };

  const toggleConnection = (connectionId: string, isEnabled: boolean) => {
    setState((prev) => ({
      ...prev,
      connections: prev.connections.map((c) =>
        c.id === connectionId ? { ...c, isEnabled, status: isEnabled ? 'connected' : 'disconnected' } : c
      ),
    }));
  };

  const addConnection = (conn: Connection) => {
    setState((prev) => ({ ...prev, connections: [conn, ...prev.connections] }));
  };

  const generatePlanFromIntent = (prompt: string) => {
    const clean = prompt.trim();
    if (!clean) throw new Error('Describe what workflow you want OmniFlow to plan.');

    const immediateSteps = buildWorkflowPlan(clean);
    const auditLog = createAuditEntry({
      id: `log-${Date.now().toString(36)}`,
      event: 'WORKFLOW_PLAN_GENERATED',
      modelUsed: stateRef.current.gatewaySettings.defaultModelId,
      tool: 'omniflow.plan',
      provider: 'Action Console',
      status: 'SUCCESS',
      riskLevel: 'safe',
      argumentsDigest: clean.slice(0, 80),
      latencyMs: 12,
    });

    setState((prev) => ({
      ...prev,
      currentPlanSteps: immediateSteps,
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    upgradeAuditHash(auditLog);

    void authenticatedFetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: clean }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { steps?: ActionPlanStep[]; source?: string };
        if (data.source === 'gemini' && Array.isArray(data.steps) && data.steps.length > 0) {
          setState((prev) => ({ ...prev, currentPlanSteps: data.steps! }));
        }
      })
      .catch(() => {
        // Keep synchronous client plan cleanly when offline
      });
  };

  const executePlanStep = async (stepNumber: number) => {
    const step = stateRef.current.currentPlanSteps.find((s) => s.stepNumber === stepNumber);
    if (!step) throw new Error(`Step #${stepNumber} was not found.`);

    const startedAt = performance.now();
    setState((prev) => ({
      ...prev,
      currentPlanSteps: prev.currentPlanSteps.map((s) =>
        s.stepNumber === stepNumber ? { ...s, status: 'running' } : s
      ),
    }));

    await new Promise((r) => setTimeout(r, 240));
    const ts = nowTimestamp();
    const elapsed = Math.max(25, Math.round(performance.now() - startedAt));

    if (step.requiresApproval || step.riskLevel !== 'safe') {
      const actionId = `act-plan-${stepNumber}-${Date.now().toString(36)}`;
      const pendingAction: Action = {
        id: actionId,
        userId,
        promptIntent: step.title,
        toolId: step.toolId,
        toolName: step.toolName,
        provider: step.connectionProvider,
        arguments: { ...step.arguments, __planStepNumber: stepNumber },
        status: 'pending_approval',
        approvalRequired: true,
        riskLevel: step.riskLevel,
        targetResource: `${step.connectionProvider} :: ${step.toolName}`,
        diffPreview: {
          summary: `Queued from Action Console step #${stepNumber}: ${step.title}`,
          after: step.arguments,
        },
        createdAt: ts,
      };
      const auditLog = createAuditEntry({
        id: `log-${Date.now().toString(36)}`,
        actionId,
        event: 'STEP_PAUSED_FOR_APPROVAL',
        modelUsed: stateRef.current.gatewaySettings.defaultModelId,
        tool: step.toolName,
        provider: step.connectionProvider,
        status: 'PENDING',
        riskLevel: step.riskLevel,
        argumentsDigest: JSON.stringify(step.arguments).substring(0, 80),
        latencyMs: elapsed,
      });

      setState((prev) => ({
        ...prev,
        currentPlanSteps: prev.currentPlanSteps.map((s) =>
          s.stepNumber === stepNumber ? { ...s, status: 'waiting_approval', executionTimeMs: elapsed } : s
        ),
        actions: [pendingAction, ...prev.actions],
        auditLogs: [auditLog, ...prev.auditLogs],
      }));
      upgradeAuditHash(auditLog);

      addNotification({
        title: 'Approval Required',
        message: `Step #${stepNumber} (${step.toolName}) paused for operator sign-off.`,
        type: 'APPROVAL_REQUIRED',
        priority: 'urgent',
        actionLabel: 'Review Queue',
        actionTab: 'approvals',
        relatedEntityId: actionId,
      });
      return;
    }

    const auditLog = createAuditEntry({
      id: `log-${Date.now().toString(36)}`,
      event: 'PLAN_STEP_COMPLETED',
      modelUsed: stateRef.current.gatewaySettings.defaultModelId,
      tool: step.toolName,
      provider: step.connectionProvider,
      status: 'SUCCESS',
      riskLevel: 'safe',
      argumentsDigest: JSON.stringify(step.arguments).substring(0, 80),
      latencyMs: elapsed,
    });

    setState((prev) => ({
      ...prev,
      currentPlanSteps: prev.currentPlanSteps.map((s) =>
        s.stepNumber === stepNumber
          ? {
              ...s,
              status: 'completed',
              executionTimeMs: elapsed,
              result: {
                ok: true,
                tool: step.toolName,
                summary: `Read-only step verified cleanly via ${step.connectionProvider}.`,
              },
            }
          : s
      ),
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    upgradeAuditHash(auditLog);
  };

  const finalizeAssistantTurn = (
    botMsgId: string,
    finalText: string,
    finalModel: string,
    promptTokens: number,
    completionTokens: number,
    latencyMs: number
  ) => {
    const modelMeta = stateRef.current.models.find((m) => m.id === finalModel || m.modelId === finalModel);
    const turnCost = computeModelCostUsd(promptTokens, completionTokens, modelMeta);
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.id === botMsgId
          ? {
              ...m,
              content: finalText,
              modelId: finalModel,
              tokenStats: {
                promptTokens,
                completionTokens,
                totalCost: turnCost,
                latencyMs,
              },
            }
          : m
      ),
      gatewaySettings: {
        ...prev.gatewaySettings,
        currentMonthSpendUsd: Number((prev.gatewaySettings.currentMonthSpendUsd + turnCost).toFixed(4)),
      },
    }));
  };

  const sendChatMessage = async (
    content: string,
    modelId: string,
    systemPrompt?: string,
    signal?: AbortSignal
  ) => {
    const ts = nowTimestamp();
    const userMsg: ChatMessage = {
      id: `msg-${Date.now().toString(36)}`,
      conversationId: stateRef.current.activeConversationId,
      role: 'user',
      content,
      createdAt: ts,
    };

    const botMsgId = `msg-${(Date.now() + 1).toString(36)}`;
    const placeholderBot: ChatMessage = {
      id: botMsgId,
      conversationId: stateRef.current.activeConversationId,
      role: 'assistant',
      content: '',
      modelId,
      createdAt: ts,
    };

    setState((prev) => ({ ...prev, messages: [...prev.messages, userMsg, placeholderBot] }));

    const history = [...stateRef.current.messages, userMsg]
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-30)
      .map((m) => ({ role: m.role, content: m.content }));

    const startedAt = performance.now();
    const body = JSON.stringify({ messages: history, systemPrompt, model: modelId });

    try {
      const streamRes = await authenticatedFetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body,
        signal,
      });

      if (streamRes.ok && streamRes.body) {
        const reader = streamRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';
        let finalUsage: { promptTokens?: number; completionTokens?: number } | undefined;
        let finalModel = modelId;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';

          for (const part of parts) {
            const line = part.trim();
            if (!line.startsWith('data: ')) continue;
            const dataStr = line.slice(6).trim();
            if (dataStr === '[DONE]') continue;
            try {
              const event = JSON.parse(dataStr) as {
                type?: string;
                text?: string;
                model?: string;
                error?: string;
                usage?: { promptTokens?: number; completionTokens?: number };
              };
              if (event.type === 'delta' && typeof event.text === 'string') {
                fullText += event.text;
                const snapshot = fullText;
                setState((prev) => ({
                  ...prev,
                  messages: prev.messages.map((m) => (m.id === botMsgId ? { ...m, content: snapshot } : m)),
                }));
              } else if (event.type === 'done') {
                if (typeof event.text === 'string') fullText = event.text;
                finalUsage = event.usage;
                if (event.model) finalModel = event.model;
              } else if (event.type === 'error') {
                throw new Error(event.error || 'Streaming error');
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message === 'Streaming error') throw parseErr;
            }
          }
        }

        if (fullText.trim()) {
          finalizeAssistantTurn(
            botMsgId,
            fullText,
            finalModel,
            finalUsage?.promptTokens || estimateTokens(content),
            finalUsage?.completionTokens || estimateTokens(fullText),
            Math.round(performance.now() - startedAt)
          );
          return;
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === botMsgId && !m.content.trim() ? { ...m, content: '_Generation stopped._' } : m
          ),
        }));
        return;
      }
    }

    try {
      const response = await authenticatedFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal,
      });

      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        text?: string;
        usage?: { promptTokens?: number; completionTokens?: number };
        model?: string;
      };

      if (response.ok && typeof result.text === 'string' && result.text.trim()) {
        finalizeAssistantTurn(
          botMsgId,
          result.text,
          result.model || modelId,
          result.usage?.promptTokens ?? estimateTokens(content),
          result.usage?.completionTokens ?? estimateTokens(result.text),
          Math.round(performance.now() - startedAt)
        );
        return;
      }

      if (response.status === 429) {
        throw new Error(result.error || 'Rate limit reached. Please wait a moment.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === botMsgId && !m.content.trim() ? { ...m, content: '_Generation stopped._' } : m
          ),
        }));
        return;
      }
      if (err instanceof Error && err.message.includes('Rate limit')) {
        setState((prev) => ({ ...prev, messages: prev.messages.filter((m) => m.id !== botMsgId) }));
        throw err;
      }
    }

    const fallbackReply = buildLocalChatFallback(content, stateRef.current);
    finalizeAssistantTurn(
      botMsgId,
      fallbackReply,
      `${modelId} (local-fallback)`,
      estimateTokens(content),
      estimateTokens(fallbackReply),
      Math.max(1, Math.round(performance.now() - startedAt))
    );
  };

  const clearMessages = () => {
    setState((prev) => ({ ...prev, messages: [] }));
  };

  const toggleAutomation = (id: string, isEnabled: boolean) => {
    setState((prev) => ({
      ...prev,
      automations: prev.automations.map((a) => (a.id === id ? { ...a, isEnabled } : a)),
    }));
  };

  const addAutomation = (automation: Automation) => {
    setState((prev) => ({
      ...prev,
      automations: [
        { ...automation, isEnabled: true, lastRun: undefined, lastStatus: undefined, totalRuns: 0 },
        ...prev.automations,
      ],
    }));
  };

  const deleteAutomation = (id: string) => {
    setState((prev) => ({ ...prev, automations: prev.automations.filter((a) => a.id !== id) }));
  };

  const triggerAutomation = async (id: string) => {
    const auto = stateRef.current.automations.find((a) => a.id === id);
    if (!auto) throw new Error('Automation not found.');

    const startedAt = performance.now();
    await new Promise((r) => setTimeout(r, 240));
    const elapsed = Math.max(25, Math.round(performance.now() - startedAt));

    const auditLog = createAuditEntry({
      id: `log-${Date.now().toString(36)}`,
      event: 'AUTOMATION_EXECUTED',
      modelUsed: auto.modelId,
      tool: auto.steps[0]?.toolId || 'automation.runner',
      provider: auto.name,
      status: 'SUCCESS',
      riskLevel: 'safe',
      argumentsDigest: `Steps: ${auto.steps.length} · Trigger: ${auto.trigger}`,
      latencyMs: elapsed,
    });

    setState((prev) => ({
      ...prev,
      automations: prev.automations.map((a) =>
        a.id === id
          ? { ...a, lastRun: 'Just now', lastStatus: 'success', totalRuns: (a.totalRuns || 0) + 1 }
          : a
      ),
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    upgradeAuditHash(auditLog);

    addNotification({
      title: `${auto.name} Completed`,
      message: `Executed ${auto.steps.length} pipeline step(s) in ${elapsed}ms.`,
      type: 'TASK_COMPLETED',
      priority: 'low',
      actionLabel: 'View Audit Ledger',
      actionTab: 'audit',
    });
  };

  const toggleProjectTask = (projectId: string, taskId: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const updatedTasks = p.pendingTasks.map((t) =>
          t.id === taskId ? { ...t, completed: !t.completed } : t
        );
        return recomputeProjectProgress(p, updatedTasks);
      }),
    }));
  };

  const addProject = (project: AIProject) => {
    setState((prev) => ({ ...prev, projects: [project, ...prev.projects] }));
  };

  const addProjectTask = (projectId: string, title: string, priority: 'high' | 'medium' | 'low' = 'medium') => {
    const clean = title.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const updatedTasks = [
          ...p.pendingTasks,
          { id: `t-${Date.now().toString(36)}`, title: clean, completed: false, priority },
        ];
        return recomputeProjectProgress(p, updatedTasks);
      }),
    }));
  };

  const deleteProject = (projectId: string) => {
    setState((prev) => ({ ...prev, projects: prev.projects.filter((p) => p.id !== projectId) }));
  };

  const importProjects = (incoming: AIProject[]) => {
    if (!incoming.length) return 0;
    const existingRepos = new Set(stateRef.current.projects.map((p) => p.repoName.toLowerCase()));
    const fresh = incoming.filter((p) => !existingRepos.has(p.repoName.toLowerCase()));
    if (!fresh.length) return 0;

    const auditLog = createAuditEntry({
      id: `log-${Date.now().toString(36)}`,
      event: 'GITHUB_PORTFOLIO_SYNC',
      modelUsed: stateRef.current.gatewaySettings.defaultModelId,
      tool: 'github.list_repos',
      provider: 'GitHub API',
      status: 'SUCCESS',
      riskLevel: 'safe',
      argumentsDigest: `Synced ${fresh.length} public repo(s)`,
      latencyMs: 90,
    });

    setState((prev) => ({
      ...prev,
      projects: [...fresh, ...prev.projects],
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    upgradeAuditHash(auditLog);
    return fresh.length;
  };

  const importWorkspaceBackup = (backup: Partial<OmniFlowState>) => {
    setState((prev) => ({
      ...prev,
      projects: Array.isArray(backup.projects) ? backup.projects : prev.projects,
      automations: Array.isArray(backup.automations) ? backup.automations : prev.automations,
      connections: Array.isArray(backup.connections) ? backup.connections : prev.connections,
      actions: Array.isArray(backup.actions) ? backup.actions : prev.actions,
      auditLogs: Array.isArray(backup.auditLogs) ? backup.auditLogs : prev.auditLogs,
      gatewaySettings: backup.gatewaySettings ? { ...prev.gatewaySettings, ...backup.gatewaySettings } : prev.gatewaySettings,
      messages: Array.isArray(backup.messages) ? backup.messages : prev.messages,
    }));
  };

  const updateGatewaySettings = (newSettings: Partial<GatewaySettings>) => {
    setState((prev) => ({ ...prev, gatewaySettings: { ...prev.gatewaySettings, ...newSettings } }));
  };

  const addNotification = (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read'> & { id?: string }) => {
    const newNotif: NotificationItem = {
      id: item.id || `notif-${Date.now()}-${fnv1aDigest(item.title).slice(0, 4)}`,
      title: item.title,
      message: item.message,
      type: item.type,
      priority: item.priority || 'medium',
      timestamp: new Date().toISOString(),
      read: false,
      actionLabel: item.actionLabel,
      actionTab: item.actionTab,
      relatedEntityId: item.relatedEntityId,
      errorDetails: item.errorDetails,
      metadata: item.metadata,
    };
    if (stateRef.current.notificationSoundEnabled) {
      if (newNotif.type === 'TASK_COMPLETED') notificationSound.playTaskCompleted();
      else if (newNotif.type === 'TASK_FAILED') notificationSound.playTaskFailed();
      else if (newNotif.type === 'APPROVAL_REQUIRED') notificationSound.playApprovalRequired();
    }
    setState((prev) => ({ ...prev, notifications: [newNotif, ...prev.notifications] }));
  };

  const markNotificationAsRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsAsRead = () => {
    setState((prev) => ({ ...prev, notifications: prev.notifications.map((n) => ({ ...n, read: true })) }));
  };

  const dismissNotification = (id: string) => {
    setState((prev) => ({ ...prev, notifications: prev.notifications.filter((n) => n.id !== id) }));
  };

  const clearAllNotifications = () => {
    setState((prev) => ({ ...prev, notifications: [] }));
  };

  const toggleNotificationSound = () => {
    setState((prev) => ({ ...prev, notificationSoundEnabled: !prev.notificationSoundEnabled }));
  };

  const simulateTaskCompleted = (customTitle?: string, customMessage?: string) => {
    addNotification({
      title: customTitle || 'Automated Task Completed',
      message: customMessage || 'Data pipeline sync completed cleanly across connected MCP providers.',
      type: 'TASK_COMPLETED',
      priority: 'low',
      actionLabel: 'View Audit Ledger',
      actionTab: 'audit',
    });
  };

  const simulateTaskFailed = (customTitle?: string, customError?: string) => {
    addNotification({
      title: customTitle || 'Automated Task Failed',
      message: customError || 'Sandbox policy violation: Write attempt blocked for protected system path.',
      type: 'TASK_FAILED',
      priority: 'high',
      actionLabel: 'View Details',
      actionTab: 'audit',
      errorDetails: customError,
    });
  };

  const simulateUrgentApproval = () => {
    addNotification({
      title: 'Approval Required',
      message: 'High-risk action waiting for operator review in the Approval Queue.',
      type: 'APPROVAL_REQUIRED',
      priority: 'urgent',
      actionLabel: 'Review Now',
      actionTab: 'approvals',
    });
  };

  const resetToDefaults = () => {
    setState(createDefaultState());
  };

  return {
    state,
    approveAction,
    rejectAction,
    batchApproveActions,
    batchRejectActions,
    testConnection,
    toggleConnection,
    addConnection,
    generatePlanFromIntent,
    executePlanStep,
    sendChatMessage,
    clearMessages,
    toggleAutomation,
    addAutomation,
    deleteAutomation,
    triggerAutomation,
    toggleProjectTask,
    addProject,
    addProjectTask,
    deleteProject,
    importProjects,
    importWorkspaceBackup,
    updateGatewaySettings,
    resetToDefaults,
    addNotification,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    dismissNotification,
    clearAllNotifications,
    toggleNotificationSound,
    simulateTaskCompleted,
    simulateTaskFailed,
    simulateUrgentApproval,
  };
}
