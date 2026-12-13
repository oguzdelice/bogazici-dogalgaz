"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { GasProData } from "@/types/gaspro";

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: "ADMIN" | "USER";
}

export interface ToolbarHandlers {
  onNew?: () => void;
  onSave?: () => void;
  onCancel?: () => void;
  onDelete?: () => void;
  onFirst?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onLast?: () => void;
  onList?: () => void;
  onExportCsv?: () => void;
}

interface Counts {
  sales: Record<number, number>;
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  onConfirm: () => void | Promise<void>;
}

interface GasProContextValue {
  data: GasProData | null;
  counts: Counts;
  loading: boolean;
  refresh: () => Promise<void>;
  currentUser: AuthUser | null;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  getHandlers: () => ToolbarHandlers;
  registerHandlers: (h: ToolbarHandlers) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  dismissToast: () => void;
  confirmDialog: ConfirmDialogState | null;
  confirmDelete: (message: string, onConfirm: () => void | Promise<void>, title?: string) => void;
  closeConfirm: () => void;
}

const EMPTY_COUNTS: Counts = {
  sales: {},
};

const GasProContext = createContext<GasProContextValue>({
  data: null,
  counts: EMPTY_COUNTS,
  loading: true,
  refresh: async () => {},
  currentUser: null,
  logout: async () => {},
  refreshUser: async () => {},
  getHandlers: () => ({}),
  registerHandlers: () => {},
  toast: null,
  showToast: () => {},
  dismissToast: () => {},
  confirmDialog: null,
  confirmDelete: () => {},
  closeConfirm: () => {},
});

export function GasProProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === "/login";

  const [data, setData] = useState<GasProData | null>(null);
  const [counts, setCounts] = useState<Counts>(EMPTY_COUNTS);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const handlersRef = useRef<ToolbarHandlers>({});
  const abortRef = useRef<AbortController | null>(null);
  const authAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const confirmDelete = useCallback(
    (message: string, onConfirm: () => void | Promise<void>, title = "Silme Onayı") => {
      setConfirmDialog({ title, message, onConfirm });
    },
    []
  );

  const closeConfirm = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast(msg);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const redirectToLogin = useCallback(() => {
    const currentPath = pathnameRef.current;
    if (currentPath === "/login") return;
    const nextParam =
      currentPath && currentPath !== "/" ? `?next=${encodeURIComponent(currentPath)}` : "";
    router.replace(`/login${nextParam}`);
  }, [router]);

  const refreshUser = useCallback(async () => {
    if (isLoginPage) return;
    if (authAbortRef.current) {
      authAbortRef.current.abort();
    }
    const controller = new AbortController();
    authAbortRef.current = controller;
    try {
      const res = await fetch("/api/auth/me", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.status === 401) {
        if (!controller.signal.aborted) {
          setCurrentUser(null);
          redirectToLogin();
        }
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      if (!controller.signal.aborted) {
        setCurrentUser(json.user ?? null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      console.error("[GasProContext] Oturum bilgisi alınamadı:", err);
    }
  }, [isLoginPage, redirectToLogin]);

  const refresh = useCallback(async () => {
    if (isLoginPage) return;
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/gaspro", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.status === 401) {
        if (!controller.signal.aborted) {
          setCurrentUser(null);
          setData(null);
          setCounts(EMPTY_COUNTS);
          redirectToLogin();
        }
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      if (!controller.signal.aborted) {
        setData(json.data);
        setCounts(json.counts);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      console.error("[GasProContext] Veri yenileme hatası:", err);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [isLoginPage, redirectToLogin]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      console.error("[GasProContext] Çıkış isteği hatası:", err);
    } finally {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      if (authAbortRef.current) {
        authAbortRef.current.abort();
      }
      setCurrentUser(null);
      setData(null);
      setCounts(EMPTY_COUNTS);
      setLoading(false);
      router.replace("/login");
      router.refresh();
    }
  }, [router]);

  useEffect(() => {
    if (isLoginPage) {
      return () => {
        if (abortRef.current) {
          abortRef.current.abort();
        }
        if (authAbortRef.current) {
          authAbortRef.current.abort();
        }
      };
    }

    const timer = setTimeout(() => {
      void refreshUser();
      void refresh();
    }, 0);
    return () => {
      clearTimeout(timer);
      if (abortRef.current) {
        abortRef.current.abort();
      }
      if (authAbortRef.current) {
        authAbortRef.current.abort();
      }
    };
  }, [isLoginPage, refresh, refreshUser]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const registerHandlers = useCallback((h: ToolbarHandlers) => {
    handlersRef.current = h;
  }, []);

  const getHandlers = useCallback(() => handlersRef.current, []);

  const effectiveLoading = isLoginPage ? false : loading;

  const contextValue = useMemo<GasProContextValue>(
    () => ({
      data,
      counts,
      loading: effectiveLoading,
      refresh,
      currentUser,
      logout,
      refreshUser,
      getHandlers,
      registerHandlers,
      toast,
      showToast,
      dismissToast,
      confirmDialog,
      confirmDelete,
      closeConfirm,
    }),
    [
      data,
      counts,
      effectiveLoading,
      refresh,
      currentUser,
      logout,
      refreshUser,
      getHandlers,
      registerHandlers,
      toast,
      showToast,
      dismissToast,
      confirmDialog,
      confirmDelete,
      closeConfirm,
    ]
  );

  return (
    <GasProContext.Provider value={contextValue}>
      {children}
    </GasProContext.Provider>
  );
}

export function useGasPro() {
  return useContext(GasProContext);
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csvContent =
    "\uFEFF" +
    [headers.map(escape).join(";"), ...rows.map((r) => r.map(escape).join(";"))].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
