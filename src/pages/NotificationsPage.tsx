import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Info, XCircle } from 'lucide-react';
import { EmptyState, LoadingSkeleton, PageHeader, SectionCard } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import type { AppNotification } from '../types';

export default function NotificationsPage() {
  const { notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const hasLoadedRef = useRef(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get<AppNotification[]>('/api/notifications');
      setItems(res.data);
      hasLoadedRef.current = true;
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadData(hasLoadedRef.current);
  }, [loadData, simulationVersion]);

  const markRead = async (id: string) => {
    try {
      await api.put(`/api/notifications/${id}/read`, {});
      setItems((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const markAllRead = async () => {
    try {
      await api.put('/api/notifications/read-all', {});
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      notify('success', 'All notifications marked as read.');
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Role-targeted operational alerts, lab limit exceedances, storage warnings, and compliance deadline reminders."
        action={
          items.some((i) => !i.read) && (
            <button
              type="button"
              onClick={markAllRead}
              className="px-3.5 py-2 rounded-lg border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#17232B] inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5 text-[#0A7B74]" />
              <span>Mark All Read</span>
            </button>
          )
        }
      />

      <SectionCard title="Alert Feed" subtitle={`${items.filter((i) => !i.read).length} unread notification(s)`}>
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState title="No notifications" description="Alerts triggered by laboratory exceedances, storage limits, or compliance expiries appear here." />
        ) : (
          <div className="divide-y divide-[#E6EDF1]">
            {items.map((n) => (
              <div
                key={n._id}
                className={`py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                  n.read ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  {n.severity === 'critical' ? (
                    <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                  ) : n.severity === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  ) : (
                    <Info className="w-4 h-4 text-[#0A7B74] mt-0.5 shrink-0" />
                  )}
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-[#17232B]">{n.title}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#52636D]">{n.module}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-[#52636D]">
                        {new Date(n.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-[#52636D] mt-1">{n.message}</p>
                  </div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markRead(n._id)}
                    className="text-xs font-medium text-[#0A7B74] hover:underline shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
