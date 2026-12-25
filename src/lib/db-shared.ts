import crypto from "node:crypto";
import {
  BANK_QR_ACCOUNTS,
  BANQUET_TABLES,
  FEAST_COURSES,
  GALLERY_PHOTOS,
  LOVE_STORY_MILESTONES,
  WEDDING_INFO,
} from "@/data/weddingData";
import type {
  AdminGuestWish,
  BankQrAccount,
  BanquetTableMeta,
  FeastCourse,
  GalleryPhotoItem,
  GuestWish,
  LoveStoryMilestone,
  MusicTrackItem,
  NewsPost,
  WeddingInfoSettings,
  WeddingScheduleItem,
  WeddingStoryBlock,
} from "@/types/wedding";

export interface AdminUserRecord {
  id: number;
  username: string;
  passwordHash: string;
  sessionVersion: number;
}

export interface BackupFileResult {
  buffer: Buffer;
  contentType: string;
  filename: string;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(plain, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function formatWishTime(createdIso: string, createdLabel: string): string {
  if (createdLabel && createdLabel !== "") return createdLabel;
  const ts = Date.parse(createdIso);
  if (Number.isNaN(ts)) return "Vừa xong";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Vừa xong";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const CORE_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    session_version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS wedding_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    monogram TEXT NOT NULL,
    groom_name TEXT NOT NULL,
    groom_full_name TEXT NOT NULL,
    groom_parents TEXT NOT NULL,
    bride_name TEXT NOT NULL,
    bride_full_name TEXT NOT NULL,
    bride_parents TEXT NOT NULL,
    wedding_date_display TEXT NOT NULL,
    lunar_date_display TEXT NOT NULL,
    wedding_iso_date TEXT NOT NULL,
    gate_title TEXT NOT NULL DEFAULT 'LỄ TÂN HÔN',
    ceremony_title TEXT NOT NULL DEFAULT 'Lễ Thành Hôn',
    stage_date_banner TEXT NOT NULL,
    stage_left_wing_title TEXT NOT NULL DEFAULT 'KHOẢNH KHẮC HẠNH PHÚC',
    stage_right_wing_title TEXT NOT NULL DEFAULT 'TRĂM NĂM VIÊN MÃN',
    venue_name TEXT NOT NULL,
    hall_name TEXT NOT NULL,
    venue_address TEXT NOT NULL,
    google_maps_url TEXT NOT NULL,
    welcome_board_image_url TEXT NOT NULL,
    couple_portrait_url TEXT NOT NULL,
    stage_left_wing_url TEXT NOT NULL,
    stage_right_wing_url TEXT NOT NULL,
    feast_overview_image_url TEXT NOT NULL,
    feast_menucard_image_url TEXT NOT NULL,
    google_sheets_webhook_url TEXT NOT NULL,
    music_autoplay INTEGER NOT NULL DEFAULT 1,
    music_volume REAL NOT NULL DEFAULT 0.65,
    schedule_json TEXT NOT NULL,
    cake_story_json TEXT NOT NULL,
    champagne_story_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bank_qr_accounts (
    side TEXT PRIMARY KEY CHECK (side IN ('groom', 'bride')),
    badge TEXT NOT NULL,
    role_label TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    bank_short_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    account_holder TEXT NOT NULL,
    qr_image_url TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS gallery_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL,
    caption TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_visible INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS news_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Thông báo',
    summary TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    is_pinned INTEGER NOT NULL DEFAULT 0,
    is_published INTEGER NOT NULL DEFAULT 1,
    published_at TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS love_story_milestones (
    id TEXT PRIMARY KEY,
    year TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT NOT NULL,
    pos_x REAL NOT NULL,
    pos_y REAL NOT NULL,
    pos_z REAL NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('left', 'right')),
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS feast_courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    description TEXT NOT NULL,
    highlights_json TEXT NOT NULL,
    image_url TEXT NOT NULL,
    angle_rad REAL NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS banquet_tables (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    name TEXT NOT NULL,
    guest_group TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('left', 'right')),
    pos_x REAL NOT NULL,
    pos_z REAL NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS music_tracks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('audio', 'synth')),
    audio_url TEXT NOT NULL DEFAULT '',
    synth_preset TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    is_default INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS guest_wishes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guest_name TEXT NOT NULL,
    relation TEXT NOT NULL,
    attending TEXT NOT NULL CHECK (attending IN ('yes', 'maybe', 'no')),
    guest_count INTEGER NOT NULL DEFAULT 1,
    message TEXT NOT NULL,
    is_visible INTEGER NOT NULL DEFAULT 1,
    created_label TEXT NOT NULL DEFAULT '',
    created_iso TEXT NOT NULL
  )`,
];

export const EXTRA_CF_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS app_secrets (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS uploaded_files (
    path_key TEXT PRIMARY KEY,
    content_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    chunk_count INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS uploaded_file_chunks (
    path_key TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    data BLOB NOT NULL,
    PRIMARY KEY (path_key, chunk_index)
  )`,
  `CREATE TABLE IF NOT EXISTS upload_sessions (
    upload_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    sub_index INTEGER NOT NULL,
    data BLOB NOT NULL,
    PRIMARY KEY (upload_id, chunk_index, sub_index)
  )`,
];

export const DEFAULT_SEED_NEWS = [
  {
    title: "Dresscode & Tone Màu Chủ Đạo Của Buổi Lễ",
    category: "Dresscode",
    summary:
      "Khuyến khích Quý khách diện trang phục tông Trắng Ngọc Trai, Xanh Dương Phấn hoặc Pastel thanh lịch.",
    content:
      "Để những khung hình kỷ niệm cùng Cô Dâu & Chú Rể tại Đại Sảnh Crystal Sky thêm đồng điệu và lung linh, gia đình khuyến khích Quý khách lựa chọn trang phục tông Trắng, Kem, Xanh Dương Phấn hoặc các gam màu Pastel nhẹ nhàng.",
    imageUrl: "/assets/01-arch-gate-pastel-blue.jpg",
    isPinned: 1,
    publishedAt: "20.12.2026",
    sortOrder: 1,
  },
  {
    title: "Hướng Dẫn Đỗ Xe & Đón Khách Tại Đại Sảnh Grand Sapphire",
    category: "Thông báo đón khách",
    summary:
      "Hầm gửi xe miễn phí tại Cổng số 2 — Lễ tân đón khách và hướng dẫn bàn tiệc từ 10:15.",
    content:
      "Quý khách di chuyển bằng ô tô hoặc xe máy vui lòng vào Cổng số 2 của Trung Tâm Hội Nghị Crystal Sky (có biển chỉ dẫn Lễ Thành Hôn Xuân Hiếu & Minh Anh). Đội ngũ lễ tân sẽ đón tiếp và dẫn Quý khách lên Đại Sảnh Grand Sapphire.",
    imageUrl: "/assets/03-banquet-sky-clouds.jpg",
    isPinned: 0,
    publishedAt: "20.12.2026",
    sortOrder: 2,
  },
];

export const DEFAULT_SEED_MUSIC = [
  {
    name: "Dạ Khúc Pha Lê (Romantic Arpeggio)",
    kind: "synth",
    audioUrl: "",
    synthPreset: "crystal",
    isDefault: 1,
    sortOrder: 1,
  },
  {
    name: "Khúc Hôn Lễ (Canon in D)",
    kind: "synth",
    audioUrl: "",
    synthPreset: "canon",
    isDefault: 0,
    sortOrder: 2,
  },
  {
    name: "Trăm Năm Viên Mãn (Pastel Waltz)",
    kind: "synth",
    audioUrl: "",
    synthPreset: "waltz",
    isDefault: 0,
    sortOrder: 3,
  },
];

export function mapInfoRow(row: Record<string, unknown> | undefined | null): WeddingInfoSettings {
  if (!row) return WEDDING_INFO;
  return {
    monogram: String(row.monogram || WEDDING_INFO.monogram),
    groomName: String(row.groom_name || WEDDING_INFO.groomName),
    groomFullName: String(row.groom_full_name || WEDDING_INFO.groomFullName),
    groomParents: String(row.groom_parents || WEDDING_INFO.groomParents),
    brideName: String(row.bride_name || WEDDING_INFO.brideName),
    brideFullName: String(row.bride_full_name || WEDDING_INFO.brideFullName),
    brideParents: String(row.bride_parents || WEDDING_INFO.brideParents),
    weddingDateDisplay: String(row.wedding_date_display || WEDDING_INFO.weddingDateDisplay),
    lunarDateDisplay: String(row.lunar_date_display || WEDDING_INFO.lunarDateDisplay),
    weddingIsoDate: String(row.wedding_iso_date || WEDDING_INFO.weddingIsoDate),
    gateTitle: String(row.gate_title || WEDDING_INFO.gateTitle),
    ceremonyTitle: String(row.ceremony_title || WEDDING_INFO.ceremonyTitle),
    stageDateBanner: String(row.stage_date_banner || WEDDING_INFO.stageDateBanner),
    stageLeftWingTitle: String(row.stage_left_wing_title || WEDDING_INFO.stageLeftWingTitle),
    stageRightWingTitle: String(row.stage_right_wing_title || WEDDING_INFO.stageRightWingTitle),
    venueName: String(row.venue_name || WEDDING_INFO.venueName),
    hallName: String(row.hall_name || WEDDING_INFO.hallName),
    venueAddress: String(row.venue_address || WEDDING_INFO.venueAddress),
    googleMapsUrl: String(row.google_maps_url || WEDDING_INFO.googleMapsUrl),
    welcomeBoardImageUrl: String(
      row.welcome_board_image_url || WEDDING_INFO.welcomeBoardImageUrl,
    ),
    couplePortraitUrl: String(row.couple_portrait_url || WEDDING_INFO.couplePortraitUrl),
    stageLeftWingUrl: String(row.stage_left_wing_url || WEDDING_INFO.stageLeftWingUrl),
    stageRightWingUrl: String(row.stage_right_wing_url || WEDDING_INFO.stageRightWingUrl),
    feastOverviewImageUrl: String(
      row.feast_overview_image_url || WEDDING_INFO.feastOverviewImageUrl,
    ),
    feastMenucardImageUrl: String(
      row.feast_menucard_image_url || WEDDING_INFO.feastMenucardImageUrl,
    ),
    googleSheetsWebhookUrl: String(row.google_sheets_webhook_url ?? ""),
    musicAutoplay: Number(row.music_autoplay) === 1,
    musicVolume: Number(row.music_volume ?? 0.65),
    schedule: safeJsonParse<WeddingScheduleItem[]>(
      String(row.schedule_json || "[]"),
      WEDDING_INFO.schedule,
    ),
    cakeStory: safeJsonParse<WeddingStoryBlock>(
      String(row.cake_story_json || "{}"),
      WEDDING_INFO.cakeStory,
    ),
    champagneStory: safeJsonParse<WeddingStoryBlock>(
      String(row.champagne_story_json || "{}"),
      WEDDING_INFO.champagneStory,
    ),
  };
}

export function mapBankQrRows(rows: Record<string, unknown>[]): BankQrAccount[] {
  if (rows.length === 0) return BANK_QR_ACCOUNTS;
  return rows.map((r) => ({
    side: (r.side === "bride" ? "bride" : "groom") as "groom" | "bride",
    badge: String(r.badge),
    roleLabel: String(r.role_label),
    bankName: String(r.bank_name),
    bankShortName: String(r.bank_short_name),
    accountNumber: String(r.account_number),
    accountHolder: String(r.account_holder),
    qrImageUrl: String(r.qr_image_url || "/assets/02b-qr-nha-trai.png"),
  }));
}

export function mapGalleryRows(
  rows: Record<string, unknown>[],
  onlyVisible: boolean,
): GalleryPhotoItem[] {
  const mapped = rows.map((r) => ({
    id: Number(r.id),
    url: String(r.url),
    caption: String(r.caption),
    sortOrder: Number(r.sort_order),
    isVisible: Number(r.is_visible) === 1,
  }));
  if (onlyVisible && mapped.length === 0) {
    return GALLERY_PHOTOS.map((p, idx) => ({
      id: idx + 1,
      url: p.url,
      caption: p.caption,
      sortOrder: idx + 1,
      isVisible: true,
    }));
  }
  return mapped;
}

export function mapNewsRows(rows: Record<string, unknown>[]): NewsPost[] {
  return rows.map((r) => ({
    id: Number(r.id),
    title: String(r.title),
    category: String(r.category),
    summary: String(r.summary),
    content: String(r.content),
    imageUrl: String(r.image_url || ""),
    isPinned: Number(r.is_pinned) === 1,
    isPublished: Number(r.is_published) === 1,
    publishedAt: String(r.published_at),
    sortOrder: Number(r.sort_order),
  }));
}

export function mapLoveStoryRows(rows: Record<string, unknown>[]): LoveStoryMilestone[] {
  if (rows.length === 0) return LOVE_STORY_MILESTONES;
  return rows.map((r) => ({
    id: String(r.id),
    year: String(r.year),
    title: String(r.title),
    subtitle: String(r.subtitle),
    description: String(r.description),
    imageUrl: String(r.image_url || "/assets/01-arch-gate-pastel-blue.jpg"),
    position: [Number(r.pos_x), Number(r.pos_y), Number(r.pos_z)],
    side: (r.side === "right" ? "right" : "left") as "left" | "right",
  }));
}

export function mapFeastRows(rows: Record<string, unknown>[]): FeastCourse[] {
  if (rows.length === 0) return FEAST_COURSES;
  return rows.map((r) => ({
    id: Number(r.id),
    code: String(r.code),
    name: String(r.name),
    category: String(r.category),
    subtitle: String(r.subtitle),
    description: String(r.description),
    highlights: safeJsonParse<string[]>(String(r.highlights_json || "[]"), []),
    imageUrl: String(r.image_url || "/assets/04-feast-menu/01-appetizer.jpg"),
    angleRad: Number(r.angle_rad ?? 0),
  }));
}

export function mapBanquetTableRows(rows: Record<string, unknown>[]): BanquetTableMeta[] {
  if (rows.length === 0) return BANQUET_TABLES;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    guestGroup: String(r.guest_group),
    side: (r.side === "right" ? "right" : "left") as "left" | "right",
    position: [Number(r.pos_x), Number(r.pos_z)],
  }));
}

export function mapMusicRows(rows: Record<string, unknown>[]): MusicTrackItem[] {
  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    kind: (r.kind === "audio" ? "audio" : "synth") as "audio" | "synth",
    audioUrl: String(r.audio_url || ""),
    synthPreset: String(r.synth_preset || "crystal"),
    isActive: Number(r.is_active) === 1,
    isDefault: Number(r.is_default) === 1,
    sortOrder: Number(r.sort_order),
  }));
}

export function mapPublicWishRows(rows: Record<string, unknown>[]): GuestWish[] {
  return rows.map((r) => ({
    id: `w-${r.id}`,
    guestName: String(r.guest_name),
    relation: String(r.relation),
    attending: (r.attending === "maybe" || r.attending === "no" ? r.attending : "yes") as
      | "yes"
      | "maybe"
      | "no",
    guestCount: Number(r.guest_count || 1),
    message: String(r.message),
    createdAt: formatWishTime(String(r.created_iso || ""), String(r.created_label || "")),
  }));
}

export function mapAdminWishRows(rows: Record<string, unknown>[]): AdminGuestWish[] {
  return rows.map((r) => ({
    id: `w-${r.id}`,
    dbId: Number(r.id),
    guestName: String(r.guest_name),
    relation: String(r.relation),
    attending: (r.attending === "maybe" || r.attending === "no" ? r.attending : "yes") as
      | "yes"
      | "maybe"
      | "no",
    guestCount: Number(r.guest_count || 1),
    message: String(r.message),
    isVisible: Number(r.is_visible) === 1,
    createdIso: String(r.created_iso || ""),
    createdAt: formatWishTime(String(r.created_iso || ""), String(r.created_label || "")),
  }));
}

export function mapAdminUserRow(
  row: Record<string, unknown> | undefined | null,
): AdminUserRecord | null {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: String(row.username),
    passwordHash: String(row.password_hash),
    sessionVersion: Number(row.session_version),
  };
}
