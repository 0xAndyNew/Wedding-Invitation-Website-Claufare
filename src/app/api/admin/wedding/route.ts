import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  deleteGuestWish,
  getAdminDashboardData,
  saveBankQrAccounts,
  saveBanquetTables,
  saveFeastCourses,
  saveGalleryPhotos,
  saveInfoSettings,
  saveLoveStoryMilestones,
  saveMusicTracks,
  saveNewsPosts,
  setGuestWishVisibility,
} from "@/lib/db";
import type {
  BankQrAccount,
  BanquetTableMeta,
  FeastCourse,
  GalleryPhotoItem,
  LoveStoryMilestone,
  MusicTrackItem,
  NewsPost,
  WeddingInfoSettings,
} from "@/types/wedding";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập quản trị." }, { status: 401 });
  }
  return NextResponse.json(await getAdminDashboardData(session.username));
}

export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập quản trị." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      section?: string;
      data?: unknown;
      dbId?: number;
      isVisible?: boolean;
    };

    switch (body.section) {
      case "info":
        await saveInfoSettings(body.data as WeddingInfoSettings);
        break;
      case "qr":
        await saveBankQrAccounts(body.data as BankQrAccount[]);
        break;
      case "gallery":
        await saveGalleryPhotos(body.data as GalleryPhotoItem[]);
        break;
      case "news":
        await saveNewsPosts(body.data as NewsPost[]);
        break;
      case "love_story":
        await saveLoveStoryMilestones(body.data as LoveStoryMilestone[]);
        break;
      case "feast":
        await saveFeastCourses(body.data as FeastCourse[]);
        break;
      case "tables":
        await saveBanquetTables(body.data as BanquetTableMeta[]);
        break;
      case "music":
        await saveMusicTracks(body.data as MusicTrackItem[]);
        break;
      case "wish_visibility":
        await setGuestWishVisibility(Number(body.dbId), Boolean(body.isVisible));
        break;
      case "wish_delete":
        await deleteGuestWish(Number(body.dbId));
        break;
      default:
        return NextResponse.json({ error: "Phân mục cập nhật không hợp lệ." }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      dashboard: await getAdminDashboardData(session.username),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu dữ liệu vào SQLite." },
      { status: 500 },
    );
  }
}
