import React, { useRef, useState } from 'react';
import { Download, ExternalLink, Github, Loader2, PackageCheck, Upload, X } from 'lucide-react';
import type { OmniFlowState } from '../services/store';

interface WorkspaceBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: OmniFlowState;
  accountLabel: string;
  onRestoreBackup: (backup: Partial<OmniFlowState>) => void;
}

const REPOSITORY_URL = 'https://github.com/tusharsolanki9845-dev/omniflow-ai-control-center';

export const WorkspaceBackupModal: React.FC<WorkspaceBackupModalProps> = ({
  isOpen,
  onClose,
  state,
  accountLabel,
  onRestoreBackup,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [downloadingSource, setDownloadingSource] = useState(false);

  if (!isOpen) return null;

  const downloadJson = (filename: string, payload: unknown) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportWorkspace = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      account: accountLabel,
      version: '2.0',
      projects: state.projects,
      automations: state.automations,
      connections: state.connections,
      actions: state.actions,
      auditLogs: state.auditLogs,
      gatewaySettings: state.gatewaySettings,
      messages: state.messages,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`omniflow-workspace-${stamp}.json`, snapshot);
    setStatusMsg({
      kind: 'ok',
      text: `Exported ${state.projects.length} project(s), ${state.automations.length} pipeline(s), and ${state.auditLogs.length} audit record(s).`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<OmniFlowState>;
      if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.projects) && !Array.isArray(parsed.automations))) {
        setStatusMsg({ kind: 'err', text: 'Invalid backup file. Select an OmniFlow workspace JSON export.' });
        return;
      }
      onRestoreBackup(parsed);
      setStatusMsg({
        kind: 'ok',
        text: `Restored workspace from "${file.name}".`,
      });
    } catch {
      setStatusMsg({ kind: 'err', text: 'Could not read that JSON file.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadSourceBundle = async () => {
    setDownloadingSource(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/project/bundle');
      if (!res.ok) throw new Error('Source bundle unavailable');
      const data = await res.json();
      downloadJson(`omniflow-source-bundle-${new Date().toISOString().slice(0, 10)}.json`, data);
      setStatusMsg({
        kind: 'ok',
        text: `Downloaded source bundle (${data.fileCount ?? 0} files · ${data.totalKb ?? 0} KB).`,
      });
    } catch {
      setStatusMsg({ kind: 'err', text: 'Could not download live source bundle from server.' });
    } finally {
      setDownloadingSource(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-xs sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-backup-title"
        className="w-full max-w-xl space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <PackageCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 id="workspace-backup-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Workspace Backup & Export
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Account: {accountLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {statusMsg && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              statusMsg.kind === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleExportWorkspace}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-semibold text-white hover:bg-indigo-500 shadow-xs"
          >
            <Download className="h-4 w-4" />
            <span>Export Workspace JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Upload className="h-4 w-4" />
            <span>Restore from Backup JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
          <div className="font-semibold text-slate-800 dark:text-slate-200">Source Code & Self-Hosting</div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadSourceBundle}
              disabled={downloadingSource}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {downloadingSource ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>Download Source Bundle</span>
            </button>

            <a
              href={REPOSITORY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
            >
              <Github className="h-3.5 w-3.5" />
              <span>GitHub Repo</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
            {`# Required for hosted deployment\nGEMINI_API_KEY=...       # Enables live Gemini AI & transcription\nFIREBASE_PROJECT_ID=...   # Optional Firebase ID token auth\nVITE_FIREBASE_*=...       # Optional OAuth providers`}
          </pre>
        </div>

        <div className="flex justify-end border-t border-slate-200 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
