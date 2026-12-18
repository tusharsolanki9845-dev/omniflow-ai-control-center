import React, { useState, useEffect } from 'react';
import {
  Activity,
  HardDrive,
  Cpu,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';
import { LocalDeviceAgentConfig } from '../types';
import { authenticatedFetch } from '../services/firebaseAuthService';

interface SystemResourceWidgetProps {
  localAgent: LocalDeviceAgentConfig;
}

interface LiveMetrics {
  cpuPct: number;
  memory: {
    usedMb: number;
    totalMb: number;
    freeMb: number;
    percent: number;
  };
  process: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
  };
  system: {
    cores: number;
    platform: string;
    uptimeSeconds: number;
    loadAvg: number[];
  };
  agent: {
    status: string;
    tunnel: string;
    port: number;
    latencyMs: number;
    allowedDirsCount: number;
  };
}

export const SystemResourceWidget: React.FC<SystemResourceWidgetProps> = ({ localAgent }) => {
  const [metrics, setMetrics] = useState<LiveMetrics | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [telemetryOffline, setTelemetryOffline] = useState<boolean>(false);

  useEffect(() => {
    let active = true;

    const fetchMetrics = async () => {
      try {
        const res = await authenticatedFetch('/api/system/metrics');
        const isJson = res.headers.get('content-type')?.includes('application/json');
        if (!active) return;
        if (res.ok && isJson) {
          const data: LiveMetrics = await res.json();
          setMetrics(data);
          setTelemetryOffline(false);
          setCpuHistory((prev) => [...prev.slice(-9), data.cpuPct]);
        } else {
          setTelemetryOffline(true);
        }
      } catch {
        if (active) setTelemetryOffline(true);
      }
    };

    void fetchMetrics();
    const timer = setInterval(() => void fetchMetrics(), 15_000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const formatUptime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${s}s`;
  };

  const cpuPct = metrics?.cpuPct ?? localAgent.cpuUsagePct;
  const ramUsedMb = metrics?.memory.usedMb ?? localAgent.memoryUsageMb;
  const ramPct = metrics?.memory.percent ?? 0;
  const cores = metrics?.system.cores ?? 0;

  return (
    <div className="p-3 rounded-xl bg-white/80 dark:bg-[#0f172a]/70 backdrop-blur-md border border-slate-200/80 dark:border-slate-800/80 text-xs shadow-xs hover:border-indigo-500/30 space-y-2.5 transition-all">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
          <Activity className={`w-3.5 h-3.5 ${telemetryOffline ? 'text-amber-500' : 'text-indigo-500'}`} />
          <span>Local Agent Host</span>
        </div>

        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 p-0.5 rounded transition-colors"
          title={isExpanded ? 'Collapse telemetry view' : 'Expand detailed system telemetry'}
        >
          <span
            className={`text-[10px] font-medium font-mono tabular-nums ${
              telemetryOffline ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {telemetryOffline ? 'Paused' : `${metrics?.agent.latencyMs ?? 1}ms`}
          </span>
          {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
        </button>
      </div>

      <div className="space-y-2 font-mono text-[11px]">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1 text-[10px] text-slate-500">
              <Cpu className="w-3 h-3 text-slate-400" />
              <span>CPU</span>
            </span>
            <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {cpuPct}%
              {cores > 0 && <span className="text-[10px] text-slate-400 font-normal ml-1">({cores}C)</span>}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
            <div
              style={{ width: `${Math.min(100, Math.max(4, cpuPct))}%` }}
              className={`h-full rounded-full transition-all duration-300 ${
                cpuPct >= 80 ? 'bg-rose-500' : cpuPct >= 50 ? 'bg-amber-500' : 'bg-indigo-600 dark:bg-indigo-500'
              }`}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1 text-[10px] text-slate-500">
              <HardDrive className="w-3 h-3 text-slate-400" />
              <span>RAM</span>
            </span>
            <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {ramUsedMb}MB
              {ramPct > 0 && <span className="text-[10px] text-slate-400 font-normal ml-1">({ramPct}%)</span>}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
            <div
              style={{ width: `${Math.min(100, Math.max(6, ramPct))}%` }}
              className={`h-full rounded-full transition-all duration-300 ${
                ramPct >= 85 ? 'bg-rose-500' : ramPct >= 65 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
          </div>
        </div>
      </div>

      {cpuHistory.length > 0 && (
        <div className="pt-1 flex items-end justify-between gap-1 h-5 border-t border-slate-100 dark:border-slate-800/80">
          <span className="text-[9px] text-slate-400 font-mono tracking-tighter uppercase">Live</span>
          <div className="flex items-end gap-1 h-4 flex-1 justify-end">
            {cpuHistory.map((val, idx) => {
              const barHeight = Math.max(3, Math.min(16, (val / 100) * 16));
              return (
                <div
                  key={idx}
                  style={{ height: `${barHeight}px` }}
                  title={`CPU: ${val}%`}
                  className={`w-1.5 rounded-xs transition-all duration-200 ${
                    val >= 80 ? 'bg-rose-500' : val >= 50 ? 'bg-amber-400' : 'bg-indigo-400 dark:bg-indigo-500'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}

      {isExpanded && metrics && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-[10px] font-mono animate-in fade-in duration-150">
          <div className="flex items-center justify-between text-slate-500">
            <span>Gateway:</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              127.0.0.1:{metrics.agent.port}
            </span>
          </div>

          <div className="flex items-center justify-between text-slate-500">
            <span>Process Heap:</span>
            <span className="text-slate-800 dark:text-slate-200 tabular-nums">
              {metrics.process.heapUsedMb} MB / {metrics.process.heapTotalMb} MB
            </span>
          </div>

          <div className="flex items-center justify-between text-slate-500">
            <span>System RSS:</span>
            <span className="text-slate-800 dark:text-slate-200 tabular-nums">{metrics.process.rssMb} MB</span>
          </div>

          <div className="flex items-center justify-between text-slate-500">
            <span>Uptime:</span>
            <span className="text-slate-800 dark:text-slate-200 tabular-nums">
              {formatUptime(metrics.system.uptimeSeconds)}
            </span>
          </div>

          <div className="flex items-center justify-between text-slate-500">
            <span>Allowed Dirs:</span>
            <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
              {localAgent.allowedDirectories?.length || metrics.agent.allowedDirsCount} allowed
            </span>
          </div>

          <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[10px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
            <span className="truncate">Sandbox isolation enforced</span>
          </div>
        </div>
      )}
    </div>
  );
};
