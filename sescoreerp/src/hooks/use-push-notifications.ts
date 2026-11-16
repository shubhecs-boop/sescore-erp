import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

type Permission = "default" | "granted" | "denied" | "unsupported";

export function getPushPermission(): Permission {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission as Permission;
}

export async function requestPushPermission(): Promise<Permission> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    return Notification.permission as Permission;
  }
  const res = await Notification.requestPermission();
  return res as Permission;
}

// One realtime channel per user, shared by every mounted hook instance.
// The hook is used by both the authenticated layout and the Notifications page;
// supabase.channel(name) returns the existing channel for a repeated name, and adding
// `postgres_changes` listeners after subscribe() throws — so only the first instance
// subscribes and the last one to unmount removes the channel.
const shared = new Map<string, { channel: ReturnType<typeof supabase.channel>; refs: number; onPrefs: Set<() => void> }>();

/**
 * Subscribes to realtime inserts on `notifications` for the current user.
 * For each new notification whose `type` has push_enabled=true in
 * notification_preferences, shows a browser Notification (if permission granted).
 */
export function usePushNotifications() {
  const { user } = useAuth();
  const enabledTypesRef = useRef<Set<string>>(new Set());
  const [permission, setPermission] = useState<Permission>(getPushPermission());

  // Refresh allowed types
  const refreshPrefs = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from("notification_preferences")
      .select("type, push_enabled")
      .eq("user_id", user.id)
      .eq("push_enabled", true);
    enabledTypesRef.current = new Set((data || []).map((r: any) => r.type));
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    refreshPrefs();
    const uid = user.id;

    let entry = shared.get(uid);
    if (!entry) {
      const onPrefs = new Set<() => void>();
      // realtime subscription on this user's notifications — created once per user
      const channel = supabase
        .channel(`push-notif-${uid}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` },
          (payload) => {
            const n = payload.new as any;
            if (!n) return;
            if (typeof window === "undefined" || !("Notification" in window)) return;
            if (Notification.permission !== "granted") return;
            if (!enabledTypesRef.current.has(n.type)) return;
            try {
              const notif = new Notification(n.title || "Notification", {
                body: n.body || "",
                tag: n.id,
                icon: "/favicon.ico",
                badge: "/favicon.ico",
                data: { link: n.link },
              });
              notif.onclick = () => {
                window.focus();
                if (n.link) window.location.href = n.link;
                notif.close();
              };
            } catch {
              /* ignore */
            }
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "notification_preferences", filter: `user_id=eq.${uid}` },
          () => onPrefs.forEach((fn) => fn())
        )
        .subscribe();
      entry = { channel, refs: 0, onPrefs };
      shared.set(uid, entry);
    }
    entry.refs += 1;
    entry.onPrefs.add(refreshPrefs);

    return () => {
      const e = shared.get(uid);
      if (!e) return;
      e.onPrefs.delete(refreshPrefs);
      e.refs -= 1;
      if (e.refs <= 0) {
        shared.delete(uid);
        supabase.removeChannel(e.channel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const enable = useCallback(async () => {
    const p = await requestPushPermission();
    setPermission(p);
    return p;
  }, []);

  return { permission, enable, refreshPrefs };
}
