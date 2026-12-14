"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  Power,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useGasPro } from "@/components/GasProContext";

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
  const { showToast } = useGasPro();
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

      {/* Password Reset Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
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
                aria-label="Modalı kapat"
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
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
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
      )}
    </div>
  );
}

function CatalogsTab() {
  const { data, refresh, showToast, confirmDelete } = useGasPro();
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

export default function AyarlarPage() {
  const { currentUser } = useGasPro();
  const isAdmin = currentUser?.role === "ADMIN";
  const [activeTab, setActiveTab] = useState<"sifre" | "kullanicilar" | "tanimlar">("sifre");

  const effectiveTab = activeTab === "kullanicilar" && !isAdmin ? "sifre" : activeTab;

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
              : "Hesap güvenliği ve temel sistem tanımları"}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/50 via-slate-50/60 to-white px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab("sifre")}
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
              onClick={() => setActiveTab("kullanicilar")}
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
            onClick={() => setActiveTab("tanimlar")}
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

        {effectiveTab === "sifre" && <PasswordTab />}
        {effectiveTab === "kullanicilar" && isAdmin && currentUser && (
          <UsersTab currentUserId={currentUser.id} />
        )}
        {effectiveTab === "tanimlar" && <CatalogsTab />}
      </div>
    </div>
  );
}
