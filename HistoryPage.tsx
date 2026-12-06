import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, MessageSquare, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { ConversationRecord } from '../types/interactai';

export function HistoryPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ConversationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadConversations = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ conversations: ConversationRecord[] }>('/conversations');
      setConversations(data.conversations);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/conversations/${deleteTarget.id}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      pushToast({ title: 'Conversation deleted', variant: 'info' });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Conversation History</h1>
          <p className="text-sm text-slate-400">
            Reopen any past InteractAI session with full context and generated UI intact.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/workspace?new=1')}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          <span>New Conversation</span>
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter conversations..."
          className="w-full rounded-xl border border-white/10 bg-black/25 py-2 pl-9 pr-3 text-sm text-slate-100"
        />
      </div>

      <div className="glass-panel rounded-2xl p-4 sm:p-5">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-400">Loading history...</p>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">No saved conversations found.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {filtered.map((conv) => (
              <li key={conv.id} className="flex items-center justify-between gap-4 py-3.5">
                <button
                  type="button"
                  onClick={() => navigate(`/workspace/${conv.id}`)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left group"
                >
                  <div className="rounded-xl bg-blue-500/15 p-2.5 text-blue-400">
                    <MessageSquare className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100 group-hover:text-blue-300">
                      {conv.title}
                    </p>
                    <p className="text-xs text-slate-400">
                      Updated {new Date(conv.updated_at).toLocaleString()}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/workspace/${conv.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-blue-500/15 hover:text-blue-200"
                  >
                    <span>Resume</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(conv)}
                    aria-label={`Delete ${conv.title}`}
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
        title="Delete Conversation?"
        description={`Delete "${deleteTarget?.title}" and all its messages permanently?`}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
