"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ExternalLink, Lock, Sparkles } from "lucide-react";

export function AdminLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Đăng nhập thất bại.");
        setLoading(false);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Không thể kết nối tới máy chủ.");
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 select-text overflow-y-auto bg-gradient-to-br from-[#eef7ff] via-white to-[#dceeff]">
      <div className="flex min-h-full items-center justify-center p-4 sm:p-8">
        <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-sky-200 bg-white/95 p-7 shadow-[0_24px_70px_rgba(30,58,95,0.16)] sm:p-9">
          <div className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-sky-200/50 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-16 h-40 w-40 rounded-full bg-sky-100/70 blur-3xl" />

          <div className="relative text-center">
            <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 py-1 text-xs font-semibold text-sky-800">
              <Sparkles className="h-3.5 w-3.5" />
              Hệ Thống Quản Trị Sự Kiện Tiệc Cưới
            </div>

            <div className="mx-auto mt-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1e3a5f] text-white shadow-md">
              <Lock className="h-6 w-6" />
            </div>

            <h1 className="mt-4 font-serif text-2xl font-bold text-[#1e3a5f] sm:text-3xl">
              Đăng Nhập Quản Trị
            </h1>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Quản lý thông tin Cô Dâu - Chú Rể, Album ảnh, Mã QR, Tin tức, Nhạc &amp; Sổ lưu bút
            </p>
          </div>

          <form onSubmit={handleSubmit} className="relative mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#1e3a5f]">
                Tài khoản quản trị
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-4 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#1e3a5f] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#1e3a5f]">Mật khẩu</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu quản trị..."
                className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-4 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#1e3a5f] focus:bg-white"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full cursor-pointer rounded-full bg-[#1e3a5f] py-3 text-sm font-semibold text-white shadow-md transition hover:bg-sky-800 disabled:opacity-60"
            >
              {loading ? "Đang xác thực..." : "Đăng Nhập Vào Trang Quản Trị"}
            </button>
          </form>

          <div className="relative mt-6 border-t border-sky-100 pt-4 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-[#1e3a5f]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Quay về Không gian Tiệc Cưới 3D
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
