"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Heart,
  Lock,
  LogOut,
  Music,
  Newspaper,
  Pin,
  Plus,
  Save,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Utensils,
} from "lucide-react";
import type {
  AdminDashboardPayload,
  BankQrAccount,
  BanquetTableMeta,
  FeastCourse,
  GalleryPhotoItem,
  LoveStoryMilestone,
  MusicTrackItem,
  NewsPost,
  WeddingInfoSettings,
} from "@/types/wedding";

type AdminTabId =
  | "overview"
  | "info"
  | "gallery"
  | "qr"
  | "news"
  | "music"
  | "love_story"
  | "feast"
  | "account";

const CHUNK_SIZE_BYTES = 16 * 1024 * 1024; // 16 MB per chunk — unlimited total file size!

const COMMON_VIETQR_BANKS = [
  { code: "VCB", name: "Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)" },
  { code: "TCB", name: "Ngân hàng TMCP Kỹ thương Việt Nam (Techcombank)" },
  { code: "MB", name: "Ngân hàng TMCP Quân đội (MB Bank)" },
  { code: "ACB", name: "Ngân hàng TMCP Á Châu (ACB)" },
  { code: "BIDV", name: "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam (BIDV)" },
  { code: "ICB", name: "Ngân hàng TMCP Công Thương Việt Nam (VietinBank)" },
  { code: "VPB", name: "Ngân hàng TMCP Việt Nam Thịnh Vượng (VPBank)" },
  { code: "TPB", name: "Ngân hàng TMCP Tiên Phong (TPBank)" },
  { code: "STB", name: "Ngân hàng TMCP Sài Gòn Thương Tín (Sacombank)" },
  { code: "VBA", name: "Ngân hàng Nông nghiệp và Phát triển Nông thôn (Agribank)" },
];

async function uploadFileUnlimited(
  file: File,
  kind: "image" | "audio",
  onProgress?: (percent: number) => void,
): Promise<string> {
  const dotIdx = file.name.lastIndexOf(".");
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : kind === "audio" ? ".mp3" : ".jpg";
  const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE_BYTES));

  let finalUrl = "";
  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const start = chunkIndex * CHUNK_SIZE_BYTES;
    const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
    const slice = file.slice(start, end);

    const params = new URLSearchParams({
      uploadId,
      chunkIndex: String(chunkIndex),
      totalChunks: String(totalChunks),
      kind,
      ext,
    });

    const res = await fetch(`/api/admin/upload?${params.toString()}`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: slice,
    });

    const json = (await res.json()) as { ok?: boolean; url?: string; error?: string };
    if (!res.ok || !json.ok) {
      throw new Error(json.error ?? `Tải mảnh ${chunkIndex + 1}/${totalChunks} thất bại.`);
    }

    if (json.url) {
      finalUrl = json.url;
    }
    onProgress?.(Math.round(((chunkIndex + 1) / totalChunks) * 100));
  }

  if (!finalUrl) {
    throw new Error("Không nhận được đường dẫn file sau khi tải lên.");
  }
  return finalUrl;
}

export function AdminDashboardClient({ initialData }: { initialData: AdminDashboardPayload }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTabId>("overview");
  const [username, setUsername] = useState(initialData.username);

  // Editable sections
  const [info, setInfo] = useState<WeddingInfoSettings>(initialData.info);
  const [qrAccounts, setQrAccounts] = useState<BankQrAccount[]>(initialData.bankQrAccounts);
  const [gallery, setGallery] = useState<GalleryPhotoItem[]>(initialData.galleryPhotos);
  const [news, setNews] = useState<NewsPost[]>(initialData.newsPosts);
  const [milestones, setMilestones] = useState<LoveStoryMilestone[]>(
    initialData.loveStoryMilestones,
  );
  const [feastCourses, setFeastCourses] = useState<FeastCourse[]>(initialData.feastCourses);
  const [tables, setTables] = useState<BanquetTableMeta[]>(initialData.banquetTables);
  const [musicTracks, setMusicTracks] = useState<MusicTrackItem[]>(initialData.musicTracks);
  const [wishes, setWishes] = useState(initialData.wishes);

  // Status & upload indicators
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [wishSearch, setWishSearch] = useState("");
  const [tableSearch, setTableSearch] = useState("");

  // Admin password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState(initialData.username);
  const [newPassword, setNewPassword] = useState("");

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  };

  const syncFromPayload = (d: AdminDashboardPayload) => {
    setUsername(d.username);
    setInfo(d.info);
    setQrAccounts(d.bankQrAccounts);
    setGallery(d.galleryPhotos);
    setNews(d.newsPosts);
    setMilestones(d.loveStoryMilestones);
    setFeastCourses(d.feastCourses);
    setTables(d.banquetTables);
    setMusicTracks(d.musicTracks);
    setWishes(d.wishes);
  };

  const saveSection = async (section: string, data: unknown, successLabel: string) => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/wedding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, data }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        dashboard?: AdminDashboardPayload;
      };
      if (!res.ok || !json.ok) {
        if (res.status === 401) {
          router.push("/admin/login");
          return;
        }
        throw new Error(json.error ?? "Lưu thất bại.");
      }
      if (json.dashboard) {
        syncFromPayload(json.dashboard);
      }
      showToast("ok", successLabel);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Không thể lưu dữ liệu.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleWishVisibility = async (dbId: number, nextVisible: boolean) => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/wedding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "wish_visibility", dbId, isVisible: nextVisible }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        dashboard?: AdminDashboardPayload;
        error?: string;
      };
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Cập nhật thất bại.");
      if (json.dashboard) syncFromPayload(json.dashboard);
      showToast(
        "ok",
        nextVisible
          ? "Đã bật hiển thị lời chúc trên Cây Chúc Phúc 3D."
          : "Đã ẩn lời chúc khỏi Cây Chúc Phúc 3D.",
      );
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Lỗi cập nhật lời chúc.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWish = async (dbId: number, guestName: string) => {
    if (!window.confirm(`Xoá vĩnh viễn lời chúc của "${guestName}"?`)) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/wedding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "wish_delete", dbId }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        dashboard?: AdminDashboardPayload;
        error?: string;
      };
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Xoá thất bại.");
      if (json.dashboard) syncFromPayload(json.dashboard);
      showToast("ok", `Đã xoá lời chúc của ${guestName}.`);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Lỗi xoá lời chúc.");
    } finally {
      setSaving(false);
    }
  };

  const handleSingleImageUpload = async (
    file: File | undefined,
    label: string,
    onDone: (url: string) => void,
  ) => {
    if (!file) return;
    try {
      setUploadStatus(`Đang tải ${label}: 0%`);
      const url = await uploadFileUnlimited(file, "image", (pct) => {
        setUploadStatus(`Đang tải ${label}: ${pct}%`);
      });
      onDone(url);
      setUploadStatus(null);
      showToast("ok", `Đã tải lên ${label} thành công! Nhớ bấm Lưu để áp dụng.`);
    } catch (err) {
      setUploadStatus(null);
      showToast("err", err instanceof Error ? err.message : "Tải ảnh thất bại.");
    }
  };

  const handleBatchGalleryUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    const added: GalleryPhotoItem[] = [];
    try {
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        setUploadStatus(`Đang tải ảnh ${i + 1}/${list.length} (${f.name}): 0%`);
        const url = await uploadFileUnlimited(f, "image", (pct) => {
          setUploadStatus(`Đang tải ảnh ${i + 1}/${list.length} (${f.name}): ${pct}%`);
        });
        const cleanTitle = f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        added.push({
          id: Date.now() + i,
          url,
          caption: cleanTitle || "Khoảnh khắc hạnh phúc của Cô Dâu & Chú Rể",
          sortOrder: gallery.length + i + 1,
          isVisible: true,
        });
      }
      setGallery((prev) => [...prev, ...added]);
      setUploadStatus(null);
      showToast("ok", `Đã tải lên ${added.length} ảnh mới! Hãy kiểm tra chú thích và bấm Lưu Album.`);
    } catch (err) {
      setUploadStatus(null);
      showToast("err", err instanceof Error ? err.message : "Lỗi khi tải ảnh Album.");
    }
  };

  const handleAudioFilesUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    const added: MusicTrackItem[] = [];
    try {
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        setUploadStatus(`Đang tải nhạc ${i + 1}/${list.length} (${f.name}): 0%`);
        const url = await uploadFileUnlimited(f, "audio", (pct) => {
          setUploadStatus(`Đang tải nhạc ${i + 1}/${list.length} (${f.name}): ${pct}%`);
        });
        const cleanName = f.name.replace(/\.[^.]+$/, "");
        added.push({
          id: Date.now() + i,
          name: cleanName,
          kind: "audio",
          audioUrl: url,
          synthPreset: "",
          isActive: true,
          isDefault: musicTracks.every((t) => t.kind !== "audio") && i === 0,
          sortOrder: musicTracks.length + i + 1,
        });
      }
      setMusicTracks((prev) => {
        const hasNewDefault = added.some((a) => a.isDefault);
        const updatedPrev = hasNewDefault ? prev.map((t) => ({ ...t, isDefault: false })) : prev;
        return [...added, ...updatedPrev];
      });
      setUploadStatus(null);
      showToast("ok", `Đã tải lên ${added.length} bản nhạc! Bấm "Lưu Cài Đặt Nhạc" để áp dụng.`);
    } catch (err) {
      setUploadStatus(null);
      showToast("err", err instanceof Error ? err.message : "Lỗi tải file nhạc.");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newUsername,
          newPassword,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; username?: string; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error ?? "Cập nhật tài khoản thất bại.");
      }
      setUsername(json.username ?? newUsername);
      setCurrentPassword("");
      setNewPassword("");
      showToast("ok", "Đã cập nhật tài khoản quản trị thành công!");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Lỗi cập nhật tài khoản.");
    } finally {
      setSaving(false);
    }
  };

  const stats = useMemo(() => {
    const yesGuests = wishes
      .filter((w) => w.attending === "yes")
      .reduce((sum, w) => sum + (w.guestCount || 1), 0);
    const maybeGuests = wishes
      .filter((w) => w.attending === "maybe")
      .reduce((sum, w) => sum + (w.guestCount || 1), 0);
    const remoteCount = wishes.filter((w) => w.attending === "no").length;
    const visibleWishes = wishes.filter((w) => w.isVisible).length;
    return { yesGuests, maybeGuests, remoteCount, visibleWishes };
  }, [wishes]);

  const filteredWishes = useMemo(() => {
    const q = wishSearch.trim().toLowerCase();
    if (!q) return wishes;
    return wishes.filter(
      (w) =>
        w.guestName.toLowerCase().includes(q) ||
        w.relation.toLowerCase().includes(q) ||
        w.message.toLowerCase().includes(q),
    );
  }, [wishes, wishSearch]);

  const filteredTables = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return tables;
    return tables.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.guestGroup.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q),
    );
  }, [tables, tableSearch]);

  const navItems: { id: AdminTabId; label: string; icon: React.ReactNode; badge?: string }[] = [
    {
      id: "overview",
      label: "Tổng Quan & Lưu Bút",
      icon: <Users className="h-4 w-4" />,
      badge: String(wishes.length),
    },
    {
      id: "info",
      label: "Cô Dâu • Chú Rể & Lễ Cưới",
      icon: <Calendar className="h-4 w-4" />,
    },
    {
      id: "gallery",
      label: "Album Ảnh Cưới",
      icon: <Sparkles className="h-4 w-4" />,
      badge: String(gallery.length),
    },
    {
      id: "qr",
      label: "Mừng Cưới Mã QR",
      icon: <Gift className="h-4 w-4" />,
    },
    {
      id: "news",
      label: "Tin Tức & Thông Báo",
      icon: <Newspaper className="h-4 w-4" />,
      badge: String(news.length),
    },
    {
      id: "music",
      label: "Nhạc Nền Đám Cưới",
      icon: <Music className="h-4 w-4" />,
      badge: String(musicTracks.length),
    },
    {
      id: "love_story",
      label: "Chuyện Tình Yêu",
      icon: <Heart className="h-4 w-4" />,
    },
    {
      id: "feast",
      label: "Thực Đơn & 36 Bàn Tiệc",
      icon: <Utensils className="h-4 w-4" />,
    },
    {
      id: "account",
      label: "Tài Khoản & Hệ Thống",
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  return (
    <div className="fixed inset-0 select-text overflow-y-auto bg-[#f2f8ff] text-slate-800">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-sky-200/80 bg-white/95 px-4 py-3 shadow-xs backdrop-blur-xs sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1e3a5f] font-serif text-sm font-bold italic text-white">
              {info.monogram}
            </div>
            <div>
              <h1 className="font-serif text-base font-bold text-[#1e3a5f] sm:text-lg">
                Quản Trị Tiệc Cưới • {info.groomName} &amp; {info.brideName}
              </h1>
              <p className="text-[11px] text-slate-500">
                CSDL SQLite (`data/wedding.db`) • Đăng nhập: <strong>{username}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-[#1e3a5f] transition hover:bg-sky-100"
            >
              <ExternalLink className="h-3.5 w-3.5 text-sky-600" />
              <span>Xem Không Gian 3D</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Live Upload Banner & Toast */}
      {(uploadStatus || toast) && (
        <div className="fixed right-4 bottom-4 z-50 flex flex-col gap-2">
          {uploadStatus && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-sky-300 bg-[#1e3a5f] px-4 py-3 text-xs font-semibold text-white shadow-xl">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-sky-300 border-t-white" />
              <span>{uploadStatus}</span>
            </div>
          )}
          {toast && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs font-semibold shadow-xl ${
                toast.type === "ok"
                  ? "border-emerald-200 bg-emerald-600 text-white"
                  : "border-rose-200 bg-rose-600 text-white"
              }`}
            >
              {toast.text}
            </div>
          )}
        </div>
      )}

      <div className="mx-auto grid max-w-7xl gap-6 p-4 sm:p-6 lg:grid-cols-12">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3">
          <nav className="sticky top-20 flex gap-1.5 overflow-x-auto rounded-2xl border border-sky-200 bg-white p-2 shadow-2xs lg:flex-col">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex shrink-0 cursor-pointer items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    active
                      ? "bg-[#1e3a5f] text-white shadow-xs"
                      : "text-slate-700 hover:bg-sky-50"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        active ? "bg-sky-400/25 text-sky-100" : "bg-sky-100 text-[#1e3a5f]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Panel */}
        <section className="space-y-6 pb-16 lg:col-span-9">
          {/* ========================================================= */}
          {/* TAB 1: OVERVIEW & GUEST WISHES / RSVP                     */}
          {/* ========================================================= */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-slate-500">Tổng lời chúc lưu bút</div>
                  <div className="mt-1 font-serif text-2xl font-bold text-[#1e3a5f]">
                    {wishes.length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-emerald-600">
                    Đang hiện trên Cây 3D: {stats.visibleWishes}
                  </div>
                </div>
                <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-slate-500">Khách xác nhận tham dự</div>
                  <div className="mt-1 font-serif text-2xl font-bold text-emerald-700">
                    {stats.yesGuests} khách
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Đang sắp xếp: {stats.maybeGuests} khách
                  </div>
                </div>
                <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-slate-500">Album &amp; Tin tức</div>
                  <div className="mt-1 font-serif text-2xl font-bold text-[#1e3a5f]">
                    {gallery.length} ảnh
                  </div>
                  <div className="mt-0.5 text-[11px] text-sky-700">
                    {news.filter((n) => n.isPublished).length} bản tin đang mở
                  </div>
                </div>
                <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-slate-500">Danh sách Nhạc nền</div>
                  <div className="mt-1 font-serif text-2xl font-bold text-[#1e3a5f]">
                    {musicTracks.filter((m) => m.isActive).length} bài
                  </div>
                  <div className="mt-0.5 text-[11px] text-sky-700">
                    Âm lượng: {Math.round(info.musicVolume * 100)}%
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs">
                <div>
                  <h2 className="text-sm font-bold text-[#1e3a5f]">
                    Sao Lưu Dữ Liệu &amp; Xuất Danh Sách Khách Mời
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tải toàn bộ file SQLite (`wedding.db`) hoặc danh sách khách xác nhận tham dự mở bằng Excel
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="/api/admin/backup?type=csv"
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-50 px-4 py-2 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-100"
                  >
                    <Download className="h-3.5 w-3.5 text-sky-700" />
                    Xuất Excel RSVP (.csv)
                  </a>
                  <a
                    href="/api/admin/backup?type=db"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1e3a5f] px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải Backup SQLite (.db)
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-lg font-bold text-[#1e3a5f]">
                      Quản Lý Sổ Lưu Bút &amp; Cây Chúc Phúc 3D ({wishes.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Lời chúc khách gửi mặc định hiển thị ngay trên Cây Chúc Phúc 3D — bạn có thể Ẩn hoặc Xoá bất kỳ lúc nào
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={wishSearch}
                      onChange={(e) => setWishSearch(e.target.value)}
                      placeholder="Tìm tên khách, lời chúc..."
                      className="w-full rounded-full border border-sky-200 py-2 pr-3 pl-9 text-xs outline-none focus:border-[#1e3a5f]"
                    />
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {filteredWishes.length === 0 && (
                    <p className="py-8 text-center text-xs text-slate-400">
                      Chưa có lời chúc nào khớp tìm kiếm.
                    </p>
                  )}
                  {filteredWishes.map((w) => (
                    <div
                      key={w.id}
                      className={`rounded-2xl border p-4 transition ${
                        w.isVisible
                          ? "border-sky-100 bg-sky-50/40"
                          : "border-slate-200 bg-slate-100/70 opacity-70"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#1e3a5f]">{w.guestName}</span>
                            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                              {w.relation}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                w.attending === "yes"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : w.attending === "maybe"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              {w.attending === "yes"
                                ? `Tham dự (${w.guestCount} người)`
                                : w.attending === "maybe"
                                  ? `Đang xếp lịch (${w.guestCount} người)`
                                  : "Chúc từ xa"}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{w.createdAt}</div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleToggleWishVisibility(w.dbId, !w.isVisible)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                              w.isVisible
                                ? "border-sky-200 bg-white text-[#1e3a5f] hover:bg-sky-50"
                                : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            }`}
                          >
                            {w.isVisible ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                Ẩn
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                Hiện lại
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDeleteWish(w.dbId, w.guestName)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xoá
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
                        {w.message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 2: BRIDE & GROOM + CEREMONY DETAILS                   */}
          {/* ========================================================= */}
          {activeTab === "info" && (
            <div className="space-y-6 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1e3a5f]">
                    Thông Tin Cô Dâu • Chú Rể &amp; Đại Lễ Thành Hôn
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tự động đồng bộ lên Thiệp Mở Đầu, Thanh HUD, Cổng Rồng Phượng 3D và Sân Khấu Chính 3D
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    saveSection("info", info, "Đã lưu thông tin Cô Dâu - Chú Rể & Lễ cưới!")
                  }
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-800 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  Lưu Thông Tin Chung
                </button>
              </div>

              {/* Couple & Parents */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/40 p-4">
                  <div className="text-xs font-bold tracking-wider text-sky-800 uppercase">
                    Thông tin Nhà Trai &amp; Chú Rể
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Tên gọi ngắn Chú Rể (hiển thị tiêu đề lớn)
                    </label>
                    <input
                      type="text"
                      value={info.groomName}
                      onChange={(e) => setInfo({ ...info, groomName: e.target.value })}
                      className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Họ và tên đầy đủ Chú Rể
                    </label>
                    <input
                      type="text"
                      value={info.groomFullName}
                      onChange={(e) => setInfo({ ...info, groomFullName: e.target.value })}
                      className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Ông Bà Phụ Huynh Nhà Trai
                    </label>
                    <input
                      type="text"
                      value={info.groomParents}
                      onChange={(e) => setInfo({ ...info, groomParents: e.target.value })}
                      className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                    />
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/40 p-4">
                  <div className="text-xs font-bold tracking-wider text-sky-800 uppercase">
                    Thông tin Nhà Gái &amp; Cô Dâu
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Tên gọi ngắn Cô Dâu (hiển thị tiêu đề lớn)
                    </label>
                    <input
                      type="text"
                      value={info.brideName}
                      onChange={(e) => setInfo({ ...info, brideName: e.target.value })}
                      className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Họ và tên đầy đủ Cô Dâu
                    </label>
                    <input
                      type="text"
                      value={info.brideFullName}
                      onChange={(e) => setInfo({ ...info, brideFullName: e.target.value })}
                      className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Ông Bà Phụ Huynh Nhà Gái
                    </label>
                    <input
                      type="text"
                      value={info.brideParents}
                      onChange={(e) => setInfo({ ...info, brideParents: e.target.value })}
                      className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                    />
                  </div>
                </div>
              </div>

              {/* Date, Monogram & Venue */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Chữ bảng Cổng Cưới Rồng Phượng 3D (tự điền tuỳ ý)
                  </label>
                  <input
                    type="text"
                    value={info.gateTitle}
                    onChange={(e) => setInfo({ ...info, gateTitle: e.target.value })}
                    placeholder="VD: LỄ TÂN HÔN / LỄ VU QUY / LỄ THÀNH HÔN..."
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm font-semibold text-[#1e3a5f] outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Tên nghi lễ (Cửa sổ Đón khách &amp; Chia sẻ link)
                  </label>
                  <input
                    type="text"
                    value={info.ceremonyTitle}
                    onChange={(e) => setInfo({ ...info, ceremonyTitle: e.target.value })}
                    placeholder="VD: Lễ Thành Hôn / Lễ Tân Hôn / Lễ Vu Quy..."
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Chữ lồng Huy hiệu (Monogram Mặt tiền, Cổng &amp; Sân khấu 3D)
                  </label>
                  <input
                    type="text"
                    value={info.monogram}
                    onChange={(e) => setInfo({ ...info, monogram: e.target.value })}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Dòng chữ ngày lễ trên Bảng Đại Lễ Đường 3D
                  </label>
                  <input
                    type="text"
                    value={info.stageDateBanner}
                    onChange={(e) => setInfo({ ...info, stageDateBanner: e.target.value })}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Tiêu đề Màn Hình Panorama Cánh Trái (Sân khấu 3D)
                  </label>
                  <input
                    type="text"
                    value={info.stageLeftWingTitle}
                    onChange={(e) => setInfo({ ...info, stageLeftWingTitle: e.target.value })}
                    placeholder="VD: KHOẢNH KHẮC HẠNH PHÚC"
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Tiêu đề Màn Hình Panorama Cánh Phải (Sân khấu 3D)
                  </label>
                  <input
                    type="text"
                    value={info.stageRightWingTitle}
                    onChange={(e) => setInfo({ ...info, stageRightWingTitle: e.target.value })}
                    placeholder="VD: TRĂM NĂM VIÊN MÃN"
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Ngày giờ Dương lịch hiển thị
                  </label>
                  <input
                    type="text"
                    value={info.weddingDateDisplay}
                    onChange={(e) => setInfo({ ...info, weddingDateDisplay: e.target.value })}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Ngày Âm lịch hiển thị
                  </label>
                  <input
                    type="text"
                    value={info.lunarDateDisplay}
                    onChange={(e) => setInfo({ ...info, lunarDateDisplay: e.target.value })}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Tên Trung Tâm Hội Nghị / Địa Điểm Cưới
                  </label>
                  <input
                    type="text"
                    value={info.venueName}
                    onChange={(e) => setInfo({ ...info, venueName: e.target.value })}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Tên Sảnh Tiệc
                  </label>
                  <input
                    type="text"
                    value={info.hallName}
                    onChange={(e) => setInfo({ ...info, hallName: e.target.value })}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Địa chỉ chi tiết
                  </label>
                  <input
                    type="text"
                    value={info.venueAddress}
                    onChange={(e) => setInfo({ ...info, venueAddress: e.target.value })}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Link chỉ đường Google Maps
                  </label>
                  <input
                    type="url"
                    value={info.googleMapsUrl}
                    onChange={(e) => setInfo({ ...info, googleMapsUrl: e.target.value })}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>
              </div>

              {/* 3D Stage & Welcome Images */}
              <div className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/40 p-4">
                <div className="text-xs font-bold tracking-wider text-sky-800 uppercase">
                  Hình Ảnh Cổng Chào &amp; 3 Màn Hình Sân Khấu 3D
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    {
                      label: "Ảnh Chân Dung Chính (Sân khấu & Cổng chào)",
                      val: info.couplePortraitUrl,
                      set: (url: string) => setInfo((prev) => ({ ...prev, couplePortraitUrl: url })),
                    },
                    {
                      label: "Ảnh Bảng Welcome Đón Khách",
                      val: info.welcomeBoardImageUrl,
                      set: (url: string) =>
                        setInfo((prev) => ({ ...prev, welcomeBoardImageUrl: url })),
                    },
                    {
                      label: "Màn Hình LED Panorama Cánh Trái",
                      val: info.stageLeftWingUrl,
                      set: (url: string) => setInfo((prev) => ({ ...prev, stageLeftWingUrl: url })),
                    },
                    {
                      label: "Màn Hình LED Panorama Cánh Phải",
                      val: info.stageRightWingUrl,
                      set: (url: string) => setInfo((prev) => ({ ...prev, stageRightWingUrl: url })),
                    },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-sky-200 bg-white p-3">
                      <div className="text-xs font-bold text-[#1e3a5f]">{item.label}</div>
                      <img
                        src={item.val}
                        alt={item.label}
                        className="mt-2 h-32 w-full rounded-lg border border-sky-100 object-cover"
                      />
                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          value={item.val}
                          onChange={(e) => item.set(e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-sky-200 px-2.5 py-1.5 text-xs outline-none"
                        />
                        <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-200">
                          <Upload className="h-3.5 w-3.5" />
                          <span>Tải ảnh</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleSingleImageUpload(e.target.files?.[0], item.label, item.set)
                            }
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Event Schedule */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold tracking-wider text-sky-800 uppercase">
                    Lịch Trình Buổi Lễ
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setInfo({
                        ...info,
                        schedule: [...info.schedule, { time: "12:00", title: "Hoạt động mới..." }],
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm khung giờ
                  </button>
                </div>
                <div className="space-y-2">
                  {info.schedule.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.time}
                        onChange={(e) => {
                          const next = [...info.schedule];
                          next[idx] = { ...next[idx], time: e.target.value };
                          setInfo({ ...info, schedule: next });
                        }}
                        placeholder="10:15"
                        className="w-24 rounded-xl border border-sky-200 px-3 py-2 text-xs font-bold text-[#1e3a5f] outline-none"
                      />
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          const next = [...info.schedule];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setInfo({ ...info, schedule: next });
                        }}
                        className="flex-1 rounded-xl border border-sky-200 px-3.5 py-2 text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setInfo({
                            ...info,
                            schedule: info.schedule.filter((_, i) => i !== idx),
                          })
                        }
                        className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cake & Champagne Stories */}
              <div className="grid gap-4 sm:grid-cols-2">
                {(
                  [
                    { key: "cakeStory", heading: "Câu Chuyện Tháp Bánh Cưới 5 Tầng" },
                    { key: "champagneStory", heading: "Câu Chuyện Tháp Rượu Champagne" },
                  ] as const
                ).map(({ key, heading }) => {
                  const block = info[key];
                  return (
                    <div
                      key={key}
                      className="space-y-2.5 rounded-2xl border border-sky-100 bg-sky-50/40 p-4"
                    >
                      <div className="text-xs font-bold tracking-wider text-sky-800 uppercase">
                        {heading}
                      </div>
                      <input
                        type="text"
                        value={block.title}
                        onChange={(e) =>
                          setInfo({ ...info, [key]: { ...block, title: e.target.value } })
                        }
                        placeholder="Tiêu đề"
                        className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold outline-none"
                      />
                      <input
                        type="text"
                        value={block.subtitle}
                        onChange={(e) =>
                          setInfo({ ...info, [key]: { ...block, subtitle: e.target.value } })
                        }
                        placeholder="Phụ đề"
                        className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none"
                      />
                      <textarea
                        rows={5}
                        value={block.description}
                        onChange={(e) =>
                          setInfo({ ...info, [key]: { ...block, description: e.target.value } })
                        }
                        className="min-h-[124px] w-full resize-y rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-[#1e3a5f]"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={block.imageUrl}
                          onChange={(e) =>
                            setInfo({ ...info, [key]: { ...block, imageUrl: e.target.value } })
                          }
                          className="min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none"
                        />
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-sky-100 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-200">
                          <Upload className="h-3.5 w-3.5" />
                          <span>Ảnh</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleSingleImageUpload(e.target.files?.[0], heading, (url) =>
                                setInfo((prev) => ({
                                  ...prev,
                                  [key]: { ...prev[key], imageUrl: url },
                                })),
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 3: PHOTO GALLERY ALBUM                                */}
          {/* ========================================================= */}
          {activeTab === "gallery" && (
            <div className="space-y-5 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1e3a5f]">
                    Quản Lý Album Ảnh Cưới ({gallery.length} ảnh)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tải lên nhiều ảnh gốc chất lượng cao (không giới hạn dung lượng), sắp xếp thứ tự và chỉnh chú thích
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-100">
                    <Upload className="h-4 w-4 text-sky-700" />
                    <span>+ Tải Nhiều Ảnh Từ Máy</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleBatchGalleryUpload(e.target.files);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setGallery([
                        ...gallery,
                        {
                          id: Date.now(),
                          url: "/assets/07-couple-portrait-sample.jpg",
                          caption: "Chú thích ảnh cưới mới...",
                          sortOrder: gallery.length + 1,
                          isVisible: true,
                        },
                      ])
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-sky-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-50"
                  >
                    <Plus className="h-4 w-4" />
                    Thêm bằng Link
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      saveSection("gallery", gallery, "Đã lưu Album ảnh cưới vào SQLite!")
                    }
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    Lưu Album Ảnh
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {gallery.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      photo.isVisible
                        ? "border-sky-200 bg-sky-50/40"
                        : "border-slate-200 bg-slate-100 opacity-65"
                    }`}
                  >
                    <div className="relative overflow-hidden rounded-xl border border-sky-100 bg-white">
                      <img
                        src={photo.url}
                        alt={photo.caption}
                        className="aspect-16/10 w-full object-cover"
                      />
                      <span className="absolute top-2 left-2 rounded-full bg-[#1e3a5f]/85 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2">
                      <input
                        type="text"
                        value={photo.caption}
                        onChange={(e) => {
                          const next = [...gallery];
                          next[idx] = { ...next[idx], caption: e.target.value };
                          setGallery(next);
                        }}
                        placeholder="Chú thích bức ảnh..."
                        className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-[#1e3a5f]"
                      />
                      <input
                        type="text"
                        value={photo.url}
                        onChange={(e) => {
                          const next = [...gallery];
                          next[idx] = { ...next[idx], url: e.target.value };
                          setGallery(next);
                        }}
                        placeholder="Đường dẫn ảnh..."
                        className="w-full rounded-xl border border-sky-100 bg-white px-3 py-1.5 text-[11px] text-slate-500 outline-none"
                      />

                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const next = [...gallery];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              setGallery(next);
                            }}
                            className="cursor-pointer rounded-lg border border-sky-200 bg-white p-1.5 text-[#1e3a5f] disabled:opacity-40"
                            title="Đưa lên trước"
                          >
                            <ChevronUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === gallery.length - 1}
                            onClick={() => {
                              const next = [...gallery];
                              [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                              setGallery(next);
                            }}
                            className="cursor-pointer rounded-lg border border-sky-200 bg-white p-1.5 text-[#1e3a5f] disabled:opacity-40"
                            title="Đưa xuống sau"
                          >
                            <ChevronDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...gallery];
                              next[idx] = { ...next[idx], isVisible: !next[idx].isVisible };
                              setGallery(next);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1e3a5f]"
                          >
                            {photo.isVisible ? "Đang hiện" : "Đang ẩn"}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setGallery(gallery.filter((_, i) => i !== idx))}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xoá
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 4: BANK QR ACCOUNTS (GROOM & BRIDE)                   */}
          {/* ========================================================= */}
          {activeTab === "qr" && (
            <div className="space-y-5 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1e3a5f]">
                    Quản Lý Hòm Phong Bì Mã QR Mừng Cưới
                  </h2>
                  <p className="text-xs text-slate-500">
                    Cập nhật tài khoản Nhà Trai &amp; Nhà Gái — hỗ trợ tải ảnh QR riêng hoặc tự tạo mã VietQR chuẩn
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    saveSection("qr", qrAccounts, "Đã lưu thông tin Mã QR Mừng Cưới!")
                  }
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  Lưu Mã QR
                </button>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {qrAccounts.map((acc, idx) => {
                  const updateAcc = (patch: Partial<BankQrAccount>) => {
                    const next = [...qrAccounts];
                    next[idx] = { ...next[idx], ...patch };
                    setQrAccounts(next);
                  };

                  return (
                    <div
                      key={acc.side}
                      className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/40 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-[#1e3a5f] px-3 py-1 text-xs font-bold text-white">
                          {acc.side === "groom" ? "NHÀ TRAI (CHÚ RỂ)" : "NHÀ GÁI (CÔ DÂU)"}
                        </span>
                      </div>

                      <div className="mx-auto max-w-[200px] overflow-hidden rounded-2xl border border-sky-200 bg-white p-2 shadow-xs">
                        <img
                          src={acc.qrImageUrl}
                          alt={acc.badge}
                          className="aspect-square w-full object-contain"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Nhãn nút chuyển Tab
                        </label>
                        <input
                          type="text"
                          value={acc.badge}
                          onChange={(e) => updateAcc({ badge: e.target.value })}
                          className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Tiêu đề vai trò
                        </label>
                        <input
                          type="text"
                          value={acc.roleLabel}
                          onChange={(e) => updateAcc({ roleLabel: e.target.value })}
                          className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Chọn nhanh Ngân hàng phổ biến
                        </label>
                        <select
                          value=""
                          onChange={(e) => {
                            const found = COMMON_VIETQR_BANKS.find(
                              (b) => b.code === e.target.value,
                            );
                            if (found) {
                              updateAcc({ bankShortName: found.code, bankName: found.name });
                            }
                          }}
                          className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none"
                        >
                          <option value="">-- Chọn ngân hàng để điền nhanh --</option>
                          {COMMON_VIETQR_BANKS.map((b) => (
                            <option key={b.code} value={b.code}>
                              {b.code} — {b.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Mã NH (VietQR)
                          </label>
                          <input
                            type="text"
                            value={acc.bankShortName}
                            onChange={(e) => updateAcc({ bankShortName: e.target.value })}
                            placeholder="VCB / TCB"
                            className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold outline-none"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Tên hiển thị Ngân hàng
                          </label>
                          <input
                            type="text"
                            value={acc.bankName}
                            onChange={(e) => updateAcc({ bankName: e.target.value })}
                            className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Số tài khoản
                          </label>
                          <input
                            type="text"
                            value={acc.accountNumber}
                            onChange={(e) => updateAcc({ accountNumber: e.target.value })}
                            className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 font-mono text-xs font-bold outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Chủ tài khoản (Không dấu)
                          </label>
                          <input
                            type="text"
                            value={acc.accountHolder}
                            onChange={(e) => updateAcc({ accountHolder: e.target.value })}
                            className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold uppercase outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Ảnh Mã QR
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={acc.qrImageUrl}
                            onChange={(e) => updateAcc({ qrImageUrl: e.target.value })}
                            className="min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none"
                          />
                          <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-sky-100 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-200">
                            <Upload className="h-3.5 w-3.5" />
                            <span>Tải QR</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleSingleImageUpload(
                                  e.target.files?.[0],
                                  `Mã QR ${acc.badge}`,
                                  (url) => updateAcc({ qrImageUrl: url }),
                                )
                              }
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (!acc.bankShortName.trim() || !acc.accountNumber.trim()) {
                              showToast("err", "Vui lòng nhập Mã Ngân hàng và Số tài khoản trước.");
                              return;
                            }
                            const bankCode = acc.bankShortName.trim();
                            const stk = acc.accountNumber.trim();
                            const holder = encodeURIComponent(acc.accountHolder.trim());
                            updateAcc({
                              qrImageUrl: `https://img.vietqr.io/image/${bankCode}-${stk}-compact2.png?accountName=${holder}`,
                            });
                            showToast("ok", "Đã tạo link mã VietQR tự động! Hãy kiểm tra hình và bấm Lưu.");
                          }}
                          className="mt-2 w-full cursor-pointer rounded-xl border border-sky-300 bg-white py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                        >
                          ⚡ Tự tạo ảnh VietQR từ Mã Ngân hàng + Số tài khoản
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 5: NEWS & ANNOUNCEMENTS                               */}
          {/* ========================================================= */}
          {activeTab === "news" && (
            <div className="space-y-5 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1e3a5f]">
                    Tin Tức &amp; Thông Báo Sự Kiện ({news.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Hiển thị gọn gàng trong cửa sổ Thông Tin Tiệc tại Cổng Chào (không xê dịch bất kỳ vị trí thiết kế 3D nào)
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setNews([
                        {
                          id: Date.now(),
                          title: "Thông báo mới về sự kiện lễ cưới",
                          category: "Thông báo",
                          summary: "Tóm tắt ngắn gọn nội dung...",
                          content: "Nội dung chi tiết thông báo dành cho quan khách...",
                          imageUrl: "",
                          isPinned: true,
                          isPublished: true,
                          publishedAt: new Date().toLocaleDateString("vi-VN"),
                          sortOrder: 1,
                        },
                        ...news,
                      ])
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-100"
                  >
                    <Plus className="h-4 w-4" />
                    Thêm Bản Tin
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveSection("news", news, "Đã lưu danh sách Tin tức sự kiện!")}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    Lưu Tin Tức
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {news.map((post, idx) => {
                  const updatePost = (patch: Partial<NewsPost>) => {
                    const next = [...news];
                    next[idx] = { ...next[idx], ...patch };
                    setNews(next);
                  };
                  return (
                    <div
                      key={post.id}
                      className={`space-y-3 rounded-2xl border p-4 ${
                        post.isPublished
                          ? "border-sky-200 bg-sky-50/40"
                          : "border-slate-200 bg-slate-100 opacity-70"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updatePost({ isPinned: !post.isPinned })}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                              post.isPinned
                                ? "bg-amber-100 text-amber-800"
                                : "bg-white text-slate-500"
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" />
                            {post.isPinned ? "Đang ghim đầu" : "Ghim tin"}
                          </button>
                          <button
                            type="button"
                            onClick={() => updatePost({ isPublished: !post.isPublished })}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                              post.isPublished
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {post.isPublished ? "Đang xuất bản" : "Bản nháp / Ẩn"}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setNews(news.filter((_, i) => i !== idx))}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xoá tin
                        </button>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-4">
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Tiêu đề bản tin
                          </label>
                          <input
                            type="text"
                            value={post.title}
                            onChange={(e) => updatePost({ title: e.target.value })}
                            className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Chuyên mục
                          </label>
                          <input
                            type="text"
                            value={post.category}
                            onChange={(e) => updatePost({ category: e.target.value })}
                            placeholder="Thông báo / Dresscode"
                            className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Ngày hiển thị
                          </label>
                          <input
                            type="text"
                            value={post.publishedAt}
                            onChange={(e) => updatePost({ publishedAt: e.target.value })}
                            className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Tóm tắt ngắn
                        </label>
                        <input
                          type="text"
                          value={post.summary}
                          onChange={(e) => updatePost({ summary: e.target.value })}
                          className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Nội dung chi tiết
                        </label>
                        <textarea
                          rows={6}
                          value={post.content}
                          onChange={(e) => updatePost({ content: e.target.value })}
                          className="min-h-[144px] w-full resize-y rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-[#1e3a5f]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={post.imageUrl}
                          onChange={(e) => updatePost({ imageUrl: e.target.value })}
                          placeholder="Ảnh đính kèm (tuỳ chọn)..."
                          className="min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none"
                        />
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-sky-100 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-200">
                          <Upload className="h-3.5 w-3.5" />
                          <span>Tải ảnh minh hoạ</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleSingleImageUpload(
                                e.target.files?.[0],
                                `Ảnh tin tức #${idx + 1}`,
                                (url) => updatePost({ imageUrl: url }),
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 6: WEDDING BACKGROUND MUSIC                           */}
          {/* ========================================================= */}
          {activeTab === "music" && (
            <div className="space-y-5 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1e3a5f]">
                    Quản Lý Nhạc Nền Đám Cưới ({musicTracks.length} bài)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tải lên file nhạc `.mp3`, `.m4a`, `.wav`, `.ogg`, `.flac` không giới hạn dung lượng — khách có thể chuyển bài khi bấm vào Đàn Dương Cầm 3D trên sân khấu
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-100">
                    <Upload className="h-4 w-4 text-sky-700" />
                    <span>+ Tải File Nhạc Từ Máy</span>
                    <input
                      type="file"
                      accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleAudioFilesUpload(e.target.files);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      await saveSection("info", info, "Đã lưu cấu hình âm lượng & tự phát nhạc!");
                      await saveSection(
                        "music",
                        musicTracks,
                        "Đã lưu danh sách nhạc nền sự kiện!",
                      );
                    }}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    Lưu Cài Đặt Nhạc
                  </button>
                </div>
              </div>

              <div className="grid gap-4 rounded-2xl border border-sky-100 bg-sky-50/50 p-4 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={info.musicAutoplay}
                    onChange={(e) => setInfo({ ...info, musicAutoplay: e.target.checked })}
                    className="h-4 w-4 rounded accent-[#1e3a5f]"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#1e3a5f]">
                      Tự động phát nhạc nền khi khách bấm &ldquo;Mở Thiệp&rdquo;
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Khách vẫn có thể tắt/bật lại bằng nút Loa ở góc trên phải
                    </div>
                  </div>
                </label>

                <div>
                  <div className="mb-1 flex justify-between text-xs font-bold text-[#1e3a5f]">
                    <span>Âm lượng nhạc nền mặc định</span>
                    <span>{Math.round(info.musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={Math.round(info.musicVolume * 100)}
                    onChange={(e) =>
                      setInfo({ ...info, musicVolume: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-[#1e3a5f]"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {musicTracks.map((track, idx) => (
                  <div
                    key={track.id}
                    className={`rounded-2xl border p-4 ${
                      track.isActive
                        ? "border-sky-200 bg-white"
                        : "border-slate-200 bg-slate-100 opacity-65"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-1 items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            track.kind === "audio"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {track.kind === "audio" ? "File Nhạc MP3/Audio" : "Giai điệu Piano Synth"}
                        </span>
                        <input
                          type="text"
                          value={track.name}
                          onChange={(e) => {
                            const next = [...musicTracks];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setMusicTracks(next);
                          }}
                          className="min-w-[200px] flex-1 rounded-xl border border-sky-200 px-3 py-1.5 text-xs font-bold text-[#1e3a5f] outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setMusicTracks(
                              musicTracks.map((t, i) => ({
                                ...t,
                                isDefault: i === idx,
                                isActive: i === idx ? true : t.isActive,
                              })),
                            );
                          }}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                            track.isDefault
                              ? "bg-[#1e3a5f] text-white"
                              : "border border-sky-200 bg-sky-50 text-[#1e3a5f]"
                          }`}
                        >
                          {track.isDefault && <Check className="h-3.5 w-3.5" />}
                          {track.isDefault ? "Phát đầu tiên" : "Đặt làm bài đầu"}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const next = [...musicTracks];
                            next[idx] = { ...next[idx], isActive: !next[idx].isActive };
                            setMusicTracks(next);
                          }}
                          className="cursor-pointer rounded-full border border-sky-200 px-3 py-1 text-xs font-semibold text-slate-700"
                        >
                          {track.isActive ? "Đang bật" : "Đang tắt"}
                        </button>

                        <button
                          type="button"
                          onClick={() => setMusicTracks(musicTracks.filter((_, i) => i !== idx))}
                          className="cursor-pointer rounded-full border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {track.kind === "audio" && (
                      <div className="mt-3 grid items-center gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          value={track.audioUrl}
                          onChange={(e) => {
                            const next = [...musicTracks];
                            next[idx] = { ...next[idx], audioUrl: e.target.value };
                            setMusicTracks(next);
                          }}
                          placeholder="URL file nhạc (/api/uploads/audio/...)"
                          className="w-full rounded-xl border border-sky-100 px-3 py-1.5 text-xs text-slate-600 outline-none"
                        />
                        {track.audioUrl && (
                          <audio controls src={track.audioUrl} className="h-9 w-full" />
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 7: LOVE STORY MILESTONES                              */}
          {/* ========================================================= */}
          {activeTab === "love_story" && (
            <div className="space-y-5 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1e3a5f]">
                    Hành Lang Chuyện Tình Yêu ({milestones.length} cột mốc)
                  </h2>
                  <p className="text-xs text-slate-500">
                    4 cột mốc đầu tiên hiển thị trên 4 bệ đá hoa cương dọc Hành lang 36m; toàn bộ cột mốc hiển thị trong cửa sổ Timeline
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    saveSection("love_story", milestones, "Đã lưu Chuyện Tình Yêu!")
                  }
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  Lưu Chuyện Tình Yêu
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {milestones.map((ms, idx) => {
                  const updateMs = (patch: Partial<LoveStoryMilestone>) => {
                    const next = [...milestones];
                    next[idx] = { ...next[idx], ...patch };
                    setMilestones(next);
                  };
                  return (
                    <div
                      key={ms.id}
                      className="space-y-2.5 rounded-2xl border border-sky-200 bg-sky-50/40 p-4"
                    >
                      <div className="text-xs font-bold text-sky-800">
                        Cột mốc #{idx + 1} ({ms.side === "left" ? "Bên trái hành lang" : "Bên phải hành lang"})
                      </div>
                      <img
                        src={ms.imageUrl}
                        alt={ms.title}
                        className="aspect-16/10 w-full rounded-xl border border-sky-100 object-cover"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={ms.year}
                          onChange={(e) => updateMs({ year: e.target.value })}
                          placeholder="Mùa Thu 2022"
                          className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold outline-none"
                        />
                        <input
                          type="text"
                          value={ms.title}
                          onChange={(e) => updateMs({ title: e.target.value })}
                          placeholder="Tiêu đề"
                          className="col-span-2 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        value={ms.subtitle}
                        onChange={(e) => updateMs({ subtitle: e.target.value })}
                        placeholder="Phụ đề ngắn"
                        className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs outline-none"
                      />
                      <textarea
                        rows={5}
                        value={ms.description}
                        onChange={(e) => updateMs({ description: e.target.value })}
                        className="min-h-[124px] w-full resize-y rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-[#1e3a5f]"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={ms.imageUrl}
                          onChange={(e) => updateMs({ imageUrl: e.target.value })}
                          className="min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs outline-none"
                        />
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-sky-100 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-200">
                          <Upload className="h-3.5 w-3.5" />
                          <span>Đổi ảnh</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleSingleImageUpload(
                                e.target.files?.[0],
                                `Ảnh cột mốc ${ms.title}`,
                                (url) => updateMs({ imageUrl: url }),
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 8: FEAST COURSES & 36 BANQUET TABLES                  */}
          {/* ========================================================= */}
          {activeTab === "feast" && (
            <div className="space-y-6">
              {/* Feast Courses */}
              <div className="space-y-5 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#1e3a5f]">
                      Thực Đơn Mâm Cỗ Cưới ({feastCourses.length} món)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cập nhật thông tin từng món cỗ, ảnh toàn cảnh mâm cỗ và ảnh thiệp thực đơn
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      await saveSection("info", info, "Đã lưu ảnh Thực đơn!");
                      await saveSection("feast", feastCourses, "Đã lưu Thực đơn 8 món cỗ cưới!");
                    }}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    Lưu Thực Đơn
                  </button>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    {
                      label: "Ảnh Toàn Cảnh Mâm Cỗ",
                      val: info.feastOverviewImageUrl,
                      set: (url: string) =>
                        setInfo((prev) => ({ ...prev, feastOverviewImageUrl: url })),
                    },
                    {
                      label: "Ảnh Thiệp Thực Đơn (Menu Card)",
                      val: info.feastMenucardImageUrl,
                      set: (url: string) =>
                        setInfo((prev) => ({ ...prev, feastMenucardImageUrl: url })),
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-sky-100 bg-sky-50/40 p-3"
                    >
                      <div className="text-xs font-bold text-[#1e3a5f]">{item.label}</div>
                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          value={item.val}
                          onChange={(e) => item.set(e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs outline-none"
                        />
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f]">
                          <Upload className="h-3.5 w-3.5" />
                          <span>Tải ảnh</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleSingleImageUpload(e.target.files?.[0], item.label, item.set)
                            }
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {feastCourses.map((dish, idx) => {
                    const updateDish = (patch: Partial<FeastCourse>) => {
                      const next = [...feastCourses];
                      next[idx] = { ...next[idx], ...patch };
                      setFeastCourses(next);
                    };
                    return (
                      <div
                        key={dish.id}
                        className="space-y-2 rounded-2xl border border-sky-200 bg-sky-50/40 p-4"
                      >
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={dish.code}
                            onChange={(e) => updateDish({ code: e.target.value })}
                            className="rounded-xl border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-bold outline-none"
                          />
                          <input
                            type="text"
                            value={dish.category}
                            onChange={(e) => updateDish({ category: e.target.value })}
                            className="col-span-2 rounded-xl border border-sky-200 bg-white px-2.5 py-1.5 text-xs outline-none"
                          />
                        </div>
                        <input
                          type="text"
                          value={dish.name}
                          onChange={(e) => updateDish({ name: e.target.value })}
                          className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm font-bold text-[#1e3a5f] outline-none focus:border-[#1e3a5f]"
                        />
                        <input
                          type="text"
                          value={dish.subtitle}
                          onChange={(e) => updateDish({ subtitle: e.target.value })}
                          className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                        />
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Mô tả chi tiết món ăn
                          </label>
                          <textarea
                            rows={5}
                            value={dish.description}
                            onChange={(e) => updateDish({ description: e.target.value })}
                            className="min-h-[124px] w-full resize-y rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-[#1e3a5f]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Điểm nhấn nguyên liệu (mỗi dòng 1 ý)
                          </label>
                          <textarea
                            rows={5}
                            value={dish.highlights.join("\n")}
                            onChange={(e) =>
                              updateDish({ highlights: e.target.value.split("\n") })
                            }
                            className="min-h-[120px] w-full resize-y rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-[#1e3a5f]"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={dish.imageUrl}
                            onChange={(e) => updateDish({ imageUrl: e.target.value })}
                            className="min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-2.5 py-1.5 text-xs outline-none"
                          />
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-sky-100 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f]">
                            <Upload className="h-3.5 w-3.5" />
                            <span>Ảnh món</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleSingleImageUpload(
                                  e.target.files?.[0],
                                  dish.name,
                                  (url) => updateDish({ imageUrl: url }),
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 36 Banquet Tables */}
              <div className="space-y-4 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#1e3a5f]">
                      Sơ Đồ Nhóm Khách 36 Bàn Tiệc 3D
                    </h2>
                    <p className="text-xs text-slate-500">
                      Giữ nguyên toạ độ 36 bàn trong Đại sảnh 3D — cập nhật tên bàn và nhóm khách mời hiển thị khi rê chuột/click
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Lọc số bàn, nhóm khách..."
                      className="rounded-full border border-sky-200 px-3.5 py-2 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        saveSection("tables", tables, "Đã lưu danh sách 36 Bàn Tiệc!")
                      }
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      Lưu 36 Bàn
                    </button>
                  </div>
                </div>

                <div className="grid max-h-[520px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredTables.map((table) => {
                    const realIdx = tables.findIndex((t) => t.id === table.id);
                    return (
                      <div
                        key={table.id}
                        className="flex items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/40 p-2.5"
                      >
                        <span
                          className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold text-white ${
                            table.side === "left" ? "bg-[#1e3a5f]" : "bg-sky-600"
                          }`}
                        >
                          {table.side === "left" ? "Trái" : "Phải"}
                        </span>
                        <input
                          type="text"
                          value={table.name}
                          onChange={(e) => {
                            const next = [...tables];
                            next[realIdx] = { ...next[realIdx], name: e.target.value };
                            setTables(next);
                          }}
                          className="w-28 rounded-lg border border-sky-200 bg-white px-2 py-1.5 text-xs font-bold outline-none"
                        />
                        <input
                          type="text"
                          value={table.guestGroup}
                          onChange={(e) => {
                            const next = [...tables];
                            next[realIdx] = { ...next[realIdx], guestGroup: e.target.value };
                            setTables(next);
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 9: ADMIN ACCOUNT & SYSTEM SETTINGS                    */}
          {/* ========================================================= */}
          {activeTab === "account" && (
            <div className="grid gap-6 md:grid-cols-2">
              <form
                onSubmit={handleUpdateAccount}
                className="space-y-4 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6"
              >
                <div className="flex items-center gap-2.5">
                  <Lock className="h-5 w-5 text-[#1e3a5f]" />
                  <h2 className="font-serif text-lg font-bold text-[#1e3a5f]">
                    Đổi Tài Khoản &amp; Mật Khẩu Admin
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Mặc định khởi tạo là `admin` / `admin@123`. Khi đổi mật khẩu, mọi phiên đăng nhập cũ sẽ tự động bị đăng xuất để bảo mật.
                </p>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Tên đăng nhập mới
                  </label>
                  <input
                    type="text"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Mật khẩu hiện tại (bắt buộc xác nhận)
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Nhập mật khẩu đang dùng..."
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Mật khẩu mới (để trống nếu chỉ đổi tên đăng nhập)
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự..."
                    className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-sm outline-none focus:border-[#1e3a5f]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full cursor-pointer rounded-full bg-[#1e3a5f] py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
                >
                  Cập Nhật Tài Khoản Quản Trị
                </button>
              </form>

              <div className="space-y-4 rounded-2xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
                <h2 className="font-serif text-lg font-bold text-[#1e3a5f]">
                  Đồng Bộ Phụ Trợ Google Sheets (Tuỳ Chọn)
                </h2>
                <p className="text-xs leading-relaxed text-slate-500">
                  Mọi lời chúc &amp; xác nhận tham dự hiện đã được lưu trực tiếp vào cơ sở dữ liệu SQLite nội bộ (`data/wedding.db`). Nếu bạn muốn gửi bản sao đồng thời lên Google Sheets Webhook, nhập URL bên dưới:
                </p>
                <input
                  type="url"
                  value={info.googleSheetsWebhookUrl}
                  onChange={(e) =>
                    setInfo({ ...info, googleSheetsWebhookUrl: e.target.value })
                  }
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-xs outline-none focus:border-[#1e3a5f]"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    saveSection("info", info, "Đã lưu cấu hình Google Sheets Webhook!")
                  }
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-sky-300 bg-sky-50 px-5 py-2.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-100"
                >
                  <Save className="h-4 w-4" />
                  Lưu Webhook
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
