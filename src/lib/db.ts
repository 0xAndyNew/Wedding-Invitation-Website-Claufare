import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  BANK_QR_ACCOUNTS,
  BANQUET_TABLES,
  FEAST_COURSES,
  GALLERY_PHOTOS,
  INITIAL_WISHES,
  LOVE_STORY_MILESTONES,
  WEDDING_INFO,
} from "@/data/weddingData";
import type {
  AdminDashboardPayload,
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
  WeddingSiteData,
  WeddingStoryBlock,
} from "@/types/wedding";

export const DATA_DIR = path.join(process.cwd(), "data");
export const DB_PATH = path.join(DATA_DIR, "wedding.db");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

declare global {
  var __weddingSqliteDb: DatabaseSync | undefined;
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

export function ensureDataDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_DIR, "images"), { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_DIR, "audio"), { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_DIR, "tmp"), { recursive: true });
}

function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function initSchemaAndSeed(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      session_version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wedding_settings (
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
    );

    CREATE TABLE IF NOT EXISTS bank_qr_accounts (
      side TEXT PRIMARY KEY CHECK (side IN ('groom', 'bride')),
      badge TEXT NOT NULL,
      role_label TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      bank_short_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_holder TEXT NOT NULL,
      qr_image_url TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gallery_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL,
      caption TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS news_posts (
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
    );

    CREATE TABLE IF NOT EXISTS love_story_milestones (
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
    );

    CREATE TABLE IF NOT EXISTS feast_courses (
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
    );

    CREATE TABLE IF NOT EXISTS banquet_tables (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      name TEXT NOT NULL,
      guest_group TEXT NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('left', 'right')),
      pos_x REAL NOT NULL,
      pos_z REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS music_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('audio', 'synth')),
      audio_url TEXT NOT NULL DEFAULT '',
      synth_preset TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS guest_wishes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guest_name TEXT NOT NULL,
      relation TEXT NOT NULL,
      attending TEXT NOT NULL CHECK (attending IN ('yes', 'maybe', 'no')),
      guest_count INTEGER NOT NULL DEFAULT 1,
      message TEXT NOT NULL,
      is_visible INTEGER NOT NULL DEFAULT 1,
      created_label TEXT NOT NULL DEFAULT '',
      created_iso TEXT NOT NULL
    );
  `);

  const nowIso = new Date().toISOString();

  // Safe schema migrations for existing SQLite databases
  ensureColumn(db, "wedding_settings", "gate_title", "TEXT NOT NULL DEFAULT 'LỄ TÂN HÔN'");
  ensureColumn(db, "wedding_settings", "ceremony_title", "TEXT NOT NULL DEFAULT 'Lễ Thành Hôn'");
  ensureColumn(
    db,
    "wedding_settings",
    "stage_left_wing_title",
    "TEXT NOT NULL DEFAULT 'KHOẢNH KHẮC HẠNH PHÚC'",
  );
  ensureColumn(
    db,
    "wedding_settings",
    "stage_right_wing_title",
    "TEXT NOT NULL DEFAULT 'TRĂM NĂM VIÊN MÃN'",
  );

  // 1. Seed default admin account: admin / admin@123
  const adminCount = (db.prepare("SELECT COUNT(*) as c FROM admin_users").get() as { c: number }).c;
  if (adminCount === 0) {
    db.prepare(
      "INSERT INTO admin_users (username, password_hash, session_version, updated_at) VALUES (?, ?, 1, ?)",
    ).run("admin", hashPassword("admin@123"), nowIso);
  }

  // 2. Seed wedding_settings
  const settingsCount = (
    db.prepare("SELECT COUNT(*) as c FROM wedding_settings").get() as { c: number }
  ).c;
  if (settingsCount === 0) {
    db.prepare(
      `INSERT INTO wedding_settings (
        id, monogram, groom_name, groom_full_name, groom_parents,
        bride_name, bride_full_name, bride_parents,
        wedding_date_display, lunar_date_display, wedding_iso_date,
        gate_title, ceremony_title, stage_date_banner, stage_left_wing_title, stage_right_wing_title,
        venue_name, hall_name, venue_address, google_maps_url,
        welcome_board_image_url, couple_portrait_url, stage_left_wing_url, stage_right_wing_url,
        feast_overview_image_url, feast_menucard_image_url, google_sheets_webhook_url,
        music_autoplay, music_volume, schedule_json, cake_story_json, champagne_story_json, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      WEDDING_INFO.monogram,
      WEDDING_INFO.groomName,
      WEDDING_INFO.groomFullName,
      WEDDING_INFO.groomParents,
      WEDDING_INFO.brideName,
      WEDDING_INFO.brideFullName,
      WEDDING_INFO.brideParents,
      WEDDING_INFO.weddingDateDisplay,
      WEDDING_INFO.lunarDateDisplay,
      WEDDING_INFO.weddingIsoDate,
      WEDDING_INFO.gateTitle,
      WEDDING_INFO.ceremonyTitle,
      WEDDING_INFO.stageDateBanner,
      WEDDING_INFO.stageLeftWingTitle,
      WEDDING_INFO.stageRightWingTitle,
      WEDDING_INFO.venueName,
      WEDDING_INFO.hallName,
      WEDDING_INFO.venueAddress,
      WEDDING_INFO.googleMapsUrl,
      WEDDING_INFO.welcomeBoardImageUrl,
      WEDDING_INFO.couplePortraitUrl,
      WEDDING_INFO.stageLeftWingUrl,
      WEDDING_INFO.stageRightWingUrl,
      WEDDING_INFO.feastOverviewImageUrl,
      WEDDING_INFO.feastMenucardImageUrl,
      WEDDING_INFO.googleSheetsWebhookUrl,
      WEDDING_INFO.musicAutoplay ? 1 : 0,
      WEDDING_INFO.musicVolume,
      JSON.stringify(WEDDING_INFO.schedule),
      JSON.stringify(WEDDING_INFO.cakeStory),
      JSON.stringify(WEDDING_INFO.champagneStory),
      nowIso,
    );
  }

  // 3. Seed bank_qr_accounts
  const qrCount = (db.prepare("SELECT COUNT(*) as c FROM bank_qr_accounts").get() as { c: number }).c;
  if (qrCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO bank_qr_accounts
       (side, badge, role_label, bank_name, bank_short_name, account_number, account_holder, qr_image_url, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const acc of BANK_QR_ACCOUNTS) {
      stmt.run(
        acc.side,
        acc.badge,
        acc.roleLabel,
        acc.bankName,
        acc.bankShortName,
        acc.accountNumber,
        acc.accountHolder,
        acc.qrImageUrl,
        nowIso,
      );
    }
  }

  // 4. Seed gallery_photos
  const galleryCount = (
    db.prepare("SELECT COUNT(*) as c FROM gallery_photos").get() as { c: number }
  ).c;
  if (galleryCount === 0) {
    const stmt = db.prepare(
      "INSERT INTO gallery_photos (url, caption, sort_order, is_visible, created_at) VALUES (?, ?, ?, 1, ?)",
    );
    GALLERY_PHOTOS.forEach((p, idx) => {
      stmt.run(p.url, p.caption, idx + 1, nowIso);
    });
  }

  // 5. Seed news_posts
  const newsCount = (db.prepare("SELECT COUNT(*) as c FROM news_posts").get() as { c: number }).c;
  if (newsCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO news_posts
       (title, category, summary, content, image_url, is_pinned, is_published, published_at, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    );
    stmt.run(
      "Dresscode & Tone Màu Chủ Đạo Của Buổi Lễ",
      "Dresscode",
      "Khuyến khích Quý khách diện trang phục tông Trắng Ngọc Trai, Xanh Dương Phấn hoặc Pastel thanh lịch.",
      "Để những khung hình kỷ niệm cùng Cô Dâu & Chú Rể tại Đại Sảnh Crystal Sky thêm đồng điệu và lung linh, gia đình khuyến khích Quý khách lựa chọn trang phục tông Trắng, Kem, Xanh Dương Phấn hoặc các gam màu Pastel nhẹ nhàng.",
      "/assets/01-arch-gate-pastel-blue.jpg",
      1,
      "20.12.2026",
      1,
    );
    stmt.run(
      "Hướng Dẫn Đỗ Xe & Đón Khách Tại Đại Sảnh Grand Sapphire",
      "Thông báo đón khách",
      "Hầm gửi xe miễn phí tại Cổng số 2 — Lễ tân đón khách và hướng dẫn bàn tiệc từ 10:15.",
      "Quý khách di chuyển bằng ô tô hoặc xe máy vui lòng vào Cổng số 2 của Trung Tâm Hội Nghị Crystal Sky (có biển chỉ dẫn Lễ Thành Hôn Xuân Hiếu & Minh Anh). Đội ngũ lễ tân sẽ đón tiếp và dẫn Quý khách lên Đại Sảnh Grand Sapphire.",
      "/assets/03-banquet-sky-clouds.jpg",
      0,
      "20.12.2026",
      2,
    );
  }

  // 6. Seed love_story_milestones
  const storyCount = (
    db.prepare("SELECT COUNT(*) as c FROM love_story_milestones").get() as { c: number }
  ).c;
  if (storyCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO love_story_milestones
       (id, year, title, subtitle, description, image_url, pos_x, pos_y, pos_z, side, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    LOVE_STORY_MILESTONES.forEach((m, idx) => {
      stmt.run(
        m.id,
        m.year,
        m.title,
        m.subtitle,
        m.description,
        m.imageUrl,
        m.position[0],
        m.position[1],
        m.position[2],
        m.side,
        idx + 1,
      );
    });
  }

  // 7. Seed feast_courses
  const feastCount = (db.prepare("SELECT COUNT(*) as c FROM feast_courses").get() as { c: number }).c;
  if (feastCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO feast_courses
       (id, code, name, category, subtitle, description, highlights_json, image_url, angle_rad, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    FEAST_COURSES.forEach((c, idx) => {
      stmt.run(
        c.id,
        c.code,
        c.name,
        c.category,
        c.subtitle,
        c.description,
        JSON.stringify(c.highlights),
        c.imageUrl,
        c.angleRad,
        idx + 1,
      );
    });
  }

  // 8. Seed banquet_tables
  const tableCount = (
    db.prepare("SELECT COUNT(*) as c FROM banquet_tables").get() as { c: number }
  ).c;
  if (tableCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO banquet_tables (id, sort_order, name, guest_group, side, pos_x, pos_z)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    BANQUET_TABLES.forEach((t, idx) => {
      stmt.run(t.id, idx + 1, t.name, t.guestGroup, t.side, t.position[0], t.position[1]);
    });
  }

  // 9. Seed music_tracks
  const musicCount = (db.prepare("SELECT COUNT(*) as c FROM music_tracks").get() as { c: number }).c;
  if (musicCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO music_tracks (name, kind, audio_url, synth_preset, is_active, is_default, sort_order)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
    );
    stmt.run("Dạ Khúc Pha Lê (Romantic Arpeggio)", "synth", "", "crystal", 1, 1);
    stmt.run("Khúc Hôn Lễ (Canon in D)", "synth", "", "canon", 0, 2);
    stmt.run("Trăm Năm Viên Mãn (Pastel Waltz)", "synth", "", "waltz", 0, 3);
  }

  // 10. Seed guest_wishes
  const wishCount = (db.prepare("SELECT COUNT(*) as c FROM guest_wishes").get() as { c: number }).c;
  if (wishCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO guest_wishes
       (guest_name, relation, attending, guest_count, message, is_visible, created_label, created_iso)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    );
    INITIAL_WISHES.slice()
      .reverse()
      .forEach((w) => {
        stmt.run(
          w.guestName,
          w.relation,
          w.attending,
          w.guestCount,
          w.message,
          w.createdAt,
          nowIso,
        );
      });
  }
}

export function getDb(): DatabaseSync {
  if (!globalThis.__weddingSqliteDb) {
    ensureDataDirectories();
    const db = new DatabaseSync(DB_PATH);
    db.exec(
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;",
    );
    initSchemaAndSeed(db);
    globalThis.__weddingSqliteDb = db;
  }
  return globalThis.__weddingSqliteDb;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatWishTime(createdIso: string, createdLabel: string): string {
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

function readInfoSettings(db: DatabaseSync): WeddingInfoSettings {
  const row = db.prepare("SELECT * FROM wedding_settings WHERE id = 1").get() as
    | Record<string, unknown>
    | undefined;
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

function readBankQrAccounts(db: DatabaseSync): BankQrAccount[] {
  const rows = db
    .prepare(
      "SELECT * FROM bank_qr_accounts ORDER BY CASE side WHEN 'groom' THEN 1 ELSE 2 END",
    )
    .all() as Record<string, unknown>[];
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

function readGalleryPhotos(db: DatabaseSync, onlyVisible: boolean): GalleryPhotoItem[] {
  const sql = onlyVisible
    ? "SELECT * FROM gallery_photos WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC"
    : "SELECT * FROM gallery_photos ORDER BY sort_order ASC, id ASC";
  const rows = db.prepare(sql).all() as Record<string, unknown>[];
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

function readNewsPosts(db: DatabaseSync, onlyPublished: boolean): NewsPost[] {
  const sql = onlyPublished
    ? "SELECT * FROM news_posts WHERE is_published = 1 ORDER BY is_pinned DESC, sort_order ASC, id DESC"
    : "SELECT * FROM news_posts ORDER BY is_pinned DESC, sort_order ASC, id DESC";
  const rows = db.prepare(sql).all() as Record<string, unknown>[];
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

function readLoveStoryMilestones(db: DatabaseSync): LoveStoryMilestone[] {
  const rows = db
    .prepare("SELECT * FROM love_story_milestones ORDER BY sort_order ASC, id ASC")
    .all() as Record<string, unknown>[];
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

function readFeastCourses(db: DatabaseSync): FeastCourse[] {
  const rows = db
    .prepare("SELECT * FROM feast_courses ORDER BY sort_order ASC, id ASC")
    .all() as Record<string, unknown>[];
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

function readBanquetTables(db: DatabaseSync): BanquetTableMeta[] {
  const rows = db
    .prepare("SELECT * FROM banquet_tables ORDER BY sort_order ASC")
    .all() as Record<string, unknown>[];
  if (rows.length === 0) return BANQUET_TABLES;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    guestGroup: String(r.guest_group),
    side: (r.side === "right" ? "right" : "left") as "left" | "right",
    position: [Number(r.pos_x), Number(r.pos_z)],
  }));
}

function readMusicTracks(db: DatabaseSync, onlyActive: boolean): MusicTrackItem[] {
  const sql = onlyActive
    ? "SELECT * FROM music_tracks WHERE is_active = 1 ORDER BY is_default DESC, sort_order ASC, id ASC"
    : "SELECT * FROM music_tracks ORDER BY sort_order ASC, id ASC";
  const rows = db.prepare(sql).all() as Record<string, unknown>[];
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

export function readPublicWishes(): GuestWish[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM guest_wishes WHERE is_visible = 1 ORDER BY id DESC")
    .all() as Record<string, unknown>[];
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

function readAdminWishes(db: DatabaseSync): AdminGuestWish[] {
  const rows = db
    .prepare("SELECT * FROM guest_wishes ORDER BY id DESC")
    .all() as Record<string, unknown>[];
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

export function getPublicWeddingSiteData(): WeddingSiteData {
  const db = getDb();
  return {
    info: readInfoSettings(db),
    bankQrAccounts: readBankQrAccounts(db),
    galleryPhotos: readGalleryPhotos(db, true),
    newsPosts: readNewsPosts(db, true),
    loveStoryMilestones: readLoveStoryMilestones(db),
    feastCourses: readFeastCourses(db),
    banquetTables: readBanquetTables(db),
    musicTracks: readMusicTracks(db, true),
    wishes: readPublicWishes(),
  };
}

export function getAdminDashboardData(username: string): AdminDashboardPayload {
  const db = getDb();
  return {
    username,
    info: readInfoSettings(db),
    bankQrAccounts: readBankQrAccounts(db),
    galleryPhotos: readGalleryPhotos(db, false),
    newsPosts: readNewsPosts(db, false),
    loveStoryMilestones: readLoveStoryMilestones(db),
    feastCourses: readFeastCourses(db),
    banquetTables: readBanquetTables(db),
    musicTracks: readMusicTracks(db, false),
    wishes: readAdminWishes(db),
  };
}

export function insertGuestWish(input: {
  guestName: string;
  relation: string;
  attending: "yes" | "maybe" | "no";
  guestCount: number;
  message: string;
}): GuestWish {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO guest_wishes
       (guest_name, relation, attending, guest_count, message, is_visible, created_label, created_iso)
       VALUES (?, ?, ?, ?, ?, 1, '', ?)`,
    )
    .run(
      input.guestName.trim(),
      input.relation.trim() || "Khách mời",
      input.attending,
      Math.max(1, Math.min(20, Math.round(input.guestCount || 1))),
      input.message.trim(),
      nowIso,
    );

  return {
    id: `w-${Number(res.lastInsertRowid)}`,
    guestName: input.guestName.trim(),
    relation: input.relation.trim() || "Khách mời",
    attending: input.attending,
    guestCount: Math.max(1, Math.min(20, Math.round(input.guestCount || 1))),
    message: input.message.trim(),
    createdAt: "Vừa xong",
  };
}

export function setGuestWishVisibility(dbId: number, isVisible: boolean) {
  const db = getDb();
  db.prepare("UPDATE guest_wishes SET is_visible = ? WHERE id = ?").run(isVisible ? 1 : 0, dbId);
}

export function deleteGuestWish(dbId: number) {
  const db = getDb();
  db.prepare("DELETE FROM guest_wishes WHERE id = ?").run(dbId);
}

export function saveInfoSettings(info: WeddingInfoSettings) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE wedding_settings SET
      monogram = ?, groom_name = ?, groom_full_name = ?, groom_parents = ?,
      bride_name = ?, bride_full_name = ?, bride_parents = ?,
      wedding_date_display = ?, lunar_date_display = ?, wedding_iso_date = ?,
      gate_title = ?, ceremony_title = ?, stage_date_banner = ?,
      stage_left_wing_title = ?, stage_right_wing_title = ?,
      venue_name = ?, hall_name = ?, venue_address = ?, google_maps_url = ?,
      welcome_board_image_url = ?, couple_portrait_url = ?, stage_left_wing_url = ?, stage_right_wing_url = ?,
      feast_overview_image_url = ?, feast_menucard_image_url = ?, google_sheets_webhook_url = ?,
      music_autoplay = ?, music_volume = ?, schedule_json = ?, cake_story_json = ?, champagne_story_json = ?,
      updated_at = ?
    WHERE id = 1`,
  ).run(
    info.monogram.trim() || "H & M",
    info.groomName.trim(),
    info.groomFullName.trim(),
    info.groomParents.trim(),
    info.brideName.trim(),
    info.brideFullName.trim(),
    info.brideParents.trim(),
    info.weddingDateDisplay.trim(),
    info.lunarDateDisplay.trim(),
    info.weddingIsoDate.trim(),
    (info.gateTitle ?? "").trim() || WEDDING_INFO.gateTitle,
    (info.ceremonyTitle ?? "").trim() || WEDDING_INFO.ceremonyTitle,
    info.stageDateBanner.trim(),
    (info.stageLeftWingTitle ?? "").trim() || WEDDING_INFO.stageLeftWingTitle,
    (info.stageRightWingTitle ?? "").trim() || WEDDING_INFO.stageRightWingTitle,
    info.venueName.trim(),
    info.hallName.trim(),
    info.venueAddress.trim(),
    info.googleMapsUrl.trim(),
    info.welcomeBoardImageUrl.trim() || WEDDING_INFO.welcomeBoardImageUrl,
    info.couplePortraitUrl.trim() || WEDDING_INFO.couplePortraitUrl,
    info.stageLeftWingUrl.trim() || WEDDING_INFO.stageLeftWingUrl,
    info.stageRightWingUrl.trim() || WEDDING_INFO.stageRightWingUrl,
    info.feastOverviewImageUrl.trim() || WEDDING_INFO.feastOverviewImageUrl,
    info.feastMenucardImageUrl.trim() || WEDDING_INFO.feastMenucardImageUrl,
    info.googleSheetsWebhookUrl.trim(),
    info.musicAutoplay ? 1 : 0,
    Math.max(0, Math.min(1, Number(info.musicVolume ?? 0.65))),
    JSON.stringify(info.schedule ?? []),
    JSON.stringify(info.cakeStory ?? WEDDING_INFO.cakeStory),
    JSON.stringify(info.champagneStory ?? WEDDING_INFO.champagneStory),
    nowIso,
  );
}

export function saveBankQrAccounts(accounts: BankQrAccount[]) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  withTransaction(db, () => {
    const stmt = db.prepare(
      `INSERT INTO bank_qr_accounts
       (side, badge, role_label, bank_name, bank_short_name, account_number, account_holder, qr_image_url, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(side) DO UPDATE SET
         badge = excluded.badge,
         role_label = excluded.role_label,
         bank_name = excluded.bank_name,
         bank_short_name = excluded.bank_short_name,
         account_number = excluded.account_number,
         account_holder = excluded.account_holder,
         qr_image_url = excluded.qr_image_url,
         updated_at = excluded.updated_at`,
    );
    for (const acc of accounts) {
      if (acc.side !== "groom" && acc.side !== "bride") continue;
      stmt.run(
        acc.side,
        acc.badge.trim(),
        acc.roleLabel.trim(),
        acc.bankName.trim(),
        acc.bankShortName.trim(),
        acc.accountNumber.trim(),
        acc.accountHolder.trim(),
        acc.qrImageUrl.trim(),
        nowIso,
      );
    }
  });
}

export function saveGalleryPhotos(photos: GalleryPhotoItem[]) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  withTransaction(db, () => {
    db.exec("DELETE FROM gallery_photos");
    const stmt = db.prepare(
      "INSERT INTO gallery_photos (url, caption, sort_order, is_visible, created_at) VALUES (?, ?, ?, ?, ?)",
    );
    photos.forEach((p, idx) => {
      if (!p.url.trim()) return;
      stmt.run(p.url.trim(), p.caption.trim(), idx + 1, p.isVisible ? 1 : 0, nowIso);
    });
  });
}

export function saveNewsPosts(posts: NewsPost[]) {
  const db = getDb();
  const today = new Date().toLocaleDateString("vi-VN");
  withTransaction(db, () => {
    db.exec("DELETE FROM news_posts");
    const stmt = db.prepare(
      `INSERT INTO news_posts
       (title, category, summary, content, image_url, is_pinned, is_published, published_at, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    posts.forEach((p, idx) => {
      if (!p.title.trim()) return;
      stmt.run(
        p.title.trim(),
        p.category.trim() || "Thông báo",
        p.summary.trim(),
        p.content.trim(),
        p.imageUrl.trim(),
        p.isPinned ? 1 : 0,
        p.isPublished ? 1 : 0,
        p.publishedAt.trim() || today,
        idx + 1,
      );
    });
  });
}

export function saveLoveStoryMilestones(milestones: LoveStoryMilestone[]) {
  const db = getDb();
  withTransaction(db, () => {
    db.exec("DELETE FROM love_story_milestones");
    const stmt = db.prepare(
      `INSERT INTO love_story_milestones
       (id, year, title, subtitle, description, image_url, pos_x, pos_y, pos_z, side, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    milestones.forEach((m, idx) => {
      const defaultRef = LOVE_STORY_MILESTONES[idx % LOVE_STORY_MILESTONES.length];
      const pos = m.position?.length === 3 ? m.position : defaultRef.position;
      stmt.run(
        m.id?.trim() || `story-${idx + 1}`,
        m.year.trim(),
        m.title.trim(),
        m.subtitle.trim(),
        m.description.trim(),
        m.imageUrl.trim() || defaultRef.imageUrl,
        Number(pos[0]),
        Number(pos[1]),
        Number(pos[2]),
        m.side === "right" ? "right" : "left",
        idx + 1,
      );
    });
  });
}

export function saveFeastCourses(courses: FeastCourse[]) {
  const db = getDb();
  withTransaction(db, () => {
    db.exec("DELETE FROM feast_courses");
    const stmt = db.prepare(
      `INSERT INTO feast_courses
       (id, code, name, category, subtitle, description, highlights_json, image_url, angle_rad, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    courses.forEach((c, idx) => {
      stmt.run(
        idx + 1,
        c.code.trim() || `MÓN ${String(idx + 1).padStart(2, "0")}`,
        c.name.trim(),
        c.category.trim(),
        c.subtitle.trim(),
        c.description.trim(),
        JSON.stringify((c.highlights ?? []).map((h) => h.trim()).filter(Boolean)),
        c.imageUrl.trim() || "/assets/04-feast-menu/01-appetizer.jpg",
        Number(c.angleRad ?? 0),
        idx + 1,
      );
    });
  });
}

export function saveBanquetTables(tables: BanquetTableMeta[]) {
  const db = getDb();
  withTransaction(db, () => {
    const stmt = db.prepare(
      "UPDATE banquet_tables SET name = ?, guest_group = ? WHERE id = ?",
    );
    for (const t of tables) {
      stmt.run(t.name.trim(), t.guestGroup.trim(), t.id);
    }
  });
}

export function saveMusicTracks(tracks: MusicTrackItem[]) {
  const db = getDb();
  withTransaction(db, () => {
    db.exec("DELETE FROM music_tracks");
    const stmt = db.prepare(
      `INSERT INTO music_tracks
       (name, kind, audio_url, synth_preset, is_active, is_default, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    tracks.forEach((t, idx) => {
      if (!t.name.trim()) return;
      stmt.run(
        t.name.trim(),
        t.kind === "audio" ? "audio" : "synth",
        t.audioUrl.trim(),
        t.synthPreset.trim() || "crystal",
        t.isActive ? 1 : 0,
        t.isDefault ? 1 : 0,
        idx + 1,
      );
    });
  });
}

export interface AdminUserRecord {
  id: number;
  username: string;
  passwordHash: string;
  sessionVersion: number;
}

export function getAdminByUsername(username: string): AdminUserRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM admin_users WHERE username = ?")
    .get(username.trim()) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: Number(row.id),
    username: String(row.username),
    passwordHash: String(row.password_hash),
    sessionVersion: Number(row.session_version),
  };
}

export function getAdminById(id: number): AdminUserRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM admin_users WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: Number(row.id),
    username: String(row.username),
    passwordHash: String(row.password_hash),
    sessionVersion: Number(row.session_version),
  };
}

export function updateAdminAccount(
  adminId: number,
  newUsername: string,
  newPlainPassword?: string,
): AdminUserRecord {
  const db = getDb();
  const current = getAdminById(adminId);
  if (!current) throw new Error("Không tìm thấy tài khoản quản trị.");

  const nextUsername = newUsername.trim() || current.username;
  const nextHash =
    newPlainPassword && newPlainPassword.trim().length > 0
      ? hashPassword(newPlainPassword.trim())
      : current.passwordHash;
  const nextVer = current.sessionVersion + 1;
  const nowIso = new Date().toISOString();

  db.prepare(
    "UPDATE admin_users SET username = ?, password_hash = ?, session_version = ?, updated_at = ? WHERE id = ?",
  ).run(nextUsername, nextHash, nextVer, nowIso, adminId);

  return {
    id: adminId,
    username: nextUsername,
    passwordHash: nextHash,
    sessionVersion: nextVer,
  };
}

export function exportSqliteBackupBuffer(): Buffer {
  const db = getDb();
  ensureDataDirectories();
  const filename = `wedding-backup-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.db`;
  const snapshotPath = path.join(process.cwd(), "data", "uploads", "tmp", filename);
  const escaped = snapshotPath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
  try {
    return fs.readFileSync(/*turbopackIgnore: true*/ snapshotPath);
  } finally {
    try {
      fs.unlinkSync(/*turbopackIgnore: true*/ snapshotPath);
    } catch {
      // ignore cleanup error
    }
  }
}
