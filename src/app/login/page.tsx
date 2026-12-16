"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext) return "/";
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }
  if (trimmed === "/login" || trimmed.startsWith("/login?")) {
    return "/";
  }
  return trimmed;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      setError("Lütfen kullanıcı adınızı girin.");
      return;
    }
    if (!password) {
      setError("Lütfen şifrenizi girin.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: trimmedUsername,
          password,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setError(json.error || "Kullanıcı adı veya şifre hatalı.");
        return;
      }

      const nextPath = getSafeNextPath(searchParams.get("next"));
      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Sunucuya bağlanılamadı. Lütfen tekrar deneyin.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-100 px-4 py-10 text-slate-900">
      <div className="w-full max-w-md space-y-4">
        {/* Main Login Card */}
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-800 shadow-sm">
          {/* Card Brand Header */}
          <div className="border-b border-slate-200 bg-[#0f294a] px-6 py-6 text-center text-white">
            <h1 className="text-xl font-bold tracking-tight text-white">
              Boğaziçi Doğalgaz
            </h1>
            <p className="mt-1 text-xs font-medium text-slate-300">
              İş Takip ve Muhasebe Sistemi
            </p>
          </div>

          {/* Form Body */}
          <div className="p-6 sm:p-7">
            <div className="mb-5">
              <h2 className="text-base font-bold text-slate-900">Yetkili Girişi</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Devam etmek için kurumsal kullanıcı bilgilerinizi girin.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Kullanıcı Adı
                </label>
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  required
                  disabled={loading}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Kullanıcı adınız"
                  className="h-10 w-full rounded-md border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0f294a] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Şifre
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    disabled={loading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-md border border-slate-300 bg-white pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0f294a] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                    title={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                    disabled={loading}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-700 focus:outline-none disabled:opacity-60"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#0f294a] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#173a66] focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Giriş yapılıyor...</span>
                  </>
                ) : (
                  <span>Giriş Yap</span>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Bottom Security Badge */}
        <div className="text-center text-xs text-slate-500">
          AES-256-GCM Uçtan Uca Veri Şifreleme &amp; Güvenli Oturum
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen w-full items-center justify-center bg-slate-100 text-sm text-slate-600">
          Giriş ekranı yükleniyor...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
