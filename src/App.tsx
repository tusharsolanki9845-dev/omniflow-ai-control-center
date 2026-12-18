/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useState, useEffect } from 'react';
import type { User } from 'firebase/auth';
import { useOmniFlowStore } from './services/store';
import {
  getFirebaseAuthErrorMessage,
  isFirebaseAuthConfigured,
  signOutAppUser,
  subscribeToAppAuth,
} from './services/firebaseAuthService';
import { signOutGoogleDrive } from './services/googleDriveService';
import { SignInScreen, type LocalAccountInput } from './components/SignInScreen';
import { TopBar } from './components/TopBar';
import { NavigationSidebar } from './components/NavigationSidebar';
import { ProjectsHubView } from './components/ProjectsHubView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { NotificationToastContainer } from './components/NotificationToastContainer';
import { useAutoTheme } from './hooks/useAutoTheme';
import { FolderGit2, Terminal, Cpu, ShieldCheck, Menu } from 'lucide-react';

const ChatWorkbench = lazy(() =>
  import('./components/ChatWorkbench').then((m) => ({ default: m.ChatWorkbench }))
);
const UniversalActionConsole = lazy(() =>
  import('./components/UniversalActionConsole').then((m) => ({ default: m.UniversalActionConsole }))
);
const ApprovalQueue = lazy(() =>
  import('./components/ApprovalQueue').then((m) => ({ default: m.ApprovalQueue }))
);
const ConnectorRegistry = lazy(() =>
  import('./components/ConnectorRegistry').then((m) => ({ default: m.ConnectorRegistry }))
);
const LocalAgentView = lazy(() =>
  import('./components/LocalAgentView').then((m) => ({ default: m.LocalAgentView }))
);
const AutomationsView = lazy(() =>
  import('./components/AutomationsView').then((m) => ({ default: m.AutomationsView }))
);
const AuditLogView = lazy(() =>
  import('./components/AuditLogView').then((m) => ({ default: m.AuditLogView }))
);
const UsageAnalyticsView = lazy(() =>
  import('./components/UsageAnalyticsView').then((m) => ({ default: m.UsageAnalyticsView }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const ThemeSchedulerModal = lazy(() =>
  import('./components/ThemeSchedulerModal').then((m) => ({ default: m.ThemeSchedulerModal }))
);
const AndroidApkModal = lazy(() =>
  import('./components/AndroidApkModal').then((m) => ({ default: m.AndroidApkModal }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./components/KeyboardShortcutsModal').then((m) => ({ default: m.KeyboardShortcutsModal }))
);
const GitHubUploadModal = lazy(() =>
  import('./components/GitHubUploadModal').then((m) => ({ default: m.GitHubUploadModal }))
);
const VercelDeployModal = lazy(() =>
  import('./components/VercelDeployModal').then((m) => ({ default: m.VercelDeployModal }))
);
const NetlifyDeployModal = lazy(() =>
  import('./components/NetlifyDeployModal').then((m) => ({ default: m.NetlifyDeployModal }))
);
const NotificationCenterModal = lazy(() =>
  import('./components/NotificationCenterModal').then((m) => ({ default: m.NotificationCenterModal }))
);
const GoogleDriveUploadModal = lazy(() =>
  import('./components/GoogleDriveUploadModal').then((m) => ({ default: m.GoogleDriveUploadModal }))
);

const LOCAL_WORKSPACE_STORAGE_KEY = 'omniflow_local_workspace_active';
const LOCAL_ACCOUNT_STORAGE_KEY = 'omniflow_local_account_v1';

type AppUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [localAccount, setLocalAccount] = useState<LocalAccountInput | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem(LOCAL_ACCOUNT_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as LocalAccountInput;
      if (localStorage.getItem(LOCAL_WORKSPACE_STORAGE_KEY) === 'true') {
        return { uid: 'local-workspace', email: 'local@workspace', displayName: 'Local Operator' };
      }
    } catch {
      // Ignore storage error
    }
    return null;
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const isConfigured = isFirebaseAuthConfigured();

  useEffect(() => {
    if (!isConfigured) {
      setAuthLoading(false);
      return;
    }

    return subscribeToAppAuth(
      (currentUser) => {
        setUser(currentUser);
        setAuthError(null);
        setAuthLoading(false);
      },
      (error) => {
        setAuthError(getFirebaseAuthErrorMessage(error));
        setAuthLoading(false);
      }
    );
  }, [isConfigured]);

  const handleContinueLocalWorkspace = (account?: LocalAccountInput) => {
    const resolved: LocalAccountInput = account ?? {
      uid: 'local-workspace',
      email: 'local@workspace',
      displayName: 'Local Operator',
    };
    try {
      localStorage.setItem(LOCAL_WORKSPACE_STORAGE_KEY, 'true');
      localStorage.setItem(LOCAL_ACCOUNT_STORAGE_KEY, JSON.stringify(resolved));
    } catch {
      // Ignore storage write restriction
    }
    setLocalAccount(resolved);
  };

  const handleSignOut = async () => {
    try {
      await signOutGoogleDrive();
    } catch (error) {
      console.error('Google Drive sign-out failed:', error instanceof Error ? error.name : 'UnknownError');
    }
    try {
      localStorage.removeItem(LOCAL_WORKSPACE_STORAGE_KEY);
      localStorage.removeItem(LOCAL_ACCOUNT_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    setLocalAccount(null);
    await signOutAppUser();
  };

  if (authLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-sm text-slate-300" role="status">
        Checking sign-in...
      </main>
    );
  }

  const activeUser: AppUser | null = user
    ? { uid: user.uid, email: user.email, displayName: user.displayName }
    : localAccount;

  if (!activeUser) {
    return (
      <SignInScreen
        isConfigured={isConfigured}
        authError={authError}
        onContinueLocalWorkspace={handleContinueLocalWorkspace}
      />
    );
  }

  return <AuthenticatedApp key={activeUser.uid} user={activeUser} onSignOut={handleSignOut} />;
}

function ViewFallback() {
  return (
    <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
      Loading workspace module…
    </div>
  );
}

function AuthenticatedApp({ user, onSignOut }: { user: AppUser; onSignOut: () => void }) {
  const {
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
    deleteProject,
    importProjects,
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
  } = useOmniFlowStore(user.uid);

  const [activeTab, setActiveTab] = useState<string>('projects');
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isThemeSchedulerOpen, setIsThemeSchedulerOpen] = useState<boolean>(false);
  const [isApkModalOpen, setIsApkModalOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState<boolean>(false);
  const [isVercelModalOpen, setIsVercelModalOpen] = useState<boolean>(false);
  const [isNetlifyModalOpen, setIsNetlifyModalOpen] = useState<boolean>(false);
  const [isGoogleDriveModalOpen, setIsGoogleDriveModalOpen] = useState<boolean>(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [liveAgentMetrics, setLiveAgentMetrics] = useState(state.localAgent);

  // Refresh live OS/gateway telemetry when opening Local Agent view
  useEffect(() => {
    if (activeTab !== 'files') return;
    let active = true;
    fetch('/api/system/metrics')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setLiveAgentMetrics((prev) => ({
          ...prev,
          status: data.agent?.status === 'connected' ? 'connected' : prev.status,
          tunnelEndpoint: data.agent?.tunnel || prev.tunnelEndpoint,
          port: data.agent?.port || prev.port,
          cpuUsagePct: typeof data.cpuPct === 'number' ? data.cpuPct : prev.cpuUsagePct,
          memoryUsageMb: typeof data.process?.rssMb === 'number' ? data.process.rssMb : prev.memoryUsageMb,
          uptimeSeconds: typeof data.system?.uptimeSeconds === 'number' ? data.system.uptimeSeconds : prev.uptimeSeconds,
        }));
      })
      .catch(() => {
        // Keep stored metrics cleanly
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  // Auto-Theme Scheduler
  const {
    config: themeConfig,
    isDark: isDarkMode,
    nextTransitionText,
    setMode: setThemeMode,
    updateConfig: updateThemeConfig,
  } = useAutoTheme();

  // Global Keyboard Shortcuts (⌘K, ?, 1-9, T, S, A)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInputActive =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        (activeEl as HTMLElement)?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (!isInputActive && (e.key === '?' || (e.shiftKey && e.key === '/'))) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
        return;
      }

      if (
        !isInputActive &&
        !isShortcutsOpen &&
        !isCommandPaletteOpen &&
        !isSettingsOpen &&
        !isThemeSchedulerOpen &&
        !isApkModalOpen
      ) {
        const tabMap: Record<string, string> = {
          '1': 'projects',
          '2': 'actions',
          '3': 'chat',
          '4': 'approvals',
          '5': 'connectors',
          '6': 'files',
          '7': 'automations',
          '8': 'audit',
          '9': 'usage',
        };

        if (tabMap[e.key]) {
          e.preventDefault();
          setActiveTab(tabMap[e.key]);
          return;
        }

        if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsThemeSchedulerOpen(true);
          return;
        }

        if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsSettingsOpen(true);
          return;
        }

        if (e.key.toLowerCase() === 'a' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsApkModalOpen(true);
          return;
        }

        if (e.key.toLowerCase() === 'v' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsVercelModalOpen(true);
          return;
        }

        if (e.key.toLowerCase() === 'l' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsNetlifyModalOpen(true);
          return;
        }

        if (e.key.toLowerCase() === 'g' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsGitHubModalOpen(true);
          return;
        }

        if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsNotificationsOpen((prev) => !prev);
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isShortcutsOpen,
    isCommandPaletteOpen,
    isSettingsOpen,
    isThemeSchedulerOpen,
    isApkModalOpen,
    isVercelModalOpen,
    isGitHubModalOpen,
    isNotificationsOpen,
  ]);

  const pendingApprovalsCount = state.actions.filter(
    (a) => a.status === 'pending_approval'
  ).length;

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#080c14] text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors relative selection:bg-indigo-500/25 overflow-x-hidden">
      <div className="fixed inset-0 pointer-events-none z-0 modern-grid-bg opacity-40 dark:opacity-25" />
      <div className="fixed -top-48 left-1/2 -translate-x-1/2 w-[850px] h-[400px] bg-gradient-to-b from-indigo-500/12 dark:from-indigo-600/18 via-violet-500/5 to-transparent rounded-full blur-3xl pointer-events-none z-0" />

      <TopBar
        signedInUser={user.email || user.displayName || 'account'}
        onSignOut={onSignOut}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        pendingApprovalsCount={pendingApprovalsCount}
        isDarkMode={isDarkMode}
        themeConfig={themeConfig}
        nextTransitionText={nextTransitionText}
        onSetThemeMode={setThemeMode}
        onOpenThemeScheduler={() => setIsThemeSchedulerOpen(true)}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        onOpenApkModal={() => setIsApkModalOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onOpenGitHubUpload={() => setIsGitHubModalOpen(true)}
        onOpenVercelDeploy={() => setIsVercelModalOpen(true)}
        onOpenNetlifyDeploy={() => setIsNetlifyModalOpen(true)}
        onOpenGoogleDrive={() => setIsGoogleDriveModalOpen(true)}
        unreadNotificationsCount={state.notifications.filter((n) => !n.read).length}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
      />

      <div className="flex-1 flex overflow-hidden">
        <NavigationSidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          projectsCount={state.projects.length}
          pendingApprovalsCount={pendingApprovalsCount}
          connections={state.connections}
          localAgent={liveAgentMetrics}
          isOpenMobile={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenApkModal={() => setIsApkModalOpen(true)}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
          onOpenGitHubUpload={() => setIsGitHubModalOpen(true)}
          onOpenVercelDeploy={() => setIsVercelModalOpen(true)}
          onOpenNetlifyDeploy={() => setIsNetlifyModalOpen(true)}
          onOpenGoogleDrive={() => setIsGoogleDriveModalOpen(true)}
          unreadNotificationsCount={state.notifications.filter((n) => !n.read).length}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
        />

        <main className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-950/50 min-h-[calc(100vh-3.5rem)] pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
          <Suspense fallback={<ViewFallback />}>
            {activeTab === 'projects' && (
              <ProjectsHubView
                projects={state.projects}
                onToggleTask={toggleProjectTask}
                onAddProject={addProject}
                onDeleteProject={deleteProject}
                onImportProjects={importProjects}
                onOpenGitHubUpload={() => setIsGitHubModalOpen(true)}
                onOpenApkModal={() => setIsApkModalOpen(true)}
                onOpenVercelDeploy={() => setIsVercelModalOpen(true)}
                onOpenNetlifyDeploy={() => setIsNetlifyModalOpen(true)}
              />
            )}

            {activeTab === 'chat' && (
              <ChatWorkbench
                models={state.models}
                messages={state.messages}
                connections={state.connections}
                onSendMessage={sendChatMessage}
                onClearMessages={clearMessages}
                onOpenApprovals={() => setActiveTab('approvals')}
              />
            )}

            {activeTab === 'actions' && (
              <UniversalActionConsole
                planSteps={state.currentPlanSteps}
                onGeneratePlan={generatePlanFromIntent}
                onExecuteStep={executePlanStep}
                onOpenApprovals={() => setActiveTab('approvals')}
              />
            )}

            {activeTab === 'approvals' && (
              <ApprovalQueue
                actions={state.actions}
                onApprove={approveAction}
                onReject={rejectAction}
                onBatchApprove={batchApproveActions}
                onBatchReject={batchRejectActions}
              />
            )}

            {activeTab === 'connectors' && (
              <ConnectorRegistry
                connections={state.connections}
                onTestConnection={testConnection}
                onToggleConnection={toggleConnection}
                onAddConnection={addConnection}
                onOpenGoogleDrive={() => setIsGoogleDriveModalOpen(true)}
              />
            )}

            {activeTab === 'files' && (
              <LocalAgentView
                files={state.localFiles}
                agentConfig={liveAgentMetrics}
              />
            )}

            {activeTab === 'automations' && (
              <AutomationsView
                automations={state.automations}
                onToggle={toggleAutomation}
                onTrigger={triggerAutomation}
                onAddAutomation={addAutomation}
                onDeleteAutomation={deleteAutomation}
              />
            )}

            {activeTab === 'audit' && (
              <AuditLogView
                logs={state.auditLogs}
                onOpenGoogleDrive={() => setIsGoogleDriveModalOpen(true)}
              />
            )}

            {activeTab === 'usage' && (
              <UsageAnalyticsView
                settings={state.gatewaySettings}
                models={state.models}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< md) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/85 dark:bg-[#0b101b]/90 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800/80 px-3 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] flex items-center justify-around text-[10px] font-medium text-slate-500 dark:text-slate-400 select-none shadow-lg shadow-black/5">
        <button
          onClick={() => setActiveTab('projects')}
          className={`flex flex-col items-center gap-1 p-1 rounded-xl transition-colors ${
            activeTab === 'projects'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <FolderGit2 className="w-4 h-4" />
          <span>Projects</span>
        </button>

        <button
          onClick={() => setActiveTab('actions')}
          className={`flex flex-col items-center gap-1 p-1 rounded-xl transition-colors ${
            activeTab === 'actions'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Terminal className="w-4 h-4" />
          <span>Console</span>
        </button>

        <button
          onClick={() => setActiveTab('chat')}
          className={`flex flex-col items-center gap-1 p-1 rounded-xl transition-colors ${
            activeTab === 'chat'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Cpu className="w-4 h-4" />
          <span>Chat</span>
        </button>

        <button
          onClick={() => setActiveTab('approvals')}
          className={`relative flex flex-col items-center gap-1 p-1 rounded-xl transition-colors ${
            activeTab === 'approvals'
              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
              : 'hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Approvals</span>
          {pendingApprovalsCount > 0 && (
            <span className="absolute top-0 right-1 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />
          )}
        </button>

        <button
          onClick={() => setIsMobileMenuOpen(true)}
          className="flex flex-col items-center gap-1 p-1 rounded-xl transition-colors hover:text-slate-900 dark:hover:text-slate-200"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </nav>

      <Suspense fallback={null}>
        {isSettingsOpen && (
          <SettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            settings={state.gatewaySettings}
            models={state.models}
            onUpdate={updateGatewaySettings}
            onReset={resetToDefaults}
          />
        )}

        {isCommandPaletteOpen && (
          <CommandPaletteModal
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            projects={state.projects}
            auditLogs={state.auditLogs}
            messages={state.messages}
            onNavigate={(tab) => setActiveTab(tab)}
            onRunScenario={(prompt) => {
              generatePlanFromIntent(prompt);
              setActiveTab('actions');
            }}
            onOpenNetlifyDeploy={() => setIsNetlifyModalOpen(true)}
            onOpenVercelDeploy={() => setIsVercelModalOpen(true)}
            onOpenGoogleDrive={() => setIsGoogleDriveModalOpen(true)}
          />
        )}

        {isThemeSchedulerOpen && (
          <ThemeSchedulerModal
            isOpen={isThemeSchedulerOpen}
            onClose={() => setIsThemeSchedulerOpen(false)}
            config={themeConfig}
            isDark={isDarkMode}
            nextTransitionText={nextTransitionText}
            onUpdateConfig={updateThemeConfig}
            onSetMode={setThemeMode}
          />
        )}

        {isApkModalOpen && (
          <AndroidApkModal isOpen={isApkModalOpen} onClose={() => setIsApkModalOpen(false)} />
        )}

        {isShortcutsOpen && (
          <KeyboardShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={() => setIsShortcutsOpen(false)}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenThemeScheduler={() => setIsThemeSchedulerOpen(true)}
            onOpenApkModal={() => setIsApkModalOpen(true)}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            onOpenVercelDeploy={() => setIsVercelModalOpen(true)}
            onOpenNetlifyDeploy={() => setIsNetlifyModalOpen(true)}
            onOpenGitHubModal={() => setIsGitHubModalOpen(true)}
            onOpenNotifications={() => setIsNotificationsOpen(true)}
          />
        )}

        {isGitHubModalOpen && (
          <GitHubUploadModal isOpen={isGitHubModalOpen} onClose={() => setIsGitHubModalOpen(false)} />
        )}

        {isVercelModalOpen && (
          <VercelDeployModal isOpen={isVercelModalOpen} onClose={() => setIsVercelModalOpen(false)} />
        )}

        {isNetlifyModalOpen && (
          <NetlifyDeployModal isOpen={isNetlifyModalOpen} onClose={() => setIsNetlifyModalOpen(false)} />
        )}

        {isGoogleDriveModalOpen && (
          <GoogleDriveUploadModal
            isOpen={isGoogleDriveModalOpen}
            onClose={() => setIsGoogleDriveModalOpen(false)}
            logs={state.auditLogs}
            connections={state.connections}
            models={state.models}
          />
        )}

        {isNotificationsOpen && (
          <NotificationCenterModal
            isOpen={isNotificationsOpen}
            onClose={() => setIsNotificationsOpen(false)}
            notifications={state.notifications}
            soundEnabled={state.notificationSoundEnabled}
            onToggleSound={toggleNotificationSound}
            onMarkAsRead={markNotificationAsRead}
            onMarkAllAsRead={markAllNotificationsAsRead}
            onDismiss={dismissNotification}
            onClearAll={clearAllNotifications}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              setIsNotificationsOpen(false);
            }}
            onApproveAction={approveAction}
            onSimulateCompleted={() => simulateTaskCompleted()}
            onSimulateFailed={() => simulateTaskFailed()}
            onSimulateUrgentApproval={() => simulateUrgentApproval()}
          />
        )}
      </Suspense>

      <NotificationToastContainer
        notifications={state.notifications}
        onDismiss={dismissNotification}
        onNavigateTab={(tab) => setActiveTab(tab)}
        onApproveAction={approveAction}
      />

      <OfflineIndicator />
    </div>
  );
}
