import React from 'react';
import { Sparkles, AlertTriangle, Search, Menu, Bell, Download, LogOut } from 'lucide-react';
import { ThemeSelectorButton } from './ThemeSelectorButton';
import { ThemeMode, ThemeScheduleConfig } from '../types';

interface TopBarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  pendingApprovalsCount: number;
  isDarkMode: boolean;
  themeConfig?: ThemeScheduleConfig;
  nextTransitionText?: string;
  unreadNotificationsCount?: number;
  onSetThemeMode?: (mode: ThemeMode) => void;
  onOpenThemeScheduler?: () => void;
  onToggleMobileMenu?: () => void;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  onOpenShortcuts?: () => void;
  onOpenBackupModal?: () => void;
  onOpenNotifications?: () => void;
  signedInUser: string;
  onSignOut: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  setActiveTab,
  pendingApprovalsCount,
  isDarkMode,
  themeConfig,
  nextTransitionText = '',
  unreadNotificationsCount = 0,
  onSetThemeMode,
  onOpenThemeScheduler,
  onToggleMobileMenu,
  onOpenSettings,
  onOpenCommandPalette,
  onOpenBackupModal,
  onOpenNotifications,
  signedInUser,
  onSignOut,
}) => {
  return (
    <header className="h-14 border-b border-slate-200/80 dark:border-slate-800/80 glass-surface sticky top-0 z-40 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 transition-colors select-none overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.02)] dark:shadow-[0_4px_20px_-4px_rgba(0,0,0,0.4)]">
      {/* Zone 1: Mobile Menu Toggle + Brand */}
      <div className="flex items-center gap-2 shrink-0">
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            className="md:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
            aria-label="Toggle mobile menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('projects');
          }}
          className="flex items-center gap-2 whitespace-nowrap group"
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-500 text-white flex items-center justify-center font-bold shadow-xs shadow-indigo-500/25 ring-1 ring-white/20 transition-transform group-hover:scale-105">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <span className="text-base font-bold tracking-tight bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 dark:from-white dark:via-slate-100 dark:to-indigo-200 bg-clip-text text-transparent">
            OmniFlow
          </span>
        </a>
      </div>

      {/* Zone 2: Clean Core Navigation Links */}
      <nav className="hidden lg:flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
        <button
          onClick={() => setActiveTab('projects')}
          className={`whitespace-nowrap transition-colors hover:text-slate-900 dark:hover:text-slate-100 py-1 ${
            activeTab === 'projects' ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : ''
          }`}
        >
          Portfolio
        </button>
        <button
          onClick={() => setActiveTab('actions')}
          className={`whitespace-nowrap transition-colors hover:text-slate-900 dark:hover:text-slate-100 py-1 ${
            activeTab === 'actions' ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : ''
          }`}
        >
          Console
        </button>
        <button
          onClick={() => setActiveTab('chat')}
          className={`whitespace-nowrap transition-colors hover:text-slate-900 dark:hover:text-slate-100 py-1 ${
            activeTab === 'chat' ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : ''
          }`}
        >
          AI Chat
        </button>
        <button
          onClick={() => setActiveTab('approvals')}
          className={`flex items-center gap-1 whitespace-nowrap transition-colors hover:text-slate-900 dark:hover:text-slate-100 py-1 ${
            activeTab === 'approvals' ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : ''
          }`}
        >
          <span>Approvals</span>
          {pendingApprovalsCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 rounded-full tabular-nums">
              {pendingApprovalsCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`hidden xl:inline whitespace-nowrap transition-colors hover:text-slate-900 dark:hover:text-slate-100 py-1 ${
            activeTab === 'audit' ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : ''
          }`}
        >
          Audit Ledger
        </button>
      </nav>

      {/* Zone 3: Focused Right Controls (always fits cleanly without horizontal clipping) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          onClick={onOpenCommandPalette}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors border border-slate-200 dark:border-slate-700/60"
        >
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden sm:inline px-1 py-0.5 text-[10px] font-mono bg-white dark:bg-slate-900 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300">
            ⌘K
          </kbd>
        </button>

        {onOpenBackupModal && (
          <button
            onClick={onOpenBackupModal}
            title="Backup & Export Workspace"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/80 rounded-lg transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-indigo-500" />
            <span className="hidden xl:inline">Backup</span>
          </button>
        )}

        {onOpenNotifications && (
          <button
            onClick={onOpenNotifications}
            title="Global Notifications"
            className="relative flex items-center justify-center w-8 h-8 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors border border-slate-200 dark:border-slate-700/60"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 bg-rose-600 text-white rounded-full text-[9px] font-bold font-mono flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-xs">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>
        )}

        {pendingApprovalsCount > 0 && (
          <button
            onClick={() => setActiveTab('approvals')}
            className="hidden xl:inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800/80 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors whitespace-nowrap"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{pendingApprovalsCount} Review</span>
          </button>
        )}

        {themeConfig && onSetThemeMode && onOpenThemeScheduler && (
          <ThemeSelectorButton
            config={themeConfig}
            isDark={isDarkMode}
            nextTransitionText={nextTransitionText}
            onSetMode={onSetThemeMode}
            onOpenSchedulerModal={onOpenThemeScheduler}
          />
        )}

        <button
          onClick={onOpenSettings}
          className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-gradient-to-r dark:from-indigo-600 dark:to-violet-600 dark:hover:from-indigo-500 dark:hover:to-violet-500 rounded-lg transition-all whitespace-nowrap shadow-xs"
        >
          Gateway
        </button>

        <button
          type="button"
          onClick={onSignOut}
          aria-label={`Sign out ${signedInUser}`}
          title={`Signed in as ${signedInUser} (click to sign out)`}
          className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
