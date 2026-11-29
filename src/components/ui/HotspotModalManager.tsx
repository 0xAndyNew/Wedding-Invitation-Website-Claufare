"use client";

import { useState } from "react";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Gift,
  Heart,
  MapPin,
  Newspaper,
  Pin,
  Sparkles,
  Utensils,
  X,
} from "lucide-react";
import { playCelebrationChime, playClickChime } from "@/audio/weddingSound";
import { submitWishToGoogleSheets } from "@/integrations/googleSheetsRsvp";
import { useWeddingStore } from "@/state/useWeddingStore";
import type { GuestWish } from "@/types/wedding";

export function HotspotModalManager() {
  const activeModal = useWeddingStore((s) => s.activeModal);
  const closeModal = useWeddingStore((s) => s.closeModal);
  const openHotspotModal = useWeddingStore((s) => s.openHotspotModal);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);
  const triggerSparkleBurst = useWeddingStore((s) => s.triggerSparkleBurst);
  const siteData = useWeddingStore((s) => s.siteData);
  const wishes = useWeddingStore((s) => s.wishes);
  const addGuestWish = useWeddingStore((s) => s.addGuestWish);

  const [welcomeTab, setWelcomeTab] = useState<"schedule" | "news">("schedule");
  const [qrTab, setQrTab] = useState<"groom" | "bride">("groom");
  const [copiedAcc, setCopiedAcc] = useState<string | null>(null);
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [feastViewTab, setFeastViewTab] = useState<"dishes" | "overview" | "menucard">("dishes");

  // Guestbook & RSVP form state
  const [guestName, setGuestName] = useState("");
  const [relation, setRelation] = useState("Bạn Cô Dâu - Chú Rể");
  const [attending, setAttending] = useState<"yes" | "maybe" | "no">("yes");
  const [guestCount, setGuestCount] = useState(1);
  const [wishText, setWishText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  if (!activeModal) return null;

  const {
    info,
    bankQrAccounts,
    feastCourses,
    galleryPhotos,
    loveStoryMilestones,
    newsPosts,
  } = siteData;

  const selectedCourse =
    feastCourses.find((c) => c.id === (activeModal.dishId ?? 1)) ?? feastCourses[0];

  const selectedMilestone =
    loveStoryMilestones.find((m) => m.id === (activeModal.milestoneId ?? "story-1")) ??
    loveStoryMilestones[0];

  const activeQrSide = activeModal.qrSide ?? qrTab;
  const currentQr = bankQrAccounts.find((a) => a.side === activeQrSide) ?? bankQrAccounts[0];
  const safeGalleryIdx = galleryPhotos.length > 0 ? galleryIdx % galleryPhotos.length : 0;

  const handleCopyAccount = async (acc: string) => {
    try {
      await navigator.clipboard.writeText(acc);
      setCopiedAcc(acc);
      playClickChime(soundEnabled);
      window.setTimeout(() => setCopiedAcc(null), 2200);
    } catch {
      setCopiedAcc(acc);
    }
  };

  const handleWishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim() || !wishText.trim()) return;
    setSubmitting(true);

    const payload = {
      guestName: guestName.trim(),
      relation: relation.trim() || "Khách mời",
      attending,
      guestCount,
      message: wishText.trim(),
    };

    let savedWish: GuestWish = {
      id: `wish-${Date.now()}`,
      ...payload,
      createdAt: "Vừa xong",
    };

    try {
      const res = await fetch("/api/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok?: boolean; wish?: GuestWish };
      if (res.ok && json.ok && json.wish) {
        savedWish = json.wish;
      }
    } catch {
      // Fallback to local optimistic wish if offline
    }

    submitWishToGoogleSheets(savedWish, info.googleSheetsWebhookUrl).catch(() => {});
    addGuestWish(savedWish);
    playCelebrationChime(soundEnabled);
    setSubmitting(false);
    setSubmitSuccess(true);
    setGuestName("");
    setWishText("");
    window.setTimeout(() => setSubmitSuccess(false), 3500);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex select-text items-center justify-center bg-slate-900/35 p-3 backdrop-blur-sm sm:p-6"
      onClick={() => closeModal(false)}
    >
      <div
        className="relative max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-sky-200 bg-white/96 p-5 shadow-[0_24px_80px_rgba(15,41,74,0.25)] sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={() => closeModal(false)}
          aria-label="Đóng cửa sổ"
          className="absolute top-4 right-4 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-[#1e3a5f] transition hover:bg-sky-100"
        >
          <X className="h-4 w-4" />
        </button>

        {/* =============================================================== */}
        {/* 1. WELCOME INFO, SCHEDULE & EVENT NEWS MODAL                    */}
        {/* =============================================================== */}
        {activeModal.kind === "welcome_info" && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-sky-100 bg-sky-50/50">
              <img
                src={info.welcomeBoardImageUrl}
                alt="Bảng đón khách lễ thành hôn"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
                  <Calendar className="h-3.5 w-3.5" />
                  Trạm 1 • Cổng Vòm Hoa Đón Khách
                </span>
                <h2 className="mt-3 font-serif text-2xl font-bold text-[#1e3a5f] sm:text-3xl">
                  {info.ceremonyTitle} {info.groomName} &amp; {info.brideName}
                </h2>
                <p className="mt-1 text-sm font-semibold text-sky-700">
                  {info.weddingDateDisplay}
                </p>
                <p className="text-xs italic text-slate-500">{info.lunarDateDisplay}</p>

                {newsPosts.length > 0 && (
                  <div className="mt-3 inline-flex rounded-full border border-sky-200 bg-sky-50 p-1">
                    <button
                      type="button"
                      onClick={() => setWelcomeTab("schedule")}
                      className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                        welcomeTab === "schedule"
                          ? "bg-[#1e3a5f] text-white"
                          : "text-[#1e3a5f] hover:bg-sky-100"
                      }`}
                    >
                      Lịch trình &amp; Địa điểm
                    </button>
                    <button
                      type="button"
                      onClick={() => setWelcomeTab("news")}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                        welcomeTab === "news"
                          ? "bg-[#1e3a5f] text-white"
                          : "text-[#1e3a5f] hover:bg-sky-100"
                      }`}
                    >
                      <Newspaper className="h-3 w-3" />
                      Tin tức &amp; Lưu ý ({newsPosts.length})
                    </button>
                  </div>
                )}

                {welcomeTab === "schedule" || newsPosts.length === 0 ? (
                  <>
                    <div className="mt-4 rounded-2xl border border-sky-100 bg-sky-50/70 p-4">
                      <div className="flex items-start gap-2.5">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                        <div>
                          <div className="text-sm font-bold text-[#1e3a5f]">{info.venueName}</div>
                          <div className="text-xs font-medium text-sky-800">{info.hallName}</div>
                          <div className="mt-0.5 text-xs text-slate-600">{info.venueAddress}</div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      <div className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                        Lịch trình buổi lễ
                      </div>
                      {info.schedule.map((item, idx) => (
                        <div
                          key={`${item.time}-${idx}`}
                          className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white px-3.5 py-2 shadow-2xs"
                        >
                          <span className="rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-bold text-[#1e3a5f]">
                            {item.time}
                          </span>
                          <span className="text-xs font-medium text-slate-700 sm:text-sm">
                            {item.title}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
                    {newsPosts.map((post) => (
                      <div
                        key={post.id}
                        className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
                            {post.isPinned && <Pin className="h-3 w-3 text-amber-600" />}
                            {post.category}
                          </span>
                          <span className="text-[10px] text-slate-400">{post.publishedAt}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-bold text-[#1e3a5f]">{post.title}</h3>
                        {post.imageUrl && (
                          <img
                            src={post.imageUrl}
                            alt={post.title}
                            className="mt-2 max-h-32 w-full rounded-xl object-cover"
                          />
                        )}
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {post.content || post.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                <a
                  href={info.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-3 text-xs font-semibold text-white transition hover:bg-sky-800 sm:text-sm"
                >
                  <ExternalLink className="h-4 w-4" />
                  Mở Google Maps Chỉ Đường
                </a>
                <button
                  type="button"
                  onClick={() => closeModal(true)}
                  className="cursor-pointer rounded-full border border-sky-300 bg-sky-50 px-5 py-3 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-100 sm:text-sm"
                >
                  Tiếp tục đi vào Sảnh Tiệc →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 2. 3D GIFT BOX QR MODAL (HÒM PHONG BÌ MỪNG CƯỚI)                */}
        {/* =============================================================== */}
        {activeModal.kind === "gift_qr" && currentQr && (
          <div>
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3.5 py-1 text-xs font-semibold text-sky-800">
                <Gift className="h-3.5 w-3.5" />
                Hòm Phong Bì Mừng Cưới 3D
              </span>
              <h2 className="mt-2 font-serif text-2xl font-bold text-[#1e3a5f] sm:text-3xl">
                Gửi Quà Mừng Cưới Online (VietQR)
              </h2>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Quét mã QR bằng ứng dụng ngân hàng hoặc nhấn giữ ảnh / tải mã QR về điện thoại
              </p>
            </div>

            <div className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-2 rounded-full border border-sky-200 bg-sky-50/80 p-1.5">
              {bankQrAccounts.map((acc) => {
                const active = activeQrSide === acc.side;
                return (
                  <button
                    key={acc.side}
                    type="button"
                    onClick={() => {
                      setQrTab(acc.side);
                      openHotspotModal({ kind: "gift_qr", qrSide: acc.side });
                    }}
                    className={`cursor-pointer rounded-full py-2 text-xs font-bold transition sm:text-sm ${
                      active
                        ? "bg-[#1e3a5f] text-white shadow-sm"
                        : "text-[#1e3a5f] hover:bg-sky-100"
                    }`}
                  >
                    {acc.badge}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 grid items-center gap-6 md:grid-cols-2">
              <div className="mx-auto max-w-xs overflow-hidden rounded-2xl border-2 border-sky-200 bg-white shadow-md">
                <img
                  src={currentQr.qrImageUrl}
                  alt={currentQr.badge}
                  decoding="async"
                  className="h-auto w-full object-contain"
                />
              </div>

              <div className="space-y-4 rounded-2xl border border-sky-100 bg-sky-50/60 p-5">
                <div>
                  <div className="text-xs font-semibold tracking-wider text-sky-700 uppercase">
                    {currentQr.roleLabel}
                  </div>
                  <div className="mt-1 text-base font-bold text-[#1e3a5f]">
                    {currentQr.bankName}
                  </div>
                </div>

                <div className="rounded-xl border border-sky-200 bg-white p-3.5">
                  <div className="text-[11px] text-slate-500">Số tài khoản</div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-lg font-bold tracking-wider text-[#1e3a5f]">
                      {currentQr.accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyAccount(currentQr.accountNumber)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-bold text-[#1e3a5f] transition hover:bg-sky-200"
                    >
                      {copiedAcc === currentQr.accountNumber ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Đã chép
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Sao chép
                        </>
                      )}
                    </button>
                  </div>
                  <div className="mt-2 text-xs text-slate-600">
                    Chủ TK: <strong>{currentQr.accountHolder}</strong>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <a
                    href={currentQr.qrImageUrl}
                    download={`QR-${currentQr.side}-${currentQr.accountNumber}.png`}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#1e3a5f] px-4 py-3 text-xs font-semibold text-white transition hover:bg-sky-800"
                  >
                    <Download className="h-4 w-4" />
                    Tải Ảnh Mã QR
                  </a>
                  <button
                    type="button"
                    onClick={() => openHotspotModal({ kind: "couple_stage" })}
                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-sky-300 bg-white px-4 py-3 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-50"
                  >
                    <Heart className="h-4 w-4 text-sky-600" />
                    Gửi Lời Chúc Mừng
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 3. FEAST MENU & INDIVIDUAL DISH DETAIL MODAL                    */}
        {/* =============================================================== */}
        {(activeModal.kind === "feast_menu" || activeModal.kind === "feast_dish") &&
          selectedCourse && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 pr-10">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
                    <Utensils className="h-3.5 w-3.5" />
                    {activeModal.tableName
                      ? `Đang xem: ${activeModal.tableName}`
                      : "Trạm 2 • Hệ Thống Bàn Tiệc Hai Bên Sảnh"}
                  </span>
                  <h2 className="mt-1.5 font-serif text-2xl font-bold text-[#1e3a5f]">
                    Thực Đơn Mâm Cỗ Cưới (6 Món Chính + Tráng Miệng + Đồ Uống)
                  </h2>
                </div>

                <div className="flex gap-1.5 rounded-full border border-sky-200 bg-sky-50 p-1">
                  {[
                    { id: "dishes", label: "Chi Tiết Từng Món" },
                    { id: "overview", label: "Toàn Cảnh Mâm Cỗ" },
                    { id: "menucard", label: "Thiệp Thực Đơn" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFeastViewTab(tab.id as typeof feastViewTab)}
                      className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        feastViewTab === tab.id
                          ? "bg-[#1e3a5f] text-white"
                          : "text-[#1e3a5f] hover:bg-sky-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {feastViewTab === "overview" && (
                <div className="mt-4 overflow-hidden rounded-2xl border border-sky-200">
                  <img
                    src={info.feastOverviewImageUrl}
                    alt="Toàn cảnh mâm cỗ cưới VIP"
                    decoding="async"
                    className="max-h-[56vh] w-full object-cover"
                  />
                </div>
              )}

              {feastViewTab === "menucard" && (
                <div className="mt-4 flex justify-center">
                  <img
                    src={info.feastMenucardImageUrl}
                    alt="Thiệp thực đơn tiệc cưới"
                    decoding="async"
                    className="max-h-[60vh] rounded-2xl border border-sky-200 object-contain shadow-sm"
                  />
                </div>
              )}

              {feastViewTab === "dishes" && (
                <div className="mt-4">
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {feastCourses.map((dish) => {
                      const active = selectedCourse.id === dish.id;
                      return (
                        <button
                          key={dish.id}
                          type="button"
                          onClick={() => {
                            playClickChime(soundEnabled);
                            openHotspotModal({ kind: "feast_dish", dishId: dish.id });
                          }}
                          className={`cursor-pointer rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                            active
                              ? "border-[#1e3a5f] bg-[#1e3a5f] text-white shadow-xs"
                              : "border-sky-100 bg-sky-50/70 text-[#1e3a5f] hover:bg-sky-100"
                          }`}
                        >
                          <div className="text-[10px] opacity-80">{dish.code}</div>
                          <div className="truncate font-bold">{dish.name}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 grid items-center gap-5 rounded-2xl border border-sky-100 bg-sky-50/50 p-4 md:grid-cols-2">
                    <div className="overflow-hidden rounded-xl border border-sky-200 bg-white">
                      <img
                        src={selectedCourse.imageUrl}
                        alt={selectedCourse.name}
                        decoding="async"
                        className="aspect-16/10 w-full object-cover"
                      />
                    </div>
                    <div>
                      <span className="rounded-full bg-sky-200/70 px-3 py-1 text-[11px] font-bold text-[#1e3a5f]">
                        {selectedCourse.code} • {selectedCourse.category}
                      </span>
                      <h3 className="mt-2 font-serif text-xl font-bold text-[#1e3a5f] sm:text-2xl">
                        {selectedCourse.name}
                      </h3>
                      <p className="mt-1 text-xs font-semibold text-sky-700">
                        {selectedCourse.subtitle}
                      </p>
                      <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
                        {selectedCourse.description}
                      </p>
                      <ul className="mt-3 space-y-1">
                        {selectedCourse.highlights.map((hl, idx) => (
                          <li
                            key={`${hl}-${idx}`}
                            className="flex items-center gap-2 text-xs text-slate-700"
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                            {hl}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

        {/* =============================================================== */}
        {/* 4. PHOTO GALLERY LIGHTBOX MODAL                                 */}
        {/* =============================================================== */}
        {activeModal.kind === "photo_gallery" && galleryPhotos.length > 0 && (
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
              <Sparkles className="h-3.5 w-3.5" />
              Album Hình Ảnh Không Gian &amp; Cặp Đôi
            </span>
            <h2 className="mt-2 font-serif text-2xl font-bold text-[#1e3a5f]">
              Bộ Sưu Tập Ảnh Cưới {info.groomName} &amp; {info.brideName}
            </h2>

            <div className="relative mt-4 overflow-hidden rounded-2xl border border-sky-200 bg-sky-50">
              <img
                src={galleryPhotos[safeGalleryIdx].url}
                alt={galleryPhotos[safeGalleryIdx].caption}
                decoding="async"
                className="aspect-16/9 w-full object-cover"
              />
              {galleryPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIdx(
                        (i) => (i - 1 + galleryPhotos.length) % galleryPhotos.length,
                      )
                    }
                    className="absolute top-1/2 left-3 -translate-y-1/2 cursor-pointer rounded-full bg-white/90 p-2 text-[#1e3a5f] shadow-md hover:bg-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryIdx((i) => (i + 1) % galleryPhotos.length)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-full bg-white/90 p-2 text-[#1e3a5f] shadow-md hover:bg-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
            <p className="mt-2.5 text-center text-xs font-medium text-slate-600 sm:text-sm">
              {galleryPhotos[safeGalleryIdx].caption} ({safeGalleryIdx + 1}/{galleryPhotos.length})
            </p>
          </div>
        )}

        {/* =============================================================== */}
        {/* 5. LOVE STORY TIMELINE MODAL (HÀNH LANG KỶ NIỆM)                */}
        {/* =============================================================== */}
        {activeModal.kind === "love_story" && selectedMilestone && (
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
              <Heart className="h-3.5 w-3.5" />
              Trạm 3 • Hành Lang Chuyện Tình Yêu
            </span>
            <h2 className="mt-2 font-serif text-2xl font-bold text-[#1e3a5f]">
              Chặng Đường Yêu Thương Của {info.groomName} &amp; {info.brideName}
            </h2>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {loveStoryMilestones.map((ms) => (
                <button
                  key={ms.id}
                  type="button"
                  onClick={() => openHotspotModal({ kind: "love_story", milestoneId: ms.id })}
                  className={`cursor-pointer rounded-xl border p-2.5 text-left text-xs transition ${
                    selectedMilestone.id === ms.id
                      ? "border-[#1e3a5f] bg-[#1e3a5f] text-white"
                      : "border-sky-100 bg-sky-50 text-[#1e3a5f] hover:bg-sky-100"
                  }`}
                >
                  <div className="text-[10px] opacity-80">{ms.year}</div>
                  <div className="truncate font-bold">{ms.title}</div>
                </button>
              ))}
            </div>

            <div className="mt-4 grid items-center gap-5 rounded-2xl border border-sky-100 bg-sky-50/60 p-4 md:grid-cols-2">
              <img
                src={selectedMilestone.imageUrl}
                alt={selectedMilestone.title}
                decoding="async"
                className="aspect-16/10 w-full rounded-xl object-cover"
              />
              <div>
                <div className="text-xs font-bold text-sky-700">{selectedMilestone.year}</div>
                <h3 className="mt-1 font-serif text-2xl font-bold text-[#1e3a5f]">
                  {selectedMilestone.title}
                </h3>
                <p className="mt-1 text-xs italic text-slate-500">{selectedMilestone.subtitle}</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">
                  {selectedMilestone.description}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 6. 5-TIER WEDDING CAKE MODAL                                    */}
        {/* =============================================================== */}
        {activeModal.kind === "wedding_cake" && (
          <div className="grid items-center gap-6 md:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-sky-200">
              <img
                src={info.cakeStory.imageUrl}
                alt={info.cakeStory.title}
                decoding="async"
                className="aspect-16/11 w-full object-cover"
              />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
                <Sparkles className="h-3.5 w-3.5" />
                Trạm 4 • Nghi Thức Cắt Bánh &amp; Rót Champagne
              </span>
              <h2 className="mt-2 font-serif text-2xl font-bold text-[#1e3a5f]">
                {info.cakeStory.title}
              </h2>
              <p className="mt-1 text-xs font-semibold text-sky-700">
                {info.cakeStory.subtitle}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {info.cakeStory.description}
              </p>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerSparkleBurst();
                    playCelebrationChime(soundEnabled);
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  <Sparkles className="h-4 w-4 text-sky-300" />
                  Bắn Pháo Sáng Chúc Phúc
                </button>
                <button
                  type="button"
                  onClick={() => openHotspotModal({ kind: "couple_stage" })}
                  className="cursor-pointer rounded-full border border-sky-300 bg-sky-50 px-5 py-2.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-100"
                >
                  Viết Lời Chúc Tới Cặp Đôi →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 6B. 5-TIER CRYSTAL CHAMPAGNE TOWER MODAL                        */}
        {/* =============================================================== */}
        {activeModal.kind === "champagne_tower" && (
          <div className="grid items-center gap-6 md:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-sky-200">
              <img
                src={info.champagneStory.imageUrl}
                alt={info.champagneStory.title}
                decoding="async"
                className="aspect-16/11 w-full object-cover"
              />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                Trạm 4 • Tháp Rượu Champagne 55 Ly Pha Lê
              </span>
              <h2 className="mt-2 font-serif text-2xl font-bold text-[#1e3a5f]">
                {info.champagneStory.title}
              </h2>
              <p className="mt-1 text-xs font-semibold text-sky-700">
                {info.champagneStory.subtitle}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {info.champagneStory.description}
              </p>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerSparkleBurst();
                    playCelebrationChime(soundEnabled);
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1e3a5f] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Rót Rượu &amp; Nâng Ly Chúc Phúc
                </button>
                <button
                  type="button"
                  onClick={() => openHotspotModal({ kind: "couple_stage" })}
                  className="cursor-pointer rounded-full border border-sky-300 bg-sky-50 px-5 py-2.5 text-xs font-semibold text-[#1e3a5f] hover:bg-sky-100"
                >
                  Viết Lời Chúc Tới Cặp Đôi →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* 7. COUPLE STAGE, PARENTS & SQLITE RSVP / GUESTBOOK MODAL        */}
        {/* =============================================================== */}
        {activeModal.kind === "couple_stage" && (
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
              <Heart className="h-3.5 w-3.5" />
              Trạm 4 • Sân Khấu Lễ Đường Chính
            </span>
            <h2 className="mt-2 font-serif text-2xl font-bold text-[#1e3a5f] sm:text-3xl">
              {info.groomFullName} &amp; {info.brideFullName}
            </h2>

            <div className="mt-4 grid gap-4 md:grid-cols-5">
              <div className="overflow-hidden rounded-2xl border border-sky-200 md:col-span-3">
                <img
                  src={info.couplePortraitUrl}
                  alt="Cô dâu chú rể trên lễ đường"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-col justify-center space-y-3 rounded-2xl border border-sky-100 bg-sky-50/70 p-4 md:col-span-2">
                <div>
                  <div className="text-[11px] font-bold tracking-wider text-sky-700 uppercase">
                    Nhà Trai
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-[#1e3a5f]">
                    {info.groomParents}
                  </div>
                  <div className="text-xs text-slate-600">Chú Rể: {info.groomFullName}</div>
                </div>
                <div className="h-px bg-sky-200/70" />
                <div>
                  <div className="text-[11px] font-bold tracking-wider text-sky-700 uppercase">
                    Nhà Gái
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-[#1e3a5f]">
                    {info.brideParents}
                  </div>
                  <div className="text-xs text-slate-600">Cô Dâu: {info.brideFullName}</div>
                </div>
              </div>
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <form
                onSubmit={handleWishSubmit}
                className="space-y-3 rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs"
              >
                <div className="text-sm font-bold text-[#1e3a5f]">
                  💌 Gửi Lời Chúc &amp; Xác Nhận Tham Dự
                </div>

                <input
                  type="text"
                  required
                  placeholder="Tên của bạn / Gia đình..."
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                />

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={attending}
                    onChange={(e) => setAttending(e.target.value as "yes" | "maybe" | "no")}
                    className="rounded-xl border border-sky-200 px-3 py-2 text-xs text-slate-700 outline-none"
                  >
                    <option value="yes">Sẽ tham dự chung vui</option>
                    <option value="maybe">Đang sắp xếp lịch</option>
                    <option value="no">Gửi lời chúc từ xa</option>
                  </select>

                  <select
                    value={guestCount}
                    onChange={(e) => setGuestCount(Number(e.target.value))}
                    className="rounded-xl border border-sky-200 px-3 py-2 text-xs text-slate-700 outline-none"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        Đi {n} người
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  type="text"
                  value={relation}
                  onChange={(e) => setRelation(e.target.value)}
                  placeholder="Mối quan hệ (VD: Bạn Chú Rể, Đồng nghiệp Cô Dâu)"
                  className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                />

                <textarea
                  rows={3}
                  required
                  placeholder="Viết lời chúc tốt đẹp gửi tới Cô Dâu & Chú Rể..."
                  value={wishText}
                  onChange={(e) => setWishText(e.target.value)}
                  className="w-full rounded-xl border border-sky-200 px-3.5 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full cursor-pointer rounded-full bg-[#1e3a5f] py-2.5 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-60"
                >
                  {submitting ? "Đang gửi lời chúc..." : "Gửi Lời Chúc & Xác Nhận"}
                </button>

                {submitSuccess && (
                  <p className="text-center text-xs font-semibold text-emerald-600">
                    ✓ Cảm ơn bạn! Lời chúc đã được lưu vào Sổ Lưu Bút &amp; Cây Chúc Phúc 3D.
                  </p>
                )}
              </form>

              <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
                <div className="text-xs font-bold tracking-wider text-sky-800 uppercase">
                  Sổ Lưu Bút Chúc Phúc ({wishes.length})
                </div>
                {wishes.map((w) => (
                  <div key={w.id} className="rounded-xl border border-sky-100 bg-white p-3 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1e3a5f]">{w.guestName}</span>
                      <span className="text-[10px] text-slate-400">{w.createdAt}</span>
                    </div>
                    <div className="text-[11px] text-sky-700">{w.relation}</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{w.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
