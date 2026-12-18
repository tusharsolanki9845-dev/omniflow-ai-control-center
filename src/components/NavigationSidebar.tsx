import React from 'react';
import {
  Cpu,
  Terminal,
  ShieldCheck,
  FolderLock,
  Workflow,
  ScrollText,
  BarChart3,
  Sliders,
  Radio,
  FolderGit2,
  X,
  Download,
  Keyboard,
  Bell,
} from 'lucide-react';
import { Connection, LocalDeviceAgentConfig } from '../types';
import { SystemResourceWidget } from './SystemResourceWidget';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  projectsCount: number;
  pendingApprovalsCount: number;
  connections: Connection[];
  localAgent: LocalDeviceAgentConfig;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
  onOpenBackupModal?: () => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
}

export const NavigationSidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  projectsCount,
  pendingApprovalsCount,
  connections,
  localAgent,
  isOpenMobile = false,
  onCloseMobile,
  onOpenSettings,
  onOpenShortcuts,
  onOpenBackupModal,
  unreadNotificationsCount = 0,
  onOpenNotifications,
}) => {
  const activeConnectorsCount = connections.filter((c) => c.status === 'connected').length;

  const navItems = [
    { id: 'projects', label: 'Portfolio & AI Hub', icon: FolderGit2, badge: `${projectsCount} ${projectsCount === 1 ? 'Repo' : 'Repos'}` },
    { id: 'actions', label: 'Universal Console', icon: Terminal, badge: null },
    { id: 'chat', label: 'Model Gateway', icon: Cpu, badge: null },
    {
      id: 'approvals',
      label: 'Approval Queue',
      icon: ShieldCheck,
      badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : null,
      isAlert: true,
    },
    {
      id: 'connectors',
      label: 'Connectors & MCP',
      icon: Radio,
      badge: `${activeConnectorsCount}/${connections.length}`,
    },
    { id: 'files', label: 'Local Agent & Files', icon: FolderLock, badge: null },
    { id: 'automations', label: 'Automations', icon: Workflow, badge: null },
    { id: 'audit', label: 'Audit Ledger', icon: ScrollText, badge: null },
    { id: 'usage', label: 'Usage & Spend', icon: BarChart3, badge: null },
    { id: 'settings', label: 'Gateway Settings', icon: Sliders, badge: null },
  ];

  const handleNavClick = (id: string) => {
    if (id === 'settings') {
      onOpenSettings();
    } else {
      setActiveTab(id);
    }
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const sidebarContent = (
    <>
      <div className="space-y-4">
        {/* Mobile Header Close row */}
        <div className="flex md:hidden items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
            OmniFlow Navigation
          </span>
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation list */}
        <div className="space-y-1">
          <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            Workspace
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs border border-slate-200 dark:border-slate-700 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge !== null && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded ${
                      item.isAlert
                        ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400 font-bold'
                        : 'text-slate-500 dark:text-slate-400 bg-slate-200/60 dark:bg-slate-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {/* Global Notifications Trigger Button */}
          {onOpenNotifications && (
            <button
              onClick={() => {
                onOpenNotifications();
                if (onCloseMobile) onCloseMobile();
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50 rounded-lg transition-colors group mt-1"
            >
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-slate-400 group-hover:text-amber-500 transition-colors" />
                <span>Notifications</span>
              </div>
              <div className="flex items-center gap-1.5">
                {unreadNotificationsCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono rounded-full bg-rose-500 text-white animate-pulse">
                    {unreadNotificationsCount}
                  </span>
                )}
                <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white dark:bg-slate-800 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  N
                </kbd>
              </div>
            </button>
          )}

          {/* Keyboard Shortcuts Trigger Button */}
          {onOpenShortcuts && (
            <button
              onClick={() => {
                onOpenShortcuts();
                if (onCloseMobile) onCloseMobile();
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50 rounded-lg transition-colors group mt-1"
            >
              <div className="flex items-center gap-2.5">
                <Keyboard className="w-4 h-4 text-slate-400 group-hover:text-indigo-500 transition-colors" />
                <span>Shortcuts</span>
              </div>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white dark:bg-slate-800 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                ?
              </kbd>
            </button>
          )}
        </div>
      </div>

      {/* Footer: Live System Telemetry & Workspace Backup */}
      <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
        <SystemResourceWidget localAgent={localAgent} />

        {onOpenBackupModal && (
          <button
            onClick={() => {
              onOpenBackupModal();
              if (onCloseMobile) onCloseMobile();
            }}
            className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-900 text-white dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 border border-slate-700 text-xs font-semibold transition-colors shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <Download className="w-3.5 h-3.5 text-indigo-400" />
              <span>Backup & Export</span>
            </div>
            <span className="text-[10px] font-mono bg-indigo-600 px-1.5 py-0.5 rounded">JSON</span>
          </button>
        )}
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 border-r border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-[#0b101b]/70 backdrop-blur-xl flex-col justify-between p-3.5 min-h-[calc(100vh-3.5rem)] select-none">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 md:hidden bg-slate-950/80 backdrop-blur-md flex animate-in fade-in duration-150">
          <div className="w-72 bg-white/95 dark:bg-[#0b101b]/95 backdrop-blur-2xl h-full p-4 flex flex-col justify-between border-r border-slate-200/80 dark:border-slate-800/80 shadow-2xl overflow-y-auto animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
          <div className="flex-1" onClick={onCloseMobile} />
        </div>
      )}
    </>
  );
};
