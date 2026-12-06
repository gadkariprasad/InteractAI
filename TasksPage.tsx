import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { Priority, TaskRecord, TaskStatus } from '../types/interactai';

const PRIORITY_STYLE: Record<Priority, string> = {
  urgent: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  high: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  medium: 'border-blue-500/40 bg-blue-500/15 text-blue-300',
  low: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
};

const PRIORITY_CREDITS: Record<Priority, number> = {
  low: 15,
  medium: 25,
  high: 45,
  urgent: 75,
};

export function TasksPage() {
  const { updateCreditsLocally } = useAuth();
  const { pushToast } = useToast();
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [search, setSearch] = useState('');

  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TaskRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest<{ tasks: TaskRecord[] }>(`/tasks${query}`);
      setTasks(data.tasks);
    } catch (err) {
      pushToast({
        title: 'Failed to load tasks',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, pushToast]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  function openCreate() {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setPriority('medium');
    setStatus('pending');
    setDueDate('');
    setShowForm(true);
  }

  function openEdit(task: TaskRecord) {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setStatus(task.status);
    setDueDate(task.due_date ? task.due_date.slice(0, 10) : '');
    setShowForm(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        priority,
        status,
        due_date: dueDate ? new Date(`${dueDate}T09:00:00`).toISOString() : null,
      };
      if (editingTask) {
        const res = await apiRequest<{
          task: TaskRecord;
          creditsAwarded?: number;
          newBalance?: number;
          streakCount?: number;
        }>(`/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        if (typeof res.newBalance === 'number') {
          updateCreditsLocally(res.newBalance, res.streakCount);
        }
        pushToast({
          title:
            res.creditsAwarded && res.creditsAwarded > 0
              ? `Task completed! +${res.creditsAwarded} credits earned`
              : 'Task updated',
          variant: 'success',
        });
      } else {
        await apiRequest('/tasks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast({ title: 'Task created', variant: 'success' });
      }
      setShowForm(false);
      await loadTasks();
    } catch (err) {
      pushToast({
        title: 'Failed to save task',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleComplete(task: TaskRecord) {
    const nextStatus: TaskStatus = task.status === 'completed' ? 'pending' : 'completed';
    const res = await apiRequest<{
      task: TaskRecord;
      creditsAwarded?: number;
      newBalance?: number;
      streakCount?: number;
    }>(`/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              status: nextStatus,
              credits_awarded: res.task?.credits_awarded ?? t.credits_awarded,
            }
          : t,
      ),
    );
    if (typeof res.newBalance === 'number') {
      updateCreditsLocally(res.newBalance, res.streakCount);
    }
    if (res.creditsAwarded && res.creditsAwarded > 0) {
      pushToast({
        title: `Task Completed! +${res.creditsAwarded} Credits Earned`,
        description: `New balance: ${res.newBalance} credits`,
        variant: 'success',
      });
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/tasks/${deleteTarget.id}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      pushToast({ title: `Deleted "${deleteTarget.title}"`, variant: 'info' });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">My Tasks</h1>
          <p className="text-sm text-slate-400">
            Manage tasks created manually or generated through InteractAI conversations.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          <span>New Task</span>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-white/5 p-1 border border-white/10">
          {(['all', 'pending', 'in_progress', 'completed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === tab
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full rounded-xl border border-white/10 bg-black/25 py-2 pl-9 pr-3 text-sm text-slate-100 focus:border-blue-500/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Inline Create/Edit Form */}
      {showForm && (
        <form onSubmit={handleSave} className="glass-panel rounded-2xl p-5 border border-blue-500/30 space-y-4">
          <h2 className="text-base font-semibold">
            {editingTask ? 'Edit Task' : 'Create New Task'}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              className="sm:col-span-2 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-sm text-slate-100"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              className="sm:col-span-2 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-sm text-slate-100"
            />
            <div>
              <label className="mb-1 block text-xs text-slate-400">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              >
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingTask ? 'Update Task' : 'Create Task'}
            </button>
          </div>
        </form>
      )}

      {/* Task List */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-400">Loading tasks...</p>
        ) : tasks.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            No tasks match your current filters.
          </p>
        ) : (
          <ul className="divide-y divide-white/10">
            {tasks.map((task) => (
              <li key={task.id} className="flex items-start justify-between gap-4 py-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleComplete(task)}
                    aria-label={`Mark ${task.title} ${task.status === 'completed' ? 'pending' : 'completed'}`}
                    className="mt-0.5 text-blue-400 hover:text-blue-300"
                  >
                    {task.status === 'completed' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${
                        task.status === 'completed' ? 'line-through text-slate-500' : 'text-slate-100'
                      }`}
                    >
                      {task.title}
                    </p>
                    {task.description && (
                      <p className="mt-0.5 text-xs text-slate-400">{task.description}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span className={`rounded-full border px-2 py-0.5 font-semibold capitalize ${PRIORITY_STYLE[task.priority]}`}>
                        {task.priority}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300 tabular-nums">
                        <Award className="h-3 w-3" />
                        {task.credits_awarded
                          ? `+${task.credits_value || PRIORITY_CREDITS[task.priority]} earned`
                          : `+${task.credits_value || PRIORITY_CREDITS[task.priority]} pts`}
                      </span>
                      <span className="rounded-full bg-white/5 px-2 py-0.5 capitalize">
                        {task.status.replace('_', ' ')}
                      </span>
                      {task.due_date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {task.due_date.slice(0, 10)}
                        </span>
                      )}
                      {task.scheduled_start && (
                        <span>
                          {task.scheduled_start}
                          {task.scheduled_end ? `–${task.scheduled_end}` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(task)}
                    aria-label={`Edit ${task.title}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-slate-100"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(task)}
                    aria-label={`Delete ${task.title}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Task?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title}"?`}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
