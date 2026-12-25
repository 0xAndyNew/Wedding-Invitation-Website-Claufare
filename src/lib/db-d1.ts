import crypto from "node:crypto";
import {
  BANK_QR_ACCOUNTS,
  BANQUET_TABLES,
  FEAST_COURSES,
  GALLERY_PHOTOS,
  INITIAL_WISHES,
  LOVE_STORY_MILESTONES,
  WEDDING_INFO,
} from "@/data/weddingData";
import type { D1Database, D1PreparedStatement } from "@/lib/cf-env";
import {
  type AdminUserRecord,
  type BackupFileResult,
  CORE_SCHEMA_STATEMENTS,
  DEFAULT_SEED_MUSIC,
  DEFAULT_SEED_NEWS,
  EXTRA_CF_SCHEMA_STATEMENTS,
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

let d1InitPromise: Promise<void> | null = null;

async function ensureD1Column(
  db: D1Database,
  table: string,
  column: string,
  definition: string,
) {
  const res = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  if (!res.results.some((c) => c.name === column)) {
    await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
  }
}

async function initD1SchemaAndSeed(db: D1Database) {
  const allTables = [...CORE_SCHEMA_STATEMENTS, ...EXTRA_CF_SCHEMA_STATEMENTS];
  await db.batch(allTables.map((sql) => db.prepare(sql)));

  await ensureD1Column(db, "wedding_settings", "gate_title", "TEXT NOT NULL DEFAULT 'LỄ TÂN HÔN'");
  await ensureD1Column(
    db,
    "wedding_settings",
    "ceremony_title",
    "TEXT NOT NULL DEFAULT 'Lễ Thành Hôn'",
  );
  await ensureD1Column(
    db,
    "wedding_settings",
    "stage_left_wing_title",
    "TEXT NOT NULL DEFAULT 'KHOẢNH KHẮC HẠNH PHÚC'",
  );
  await ensureD1Column(
    db,
    "wedding_settings",
    "stage_right_wing_title",
    "TEXT NOT NULL DEFAULT 'TRĂM NĂM VIÊN MÃN'",
  );

  const nowIso = new Date().toISOString();

  const [
    adminRow,
    settingsRow,
    qrRow,
    galleryRow,
    newsRow,
    storyRow,
    feastRow,
    tableRow,
    musicRow,
    wishRow,
  ] = await db.batch<{ c: number }>([
    db.prepare("SELECT COUNT(*) as c FROM admin_users"),
    db.prepare("SELECT COUNT(*) as c FROM wedding_settings"),
    db.prepare("SELECT COUNT(*) as c FROM bank_qr_accounts"),
    db.prepare("SELECT COUNT(*) as c FROM gallery_photos"),
    db.prepare("SELECT COUNT(*) as c FROM news_posts"),
    db.prepare("SELECT COUNT(*) as c FROM love_story_milestones"),
    db.prepare("SELECT COUNT(*) as c FROM feast_courses"),
    db.prepare("SELECT COUNT(*) as c FROM banquet_tables"),
    db.prepare("SELECT COUNT(*) as c FROM music_tracks"),
    db.prepare("SELECT COUNT(*) as c FROM guest_wishes"),
  ]);

  const seedStatements: D1PreparedStatement[] = [];

  if (Number(adminRow.results[0]?.c ?? 0) === 0) {
    seedStatements.push(
      db
        .prepare(
          "INSERT OR IGNORE INTO admin_users (username, password_hash, session_version, updated_at) VALUES (?, ?, 1, ?)",
        )
        .bind("admin", hashPassword("admin@123"), nowIso),
    );
  }

  if (Number(settingsRow.results[0]?.c ?? 0) === 0) {
    seedStatements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO wedding_settings (
            id, monogram, groom_name, groom_full_name, groom_parents,
            bride_name, bride_full_name, bride_parents,
            wedding_date_display, lunar_date_display, wedding_iso_date,
            gate_title, ceremony_title, stage_date_banner, stage_left_wing_title, stage_right_wing_title,
            venue_name, hall_name, venue_address, google_maps_url,
            welcome_board_image_url, couple_portrait_url, stage_left_wing_url, stage_right_wing_url,
            feast_overview_image_url, feast_menucard_image_url, google_sheets_webhook_url,
            music_autoplay, music_volume, schedule_json, cake_story_json, champagne_story_json, updated_at
          ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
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
        ),
    );
  }

  if (Number(qrRow.results[0]?.c ?? 0) === 0) {
    for (const acc of BANK_QR_ACCOUNTS) {
      seedStatements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO bank_qr_accounts
             (side, badge, role_label, bank_name, bank_short_name, account_number, account_holder, qr_image_url, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            acc.side,
            acc.badge,
            acc.roleLabel,
            acc.bankName,
            acc.bankShortName,
            acc.accountNumber,
            acc.accountHolder,
            acc.qrImageUrl,
            nowIso,
          ),
      );
    }
  }

  if (Number(galleryRow.results[0]?.c ?? 0) === 0) {
    GALLERY_PHOTOS.forEach((p, idx) => {
      seedStatements.push(
        db
          .prepare(
            "INSERT INTO gallery_photos (url, caption, sort_order, is_visible, created_at) VALUES (?, ?, ?, 1, ?)",
          )
          .bind(p.url, p.caption, idx + 1, nowIso),
      );
    });
  }

  if (Number(newsRow.results[0]?.c ?? 0) === 0) {
    for (const item of DEFAULT_SEED_NEWS) {
      seedStatements.push(
        db
          .prepare(
            `INSERT INTO news_posts
             (title, category, summary, content, image_url, is_pinned, is_published, published_at, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          )
          .bind(
            item.title,
            item.category,
            item.summary,
            item.content,
            item.imageUrl,
            item.isPinned,
            item.publishedAt,
            item.sortOrder,
          ),
      );
    }
  }

  if (Number(storyRow.results[0]?.c ?? 0) === 0) {
    LOVE_STORY_MILESTONES.forEach((m, idx) => {
      seedStatements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO love_story_milestones
             (id, year, title, subtitle, description, image_url, pos_x, pos_y, pos_z, side, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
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
          ),
      );
    });
  }

  if (Number(feastRow.results[0]?.c ?? 0) === 0) {
    FEAST_COURSES.forEach((c, idx) => {
      seedStatements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO feast_courses
             (id, code, name, category, subtitle, description, highlights_json, image_url, angle_rad, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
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
          ),
      );
    });
  }

  if (Number(tableRow.results[0]?.c ?? 0) === 0) {
    BANQUET_TABLES.forEach((t, idx) => {
      seedStatements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO banquet_tables (id, sort_order, name, guest_group, side, pos_x, pos_z)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(t.id, idx + 1, t.name, t.guestGroup, t.side, t.position[0], t.position[1]),
      );
    });
  }

  if (Number(musicRow.results[0]?.c ?? 0) === 0) {
    for (const track of DEFAULT_SEED_MUSIC) {
      seedStatements.push(
        db
          .prepare(
            `INSERT INTO music_tracks (name, kind, audio_url, synth_preset, is_active, is_default, sort_order)
             VALUES (?, ?, ?, ?, 1, ?, ?)`,
          )
          .bind(
            track.name,
            track.kind,
            track.audioUrl,
            track.synthPreset,
            track.isDefault,
            track.sortOrder,
          ),
      );
    }
  }

  if (Number(wishRow.results[0]?.c ?? 0) === 0) {
    INITIAL_WISHES.slice()
      .reverse()
      .forEach((w) => {
        seedStatements.push(
          db
            .prepare(
              `INSERT INTO guest_wishes
               (guest_name, relation, attending, guest_count, message, is_visible, created_label, created_iso)
               VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
            )
            .bind(
              w.guestName,
              w.relation,
              w.attending,
              w.guestCount,
              w.message,
              w.createdAt,
              nowIso,
            ),
        );
      });
  }

  if (seedStatements.length > 0) {
    await db.batch(seedStatements);
  }
}

export async function ensureD1Ready(db: D1Database): Promise<void> {
  if (!d1InitPromise) {
    d1InitPromise = initD1SchemaAndSeed(db).catch((err) => {
      d1InitPromise = null;
      throw err;
    });
  }
  await d1InitPromise;
}

export async function readPublicWishesD1(db: D1Database): Promise<GuestWish[]> {
  await ensureD1Ready(db);
  const res = await db
    .prepare("SELECT * FROM guest_wishes WHERE is_visible = 1 ORDER BY id DESC")
    .all();
  return mapPublicWishRows(res.results);
}

export async function getPublicWeddingSiteDataD1(db: D1Database): Promise<WeddingSiteData> {
  await ensureD1Ready(db);
  const [infoRes, qrRes, galleryRes, newsRes, storyRes, feastRes, tablesRes, musicRes, wishesRes] =
    await db.batch([
      db.prepare("SELECT * FROM wedding_settings WHERE id = 1"),
      db.prepare("SELECT * FROM bank_qr_accounts ORDER BY CASE side WHEN 'groom' THEN 1 ELSE 2 END"),
      db.prepare("SELECT * FROM gallery_photos WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC"),
      db.prepare(
        "SELECT * FROM news_posts WHERE is_published = 1 ORDER BY is_pinned DESC, sort_order ASC, id DESC",
      ),
      db.prepare("SELECT * FROM love_story_milestones ORDER BY sort_order ASC, id ASC"),
      db.prepare("SELECT * FROM feast_courses ORDER BY sort_order ASC, id ASC"),
      db.prepare("SELECT * FROM banquet_tables ORDER BY sort_order ASC"),
      db.prepare(
        "SELECT * FROM music_tracks WHERE is_active = 1 ORDER BY is_default DESC, sort_order ASC, id ASC",
      ),
      db.prepare("SELECT * FROM guest_wishes WHERE is_visible = 1 ORDER BY id DESC"),
    ]);

  return {
    info: mapInfoRow(infoRes.results[0]),
    bankQrAccounts: mapBankQrRows(qrRes.results),
    galleryPhotos: mapGalleryRows(galleryRes.results, true),
    newsPosts: mapNewsRows(newsRes.results),
    loveStoryMilestones: mapLoveStoryRows(storyRes.results),
    feastCourses: mapFeastRows(feastRes.results),
    banquetTables: mapBanquetTableRows(tablesRes.results),
    musicTracks: mapMusicRows(musicRes.results),
    wishes: mapPublicWishRows(wishesRes.results),
  };
}

export async function getAdminDashboardDataD1(
  db: D1Database,
  username: string,
): Promise<AdminDashboardPayload> {
  await ensureD1Ready(db);
  const [infoRes, qrRes, galleryRes, newsRes, storyRes, feastRes, tablesRes, musicRes, wishesRes] =
    await db.batch([
      db.prepare("SELECT * FROM wedding_settings WHERE id = 1"),
      db.prepare("SELECT * FROM bank_qr_accounts ORDER BY CASE side WHEN 'groom' THEN 1 ELSE 2 END"),
      db.prepare("SELECT * FROM gallery_photos ORDER BY sort_order ASC, id ASC"),
      db.prepare("SELECT * FROM news_posts ORDER BY is_pinned DESC, sort_order ASC, id DESC"),
      db.prepare("SELECT * FROM love_story_milestones ORDER BY sort_order ASC, id ASC"),
      db.prepare("SELECT * FROM feast_courses ORDER BY sort_order ASC, id ASC"),
      db.prepare("SELECT * FROM banquet_tables ORDER BY sort_order ASC"),
      db.prepare("SELECT * FROM music_tracks ORDER BY sort_order ASC, id ASC"),
      db.prepare("SELECT * FROM guest_wishes ORDER BY id DESC"),
    ]);

  return {
    username,
    info: mapInfoRow(infoRes.results[0]),
    bankQrAccounts: mapBankQrRows(qrRes.results),
    galleryPhotos: mapGalleryRows(galleryRes.results, false),
    newsPosts: mapNewsRows(newsRes.results),
    loveStoryMilestones: mapLoveStoryRows(storyRes.results),
    feastCourses: mapFeastRows(feastRes.results),
    banquetTables: mapBanquetTableRows(tablesRes.results),
    musicTracks: mapMusicRows(musicRes.results),
    wishes: mapAdminWishRows(wishesRes.results),
  };
}

export async function insertGuestWishD1(
  db: D1Database,
  input: {
    guestName: string;
    relation: string;
    attending: "yes" | "maybe" | "no";
    guestCount: number;
    message: string;
  },
): Promise<GuestWish> {
  await ensureD1Ready(db);
  const nowIso = new Date().toISOString();
  const count = Math.max(1, Math.min(20, Math.round(input.guestCount || 1)));
  const res = await db
    .prepare(
      `INSERT INTO guest_wishes
       (guest_name, relation, attending, guest_count, message, is_visible, created_label, created_iso)
       VALUES (?, ?, ?, ?, ?, 1, '', ?)`,
    )
    .bind(
      input.guestName.trim(),
      input.relation.trim() || "Khách mời",
      input.attending,
      count,
      input.message.trim(),
      nowIso,
    )
    .run();

  return {
    id: `w-${Number(res.meta?.last_row_id ?? Date.now())}`,
    guestName: input.guestName.trim(),
    relation: input.relation.trim() || "Khách mời",
    attending: input.attending,
    guestCount: count,
    message: input.message.trim(),
    createdAt: "Vừa xong",
  };
}

export async function setGuestWishVisibilityD1(
  db: D1Database,
  dbId: number,
  isVisible: boolean,
): Promise<void> {
  await ensureD1Ready(db);
  await db
    .prepare("UPDATE guest_wishes SET is_visible = ? WHERE id = ?")
    .bind(isVisible ? 1 : 0, dbId)
    .run();
}

export async function deleteGuestWishD1(db: D1Database, dbId: number): Promise<void> {
  await ensureD1Ready(db);
  await db.prepare("DELETE FROM guest_wishes WHERE id = ?").bind(dbId).run();
}

export async function saveInfoSettingsD1(
  db: D1Database,
  info: WeddingInfoSettings,
): Promise<void> {
  await ensureD1Ready(db);
  const nowIso = new Date().toISOString();
  await db
    .prepare(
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
    )
    .bind(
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
    )
    .run();
}

export async function saveBankQrAccountsD1(
  db: D1Database,
  accounts: BankQrAccount[],
): Promise<void> {
  await ensureD1Ready(db);
  const nowIso = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];
  for (const acc of accounts) {
    if (acc.side !== "groom" && acc.side !== "bride") continue;
    stmts.push(
      db
        .prepare(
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
        )
        .bind(
          acc.side,
          acc.badge.trim(),
          acc.roleLabel.trim(),
          acc.bankName.trim(),
          acc.bankShortName.trim(),
          acc.accountNumber.trim(),
          acc.accountHolder.trim(),
          acc.qrImageUrl.trim(),
          nowIso,
        ),
    );
  }
  if (stmts.length > 0) await db.batch(stmts);
}

export async function saveGalleryPhotosD1(
  db: D1Database,
  photos: GalleryPhotoItem[],
): Promise<void> {
  await ensureD1Ready(db);
  const nowIso = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [db.prepare("DELETE FROM gallery_photos")];
  photos.forEach((p, idx) => {
    if (!p.url.trim()) return;
    stmts.push(
      db
        .prepare(
          "INSERT INTO gallery_photos (url, caption, sort_order, is_visible, created_at) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(p.url.trim(), p.caption.trim(), idx + 1, p.isVisible ? 1 : 0, nowIso),
    );
  });
  await db.batch(stmts);
}

export async function saveNewsPostsD1(db: D1Database, posts: NewsPost[]): Promise<void> {
  await ensureD1Ready(db);
  const today = new Date().toLocaleDateString("vi-VN");
  const stmts: D1PreparedStatement[] = [db.prepare("DELETE FROM news_posts")];
  posts.forEach((p, idx) => {
    if (!p.title.trim()) return;
    stmts.push(
      db
        .prepare(
          `INSERT INTO news_posts
           (title, category, summary, content, image_url, is_pinned, is_published, published_at, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          p.title.trim(),
          p.category.trim() || "Thông báo",
          p.summary.trim(),
          p.content.trim(),
          p.imageUrl.trim(),
          p.isPinned ? 1 : 0,
          p.isPublished ? 1 : 0,
          p.publishedAt.trim() || today,
          idx + 1,
        ),
    );
  });
  await db.batch(stmts);
}

export async function saveLoveStoryMilestonesD1(
  db: D1Database,
  milestones: LoveStoryMilestone[],
): Promise<void> {
  await ensureD1Ready(db);
  const stmts: D1PreparedStatement[] = [db.prepare("DELETE FROM love_story_milestones")];
  milestones.forEach((m, idx) => {
    const defaultRef = LOVE_STORY_MILESTONES[idx % LOVE_STORY_MILESTONES.length];
    const pos = m.position?.length === 3 ? m.position : defaultRef.position;
    stmts.push(
      db
        .prepare(
          `INSERT INTO love_story_milestones
           (id, year, title, subtitle, description, image_url, pos_x, pos_y, pos_z, side, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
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
        ),
    );
  });
  await db.batch(stmts);
}

export async function saveFeastCoursesD1(db: D1Database, courses: FeastCourse[]): Promise<void> {
  await ensureD1Ready(db);
  const stmts: D1PreparedStatement[] = [db.prepare("DELETE FROM feast_courses")];
  courses.forEach((c, idx) => {
    stmts.push(
      db
        .prepare(
          `INSERT INTO feast_courses
           (id, code, name, category, subtitle, description, highlights_json, image_url, angle_rad, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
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
        ),
    );
  });
  await db.batch(stmts);
}

export async function saveBanquetTablesD1(
  db: D1Database,
  tables: BanquetTableMeta[],
): Promise<void> {
  await ensureD1Ready(db);
  const stmts = tables.map((t) =>
    db
      .prepare("UPDATE banquet_tables SET name = ?, guest_group = ? WHERE id = ?")
      .bind(t.name.trim(), t.guestGroup.trim(), t.id),
  );
  if (stmts.length > 0) await db.batch(stmts);
}

export async function saveMusicTracksD1(
  db: D1Database,
  tracks: MusicTrackItem[],
): Promise<void> {
  await ensureD1Ready(db);
  const stmts: D1PreparedStatement[] = [db.prepare("DELETE FROM music_tracks")];
  tracks.forEach((t, idx) => {
    if (!t.name.trim()) return;
    stmts.push(
      db
        .prepare(
          `INSERT INTO music_tracks
           (name, kind, audio_url, synth_preset, is_active, is_default, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          t.name.trim(),
          t.kind === "audio" ? "audio" : "synth",
          t.audioUrl.trim(),
          t.synthPreset.trim() || "crystal",
          t.isActive ? 1 : 0,
          t.isDefault ? 1 : 0,
          idx + 1,
        ),
    );
  });
  await db.batch(stmts);
}

export async function getAdminByUsernameD1(
  db: D1Database,
  username: string,
): Promise<AdminUserRecord | null> {
  await ensureD1Ready(db);
  const row = await db
    .prepare("SELECT * FROM admin_users WHERE username = ?")
    .bind(username.trim())
    .first();
  return mapAdminUserRow(row);
}

export async function getAdminByIdD1(
  db: D1Database,
  id: number,
): Promise<AdminUserRecord | null> {
  await ensureD1Ready(db);
  const row = await db.prepare("SELECT * FROM admin_users WHERE id = ?").bind(id).first();
  return mapAdminUserRow(row);
}

export async function updateAdminAccountD1(
  db: D1Database,
  adminId: number,
  newUsername: string,
  newPlainPassword?: string,
): Promise<AdminUserRecord> {
  await ensureD1Ready(db);
  const current = await getAdminByIdD1(db, adminId);
  if (!current) throw new Error("Không tìm thấy tài khoản quản trị.");

  const nextUsername = newUsername.trim() || current.username;
  const nextHash =
    newPlainPassword && newPlainPassword.trim().length > 0
      ? hashPassword(newPlainPassword.trim())
      : current.passwordHash;
  const nextVer = current.sessionVersion + 1;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      "UPDATE admin_users SET username = ?, password_hash = ?, session_version = ?, updated_at = ? WHERE id = ?",
    )
    .bind(nextUsername, nextHash, nextVer, nowIso, adminId)
    .run();

  return {
    id: adminId,
    username: nextUsername,
    passwordHash: nextHash,
    sessionVersion: nextVer,
  };
}

export async function getOrCreateD1SessionSecret(db: D1Database): Promise<Buffer> {
  await ensureD1Ready(db);
  const existing = await db
    .prepare("SELECT value FROM app_secrets WHERE key = ?")
    .bind("session_secret")
    .first<{ value: string }>();

  if (existing?.value && existing.value.length >= 64) {
    return Buffer.from(existing.value, "hex");
  }

  const generatedHex = crypto.randomBytes(32).toString("hex");
  await db
    .prepare("INSERT OR IGNORE INTO app_secrets (key, value, updated_at) VALUES (?, ?, ?)")
    .bind("session_secret", generatedHex, new Date().toISOString())
    .run();

  const finalRow = await db
    .prepare("SELECT value FROM app_secrets WHERE key = ?")
    .bind("session_secret")
    .first<{ value: string }>();

  return Buffer.from(finalRow?.value || generatedHex, "hex");
}

export async function exportD1Backup(db: D1Database): Promise<BackupFileResult> {
  await ensureD1Ready(db);
  const dashboard = await getAdminDashboardDataD1(db, "backup");
  const payload = {
    exportedAt: new Date().toISOString(),
    source: "cloudflare-d1",
    data: dashboard,
  };
  const buffer = Buffer.from(JSON.stringify(payload, null, 2), "utf8");
  const dateTag = new Date().toISOString().slice(0, 10);
  return {
    buffer,
    contentType: "application/json; charset=utf-8",
    filename: `wedding-backup-${dateTag}.json`,
  };
}
