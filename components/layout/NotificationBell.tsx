"use client";

import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { cn } from "@/lib/cn";
import { selectNotifications, useCartIQStore } from "@/lib/store";
import { NotificationPanel } from "./NotificationPanel";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const hydrated = useCartIQStore((s) => s.hydrated);
  const orders = useCartIQStore((s) => s.orders);
  const guardWatches = useCartIQStore((s) => s.guardWatches);
  const priceAlerts = useCartIQStore((s) => s.priceAlerts);
  const products = useCartIQStore((s) => s.products);
  const storeOffers = useCartIQStore((s) => s.storeOffers);
  const readNotificationIds = useCartIQStore((s) => s.readNotificationIds);
  const markNotificationRead = useCartIQStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useCartIQStore(
    (s) => s.markAllNotificationsRead
  );

  const notifications = hydrated
    ? selectNotifications({
        orders,
        guardWatches,
        priceAlerts,
        products,
        storeOffers,
        readNotificationIds,
      })
    : [];

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        aria-expanded={open}
        className={cn(
          "relative flex h-10 w-10 items-center justify-center rounded-xl border border-cq-border bg-cq-surface text-cq-muted transition-colors",
          "hover:text-cq-text hover:bg-cq-border/40",
          open && "border-cq-text/40 text-cq-text"
        )}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="tabular absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-cq-red px-1 text-[10px] font-bold text-cq-text"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <NotificationPanel
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkRead={markNotificationRead}
          onMarkAllRead={markAllNotificationsRead}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
