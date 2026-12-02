"use client";

import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  BellOff,
  CheckCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { formatRelativeTime } from "@/lib/dates";
import type { AppNotification } from "@/lib/types";

export interface NotificationPanelProps {
  notifications: AppNotification[];
  unreadCount: number;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
}

export function NotificationPanel({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onClose,
}: NotificationPanelProps) {
  return (
    <div
      role="dialog"
      aria-label="Notifications"
      className="absolute right-0 top-12 z-50 w-[min(92vw,380px)] rounded-2xl border border-cq-border bg-cq-surface text-cq-text overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-cq-border px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-cq-text">Alerts</span>
          {unreadCount > 0 && (
            <span className="tabular rounded-full bg-cq-red/15 border border-cq-red/40 px-2 py-0.5 text-[11px] font-semibold text-cq-red">
              {unreadCount} new
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-cq-muted hover:text-cq-text hover:bg-cq-border/40 transition-colors"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Mark all read
          </button>
        )}
      </div>

      <div className="max-h-[380px] overflow-y-auto divide-y divide-cq-border/70">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 px-6 text-center">
            <BellOff className="h-6 w-6 text-cq-muted mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-cq-text">All caught up</p>
            <p className="mt-1 text-xs text-cq-muted">
              No active price drops, closing returns, or overdue refunds.
            </p>
          </div>
        ) : (
          notifications.map((item) => {
            const Icon =
              item.severity === "critical"
                ? AlertOctagon
                : item.severity === "warn"
                ? AlertTriangle
                : Sparkles;
            const iconColor =
              item.severity === "critical"
                ? "text-cq-red"
                : item.severity === "warn"
                ? "text-cq-amber"
                : "text-cq-green";

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => {
                  onMarkRead(item.id);
                  onClose();
                }}
                className={cn(
                  "flex items-start gap-3 px-4 py-3 transition-colors hover:bg-cq-border/30",
                  !item.read && "bg-cq-text/[0.02]"
                )}
              >
                <span className={cn("mt-0.5 shrink-0", iconColor)}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={cn(
                        "text-xs font-semibold leading-snug",
                        item.read ? "text-cq-muted" : "text-cq-text"
                      )}
                    >
                      {item.title}
                    </p>
                    {!item.read && (
                      <span
                        aria-label="Unread"
                        className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cq-red"
                      />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-cq-muted line-clamp-2">
                    {item.body}
                  </p>
                  <p className="mt-1 text-[11px] text-cq-muted/80 tabular">
                    {formatRelativeTime(item.createdAt) || item.createdAt}
                  </p>
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
