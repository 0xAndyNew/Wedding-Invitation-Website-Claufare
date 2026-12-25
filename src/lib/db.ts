import { DEFAULT_WEDDING_SITE_DATA, INITIAL_WISHES } from "@/data/weddingData";
import { getCloudflareEnv, isCloudflareWorkersRuntime } from "@/lib/cf-env";
import * as d1 from "@/lib/db-d1";
import type { AdminUserRecord, BackupFileResult } from "@/lib/db-shared";
import {
  getCachedPublicWishes,
  getCachedSiteData,
  invalidateSiteCache,
} from "@/lib/site-cache";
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

export { hashPassword, verifyPassword } from "@/lib/db-shared";
export type { AdminUserRecord, BackupFileResult } from "@/lib/db-shared";

const MISSING_D1_ERROR =
  "Chưa gắn Cloudflare D1 database (binding: DB). Vui lòng tạo D1 trên Cloudflare và cấu hình binding 'DB' trong wrangler.jsonc rồi deploy lại.";

async function loadSqliteModule() {
  return import("./db-sqlite");
}

function getD1Binding() {
  return getCloudflareEnv()?.DB ?? null;
}

export async function readPublicWishes(): Promise<GuestWish[]> {
  return getCachedPublicWishes(async () => {
    const d1Db = getD1Binding();
    if (d1Db) return d1.readPublicWishesD1(d1Db);
    if (isCloudflareWorkersRuntime()) return INITIAL_WISHES;
    const sqlite = await loadSqliteModule();
    return sqlite.readPublicWishesSqlite();
  });
}

export async function getPublicWeddingSiteData(): Promise<WeddingSiteData> {
  return getCachedSiteData(async () => {
    const d1Db = getD1Binding();
    if (d1Db) return d1.getPublicWeddingSiteDataD1(d1Db);
    if (isCloudflareWorkersRuntime()) return DEFAULT_WEDDING_SITE_DATA;
    const sqlite = await loadSqliteModule();
    return sqlite.getPublicWeddingSiteDataSqlite();
  });
}

export async function getAdminDashboardData(username: string): Promise<AdminDashboardPayload> {
  const d1Db = getD1Binding();
  if (d1Db) return d1.getAdminDashboardDataD1(d1Db, username);
  if (isCloudflareWorkersRuntime()) throw new Error(MISSING_D1_ERROR);
  const sqlite = await loadSqliteModule();
  return sqlite.getAdminDashboardDataSqlite(username);
}

export async function insertGuestWish(input: {
  guestName: string;
  relation: string;
  attending: "yes" | "maybe" | "no";
  guestCount: number;
  message: string;
}): Promise<GuestWish> {
  const d1Db = getD1Binding();
  let wish: GuestWish;
  if (d1Db) {
    wish = await d1.insertGuestWishD1(d1Db, input);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    wish = sqlite.insertGuestWishSqlite(input);
  }
  await invalidateSiteCache();
  return wish;
}

export async function setGuestWishVisibility(dbId: number, isVisible: boolean): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.setGuestWishVisibilityD1(d1Db, dbId, isVisible);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.setGuestWishVisibilitySqlite(dbId, isVisible);
  }
  await invalidateSiteCache();
}

export async function deleteGuestWish(dbId: number): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.deleteGuestWishD1(d1Db, dbId);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.deleteGuestWishSqlite(dbId);
  }
  await invalidateSiteCache();
}

export async function saveInfoSettings(info: WeddingInfoSettings): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.saveInfoSettingsD1(d1Db, info);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.saveInfoSettingsSqlite(info);
  }
  await invalidateSiteCache();
}

export async function saveBankQrAccounts(accounts: BankQrAccount[]): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.saveBankQrAccountsD1(d1Db, accounts);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.saveBankQrAccountsSqlite(accounts);
  }
  await invalidateSiteCache();
}

export async function saveGalleryPhotos(photos: GalleryPhotoItem[]): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.saveGalleryPhotosD1(d1Db, photos);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.saveGalleryPhotosSqlite(photos);
  }
  await invalidateSiteCache();
}

export async function saveNewsPosts(posts: NewsPost[]): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.saveNewsPostsD1(d1Db, posts);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.saveNewsPostsSqlite(posts);
  }
  await invalidateSiteCache();
}

export async function saveLoveStoryMilestones(milestones: LoveStoryMilestone[]): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.saveLoveStoryMilestonesD1(d1Db, milestones);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.saveLoveStoryMilestonesSqlite(milestones);
  }
  await invalidateSiteCache();
}

export async function saveFeastCourses(courses: FeastCourse[]): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.saveFeastCoursesD1(d1Db, courses);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.saveFeastCoursesSqlite(courses);
  }
  await invalidateSiteCache();
}

export async function saveBanquetTables(tables: BanquetTableMeta[]): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.saveBanquetTablesD1(d1Db, tables);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.saveBanquetTablesSqlite(tables);
  }
  await invalidateSiteCache();
}

export async function saveMusicTracks(tracks: MusicTrackItem[]): Promise<void> {
  const d1Db = getD1Binding();
  if (d1Db) {
    await d1.saveMusicTracksD1(d1Db, tracks);
  } else if (isCloudflareWorkersRuntime()) {
    throw new Error(MISSING_D1_ERROR);
  } else {
    const sqlite = await loadSqliteModule();
    sqlite.saveMusicTracksSqlite(tracks);
  }
  await invalidateSiteCache();
}

export async function getAdminByUsername(username: string): Promise<AdminUserRecord | null> {
  const d1Db = getD1Binding();
  if (d1Db) return d1.getAdminByUsernameD1(d1Db, username);
  if (isCloudflareWorkersRuntime()) throw new Error(MISSING_D1_ERROR);
  const sqlite = await loadSqliteModule();
  return sqlite.getAdminByUsernameSqlite(username);
}

export async function getAdminById(id: number): Promise<AdminUserRecord | null> {
  const d1Db = getD1Binding();
  if (d1Db) return d1.getAdminByIdD1(d1Db, id);
  if (isCloudflareWorkersRuntime()) return null;
  const sqlite = await loadSqliteModule();
  return sqlite.getAdminByIdSqlite(id);
}

export async function updateAdminAccount(
  adminId: number,
  newUsername: string,
  newPlainPassword?: string,
): Promise<AdminUserRecord> {
  const d1Db = getD1Binding();
  if (d1Db) return d1.updateAdminAccountD1(d1Db, adminId, newUsername, newPlainPassword);
  if (isCloudflareWorkersRuntime()) throw new Error(MISSING_D1_ERROR);
  const sqlite = await loadSqliteModule();
  return sqlite.updateAdminAccountSqlite(adminId, newUsername, newPlainPassword);
}

export async function exportDatabaseBackup(): Promise<BackupFileResult> {
  const d1Db = getD1Binding();
  if (d1Db) return d1.exportD1Backup(d1Db);
  if (isCloudflareWorkersRuntime()) throw new Error(MISSING_D1_ERROR);
  const sqlite = await loadSqliteModule();
  return sqlite.exportSqliteBackup();
}

export async function getPersistentSessionSecret(): Promise<Buffer> {
  const d1Db = getD1Binding();
  if (d1Db) return d1.getOrCreateD1SessionSecret(d1Db);
  if (isCloudflareWorkersRuntime()) {
    const cryptoMod = await import("node:crypto");
    return cryptoMod.randomBytes(32);
  }
  const sqlite = await loadSqliteModule();
  return sqlite.getOrCreateLocalSessionSecret();
}
