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
import {
  type AdminUserRecord,
  type BackupFileResult,
  CORE_SCHEMA_STATEMENTS,
  DEFAULT_SEED_MUSIC,
  DEFAULT_SEED_NEWS,
  hashPassword,
  mapAdminUserRow,
  mapAdminWishRows,
  mapBankQrRows,
  mapBanquetTableRows,
  mapFeastRows,
  mapGalleryRows,
  mapInfoRow,
  mapLoveStoryRows,
  mapMusicRows,
  mapNewsRows,
  mapPublicWishRows,
} from "@/lib/db-shared";
import type {
  AdminDashboardPayload,
  BankQrAccount,
  BanquetTableMeta,
  FeastCourse,
  GalleryPhotoItem,
  GuestWish,
  LoveStoryMilestone,
  MusicTrackItem,
  NewsPost,
  WeddingInfoSettings,
  WeddingSiteData,
} from "@/types/wedding";

export const DATA_DIR = path.join(process.cwd(), "data");
export const DB_PATH = path.join(DATA_DIR, "wedding.db");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

declare global {
  var __weddingSqliteDb: DatabaseSync | undefined;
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
  db.exec(CORE_SCHEMA_STATEMENTS.join(";\n") + ";");

  const nowIso = new Date().toISOString();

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

  const adminCount = (db.prepare("SELECT COUNT(*) as c FROM admin_users").get() as { c: number }).c;
  if (adminCount === 0) {
    db.prepare(
      "INSERT INTO admin_users (username, password_hash, session_version, updated_at) VALUES (?, ?, 1, ?)",
    ).run("admin", hashPassword("admin@123"), nowIso);
  }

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

  const newsCount = (db.prepare("SELECT COUNT(*) as c FROM news_posts").get() as { c: number }).c;
  if (newsCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO news_posts
       (title, category, summary, content, image_url, is_pinned, is_published, published_at, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    );
    for (const item of DEFAULT_SEED_NEWS) {
      stmt.run(
        item.title,
        item.category,
        item.summary,
        item.content,
        item.imageUrl,
        item.isPinned,
        item.publishedAt,
        item.sortOrder,
      );
    }
  }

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

  const musicCount = (db.prepare("SELECT COUNT(*) as c FROM music_tracks").get() as { c: number }).c;
  if (musicCount === 0) {
    const stmt = db.prepare(
      `INSERT INTO music_tracks (name, kind, audio_url, synth_preset, is_active, is_default, sort_order)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
    );
    for (const track of DEFAULT_SEED_MUSIC) {
      stmt.run(
        track.name,
        track.kind,
        track.audioUrl,
        track.synthPreset,
        track.isDefault,
        track.sortOrder,
      );
    }
  }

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

export function getSqliteDb(): DatabaseSync {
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

export function readPublicWishesSqlite(): GuestWish[] {
  const db = getSqliteDb();
  const rows = db
    .prepare("SELECT * FROM guest_wishes WHERE is_visible = 1 ORDER BY id DESC")
    .all() as Record<string, unknown>[];
  return mapPublicWishRows(rows);
}

export function getPublicWeddingSiteDataSqlite(): WeddingSiteData {
  const db = getSqliteDb();
  return {
    info: mapInfoRow(
      db.prepare("SELECT * FROM wedding_settings WHERE id = 1").get() as
        | Record<string, unknown>
        | undefined,
    ),
    bankQrAccounts: mapBankQrRows(
      db
        .prepare("SELECT * FROM bank_qr_accounts ORDER BY CASE side WHEN 'groom' THEN 1 ELSE 2 END")
        .all() as Record<string, unknown>[],
    ),
    galleryPhotos: mapGalleryRows(
      db
        .prepare("SELECT * FROM gallery_photos WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC")
        .all() as Record<string, unknown>[],
      true,
    ),
    newsPosts: mapNewsRows(
      db
        .prepare(
          "SELECT * FROM news_posts WHERE is_published = 1 ORDER BY is_pinned DESC, sort_order ASC, id DESC",
        )
        .all() as Record<string, unknown>[],
    ),
    loveStoryMilestones: mapLoveStoryRows(
      db
        .prepare("SELECT * FROM love_story_milestones ORDER BY sort_order ASC, id ASC")
        .all() as Record<string, unknown>[],
    ),
    feastCourses: mapFeastRows(
      db
        .prepare("SELECT * FROM feast_courses ORDER BY sort_order ASC, id ASC")
        .all() as Record<string, unknown>[],
    ),
    banquetTables: mapBanquetTableRows(
      db.prepare("SELECT * FROM banquet_tables ORDER BY sort_order ASC").all() as Record<
        string,
        unknown
      >[],
    ),
    musicTracks: mapMusicRows(
      db
        .prepare(
          "SELECT * FROM music_tracks WHERE is_active = 1 ORDER BY is_default DESC, sort_order ASC, id ASC",
        )
        .all() as Record<string, unknown>[],
    ),
    wishes: readPublicWishesSqlite(),
  };
}

export function getAdminDashboardDataSqlite(username: string): AdminDashboardPayload {
  const db = getSqliteDb();
  return {
    username,
    info: mapInfoRow(
      db.prepare("SELECT * FROM wedding_settings WHERE id = 1").get() as
        | Record<string, unknown>
        | undefined,
    ),
    bankQrAccounts: mapBankQrRows(
      db
        .prepare("SELECT * FROM bank_qr_accounts ORDER BY CASE side WHEN 'groom' THEN 1 ELSE 2 END")
        .all() as Record<string, unknown>[],
    ),
    galleryPhotos: mapGalleryRows(
      db
        .prepare("SELECT * FROM gallery_photos ORDER BY sort_order ASC, id ASC")
        .all() as Record<string, unknown>[],
      false,
    ),
    newsPosts: mapNewsRows(
      db
        .prepare("SELECT * FROM news_posts ORDER BY is_pinned DESC, sort_order ASC, id DESC")
        .all() as Record<string, unknown>[],
    ),
    loveStoryMilestones: mapLoveStoryRows(
      db
        .prepare("SELECT * FROM love_story_milestones ORDER BY sort_order ASC, id ASC")
        .all() as Record<string, unknown>[],
    ),
    feastCourses: mapFeastRows(
      db
        .prepare("SELECT * FROM feast_courses ORDER BY sort_order ASC, id ASC")
        .all() as Record<string, unknown>[],
    ),
    banquetTables: mapBanquetTableRows(
      db.prepare("SELECT * FROM banquet_tables ORDER BY sort_order ASC").all() as Record<
        string,
        unknown
      >[],
    ),
    musicTracks: mapMusicRows(
      db
        .prepare("SELECT * FROM music_tracks ORDER BY sort_order ASC, id ASC")
        .all() as Record<string, unknown>[],
    ),
    wishes: mapAdminWishRows(
      db.prepare("SELECT * FROM guest_wishes ORDER BY id DESC").all() as Record<string, unknown>[],
    ),
  };
}

export function insertGuestWishSqlite(input: {
  guestName: string;
  relation: string;
  attending: "yes" | "maybe" | "no";
  guestCount: number;
  message: string;
}): GuestWish {
  const db = getSqliteDb();
  const nowIso = new Date().toISOString();
  const count = Math.max(1, Math.min(20, Math.round(input.guestCount || 1)));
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
      count,
      input.message.trim(),
      nowIso,
    );

  return {
    id: `w-${Number(res.lastInsertRowid)}`,
    guestName: input.guestName.trim(),
    relation: input.relation.trim() || "Khách mời",
    attending: input.attending,
    guestCount: count,
    message: input.message.trim(),
    createdAt: "Vừa xong",
  };
}

export function setGuestWishVisibilitySqlite(dbId: number, isVisible: boolean) {
  const db = getSqliteDb();
  db.prepare("UPDATE guest_wishes SET is_visible = ? WHERE id = ?").run(isVisible ? 1 : 0, dbId);
}

export function deleteGuestWishSqlite(dbId: number) {
  const db = getSqliteDb();
  db.prepare("DELETE FROM guest_wishes WHERE id = ?").run(dbId);
}

export function saveInfoSettingsSqlite(info: WeddingInfoSettings) {
  const db = getSqliteDb();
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

export function saveBankQrAccountsSqlite(accounts: BankQrAccount[]) {
  const db = getSqliteDb();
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

export function saveGalleryPhotosSqlite(photos: GalleryPhotoItem[]) {
  const db = getSqliteDb();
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

export function saveNewsPostsSqlite(posts: NewsPost[]) {
  const db = getSqliteDb();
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

export function saveLoveStoryMilestonesSqlite(milestones: LoveStoryMilestone[]) {
  const db = getSqliteDb();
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

export function saveFeastCoursesSqlite(courses: FeastCourse[]) {
  const db = getSqliteDb();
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

export function saveBanquetTablesSqlite(tables: BanquetTableMeta[]) {
  const db = getSqliteDb();
  withTransaction(db, () => {
    const stmt = db.prepare("UPDATE banquet_tables SET name = ?, guest_group = ? WHERE id = ?");
    for (const t of tables) {
      stmt.run(t.name.trim(), t.guestGroup.trim(), t.id);
    }
  });
}

export function saveMusicTracksSqlite(tracks: MusicTrackItem[]) {
  const db = getSqliteDb();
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

export function getAdminByUsernameSqlite(username: string): AdminUserRecord | null {
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT * FROM admin_users WHERE username = ?")
    .get(username.trim()) as Record<string, unknown> | undefined;
  return mapAdminUserRow(row);
}

export function getAdminByIdSqlite(id: number): AdminUserRecord | null {
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT * FROM admin_users WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return mapAdminUserRow(row);
}

export function updateAdminAccountSqlite(
  adminId: number,
  newUsername: string,
  newPlainPassword?: string,
): AdminUserRecord {
  const db = getSqliteDb();
  const current = getAdminByIdSqlite(adminId);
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

export function exportSqliteBackup(): BackupFileResult {
  const db = getSqliteDb();
  ensureDataDirectories();
  const filename = `wedding-backup-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.db`;
  const snapshotPath = path.join(process.cwd(), "data", "uploads", "tmp", filename);
  const escaped = snapshotPath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
  try {
    const buffer = fs.readFileSync(/*turbopackIgnore: true*/ snapshotPath);
    const dateTag = new Date().toISOString().slice(0, 10);
    return {
      buffer,
      contentType: "application/x-sqlite3",
      filename: `wedding-backup-${dateTag}.db`,
    };
  } finally {
    try {
      fs.unlinkSync(/*turbopackIgnore: true*/ snapshotPath);
    } catch {
      // ignore cleanup error
    }
  }
}

export function getOrCreateLocalSessionSecret(): Buffer {
  ensureDataDirectories();
  const secretFile = path.join(DATA_DIR, ".session-secret");
  if (fs.existsSync(secretFile)) {
    const hex = fs.readFileSync(secretFile, "utf8").trim();
    if (hex.length >= 64) {
      return Buffer.from(hex, "hex");
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(secretFile, generated.toString("hex"), { encoding: "utf8", mode: 0o600 });
  return generated;
}
