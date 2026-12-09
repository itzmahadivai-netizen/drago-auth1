import React, { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, Trash2 } from 'lucide-react';
import { PageTransition } from '@/src/components/common/PageTransition';
import { Badge, statusToBadgeProps } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Input } from '@/src/components/ui/Input';
import { Modal } from '@/src/components/ui/Modal';
import { useAuth } from '@/src/context/AuthContext';
import { useToast } from '@/src/context/ToastContext';

interface ApiAnnouncement {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'important' | 'urgent';
  appName: string;
  author: string;
  createdAt: string;
}

export function AnnouncementsPage() {
  const { apiFetch } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<ApiAnnouncement[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<'normal' | 'important' | 'urgent'>('important');

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await apiFetch<{ announcements: ApiAnnouncement[] }>(
        '/api/admin/announcements'
      );
      setItems(res.announcements);
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  }, [apiFetch, toast]);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  const handleCreate = async () => {
    if (!title.trim() || !body.trim()) {
      toast({ title: 'Title and message are required', variant: 'error' });
      return;
    }
    try {
      await apiFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          priority,
        }),
      });
      setTitle('');
      setBody('');
      setOpen(false);
      await fetchAnnouncements();
      toast({ title: 'Announcement published', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/admin/announcements/${id}`, { method: 'DELETE' });
      await fetchAnnouncements();
      toast({ title: 'Announcement deleted', variant: 'info' });
    } catch (err) {
      toast({ title: (err as Error).message, variant: 'error' });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Announcements</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Publish live notices served to clients via /api/v1/announcements.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setOpen(true)}
          >
            New Announcement
          </Button>
        </div>

        {items.length === 0 ? (
          <Card>
            <EmptyState
              title="No announcements published"
              description="Publish your first release notice or maintenance broadcast."
              actionLabel="New Announcement"
              onAction={() => setOpen(true)}
            />
          </Card>
        ) : (
          <div className="space-y-4">
            {items.map((item) => {
              const badge = statusToBadgeProps(item.priority);
              return (
                <Card key={item.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Megaphone className="h-4 w-4 text-[#FF233F]" />
                      <h3 className="font-display text-base font-semibold text-white">
                        {item.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={badge.tone} icon={badge.icon}>
                        {item.priority}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="rounded p-1 text-zinc-500 hover:bg-[#26090D] hover:text-[#FF233F]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-300">{item.body}</p>
                  <p className="mt-3 text-xs text-zinc-500">
                    {item.appName} · {new Date(item.createdAt).toLocaleString()} by {item.author}
                  </p>
                </Card>
              );
            })}
          </div>
        )}

        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Publish Announcement"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleCreate}>
                Publish
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <Input
              label="Headline"
              placeholder="Client Update Required"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as typeof priority)}
                className="drago-focus h-10 w-full rounded-lg border border-white/12 bg-[#0c0c0d] px-3 text-sm text-zinc-100"
              >
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Message</label>
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write release instructions..."
                className="drago-focus w-full rounded-lg border border-white/12 bg-[#0c0c0d] p-3 text-sm text-zinc-100 placeholder:text-zinc-500"
              />
            </div>
          </div>
        </Modal>
      </div>
    </PageTransition>
  );
}
