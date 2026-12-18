import React, { useMemo } from 'react';
import { BarChart3, Coins, Cpu, Clock, Layers } from 'lucide-react';
import { AuditLog, Automation, ChatMessage, GatewaySettings, ModelConfig } from '../types';

interface UsageProps {
  settings: GatewaySettings;
  models: ModelConfig[];
  auditLogs?: AuditLog[];
  messages?: ChatMessage[];
  automations?: Automation[];
}

export const UsageAnalyticsView: React.FC<UsageProps> = ({
  settings,
  models,
  auditLogs = [],
  messages = [],
  automations = [],
}) => {
  const analytics = useMemo(() => {
    const latencies = auditLogs.map((l) => l.latencyMs).filter((ms) => typeof ms === 'number' && ms > 0);
    const avgLatency = latencies.length
      ? Math.round(latencies.reduce((sum, n) => sum + n, 0) / latencies.length)
      : 0;
    const sortedLat = [...latencies].sort((a, b) => a - b);
    const p95Latency = sortedLat.length ? sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))] : 0;

    let promptTokens = 0;
    let completionTokens = 0;
    const modelCounts = new Map<string, { requests: number; tokens: number; latencies: number[] }>();

    for (const m of messages) {
      if (m.tokenStats) {
        promptTokens += m.tokenStats.promptTokens || 0;
        completionTokens += m.tokenStats.completionTokens || 0;
        const key = (m.modelId || settings.defaultModelId).replace(' (local-fallback)', '');
        const entry = modelCounts.get(key) ?? { requests: 0, tokens: 0, latencies: [] };
        entry.requests += 1;
        entry.tokens += (m.tokenStats.promptTokens || 0) + (m.tokenStats.completionTokens || 0);
        if (m.tokenStats.latencyMs) entry.latencies.push(m.tokenStats.latencyMs);
        modelCounts.set(key, entry);
      } else if (m.role === 'user') {
        promptTokens += Math.ceil(m.content.length / 4);
      } else if (m.role === 'assistant') {
        completionTokens += Math.ceil(m.content.length / 4);
      }
    }

    for (const log of auditLogs) {
      const key = log.modelUsed || settings.defaultModelId;
      const entry = modelCounts.get(key) ?? { requests: 0, tokens: 0, latencies: [] };
      entry.requests += 1;
      if (log.latencyMs > 0) entry.latencies.push(log.latencyMs);
      modelCounts.set(key, entry);
    }

    const totalTokens = promptTokens + completionTokens;
    const automationRuns = automations.reduce((sum, a) => sum + (a.totalRuns || 0), 0);
    const totalOperations = auditLogs.length + automationRuns;

    const rows = models.map((m) => {
      const stats = modelCounts.get(m.id);
      const reqCount = stats?.requests ?? 0;
      const tokCount = stats?.tokens ?? 0;
      const avgMs =
        stats && stats.latencies.length
          ? Math.round(stats.latencies.reduce((s, n) => s + n, 0) / stats.latencies.length)
          : m.latencyAvgMs;
      const estCost =
        (tokCount / 1000) * ((m.costPer1kInput + m.costPer1kOutput) / 2);

      return {
        id: m.id,
        name: m.name,
        provider: m.provider.toUpperCase(),
        requests: reqCount,
        tokens: tokCount >= 1000 ? `${(tokCount / 1000).toFixed(1)}K` : `${tokCount}`,
        latency: avgMs > 0 ? `${avgMs}ms` : '—',
        cost: `$${estCost.toFixed(4)}`,
      };
    });

    return {
      avgLatency,
      p95Latency,
      totalTokens,
      promptPct: totalTokens > 0 ? Math.round((promptTokens / totalTokens) * 100) : 0,
      completionPct: totalTokens > 0 ? Math.round((completionTokens / totalTokens) * 100) : 0,
      totalOperations,
      automationRuns,
      rows,
    };
  }, [auditLogs, messages, automations, models, settings.defaultModelId]);

  const budgetPct =
    settings.monthlyBudgetCapUsd > 0
      ? Math.round((settings.currentMonthSpendUsd / settings.monthlyBudgetCapUsd) * 100)
      : 0;

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      <div>
        <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-semibold uppercase tracking-wider">
          <BarChart3 className="w-4 h-4" />
          <span>Workspace Telemetry</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
          Usage & Cost Dashboard
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Live counts computed directly from your Audit Ledger, Chat Workbench turns, and Automation executions.
        </p>
      </div>

      {/* Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white/80 dark:bg-[#0c121e]/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 space-y-2 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center justify-between">
            <span>Monthly Spend</span>
            <Coins className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            ${settings.currentMonthSpendUsd.toFixed(2)}
          </div>
          <div className="text-xs text-slate-500">
            Cap: ${settings.monthlyBudgetCapUsd.toFixed(2)} ({budgetPct}%)
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800/80 h-1.5 rounded-full overflow-hidden">
            <div
              className={`h-full ${budgetPct > 80 ? 'bg-amber-500' : 'bg-gradient-to-r from-indigo-500 to-violet-500'}`}
              style={{ width: `${Math.min(budgetPct, 100)}%` }}
            />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white/80 dark:bg-[#0c121e]/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 space-y-2 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center justify-between">
            <span>Workspace Operations</span>
            <Cpu className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {analytics.totalOperations}
          </div>
          <div className="text-xs text-slate-500 font-mono">
            {auditLogs.length} audited · {analytics.automationRuns} pipeline runs
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white/80 dark:bg-[#0c121e]/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 space-y-2 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center justify-between">
            <span>Session Tokens</span>
            <Layers className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {analytics.totalTokens >= 1000
              ? `${(analytics.totalTokens / 1000).toFixed(1)}K`
              : analytics.totalTokens}
          </div>
          <div className="text-xs text-slate-500 font-mono">
            {analytics.promptPct}% input · {analytics.completionPct}% output
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white/80 dark:bg-[#0c121e]/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 space-y-2 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500 uppercase flex items-center justify-between">
            <span>Average Latency</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {analytics.avgLatency}ms
          </div>
          <div className="text-xs text-slate-500 font-mono">
            P95: {analytics.p95Latency}ms across {auditLogs.length} ops
          </div>
        </div>
      </div>

      {/* Model Breakdown Table */}
      <div className="bg-white/80 dark:bg-[#0c121e]/80 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-200/80 dark:border-slate-800/80 font-semibold text-xs text-slate-900 dark:text-slate-100">
          Configured Models & Session Activity
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800/80 font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4">Model Name</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4 text-right">Requests / Ops</th>
                <th className="py-3 px-4 text-right">Session Tokens</th>
                <th className="py-3 px-4 text-right">Avg Latency</th>
                <th className="py-3 px-4 text-right">Est. Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
              {analytics.rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-sans font-semibold text-slate-900 dark:text-slate-100">{row.name}</td>
                  <td className="py-3 px-4 text-slate-500 font-sans">{row.provider}</td>
                  <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300">{row.requests}</td>
                  <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300">{row.tokens}</td>
                  <td className="py-3 px-4 text-right text-slate-500">{row.latency}</td>
                  <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-slate-100">{row.cost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
