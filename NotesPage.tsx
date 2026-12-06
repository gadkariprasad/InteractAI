import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, FileText, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { NoteRecord } from '../types/interactai';

const BASE_CATEGORIES = ['All', 'Work', 'Study', 'Personal', 'Ideas', 'General'];

export function NotesPage() {
  const { pushToast } = useToast();
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<NoteRecord | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<NoteRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (categoryFilter !== 'All') params.set('category', categoryFilter);
      if (search.trim()) params.set('query', search.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest<{ notes: NoteRecord[] }>(`/notes${qs}`);
      setNotes(data.notes);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, search]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const categories = Array.from(
    new Set([...BASE_CATEGORIES, ...notes.map((n) => n.category)]),
  );

  function openCreate() {
    setEditing(null);
    setTitle('');
    setCategory('General');
    setContent('');
    setShowForm(true);
  }

  function openEdit(note: NoteRecord) {
    setEditing(note);
    setTitle(note.title);
    setCategory(note.category);
    setContent(note.content);
    setShowForm(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/notes/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ title, category, content }),
        });
        pushToast({ title: 'Note updated', variant: 'success' });
      } else {
        await apiRequest('/notes', {
          method: 'POST',
          body: JSON.stringify({ title, category, content }),
        });
        pushToast({ title: 'Note saved', variant: 'success' });
      }
      setShowForm(false);
      await loadNotes();
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/notes/${deleteTarget.id}`, { method: 'DELETE' });
      setNotes((prev) => prev.filter((n) => n.id !== deleteTarget.id));
      pushToast({ title: `Deleted "${deleteTarget.title}"`, variant: 'info' });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">My Notes</h1>
          <p className="text-sm text-slate-400">
            Capture, categorize, and search structured knowledge drafts.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          <span>New Note</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                categoryFilter === cat
                  ? 'border-violet-500/50 bg-violet-600/25 text-violet-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes..."
            className="w-full rounded-xl border border-white/10 bg-black/25 py-2 pl-9 pr-3 text-sm text-slate-100"
          />
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="glass-panel rounded-2xl p-5 border border-violet-500/30 space-y-3">
          <h2 className="text-base font-semibold">{editing ? 'Edit Note' : 'Create Note'}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title"
              className="sm:col-span-2 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-sm text-slate-100"
            />
            <input
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-sm text-slate-100"
            />
          </div>
          <textarea
            rows={6}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your note content..."
            className="w-full rounded-xl border border-white/10 bg-black/30 p-3.5 text-sm text-slate-100"
          />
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
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              {saving ? 'Saving...' : editing ? 'Update Note' : 'Save Note'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-400">Loading notes...</p>
      ) : notes.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-400">
          No notes found. Create one manually or ask InteractAI: “Create a note about machine learning algorithms”.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {notes.map((note) => (
            <article key={note.id} className="glass-elevated flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-300">
                    <FileText className="h-3 w-3" />
                    {note.category}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(note)}
                      aria-label={`Edit ${note.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(note)}
                      aria-label={`Delete ${note.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <h3 className="mt-3 text-base font-semibold text-slate-100">{note.title}</h3>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-400 line-clamp-6">
                  {note.content}
                </p>
              </div>
              <p className="mt-4 border-t border-white/5 pt-2 text-[11px] text-slate-500">
                Updated {new Date(note.updated_at).toLocaleDateString()}
              </p>
            </article>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Note?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title}"?`}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
