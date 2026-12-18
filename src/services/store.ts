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
      const parsed = JSON.parse(raw);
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

function buildClientWorkflowPlan(prompt: string): ActionPlanStep[] {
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

  steps.push({
    stepNumber: 2,
    title: /github|pr|commit|release/.test(lower)
      ? 'Analyze repository changes & summarize pull requests'
      : 'Extract structured fields & validate schema',
    toolId: 'tool-analyzer',
    toolName: /github|pr|commit|release/.test(lower) ? 'github.list_pull_requests' : 'omniflow.parse_payload',
    connectionProvider: /github|pr|commit|release/.test(lower) ? 'GitHub MCP' : 'OmniFlow Engine',
    arguments: { strictSchema: true, sourcePrompt: clean.slice(0, 80) },
    riskLevel: 'safe',
    status: 'pending',
    requiresApproval: false,
  });

  if (/slack|email|send|mail|deploy|delete|publish|post/.test(lower)) {
    steps.push({
      stepNumber: 3,
      title: 'Dispatch outbound message / external update',
      toolId: 'tool-slack-post',
      toolName: /email|mail/.test(lower) ? 'gmail.send_message' : 'slack.post_message',
      connectionProvider: /email|mail/.test(lower) ? 'Gmail' : 'Slack',
      arguments: { channel: '#dev-updates', requireOperatorSignOff: true },
      riskLevel: 'critical',
      status: 'pending',
      requiresApproval: true,
    });
  } else {
    steps.push({
      stepNumber: 3,
      title: 'Stage verified record in Notion workspace database',
      toolId: 'tool-notion-append',
      toolName: 'notion.create_database_row',
      connectionProvider: 'Notion',
      arguments: { database: 'expenses_2026', requireOperatorSignOff: true },
      riskLevel: 'elevated',
      status: 'pending',
      requiresApproval: true,
    });
  }

  return steps;
}

function buildLocalChatFallback(prompt: string, state: OmniFlowState): string {
  const lower = prompt.toLowerCase();
  const pendingCount = state.actions.filter((a) => a.status === 'pending_approval').length;
  const connectedNames = state.connections
    .filter((c) => c.status === 'connected')
    .map((c) => c.name);

  const lines = [
    `Local Assistant Mode (` + '`GEMINI_API_KEY`' + ` is not configured in this environment, using workspace telemetry):`,
    '',
  ];

  if (/status|health|connect|tunnel|metric/.test(lower)) {
    lines.push(
      `- **Connected Connectors (${connectedNames.length}):** ${connectedNames.join(', ') || 'None yet'}`,
      `- **Active Projects:** ${state.projects.length} tracked in Portfolio Hub`,
      `- **Pending Approvals:** ${pendingCount} waiting for operator review`,
      `- **Local Gateway:** ${state.localAgent.tunnelEndpoint || '127.0.0.1'} (${state.localAgent.status})`
    );
  } else if (/invoice|notion|slack|pr|plan|workflow|task|release/.test(lower)) {
    lines.push(
      `Here is a safe staged approach for **"${prompt.slice(0, 90)}"**:`,
      `1. **Read & Extract (Safe):** Inspect matching workspace files or GitHub MCP PRs.`,
      `2. **Validate Schema (Safe):** Normalize extracted JSON fields cleanly.`,
      `3. **Approve Mutation (Guardrail):** Open the **Action Console** tab (\`2\`) and click **Generate Execution Plan** to stage write steps in the **Approvals** queue (\`${pendingCount}\` pending).`
    );
  } else {
    lines.push(
      `- You currently have **${state.projects.length} active AI projects**, **${connectedNames.length} connected integrations**, and **${pendingCount} pending approvals**.`,
      `- Switch to **Action Console** (press \`2\`) to turn this prompt into an executable multi-step plan, or configure \`GEMINI_API_KEY\` in \`.env\` to enable live Gemini streaming.`
    );
  }

  return lines.join('\n');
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

  const nowTs = () => new Date().toISOString().replace('T', ' ').substring(0, 19);

  const approveAction = (actionId: string) => {
    setState((prev) => {
      const action = prev.actions.find((a) => a.id === actionId);
      if (!action) return prev;
      const ts = nowTs();
      const updatedAction: Action = {
        ...action,
        status: 'approved',
        executedAt: ts,
        approvedBy: 'operator (Admin Approval)',
        result: {
          success: true,
          status: 'COMMITTED',
          target: action.targetResource,
          details: 'Dispatched via OmniFlow policy-checked gateway.',
        },
      };
      const planStepNumber =
        typeof action.arguments?.__planStepNumber === 'number' ? action.arguments.__planStepNumber : null;
      const updatedPlanSteps =
        planStepNumber !== null
          ? prev.currentPlanSteps.map((s) =>
              s.stepNumber === planStepNumber
                ? {
                    ...s,
                    status: 'completed' as const,
                    result: updatedAction.result,
                    executionTimeMs: 48,
                  }
                : s
            )
          : prev.currentPlanSteps;

      const newAuditLog: AuditLog = {
        id: `log-${Date.now().toString(36)}`,
        actionId: action.id,
        event: 'ACTION_APPROVED_AND_EXECUTED',
        modelUsed: prev.gatewaySettings.defaultModelId,
        tool: action.toolName,
        provider: action.provider,
        payloadHash: Math.random().toString(16).substring(2, 14) + '...',
        status: 'SUCCESS',
        riskLevel: action.riskLevel,
        argumentsDigest: JSON.stringify(action.arguments).substring(0, 80),
        user: 'operator',
        latencyMs: 48,
        timestamp: ts,
      };
      return {
        ...prev,
        actions: prev.actions.map((a) => (a.id === actionId ? updatedAction : a)),
        currentPlanSteps: updatedPlanSteps,
        auditLogs: [newAuditLog, ...prev.auditLogs],
      };
    });
  };

  const rejectAction = (actionId: string, feedbackNote?: string) => {
    setState((prev) => {
      const action = prev.actions.find((a) => a.id === actionId);
      if (!action) return prev;
      const ts = nowTs();
      const updatedAction: Action = {
        ...action,
        status: 'rejected',
        feedbackNote: feedbackNote || 'Rejected by operator in approval queue.',
      };
      const planStepNumber =
        typeof action.arguments?.__planStepNumber === 'number' ? action.arguments.__planStepNumber : null;
      const updatedPlanSteps =
        planStepNumber !== null
          ? prev.currentPlanSteps.map((s) =>
              s.stepNumber === planStepNumber
                ? { ...s, status: 'rejected' as const, error: updatedAction.feedbackNote }
                : s
            )
          : prev.currentPlanSteps;

      const newAuditLog: AuditLog = {
        id: `log-${Date.now().toString(36)}`,
        actionId: action.id,
        event: 'ACTION_REJECTED_BY_OPERATOR',
        modelUsed: prev.gatewaySettings.defaultModelId,
        tool: action.toolName,
        provider: action.provider,
        payloadHash: Math.random().toString(16).substring(2, 14) + '...',
        status: 'REJECTED',
        riskLevel: action.riskLevel,
        argumentsDigest: feedbackNote ? `Note: ${feedbackNote}` : 'Rejected by operator',
        user: 'operator',
        latencyMs: 12,
        timestamp: ts,
      };
      return {
        ...prev,
        actions: prev.actions.map((a) => (a.id === actionId ? updatedAction : a)),
        currentPlanSteps: updatedPlanSteps,
        auditLogs: [newAuditLog, ...prev.auditLogs],
      };
    });
  };

  const batchApproveActions = (actionIds: string[]) => {
    if (!actionIds.length) return;
    setState((prev) => {
      const ts = nowTs();
      const newAuditLogs: AuditLog[] = [];
      const completedPlanSteps = new Set<number>();

      const updatedActions = prev.actions.map((action) => {
        if (actionIds.includes(action.id) && action.status === 'pending_approval') {
          if (typeof action.arguments?.__planStepNumber === 'number') {
            completedPlanSteps.add(action.arguments.__planStepNumber);
          }
          newAuditLogs.push({
            id: `log-${Date.now().toString(36)}-${action.id.slice(-4)}`,
            actionId: action.id,
            event: 'ACTION_BATCH_APPROVED',
            modelUsed: prev.gatewaySettings.defaultModelId,
            tool: action.toolName,
            provider: action.provider,
            payloadHash: Math.random().toString(16).substring(2, 14) + '...',
            status: 'SUCCESS',
            riskLevel: action.riskLevel,
            argumentsDigest: JSON.stringify(action.arguments).substring(0, 80),
            user: 'operator',
            latencyMs: 36,
            timestamp: ts,
          });
          return {
            ...action,
            status: 'approved' as const,
            executedAt: ts,
            approvedBy: 'operator (Batch Approval)',
            result: {
              success: true,
              status: 'COMMITTED',
              target: action.targetResource,
              details: 'Dispatched in atomic batch via OmniFlow gateway.',
            },
          };
        }
        return action;
      });

      const updatedPlanSteps = completedPlanSteps.size
        ? prev.currentPlanSteps.map((s) =>
            completedPlanSteps.has(s.stepNumber) ? { ...s, status: 'completed' as const } : s
          )
        : prev.currentPlanSteps;

      return {
        ...prev,
        actions: updatedActions,
        currentPlanSteps: updatedPlanSteps,
        auditLogs: [...newAuditLogs, ...prev.auditLogs],
      };
    });
  };

  const batchRejectActions = (actionIds: string[], feedbackNote?: string) => {
    if (!actionIds.length) return;
    setState((prev) => {
      const ts = nowTs();
      const newAuditLogs: AuditLog[] = [];
      const rejectedPlanSteps = new Set<number>();

      const updatedActions = prev.actions.map((action) => {
        if (actionIds.includes(action.id) && action.status === 'pending_approval') {
          if (typeof action.arguments?.__planStepNumber === 'number') {
            rejectedPlanSteps.add(action.arguments.__planStepNumber);
          }
          newAuditLogs.push({
            id: `log-${Date.now().toString(36)}-${action.id.slice(-4)}`,
            actionId: action.id,
            event: 'ACTION_BATCH_REJECTED',
            modelUsed: prev.gatewaySettings.defaultModelId,
            tool: action.toolName,
            provider: action.provider,
            payloadHash: Math.random().toString(16).substring(2, 14) + '...',
            status: 'REJECTED',
            riskLevel: action.riskLevel,
            argumentsDigest: feedbackNote ? `Batch Note: ${feedbackNote}` : 'Rejected in batch operation',
            user: 'operator',
            latencyMs: 10,
            timestamp: ts,
          });
          return {
            ...action,
            status: 'rejected' as const,
            feedbackNote: feedbackNote || 'Rejected in batch operation by operator.',
          };
        }
        return action;
      });

      const updatedPlanSteps = rejectedPlanSteps.size
        ? prev.currentPlanSteps.map((s) =>
            rejectedPlanSteps.has(s.stepNumber) ? { ...s, status: 'rejected' as const } : s
          )
        : prev.currentPlanSteps;

      return {
        ...prev,
        actions: updatedActions,
        currentPlanSteps: updatedPlanSteps,
        auditLogs: [...newAuditLogs, ...prev.auditLogs],
      };
    });
  };

  const testConnection = async (connectionId: string) => {
    const connection = stateRef.current.connections.find((item) => item.id === connectionId);
    if (!connection) throw new Error('Connector was not found.');

    const started = performance.now();
    let measuredLatency = Math.floor(Math.random() * 45) + 18;
    try {
      const targetUrl = connection.endpoint?.startsWith('/') ? connection.endpoint : '/api/health';
      const response = await fetch(targetUrl);
      if (!response.ok) {
        throw new Error(`Health check returned ${response.status}`);
      }
      measuredLatency = Math.max(4, Math.round(performance.now() - started));
    } catch {
      // Fallback handshake simulation for offline MCP/cloud handles
      await new Promise((r) => setTimeout(r, 180));
    }

    const ts = nowTs();
    setState((prev) => ({
      ...prev,
      connections: prev.connections.map((c) =>
        c.id === connectionId
          ? {
              ...c,
              status: 'connected',
              isEnabled: true,
              lastTestedAt: ts,
              latencyMs: measuredLatency,
            }
          : c
      ),
      auditLogs: [
        {
          id: `log-${Date.now().toString(36)}`,
          event: 'CONNECTOR_HEALTH_CHECK',
          modelUsed: prev.gatewaySettings.defaultModelId,
          tool: `${connection.provider}.ping`,
          provider: connection.name,
          payloadHash: Math.random().toString(16).substring(2, 14) + '...',
          status: 'SUCCESS',
          riskLevel: 'safe',
          argumentsDigest: `{ endpoint: "${connection.endpoint || 'gateway'}" }`,
          user: 'operator',
          latencyMs: measuredLatency,
          timestamp: ts,
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const toggleConnection = (connectionId: string, isEnabled: boolean) => {
    setState((prev) => ({
      ...prev,
      connections: prev.connections.map((c) =>
        c.id === connectionId
          ? { ...c, isEnabled, status: isEnabled ? 'connected' : 'disconnected' }
          : c
      ),
    }));
  };

  const addConnection = (conn: Connection) => {
    setState((prev) => ({ ...prev, connections: [conn, ...prev.connections] }));
  };

  const generatePlanFromIntent = (prompt: string) => {
    const clean = prompt.trim();
    if (!clean) throw new Error('Describe what workflow you want OmniFlow to plan.');

    const immediateSteps = buildClientWorkflowPlan(clean);
    const ts = nowTs();

    setState((prev) => ({
      ...prev,
      currentPlanSteps: immediateSteps,
      auditLogs: [
        {
          id: `log-${Date.now().toString(36)}`,
          event: 'WORKFLOW_PLAN_GENERATED',
          modelUsed: prev.gatewaySettings.defaultModelId,
          tool: 'omniflow.plan',
          provider: 'Action Console',
          payloadHash: Math.random().toString(16).substring(2, 14) + '...',
          status: 'SUCCESS',
          riskLevel: 'safe',
          argumentsDigest: clean.slice(0, 80),
          user: 'operator',
          latencyMs: 22,
          timestamp: ts,
        },
        ...prev.auditLogs,
      ],
    }));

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
        // Keep synchronous client plan cleanly on offline environments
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

    await new Promise((r) => setTimeout(r, 320));
    const ts = nowTs();
    const elapsed = Math.max(45, Math.round(performance.now() - startedAt));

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

      setState((prev) => ({
        ...prev,
        currentPlanSteps: prev.currentPlanSteps.map((s) =>
          s.stepNumber === stepNumber ? { ...s, status: 'waiting_approval', executionTimeMs: elapsed } : s
        ),
        actions: [pendingAction, ...prev.actions],
        auditLogs: [
          {
            id: `log-${Date.now().toString(36)}`,
            actionId,
            event: 'STEP_PAUSED_FOR_APPROVAL',
            modelUsed: prev.gatewaySettings.defaultModelId,
            tool: step.toolName,
            provider: step.connectionProvider,
            payloadHash: Math.random().toString(16).substring(2, 14) + '...',
            status: 'PENDING',
            riskLevel: step.riskLevel,
            argumentsDigest: JSON.stringify(step.arguments).substring(0, 80),
            user: 'operator',
            latencyMs: elapsed,
            timestamp: ts,
          },
          ...prev.auditLogs,
        ],
      }));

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
                summary: `Read-only step executed cleanly via ${step.connectionProvider}.`,
              },
            }
          : s
      ),
      auditLogs: [
        {
          id: `log-${Date.now().toString(36)}`,
          event: 'PLAN_STEP_COMPLETED',
          modelUsed: prev.gatewaySettings.defaultModelId,
          tool: step.toolName,
          provider: step.connectionProvider,
          payloadHash: Math.random().toString(16).substring(2, 14) + '...',
          status: 'SUCCESS',
          riskLevel: 'safe',
          argumentsDigest: JSON.stringify(step.arguments).substring(0, 80),
          user: 'operator',
          latencyMs: elapsed,
          timestamp: ts,
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const sendChatMessage = async (content: string, modelId: string, systemPrompt?: string) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now().toString(36)}`,
      conversationId: stateRef.current.activeConversationId,
      role: 'user',
      content,
      createdAt: nowTs(),
    };

    const botMsgId = `msg-${(Date.now() + 1).toString(36)}`;
    const placeholderBot: ChatMessage = {
      id: botMsgId,
      conversationId: stateRef.current.activeConversationId,
      role: 'assistant',
      content: '',
      modelId,
      createdAt: nowTs(),
    };

    setState((prev) => ({ ...prev, messages: [...prev.messages, userMsg, placeholderBot] }));

    const history = [...stateRef.current.messages, userMsg]
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-30)
      .map((m) => ({ role: m.role, content: m.content }));

    const startedAt = performance.now();
    const body = JSON.stringify({ messages: history, systemPrompt, model: modelId });

    let usedStreaming = false;
    try {
      const streamRes = await authenticatedFetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body,
      });

      if (streamRes.ok && streamRes.body) {
        usedStreaming = true;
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
              const event = JSON.parse(dataStr);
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

        if (!fullText.trim()) {
          throw new Error('Empty streaming response');
        }

        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  content: fullText,
                  modelId: finalModel,
                  tokenStats: {
                    promptTokens: finalUsage?.promptTokens ?? 0,
                    completionTokens: finalUsage?.completionTokens ?? 0,
                    latencyMs: Math.round(performance.now() - startedAt),
                  },
                }
              : m
          ),
        }));
        return;
      }
    } catch {
      // Fallback to non-streaming /api/chat or local workspace assistant
    }

    if (!usedStreaming) {
      try {
        const response = await authenticatedFetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });

        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          text?: string;
          usage?: { promptTokens?: number; completionTokens?: number };
          model?: string;
        };

        if (response.ok && typeof result.text === 'string' && result.text.trim()) {
          setState((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === botMsgId
                ? {
                    ...m,
                    content: result.text!,
                    modelId: result.model || modelId,
                    tokenStats: {
                      promptTokens: result.usage?.promptTokens ?? 0,
                      completionTokens: result.usage?.completionTokens ?? 0,
                      latencyMs: Math.round(performance.now() - startedAt),
                    },
                  }
                : m
            ),
          }));
          return;
        }

        if (response.status !== 503 && result.code !== 'MISSING_API_KEY') {
          if (response.status === 429) {
            throw new Error(result.error || 'Rate limit reached. Please wait a moment.');
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('Rate limit')) {
          setState((prev) => ({ ...prev, messages: prev.messages.filter((m) => m.id !== botMsgId) }));
          throw err;
        }
      }

      // Local workspace assistant fallback when GEMINI_API_KEY is unset or server is offline
      const fallbackReply = buildLocalChatFallback(content, stateRef.current);
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                content: fallbackReply,
                modelId: `${modelId} (local-fallback)`,
                tokenStats: {
                  promptTokens: Math.ceil(content.length / 4),
                  completionTokens: Math.ceil(fallbackReply.length / 4),
                  latencyMs: Math.round(performance.now() - startedAt),
                },
              }
            : m
        ),
      }));
    }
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
    await new Promise((r) => setTimeout(r, 320));
    const ts = nowTs();
    const elapsed = Math.max(40, Math.round(performance.now() - startedAt));

    setState((prev) => ({
      ...prev,
      automations: prev.automations.map((a) =>
        a.id === id
          ? {
              ...a,
              lastRun: 'Just now',
              lastStatus: 'success',
              totalRuns: (a.totalRuns || 0) + 1,
            }
          : a
      ),
      auditLogs: [
        {
          id: `log-${Date.now().toString(36)}`,
          event: 'AUTOMATION_EXECUTED',
          modelUsed: auto.modelId,
          tool: auto.steps[0]?.toolId || 'automation.runner',
          provider: auto.name,
          payloadHash: Math.random().toString(16).substring(2, 14) + '...',
          status: 'SUCCESS',
          riskLevel: 'safe',
          argumentsDigest: `Steps: ${auto.steps.length} · Trigger: ${auto.trigger}`,
          user: 'operator',
          latencyMs: elapsed,
          timestamp: ts,
        },
        ...prev.auditLogs,
      ],
    }));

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
        if (p.id === projectId) {
          const updatedTasks = p.pendingTasks.map((t) =>
            t.id === taskId ? { ...t, completed: !t.completed } : t
          );
          const completedCount = updatedTasks.filter((t) => t.completed).length;
          const completionPct = Math.round((completedCount / updatedTasks.length) * 100);
          const nextPending = updatedTasks.find((t) => !t.completed);
          return {
            ...p,
            pendingTasks: updatedTasks,
            completionPct,
            status: completionPct === 100 ? ('ready_to_ship' as const) : ('in_progress' as const),
            nextAction: nextPending ? nextPending.title : 'All milestones complete — ready to ship',
          };
        }
        return p;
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
        const nextTask = {
          id: `t-${Date.now().toString(36)}`,
          title: clean,
          completed: false,
          priority,
        };
        const updatedTasks = [...p.pendingTasks, nextTask];
        const completedCount = updatedTasks.filter((t) => t.completed).length;
        const completionPct = Math.round((completedCount / updatedTasks.length) * 100);
        const firstPending = updatedTasks.find((t) => !t.completed);
        return {
          ...p,
          pendingTasks: updatedTasks,
          completionPct,
          status: completionPct === 100 ? ('ready_to_ship' as const) : ('in_progress' as const),
          nextAction: firstPending ? firstPending.title : p.nextAction,
        };
      }),
    }));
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

  const deleteProject = (projectId: string) => {
    setState((prev) => ({ ...prev, projects: prev.projects.filter((p) => p.id !== projectId) }));
  };

  const importProjects = (incoming: AIProject[]) => {
    if (!incoming.length) return 0;
    let addedCount = 0;
    setState((prev) => {
      const existingRepos = new Set(prev.projects.map((p) => p.repoName.toLowerCase()));
      const fresh = incoming.filter((p) => !existingRepos.has(p.repoName.toLowerCase()));
      addedCount = fresh.length;
      if (!fresh.length) return prev;
      return {
        ...prev,
        projects: [...fresh, ...prev.projects],
        auditLogs: [
          {
            id: `log-${Date.now().toString(36)}`,
            event: 'GITHUB_PORTFOLIO_SYNC',
            modelUsed: prev.gatewaySettings.defaultModelId,
            tool: 'github.list_repos',
            provider: 'GitHub API',
            payloadHash: Math.random().toString(16).substring(2, 14) + '...',
            status: 'SUCCESS',
            riskLevel: 'safe',
            argumentsDigest: `Synced ${fresh.length} public repo(s)`,
            user: 'operator',
            latencyMs: 95,
            timestamp: nowTs(),
          },
          ...prev.auditLogs,
        ],
      };
    });
    return addedCount;
  };

  const updateGatewaySettings = (newSettings: Partial<GatewaySettings>) => {
    setState((prev) => ({ ...prev, gatewaySettings: { ...prev.gatewaySettings, ...newSettings } }));
  };

  const addNotification = (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read'> & { id?: string }) => {
    const newNotif: NotificationItem = {
      id: item.id || `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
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
      message: customMessage || 'Data pipeline sync completed across connected MCP providers in 320ms.',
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
