"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  KeyRound,
  Loader2,
  Power,
  Save,
  Shield,
  Tag,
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

function formatDateTR(val?: string | null): string {
  if (!val) return "-";
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return trimmed;
}

function formatDateTimeTR(val?: string | null): string {
  if (!val) return "Hiç giriş yapmadı";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return formatDateTR(val);
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AdminUserManagementCard({ currentUserId }: { currentUserId: number }) {
  const { showToast } = useGasPro();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [listError, setListError] = useState("");

  // New user form
  const [newUsername, setNewUsername] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newUserPass, setNewUserPass] = useState("");
  const [newRole, setNewRole] = useState<"USER" | "ADMIN">("USER");
  const [creating, setCreating] = useState(false);

  // Row action states
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [resetPass, setResetPass] = useState("");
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
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newFullName.trim()) {
      showToast("Kullanıcı adı ve ad soyad zorunludur.");
      return;
    }
    if (newUserPass.length < 6) {
      showToast("Şifre en az 6 karakter olmalıdır.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/auth/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newUsername.trim(),
          fullName: newFullName.trim(),
          password: newUserPass,
          role: newRole,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || "Kullanıcı oluşturulamadı.");
        return;
      }
      setNewUsername("");
      setNewFullName("");
      setNewUserPass("");
      setNewRole("USER");
      showToast("Yeni kullanıcı başarıyla eklendi.");
      await loadUsers();
    } catch {
      showToast("Kullanıcı eklenirken bağlantı hatası oluştu.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (user: ManagedUser) => {
    if (user.id === currentUserId) {
      showToast("Kendi hesabınızı pasif duruma getiremezsiniz.");
      return;
    }
    setTogglingId(user.id);
    try {
      const res = await fetch("/api/auth/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, active: !user.active }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || "Kullanıcı durumu güncellenemedi.");
        return;
      }
      showToast(
        `${user.username} kullanıcısı ${!user.active ? "aktif" : "pasif"} duruma getirildi.`
      );
      await loadUsers();
    } catch {
      showToast("Durum güncellenirken bağlantı hatası oluştu.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPass.length < 6) {
      showToast("Yeni şifre en az 6 karakter olmalıdır.");
      return;
    }

    setResetBusy(true);
    try {
      const res = await fetch("/api/auth/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: resetTarget.id, newPassword: resetPass }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || "Şifre sıfırlanamadı.");
        return;
      }
      showToast(`${resetTarget.username} kullanıcısının şifresi sıfırlandı.`);
      setResetTarget(null);
      setResetPass("");
    } catch {
      showToast("Şifre sıfırlanırken bağlantı hatası oluştu.");
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Kullanıcı Yönetimi (Yönetici Paneli)
            </h2>
            <p className="text-xs text-slate-500">
              Sistem kullanıcılarını görüntüleyin, yeni hesap ekleyin, yetki ve şifrelerini yönetin
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <Shield className="h-3.5 w-3.5" />
          Yönetici Yetkisi
        </span>
      </div>

      {/* Add User Form */}
      <form
        onSubmit={handleCreateUser}
        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
          <UserPlus className="h-4 w-4 text-sky-600" />
          <span>Yeni Kullanıcı Ekle</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="new-user-username" className="mb-1 block text-xs font-semibold text-slate-600">
              Kullanıcı Adı *
            </label>
            <input
              id="new-user-username"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="ornek.kullanici"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-user-fullname" className="mb-1 block text-xs font-semibold text-slate-600">
              Ad Soyad *
            </label>
            <input
              id="new-user-fullname"
              required
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              placeholder="Ad Soyad"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-user-password" className="mb-1 block text-xs font-semibold text-slate-600">
              Şifre * (En az 6 karakter)
            </label>
            <input
              id="new-user-password"
              type="password"
              required
              minLength={6}
              value={newUserPass}
              onChange={(e) => setNewUserPass(e.target.value)}
              placeholder="••••••"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-user-role" className="mb-1 block text-xs font-semibold text-slate-600">
              Rol
            </label>
            <select
              id="new-user-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as "USER" | "ADMIN")}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-sky-500 focus:outline-none"
            >
              <option value="USER">Kullanıcı</option>
              <option value="ADMIN">Yönetici</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-700 disabled:opacity-60"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
            {creating ? "Ekleniyor..." : "Kullanıcı Ekle"}
          </button>
        </div>
      </form>

      {listError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {listError}
        </div>
      )}

      {/* Password Reset Inline Panel */}
      {resetTarget && (
        <form
          onSubmit={handleResetPassword}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4"
        >
          <div className="flex-1 min-w-[200px]">
            <label htmlFor="reset-user-pass" className="mb-1 block text-xs font-semibold text-amber-900">
              <strong>{resetTarget.username}</strong> ({resetTarget.fullName}) için Yeni Şifre (En az 6 karakter)
            </label>
            <input
              id="reset-user-pass"
              type="password"
              required
              minLength={6}
              autoFocus
              value={resetPass}
              onChange={(e) => setResetPass(e.target.value)}
              placeholder="Yeni şifre girin"
              className="h-9 w-full rounded-lg border border-amber-300 bg-white px-3 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={resetBusy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {resetBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
              {resetBusy ? "Kaydediliyor..." : "Şifreyi Sıfırla"}
            </button>
            <button
              type="button"
              onClick={() => {
                setResetTarget(null);
                setResetPass("");
              }}
              aria-label="Şifre sıfırlamayı iptal et"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
              İptal
            </button>
          </div>
        </form>
      )}

      {/* Users Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">Kullanıcı Adı</th>
              <th className="px-4 py-3 whitespace-nowrap">Ad Soyad</th>
              <th className="px-4 py-3 whitespace-nowrap">Rol</th>
              <th className="px-4 py-3 whitespace-nowrap">Durum</th>
              <th className="px-4 py-3 whitespace-nowrap">Son Giriş</th>
              <th className="px-4 py-3 whitespace-nowrap text-right">İşlemler</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loadingUsers ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                  Kullanıcılar yükleniyor...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                  Kayıtlı kullanıcı bulunamadı.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <tr key={u.id} className="hover:bg-sky-50/40">
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {u.username}
                      {isSelf && (
                        <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-sky-700">
                          Siz
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                      {u.fullName}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.role === "ADMIN"
                            ? "bg-indigo-100 text-indigo-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {u.role === "ADMIN" ? "Yönetici" : "Kullanıcı"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            u.active ? "bg-emerald-500" : "bg-rose-500"
                          }`}
                        />
                        {u.active ? "Aktif" : "Pasif"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTimeTR(u.lastLoginAt)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isSelf || togglingId === u.id}
                          onClick={() => handleToggleActive(u)}
                          title={
                            isSelf
                              ? "Kendi hesabınız pasif yapılamaz"
                              : u.active
                              ? "Kullanıcıyı Pasif Yap"
                              : "Kullanıcıyı Aktif Yap"
                          }
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            u.active
                              ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {u.active ? "Pasif Yap" : "Aktif Yap"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setResetPass("");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Şifre Sıfırla
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function GeneralToolsModule({ slug, title }: { slug: string; title: string }) {
  const { data, currentUser, refresh, showToast, confirmDelete } = useGasPro();
  const [busy, setBusy] = useState(false);

  // Kampanya
  const [saleCode, setSaleCode] = useState("");
  const [name, setName] = useState("");
  const [validUntil, setValidUntil] = useState("2026-12-31");
  const [productType, setProductType] = useState("Yoğuşmalı Kombi");

  // Şifre değiştirme
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newPass2, setNewPass2] = useState("");
  const [passError, setPassError] = useState("");
  const [passUpdatedAt, setPassUpdatedAt] = useState("");
  const [passBusy, setPassBusy] = useState(false);

  const campaigns = data?.campaigns || [];

  const saveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/gaspro/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          saleCode: saleCode || `KMP-${campaigns.length + 1}`,
          name,
          date: new Date().toISOString().slice(0, 10),
          validUntil,
          productType,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Kampanya kaydedilemedi.");
      }
      setSaleCode("");
      setName("");
      await refresh();
      showToast("Yeni kampanya kaydedildi.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Kampanya kaydedilirken hata oluştu.");
    } finally {
      setBusy(false);
    }
  };

  const deleteCampaign = (id: number) => {
    confirmDelete("Bu kampanya kaydını silmek istediğinize emin misiniz?", async () => {
      try {
        const res = await fetch(`/api/gaspro/campaigns?id=${id}`, { method: "DELETE" });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Kampanya silinemedi.");
        }
        await refresh();
        showToast("Kampanya silindi.");
      } catch (error) {
        showToast(error instanceof Error ? error.message : "Kampanya silinirken hata oluştu.");
      }
    });
  };

  // 1. KAMPANYA KAYDI
  if (slug === "kampanya-kaydi") {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Tag className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Kampanya Kaydı</h1>
              <p className="text-xs text-slate-500">Sezonluk kombi, tesisat ve vade kampanyalarını yönetin</p>
            </div>
          </div>

          <form onSubmit={saveCampaign} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Satış Kodu</label>
              <input value={saleCode} onChange={(e) => setSaleCode(e.target.value)} placeholder="KMP-2026" className="h-9 w-full rounded-lg border border-slate-200 px-3" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Kampanya Adı *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Geçerlilik Tarihi</label>
              <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Ürün Tipi</label>
              <input value={productType} onChange={(e) => setProductType(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
            </div>
            <div className="sm:col-span-4 flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" /> {busy ? "Kaydediliyor..." : "Kampanyayı Kaydet"}
              </button>
            </div>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Kod</th>
                <th className="px-4 py-3 whitespace-nowrap">Kampanya Adı</th>
                <th className="px-4 py-3 whitespace-nowrap">Başlangıç</th>
                <th className="px-4 py-3 whitespace-nowrap">Geçerlilik</th>
                <th className="px-4 py-3 whitespace-nowrap">Ürün Tipi</th>
                <th className="px-4 py-3 whitespace-nowrap">Sil</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    Kayıtlı kampanya yok.
                  </td>
                </tr>
              ) : (
                campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-sky-50/50">
                    <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{c.saleCode}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{c.name}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(c.date)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTR(c.validUntil)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{c.productType}</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        aria-label={`${c.name} kampanyasını sil`}
                        onClick={() => deleteCampaign(c.id)}
                        className="text-rose-600 hover:bg-rose-50 p-1 rounded"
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

  // 2. ŞİFRE DEĞİŞTİRME
  if (slug === "sifre-degistirme") {
    const handlePasswordSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setPassError("");

      if (!oldPass.trim()) {
        const msg = "Mevcut şifre boş bırakılamaz.";
        setPassError(msg);
        showToast(msg);
        return;
      }
      if (newPass.length < 6) {
        const msg = "Yeni şifre en az 6 karakter olmalıdır.";
        setPassError(msg);
        showToast(msg);
        return;
      }
      if (newPass === oldPass) {
        const msg = "Yeni şifre mevcut şifreden farklı olmalıdır.";
        setPassError(msg);
        showToast(msg);
        return;
      }
      if (newPass !== newPass2) {
        const msg = "Yeni şifreler eşleşmiyor.";
        setPassError(msg);
        showToast(msg);
        return;
      }

      setPassBusy(true);
      try {
        const res = await fetch("/api/auth/change-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currentPassword: oldPass,
            newPassword: newPass,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          const msg = json.error || "Şifre güncellenemedi.";
          setPassError(msg);
          showToast(msg);
          return;
        }

        const today = formatDateTR(new Date().toISOString().slice(0, 10));
        setOldPass("");
        setNewPass("");
        setNewPass2("");
        setPassUpdatedAt(today);
        showToast("Şifreniz başarıyla güncellendi.");
      } catch {
        const msg = "Sunucuya bağlanılamadı. Lütfen tekrar deneyin.";
        setPassError(msg);
        showToast(msg);
      } finally {
        setPassBusy(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Şifre Değiştirme</h1>
              <p className="text-xs text-slate-500">
                Boğaziçi Doğalgaz kullanıcı hesap güvenliği
                {currentUser ? ` — ${currentUser.fullName} (${currentUser.username})` : ""}
              </p>
            </div>
          </div>

          {passError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {passError}
            </div>
          )}

          {passUpdatedAt && !passError && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Hesap şifreniz {passUpdatedAt} tarihinde başarıyla güncellendi.</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-3" noValidate>
            <div>
              <label htmlFor="old-pass" className="mb-1 block text-xs font-semibold text-slate-600">
                Mevcut Şifre *
              </label>
              <input
                id="old-pass"
                required
                disabled={passBusy}
                type="password"
                autoComplete="current-password"
                value={oldPass}
                onChange={(e) => setOldPass(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-sky-500 focus:outline-none disabled:opacity-60"
              />
            </div>
            <div>
              <label htmlFor="new-pass" className="mb-1 block text-xs font-semibold text-slate-600">
                Yeni Şifre * (En az 6 karakter)
              </label>
              <input
                id="new-pass"
                required
                disabled={passBusy}
                minLength={6}
                type="password"
                autoComplete="new-password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-sky-500 focus:outline-none disabled:opacity-60"
              />
            </div>
            <div>
              <label htmlFor="new-pass-2" className="mb-1 block text-xs font-semibold text-slate-600">
                Yeni Şifre (Tekrar) *
              </label>
              <input
                id="new-pass-2"
                required
                disabled={passBusy}
                minLength={6}
                type="password"
                autoComplete="new-password"
                value={newPass2}
                onChange={(e) => setNewPass2(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-sky-500 focus:outline-none disabled:opacity-60"
              />
            </div>
            <button
              type="submit"
              disabled={passBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {passBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Güncelleniyor...</span>
                </>
              ) : (
                <span>Şifreyi Güncelle</span>
              )}
            </button>
          </form>
        </div>

        {currentUser?.role === "ADMIN" && (
          <AdminUserManagementCard currentUserId={currentUser.id} />
        )}
      </div>
    );
  }

  // 3. YARDIM İNDEKSİ
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
          <BookOpen className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-lg font-bold text-slate-900">{title}</h1>
          <p className="text-xs text-slate-500">Boğaziçi Doğalgaz Bulut Yönetim Sistemi Hızlı Başlangıç Kılavuzu</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-sm text-slate-600">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
          <div className="font-bold text-slate-900">1. Müşteri & Satış Takibi</div>
          <p>Sol menüden Müşteriler veya Satışlar ekranına giderek yeni kayıt açabilir, SİDAŞ iş adımlarını tek tıkla güncelleyebilirsiniz.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
          <div className="font-bold text-slate-900">2. Stok & Depo Yönetimi</div>
          <p>Stok Kartları, 5 tip Stok Fişi, Sipariş Formu, Seri No Sorgulama ve Toplu Fiyat Girişi ile deponuzu yönetebilirsiniz.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
          <div className="font-bold text-slate-900">3. Hesap Planı & Muhasebe</div>
          <p>Tahsilat, Ödeme, Kredi Kartı, Usta Hakedişi, Gider, Transfer, Mahsup fişleri ve Çek/Senet bordroları tek merkezden izlenir.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
          <div className="font-bold text-slate-900">4. Excel & PDF Çıktıları</div>
          <p>Üst çubuktaki ve rapor ekranlarındaki Excel / Yazdır butonlarıyla tüm listeleri anında dışa aktarabilirsiniz.</p>
        </div>
      </div>
    </div>
  );
}
