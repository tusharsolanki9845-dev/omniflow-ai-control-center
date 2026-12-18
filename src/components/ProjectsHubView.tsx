import React, { useMemo, useState } from 'react';
import {
  FolderGit2,
  ExternalLink,
  Github,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  RefreshCw,
  Sparkles,
  Search,
  Trash2,
  Download,
  ArrowUpDown,
} from 'lucide-react';
import { AIProject } from '../types';
import { TaskCompletionModal } from './TaskCompletionModal';
import { AddProjectModal } from './AddProjectModal';

interface ProjectsHubProps {
  projects: AIProject[];
  onToggleTask: (projectId: string, taskId: string) => void;
  onAddTask?: (projectId: string, title: string) => void;
  onAddProject?: (project: AIProject) => void;
  onDeleteProject?: (projectId: string) => void;
  onImportProjects?: (projects: AIProject[]) => number;
  onOpenBackupModal?: () => void;
}

type SortKey = 'recent' | 'completion' | 'name' | 'status';

export const ProjectsHubView: React.FC<ProjectsHubProps> = ({
  projects,
  onToggleTask,
  onAddTask,
  onAddProject,
  onDeleteProject,
  onImportProjects,
  onOpenBackupModal,
}) => {
  const [selectedToolFilter, setSelectedToolFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isAddProjectModalOpen, setIsAddProjectModalOpen] = useState<boolean>(false);
  const [githubOwner, setGithubOwner] = useState<string>('tusharsolanki9845-dev');
  const [isSyncingRepos, setIsSyncingRepos] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [draftTaskByProject, setDraftTaskByProject] = useState<Record<string, string>>({});
  const [taskModalState, setTaskModalState] = useState<{
    isOpen: boolean;
    project: AIProject | null;
    taskTitle: string;
    taskId?: string | null;
  }>({ isOpen: false, project: null, taskTitle: '', taskId: null });

  const handleSyncGitHub = async () => {
    if (!onImportProjects || isSyncingRepos) return;
    setIsSyncingRepos(true);
    setSyncNotice(null);
    try {
      const res = await fetch(
        `/api/github/repos?owner=${encodeURIComponent(githubOwner.trim() || 'tusharsolanki9845-dev')}`
      );
      const data = (await res.json().catch(() => ({}))) as {
        repos?: AIProject[];
        error?: string;
        owner?: string;
      };
      if (!res.ok || !Array.isArray(data.repos)) {
        setSyncNotice({ kind: 'err', text: data.error || 'Could not sync GitHub repositories.' });
        return;
      }
      const added = onImportProjects(data.repos);
      setSyncNotice({
        kind: 'ok',
        text:
          added > 0
            ? `Synced ${added} new GitHub repo${added === 1 ? '' : 's'} from @${data.owner}.`
            : `All ${data.repos.length} recent repos from @${data.owner} are already tracked.`,
      });
    } catch {
      setSyncNotice({ kind: 'err', text: 'Failed to connect to GitHub sync endpoint.' });
    } finally {
      setIsSyncingRepos(false);
    }
  };

  const filteredProjects = useMemo(() => {
    const base = projects.filter((p) => {
      const matchesTool = selectedToolFilter === 'all' || p.aiToolOrigin === selectedToolFilter;
      if (!matchesTool) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.repoName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.pendingTasks.some((t) => t.title.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'name') {
      return [...base].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'completion') {
      return [...base].sort((a, b) => b.completionPct - a.completionPct);
    }
    if (sortBy === 'status') {
      const order: Record<AIProject['status'], number> = {
        ready_to_ship: 0,
        in_progress: 1,
        needs_review: 2,
        blocked: 3,
      };
      return [...base].sort((a, b) => order[a.status] - order[b.status]);
    }
    return base;
  }, [projects, selectedToolFilter, searchQuery, sortBy]);

  const getToolBadge = (origin: AIProject['aiToolOrigin']) => {
    switch (origin) {
      case 'cursor':
        return (
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded border border-blue-200 dark:border-blue-800">
            Cursor AI
          </span>
        );
      case 'v0':
        return (
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded border border-slate-300 dark:border-slate-700">
            v0.dev
          </span>
        );
      case 'claude_artifacts':
        return (
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 rounded border border-amber-200 dark:border-amber-800">
            Claude Artifacts
          </span>
        );
      case 'bolt':
        return (
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 rounded border border-purple-200 dark:border-purple-800">
            Bolt.new
          </span>
        );
      case 'gemini':
        return (
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded border border-indigo-200 dark:border-indigo-800">
            Gemini
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded">
            {origin}
          </span>
        );
    }
  };

  const getStatusBadge = (status: AIProject['status']) => {
    switch (status) {
      case 'ready_to_ship':
        return (
          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Ready to Ship
          </span>
        );
      case 'in_progress':
        return (
          <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> In Progress
          </span>
        );
      case 'needs_review':
        return (
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Review Needed
          </span>
        );
      case 'blocked':
        return (
          <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Blocked
          </span>
        );
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header + GitHub Sync */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-xs dark:border-slate-800/80 dark:bg-[#0d1322]/80 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-semibold uppercase tracking-wider">
              <FolderGit2 className="w-4 h-4" />
              <span>Portfolio & AI Project Hub</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
              Track, build & ship your AI projects
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Manage repositories across Gemini, Cursor, v0, Bolt, and Claude — sync live GitHub repos or complete milestones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenBackupModal && (
              <button
                onClick={onOpenBackupModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                <Download className="w-3.5 h-3.5 text-indigo-500" />
                <span>Backup & Export</span>
              </button>
            )}
            {onAddProject && (
              <button
                onClick={() => setIsAddProjectModalOpen(true)}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Track New AI Project</span>
              </button>
            )}
          </div>
        </div>

        {onImportProjects && (
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-lg">
              <Github className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={githubOwner}
                onChange={(e) => setGithubOwner(e.target.value)}
                placeholder="GitHub username (e.g. tusharsolanki9845-dev)"
                aria-label="GitHub username to sync"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={handleSyncGitHub}
                disabled={isSyncingRepos}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-indigo-500 disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingRepos ? 'animate-spin' : ''}`} />
                <span>{isSyncingRepos ? 'Syncing...' : 'Sync GitHub Repos'}</span>
              </button>
            </div>
            {syncNotice && (
              <span
                role="status"
                className={`text-xs font-medium ${
                  syncNotice.kind === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {syncNotice.text}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Filter Pills, Search & Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium flex-wrap">
          {[
            { id: 'all', label: `All Projects (${projects.length})` },
            { id: 'gemini', label: 'Gemini' },
            { id: 'cursor', label: 'Cursor' },
            { id: 'v0', label: 'v0' },
            { id: 'claude_artifacts', label: 'Claude' },
            { id: 'bolt', label: 'Bolt' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedToolFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                selectedToolFilter === tab.id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search repos, tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-44 sm:w-52"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <select
              aria-label="Sort projects"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="recent" className="bg-white dark:bg-slate-900">Sort: Recent</option>
              <option value="completion" className="bg-white dark:bg-slate-900">Sort: Completion %</option>
              <option value="name" className="bg-white dark:bg-slate-900">Sort: Name (A–Z)</option>
              <option value="status" className="bg-white dark:bg-slate-900">Sort: Status</option>
            </select>
          </div>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredProjects.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
            <FolderGit2 className="mx-auto h-8 w-8 text-slate-400" />
            <h2 className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">No matching projects</h2>
            <p className="mt-1 text-xs text-slate-500">Add a project, sync GitHub repos, or clear filters.</p>
          </div>
        )}
        {filteredProjects.map((proj) => {
          const inlineTitle = draftTaskByProject[proj.id] || '';
          return (
            <div
              key={proj.id}
              className="p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#0d1322]/80 backdrop-blur-md shadow-xs hover:shadow-lg dark:hover:shadow-indigo-950/25 hover:border-indigo-500/40 dark:hover:border-indigo-500/30 flex flex-col justify-between space-y-4 transition-all duration-200 group"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">{proj.name}</h3>
                      {getToolBadge(proj.aiToolOrigin)}
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono text-slate-500 flex-wrap">
                      <span className="truncate">{proj.repoName}</span>
                      {proj.liveUrl && (
                        <>
                          <span>·</span>
                          <a
                            href={proj.liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                          >
                            <span>Live</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{proj.description}</p>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-slate-500">Completion</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{proj.completionPct}%</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all"
                      style={{ width: `${proj.completionPct}%` }}
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">Next Step: </span>
                  <span className="text-slate-600 dark:text-slate-400">{proj.nextAction}</span>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Milestones ({proj.pendingTasks.filter((t) => t.completed).length}/{proj.pendingTasks.length})
                  </div>
                  <div className="space-y-1">
                    {proj.pendingTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between text-xs p-1.5 rounded hover:bg-slate-50 dark:hover:bg-slate-800/40 group"
                      >
                        <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={task.completed}
                            onChange={() => onToggleTask(proj.id, task.id)}
                            className="rounded text-indigo-600 focus:ring-indigo-500"
                          />
                          <span
                            className={`truncate ${
                              task.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {task.title}
                          </span>
                        </label>

                        {!task.completed && (
                          <button
                            onClick={() =>
                              setTaskModalState({
                                isOpen: true,
                                project: proj,
                                taskTitle: task.title,
                                taskId: task.id,
                              })
                            }
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 rounded transition-all shrink-0"
                          >
                            Complete with AI &rarr;
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {onAddTask && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!inlineTitle.trim()) return;
                        onAddTask(proj.id, inlineTitle);
                        setDraftTaskByProject((prev) => ({ ...prev, [proj.id]: '' }));
                      }}
                      className="flex items-center gap-1.5 pt-1"
                    >
                      <input
                        type="text"
                        value={inlineTitle}
                        onChange={(e) => setDraftTaskByProject((prev) => ({ ...prev, [proj.id]: e.target.value }))}
                        placeholder="+ Add milestone..."
                        aria-label={`Add milestone to ${proj.name}`}
                        className="min-w-0 flex-1 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/60 px-2.5 py-1 text-[11px] text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={!inlineTitle.trim()}
                        className="px-2 py-1 rounded-md bg-slate-200 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-indigo-600 hover:text-white disabled:opacity-40 transition-colors"
                      >
                        Add
                      </button>
                    </form>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                {getStatusBadge(proj.status)}

                <div className="flex items-center gap-2">
                  <a
                    href={proj.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="View GitHub Repository"
                  >
                    <Github className="w-3.5 h-3.5" />
                  </a>

                  {onDeleteProject && (
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Remove project from workspace"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    onClick={() =>
                      setTaskModalState({
                        isOpen: true,
                        project: proj,
                        taskTitle: proj.nextAction,
                        taskId: proj.pendingTasks.find((t) => !t.completed)?.id ?? null,
                      })
                    }
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded transition-colors flex items-center gap-1 shadow-2xs"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Work on This</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <TaskCompletionModal
        isOpen={taskModalState.isOpen}
        onClose={() => setTaskModalState({ isOpen: false, project: null, taskTitle: '', taskId: null })}
        project={taskModalState.project}
        taskTitle={taskModalState.taskTitle}
        taskId={taskModalState.taskId}
        onMarkTaskComplete={onToggleTask}
      />

      {onAddProject && (
        <AddProjectModal
          isOpen={isAddProjectModalOpen}
          onClose={() => setIsAddProjectModalOpen(false)}
          onAddProject={onAddProject}
        />
      )}
    </div>
  );
};
