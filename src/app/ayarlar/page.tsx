"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ClipboardList,
  Edit3,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  Power,
  Save,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { exportRowsToCsv, useGasPro } from "@/components/GasProContext";
import {
  getStepsForSaleCode,
  STANDARD_STEP_LIBRARY,
  type SaleCodeStepDef,
} from "@/lib/gaspro-menus";

interface ManagedUser {
  id: number;
  username: string;
  fullName: string;
  role: "ADMIN" | "USER";
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

const CORE_CATALOGS = [
  {
    key: "satis_kodlari",
    label: "Satış Tipleri",
    placeholder: "Örn: Kombi + Montaj + Proje",
  },
  {
    key: "odeme_cinsleri",
    label: "Ödeme Yöntemleri",
    placeholder: "Örn: Peşin, Havale / EFT, Kredi Kartı",
  },
  {
    key: "stok_gruplari_1",
    label: "Stok Grupları",
    placeholder: "Örn: Kombi, Radyatör, Boru & Fittings",
  },
] as const;

type CoreCatalogKey = (typeof CORE_CATALOGS)[number]["key"];

function formatDateTimeTR(val?: string | null): string {
  if (!val) return "Henüz giriş yok";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function PasswordTab() {
  const { showToast } = useGasPro();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    if (newPassword.length < 4) {
      setError("Yeni şifre en az 4 karakter olmalıdır.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Yeni şifre ve tekrar alanı birbiriyle eşleşmiyor.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Yeni şifre mevcut şifreden farklı olmalıdır.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Şifre değiştirilemedi.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(true);
      showToast("Şifreniz başarıyla güncellendi.");
    } catch {
      setError("Sunucuya bağlanılamadı.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg p-6">
      <h2 className="text-base font-bold text-slate-900">Şifre Değiştir</h2>
      <p className="mt-1 text-sm text-slate-500">
        Hesap güvenliğiniz için mevcut şifrenizi doğrulayıp yeni şifre belirleyin.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Şifreniz güncellendi.
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Mevcut Şifre
          </label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Yeni Şifre
          </label>
          <input
            type="password"
            required
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Yeni Şifre (Tekrar)
          </label>
          <input
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          Şifreyi Güncelle
        </button>
      </form>
    </div>
  );
}

function UsersTab({ currentUserId }: { currentUserId: number }) {
  const { registerHandlers, showToast } = useGasPro();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");

  // Create user form
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"USER" | "ADMIN">("USER");
  const [creating, setCreating] = useState(false);

  // Actions
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    setListError("");
    try {
      const res = await fetch("/api/auth/users", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setListError(json.error || "Kullanıcı listesi alınamadı.");
        return;
      }
      setUsers(Array.isArray(json.users) ? json.users : []);
    } catch {
      setListError("Kullanıcı listesi yüklenirken bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  useEffect(() => {
    if (!resetTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setResetTarget(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resetTarget]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !fullName.trim()) {
      showToast("Kullanıcı adı ve ad soyad zorunludur.");
      return;
    }
    if (password.length < 4) {
      showToast("Şifre en az 4 karakter olmalıdır.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/auth/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          fullName: fullName.trim(),
          password,
          role,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || "Kullanıcı eklenemedi.");
        return;
      }
      setUsername("");
      setFullName("");
      setPassword("");
      setRole("USER");
      await loadUsers();
      showToast("Yeni kullanıcı eklendi.");
    } catch {
      showToast("Kullanıcı eklenirken hata oluştu.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (u: ManagedUser) => {
    setTogglingId(u.id);
    try {
      const res = await fetch("/api/auth/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, active: !u.active }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || "Durum güncellenemedi.");
        return;
      }
      await loadUsers();
      showToast(`${u.username} ${!u.active ? "aktif" : "pasif"} yapıldı.`);
    } catch {
      showToast("İşlem sırasında hata oluştu.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPassword.length < 4) {
      showToast("Yeni şifre en az 4 karakter olmalıdır.");
      return;
    }

    setResetBusy(true);
    try {
      const res = await fetch("/api/auth/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: resetTarget.id, newPassword: resetPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || "Şifre sıfırlanamadı.");
        return;
      }
      setResetTarget(null);
      setResetPassword("");
      showToast(`${resetTarget.username} kullanıcısının şifresi sıfırlandı.`);
    } catch {
      showToast("Şifre sıfırlanırken hata oluştu.");
    } finally {
      setResetBusy(false);
    }
  };

  useEffect(() => {
    registerHandlers({
      onExportCsv: () => {
        exportRowsToCsv(
          "sistem-kullanicilari",
          ["Kullanıcı Adı", "Ad Soyad", "Rol", "Durum"],
          users.map((u) => [
            u.username,
            u.fullName,
            u.role === "ADMIN" ? "Yönetici" : "Kullanıcı",
            u.active ? "Aktif" : "Pasif",
          ])
        );
        showToast("Kullanıcı listesi CSV olarak indirildi.");
      },
    });
    return () => registerHandlers({});
  }, [registerHandlers, users, showToast]);

  if (resetTarget) {
    return (
      <div className="space-y-4 p-6">
        <button
          type="button"
          onClick={() => setResetTarget(null)}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Kullanıcılara Dön
        </button>
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Şifre Sıfırla</h3>
              <p className="text-xs text-slate-500">
                {resetTarget.fullName} (@{resetTarget.username})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              aria-label="Kapat"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <form onSubmit={handleResetPassword} className="space-y-4 p-6">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Yeni Şifre (en az 4 karakter)
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={resetBusy}
                className="h-10 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {resetBusy ? "Kaydediliyor..." : "Şifreyi Sıfırla"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Add User Form */}
      <form
        onSubmit={handleCreateUser}
        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5"
      >
        <div className="mb-4 flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">Yeni Kullanıcı Ekle</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Kullanıcı adı (örn: mehmet)"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-blue-500"
          />
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ad Soyad"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-blue-500"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Şifre (min 4 karakter)"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-blue-500"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "USER" | "ADMIN")}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="USER">Kullanıcı</option>
            <option value="ADMIN">Yönetici</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Kullanıcı Ekle
          </button>
        </div>
      </form>

      {/* Users Table */}
      {listError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {listError}
        </div>
      ) : loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Kullanıcılar yükleniyor...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500">
                <th className="px-4 py-3">Kullanıcı</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Durum</th>
                <th className="px-4 py-3 whitespace-nowrap">Son Giriş</th>
                <th className="px-4 py-3 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {u.fullName}{" "}
                        {isSelf && (
                          <span className="ml-1 text-xs font-normal text-blue-600">(Siz)</span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-400">@{u.username}</div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.role === "ADMIN"
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {u.role === "ADMIN" && <Shield className="h-3 w-3" />}
                        {u.role === "ADMIN" ? "Yönetici" : "Kullanıcı"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {u.active ? "Aktif" : "Pasif"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTimeTR(u.lastLoginAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setResetPassword("");
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Şifre Sıfırla
                        </button>
                        <button
                          type="button"
                          disabled={isSelf || togglingId === u.id}
                          onClick={() => handleToggleActive(u)}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-40 ${
                            u.active
                              ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                              : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {u.active ? "Pasif Yap" : "Aktif Yap"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function CatalogsTab() {
  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const [selectedKey, setSelectedKey] = useState<CoreCatalogKey>("satis_kodlari");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [adding, setAdding] = useState(false);

  const allCatalogs = useMemo(() => data?.catalogs || [], [data?.catalogs]);

  const countsByKey = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of allCatalogs) {
      map[c.catalogKey] = (map[c.catalogKey] || 0) + 1;
    }
    return map;
  }, [allCatalogs]);

  const activeCatalogMeta =
    CORE_CATALOGS.find((c) => c.key === selectedKey) || CORE_CATALOGS[0];

  const items = useMemo(() => {
    const list = allCatalogs.filter((c) => c.catalogKey === selectedKey);
    if (selectedKey === "satis_kodlari") {
      const getNum = (c: { name: string; description?: string }) => {
        const m = (c.description || "").match(/Kod:\s*(\d+)/i);
        if (m) return Number(m[1]);
        if (/^\d+$/.test(c.name.trim())) return Number(c.name.trim());
        return Number.MAX_SAFE_INTEGER;
      };
      return [...list].sort((a, b) => {
        const na = getNum(a);
        const nb = getNum(b);
        return na !== nb
          ? na - nb
          : a.name.localeCompare(b.name, "tr", { numeric: true, sensitivity: "base" });
      });
    }
    return list;
  }, [allCatalogs, selectedKey]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    try {
      const res = await fetch("/api/gaspro/catalogs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          catalogKey: selectedKey,
          name: name.trim(),
          description: description.trim(),
          active: true,
        }),
      });
      if (!res.ok) throw new Error("Kayıt eklenemedi");
      setName("");
      setDescription("");
      await refresh();
      showToast(`"${activeCatalogMeta.label}" listesine eklendi.`);
    } catch {
      showToast("Tanım eklenirken bir hata oluştu.");
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = (id: number, itemName: string) => {
    confirmDelete(
      `"${itemName}" tanımını silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const res = await fetch(`/api/gaspro/catalogs?id=${id}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("Silinemedi");
          await refresh();
          showToast("Tanım silindi.");
        } catch {
          showToast("Tanım silinirken bir hata oluştu.");
        }
      }
    );
  };

  useEffect(() => {
    registerHandlers({
      onExportCsv: () => {
        exportRowsToCsv(
          `katalog-${selectedKey}`,
          ["Tanım", "Açıklama"],
          items.map((it) => [it.name, it.description || ""])
        );
        showToast(`"${activeCatalogMeta.label}" listesi CSV olarak indirildi.`);
      },
    });
    return () => registerHandlers({});
  }, [registerHandlers, selectedKey, items, activeCatalogMeta.label, showToast]);

  return (
    <div className="space-y-6 p-6">
      {/* 3 Core Catalog Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {CORE_CATALOGS.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setSelectedKey(cat.key)}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
              selectedKey === cat.key
                ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                : "border-indigo-100 bg-indigo-50/60 text-indigo-800 hover:bg-indigo-100/80"
            }`}
          >
            {cat.label}
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                selectedKey === cat.key
                  ? "bg-white/20 text-white"
                  : "bg-white text-indigo-700"
              }`}
            >
              {countsByKey[cat.key] || 0}
            </span>
          </button>
        ))}
      </div>

      {/* Add Form */}
      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Yeni {activeCatalogMeta.label} Değeri *
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={activeCatalogMeta.placeholder}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Açıklama (Opsiyonel)
          </label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Kısa açıklama..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={adding}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          Ekle
        </button>
      </form>

      {/* Catalog Items Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500">
              <th className="px-4 py-3">Tanım</th>
              <th className="px-4 py-3">Açıklama</th>
              <th className="px-4 py-3 text-right">İşlem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-400">
                  Bu listede henüz kayıt bulunmamaktadır.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-slate-900">{item.name}</td>
                  <td className="px-4 py-3 text-slate-600">{item.description || "-"}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id, item.name)}
                      aria-label={`${item.name} tanımını sil`}
                      title="Sil"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function JobCodesWorkflowTab() {
  const { data, refresh, registerHandlers, showToast, confirmDelete } = useGasPro();
  const allCatalogs = useMemo(() => data?.catalogs || [], [data?.catalogs]);

  const jobCodes = useMemo(() => {
    const list = allCatalogs
      .filter((c) => c.catalogKey === "satis_kodlari" && c.active !== false)
      .map((c) => {
        const desc = (c.description || "").trim();
        const nm = (c.name || "").trim();
        const m = desc.match(/Kod:\s*(\d+)/i);
        const nameIsNum = /^\d+$/.test(nm);
        const code = m ? m[1] : nameIsNum ? nm : nm;
        const numCode = /^\d+$/.test(code) ? Number(code) : Number.MAX_SAFE_INTEGER;
        const title = nameIsNum ? desc.replace(/^Kod:\s*\d+\s*\|?\s*/i, "").trim() || nm : nm;
        const steps = getStepsForSaleCode(code, allCatalogs);
        return {
          id: c.id,
          code,
          numCode,
          title,
          steps,
        };
      });

    return list.sort((a, b) =>
      a.numCode !== b.numCode
        ? a.numCode - b.numCode
        : a.code.localeCompare(b.code, "tr", { numeric: true, sensitivity: "base" })
    );
  }, [allCatalogs]);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [stepList, setStepList] = useState<SaleCodeStepDef[]>([
    STANDARD_STEP_LIBRARY[0],
    STANDARD_STEP_LIBRARY[1],
    STANDARD_STEP_LIBRARY[8],
  ]);
  const [customStepLabel, setCustomStepLabel] = useState("");
  const [customStepDept, setCustomStepDept] = useState("Proje");
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setCodeInput("");
    setTitleInput("");
    setStepList([
      STANDARD_STEP_LIBRARY[0],
      STANDARD_STEP_LIBRARY[1],
      STANDARD_STEP_LIBRARY[8],
    ]);
    setCustomStepLabel("");
  };

  const startEdit = (item: (typeof jobCodes)[number]) => {
    setEditingId(item.id);
    setCodeInput(item.code);
    setTitleInput(item.title);
    setStepList(item.steps);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const addStandardStep = (st: SaleCodeStepDef) => {
    if (stepList.some((s) => s.stageKey === st.stageKey && s.label === st.label)) {
      showToast("Bu adım zaten listede var.");
      return;
    }
    setStepList((prev) => [...prev, st]);
  };

  const addCustomStep = () => {
    const lbl = customStepLabel.trim();
    if (!lbl) return;
    const nextKey = 100 + stepList.length + Math.floor(Math.random() * 900);
    setStepList((prev) => [
      ...prev,
      { stageKey: nextKey, label: lbl, dept: customStepDept || "Genel" },
    ]);
    setCustomStepLabel("");
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= stepList.length) return;
    setStepList((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const removeStep = (index: number) => {
    setStepList((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = codeInput.trim();
    const cleanTitle = titleInput.trim();
    if (!cleanCode || !cleanTitle) {
      showToast("Lütfen iş kodu ve iş adını girin.");
      return;
    }
    if (stepList.length === 0) {
      showToast("En az 1 iş adımı ekleyin.");
      return;
    }

    setSaving(true);
    try {
      // 1. Save / Update satis_kodlari entry
      const existingCodeEntry =
        editingId !== null
          ? allCatalogs.find((c) => c.id === editingId)
          : allCatalogs.find(
              (c) =>
                c.catalogKey === "satis_kodlari" &&
                (c.name.trim() === cleanCode ||
                  (c.description || "").includes(`Kod: ${cleanCode}`))
            );

      const codeRes = await fetch("/api/gaspro/catalogs", {
        method: existingCodeEntry ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          existingCodeEntry
            ? {
                id: existingCodeEntry.id,
                name: cleanTitle,
                description: `Kod: ${cleanCode}`,
                active: true,
              }
            : {
                catalogKey: "satis_kodlari",
                name: cleanTitle,
                description: `Kod: ${cleanCode}`,
                active: true,
              }
        ),
      });
      if (!codeRes.ok) {
        const err = await codeRes.json().catch(() => ({}));
        throw new Error(err.error || "İş kodu kaydedilemedi.");
      }

      // 2. Save / Update is_kodu_adimlari custom workflow
      const existingStepsEntry = allCatalogs.find(
        (c) => c.catalogKey === "is_kodu_adimlari" && c.name.trim() === cleanCode
      );
      const stepRes = await fetch("/api/gaspro/catalogs", {
        method: existingStepsEntry ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          existingStepsEntry
            ? {
                id: existingStepsEntry.id,
                name: cleanCode,
                description: JSON.stringify(stepList),
                active: true,
              }
            : {
                catalogKey: "is_kodu_adimlari",
                name: cleanCode,
                description: JSON.stringify(stepList),
                active: true,
              }
        ),
      });
      if (!stepRes.ok) {
        const err = await stepRes.json().catch(() => ({}));
        throw new Error(err.error || "İş adımları kaydedilemedi.");
      }

      await refresh();
      showToast(`Kod: ${cleanCode} — ${cleanTitle} (${stepList.length} adım) kaydedildi.`);
      resetForm();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Kayıt sırasında hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteJobCode = (item: (typeof jobCodes)[number]) => {
    confirmDelete(
      `"Kod: ${item.code} — ${item.title}" iş kodunu silmek istediğinize emin misiniz?`,
      async () => {
        try {
          const res = await fetch(`/api/gaspro/catalogs?id=${item.id}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("İş kodu silinemedi.");
          const customSteps = allCatalogs.find(
            (c) => c.catalogKey === "is_kodu_adimlari" && c.name.trim() === item.code
          );
          if (customSteps) {
            await fetch(`/api/gaspro/catalogs?id=${customSteps.id}`, { method: "DELETE" });
          }
          if (editingId === item.id) resetForm();
          await refresh();
          showToast(`Kod: ${item.code} silindi.`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Silme sırasında hata oluştu.");
        }
      }
    );
  };

  useEffect(() => {
    registerHandlers({
      onExportCsv: () => {
        exportRowsToCsv(
          "satis-kodlari-is-adimlari",
          ["İş Kodu", "İş Adı", "Adım Sayısı", "İş Adımları"],
          jobCodes.map((jc) => [
            jc.code,
            jc.title,
            jc.steps.length,
            jc.steps.map((s) => s.label).join(" -> "),
          ])
        );
        showToast("İş kodları ve adımları CSV olarak indirildi.");
      },
    });
    return () => registerHandlers({});
  }, [registerHandlers, jobCodes, showToast]);

  return (
    <div className="space-y-6 p-5 sm:p-6">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/40 via-white to-slate-50/60 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {editingId ? `İş Kodunu Düzenle (Kod: ${codeInput})` : "Yeni İş Kodu & İş Adımları Tanımla"}
            </h2>
            <p className="text-xs text-slate-500">
              Her iş koduna özel adım sırasını belirleyin; satış açarken bu adımlar otomatik yüklenir.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Yeni Kayıt Moduna Dön
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              İş Kodu (Sayısal) *
            </label>
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Örn: 250"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              İş Tipi / Açıklaması *
            </label>
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Örn: Kombi + Montaj + Proje"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Standard step quick-add chips */}
        <div>
          <p className="mb-2 text-xs font-semibold text-slate-600">
            Hazır Adımlardan Ekle (Tıklayarak ekleyin):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STANDARD_STEP_LIBRARY.map((st) => (
              <button
                key={`${st.stageKey}-${st.label}`}
                type="button"
                onClick={() => addStandardStep(st)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
              >
                <Plus className="h-3 w-3" />
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom step input */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="text"
            value={customStepLabel}
            onChange={(e) => setCustomStepLabel(e.target.value)}
            placeholder="Veya yeni özel adım adı yazın..."
            className="h-9 sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 text-xs focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={customStepDept}
            onChange={(e) => setCustomStepDept(e.target.value)}
            placeholder="Sorumlu Bölüm"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={addCustomStep}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Özel Adım Ekle
          </button>
        </div>

        {/* Ordered steps list */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="text-xs font-bold text-slate-700">
            Bu İş Kodunun Adım Sırası ({stepList.length} adım):
          </p>
          {stepList.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-400">
              Henüz adım eklenmedi. Yukarıdan adım ekleyin.
            </p>
          ) : (
            <div className="space-y-1.5">
              {stepList.map((st, idx) => (
                <div
                  key={`${st.stageKey}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-slate-800 truncate">{st.label}</span>
                    <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {st.dept}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveStep(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Yukarı taşı"
                      className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStep(idx, 1)}
                      disabled={idx === stepList.length - 1}
                      aria-label="Aşağı taşı"
                      className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStep(idx)}
                      aria-label="Adımı kaldır"
                      className="rounded p-1 text-rose-500 hover:bg-rose-50"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {editingId ? "Değişiklikleri Kaydet" : "İş Kodunu Kaydet"}
          </button>
        </div>
      </form>

      {/* Existing job codes list */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-800">
          Tanımlı İş Kodları ve Adım Düzenleri ({jobCodes.length})
        </h3>
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {jobCodes.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 p-4 hover:bg-slate-50/60 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded-lg bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                    Kod: {item.code}
                  </span>
                  <span className="text-sm font-bold text-slate-900">{item.title}</span>
                  <span className="text-xs text-slate-500">({item.steps.length} adım)</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.steps.map((s, idx) => (
                    <span
                      key={`${item.id}-${s.stageKey}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      <span className="font-bold text-indigo-600">{idx + 1}.</span>
                      {s.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Düzenle
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteJobCode(item)}
                  aria-label={`Kod ${item.code} sil`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type AyarlarTab = "is-kodlari" | "sifre" | "kullanicilar" | "tanimlar";

function isAyarlarTab(val: string | null): val is AyarlarTab {
  return val === "is-kodlari" || val === "kullanicilar" || val === "tanimlar" || val === "sifre";
}

function AyarlarContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useGasPro();
  const isAdmin = currentUser?.role === "ADMIN";
  const tabParam = searchParams.get("sekme") || searchParams.get("tab");
  const [manualTab, setManualTab] = useState<AyarlarTab | null>(() =>
    isAyarlarTab(tabParam) ? tabParam : null
  );

  const [prevTabParam, setPrevTabParam] = useState(tabParam);
  if (prevTabParam !== tabParam) {
    setPrevTabParam(tabParam);
    setManualTab(isAyarlarTab(tabParam) ? tabParam : null);
  }

  const effectiveTab: AyarlarTab = (() => {
    const resolved: AyarlarTab = isAyarlarTab(tabParam)
      ? tabParam
      : manualTab ?? (isAdmin ? "kullanicilar" : "sifre");
    return resolved === "kullanicilar" && !isAdmin ? "sifre" : resolved;
  })();

  const selectTab = (t: AyarlarTab) => {
    setManualTab(t);
    router.replace(`/ayarlar?sekme=${t}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3.5 rounded-2xl border border-indigo-100 border-l-4 border-l-indigo-600 bg-gradient-to-r from-indigo-50/80 to-white p-5 shadow-xs">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-slate-700 text-white shadow-sm">
          <Settings className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ayarlar</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {currentUser
              ? `${currentUser.fullName} (@${currentUser.username}) • ${
                  isAdmin ? "Yönetici" : "Kullanıcı"
                }`
              : "Hesap güvenliği, iş kodları ve temel sistem tanımları"}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/50 via-slate-50/60 to-white px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => selectTab("is-kodlari")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
              effectiveTab === "is-kodlari"
                ? "bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-600/20"
                : "bg-white text-slate-700 border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/70 hover:text-indigo-700"
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            İş Kodları &amp; İş Adımları
          </button>

          <button
            type="button"
            onClick={() => selectTab("sifre")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
              effectiveTab === "sifre"
                ? "bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-600/20"
                : "bg-white text-slate-700 border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/70 hover:text-indigo-700"
            }`}
          >
            <KeyRound className="h-4 w-4" />
            Şifre Değiştirme
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => selectTab("kullanicilar")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                effectiveTab === "kullanicilar"
                  ? "bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-600/20"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/70 hover:text-indigo-700"
              }`}
            >
              <Users className="h-4 w-4" />
              Kullanıcı Yönetimi
            </button>
          )}

          <button
            type="button"
            onClick={() => selectTab("tanimlar")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
              effectiveTab === "tanimlar"
                ? "bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-600/20"
                : "bg-white text-slate-700 border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/70 hover:text-indigo-700"
            }`}
          >
            <Layers className="h-4 w-4" />
            Temel Tanımlar
          </button>
        </div>

        {effectiveTab === "is-kodlari" && <JobCodesWorkflowTab />}
        {effectiveTab === "sifre" && <PasswordTab />}
        {effectiveTab === "kullanicilar" && isAdmin && currentUser && (
          <UsersTab currentUserId={currentUser.id} />
        )}
        {effectiveTab === "tanimlar" && <CatalogsTab />}
      </div>
    </div>
  );
}

export default function AyarlarPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Ayarlar yükleniyor...</div>}>
      <AyarlarContent />
    </Suspense>
  );
}
