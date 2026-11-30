import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiRequest, getStoredSession } from "./api";

type Subscriber = {
  table: string;
  queryKey: string;
  invalidate: () => void;
};

const subscribers = new Set<Subscriber>();
let monitorToken: string | null = null;
let monitorController: AbortController | null = null;

function ensureMonitor(token: string) {
  if (monitorController && !monitorController.signal.aborted && monitorToken === token) return;

  monitorController?.abort();
  const controller = new AbortController();
  monitorController = controller;
  monitorToken = token;
  let version = 0;
  let retryDelayMs = 1000;

  const listen = async () => {
    while (!controller.signal.aborted) {
      try {
        const change = await apiRequest<{ version: number; tables: string[] }>(
          `/changes?since=${version}`,
          { timeoutMs: 30000, signal: controller.signal },
        );
        version = change.version;
        retryDelayMs = 1000;
        const invalidations = new Map<string, () => void>();
        for (const subscriber of subscribers) {
          if (change.tables.includes(subscriber.table) || change.tables.includes("*")) {
            invalidations.set(subscriber.queryKey, subscriber.invalidate);
          }
        }
        for (const invalidate of invalidations.values()) invalidate();
      } catch {
        if (controller.signal.aborted) return;
        await new Promise((resolve) => window.setTimeout(resolve, retryDelayMs));
        retryDelayMs = Math.min(retryDelayMs * 2, 30000);
      }
    }
  };

  void listen().finally(() => {
    if (monitorController === controller) {
      monitorController = null;
      monitorToken = null;
    }
  });
}

export function useRealtimeTable(
  table: string,
  queryKey: string,
  enabled = true,
  synchronizeOnVisibility = true,
) {
  const queryClient = useQueryClient();
  const token = getStoredSession()?.access_token;

  useEffect(() => {
    if (!enabled || !token) return;
    let subscriber: Subscriber | null = null;

    const unsubscribe = () => {
      if (!subscriber) return;
      subscribers.delete(subscriber);
      subscriber = null;
      if (subscribers.size === 0) {
        monitorController?.abort();
        monitorController = null;
        monitorToken = null;
      }
    };

    const subscribe = (synchronize: boolean) => {
      if (subscriber) return;
      subscriber = {
        table,
        queryKey,
        invalidate: () => {
          void queryClient.invalidateQueries({ queryKey: [queryKey] });
        },
      };
      subscribers.add(subscriber);
      ensureMonitor(token);
      if (synchronize) void queryClient.invalidateQueries({ queryKey: [queryKey] });
    };

    const atualizarVisibilidade = () => {
      if (document.visibilityState === "visible") subscribe(synchronizeOnVisibility);
      else unsubscribe();
    };

    if (document.visibilityState === "visible") subscribe(false);
    document.addEventListener("visibilitychange", atualizarVisibilidade);

    return () => {
      document.removeEventListener("visibilitychange", atualizarVisibilidade);
      unsubscribe();
    };
  }, [table, queryKey, queryClient, token, enabled, synchronizeOnVisibility]);
}
