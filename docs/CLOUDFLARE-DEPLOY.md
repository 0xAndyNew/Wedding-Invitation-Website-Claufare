# Hướng Dẫn Chạy Song Song 2 Môi Trường (Node.js / VPS & Cloudflare Workers)

Dự án hỗ trợ chạy đồng thời trên cả **2 môi trường** từ cùng một mã nguồn, tự động nhận diện lúc chạy:

| Môi trường | Database | Lưu ảnh / nhạc upload | Lệnh chạy |
| --- | --- | --- | --- |
| **Local / VPS / Docker (Node.js 22+)** | `node:sqlite` (`data/wedding.db`) | Ổ đĩa cục bộ (`data/uploads/`) | `npm run dev` / `npm run build && npm run start` |
| **Cloudflare Workers** | **Cloudflare D1** (binding `DB`) | **Cloudflare R2** (binding `UPLOADS_BUCKET`) hoặc tự fallback lưu trong **D1** (tối đa 25 MB/file) | `npm run cf:build` / `npm run cf:deploy` |

> Nếu deploy lên Cloudflare Workers khi **chưa gắn D1**, trang thiệp cưới công khai (`/`) vẫn mở và hiển thị bình thường bằng dữ liệu mặc định (không bị lỗi 500). Để dùng `/admin`, lưu lời chúc khách mời và upload ảnh/nhạc trên Cloudflare, chỉ cần gắn D1 (miễn phí, không cần thẻ tín dụng).

---

## 1. Cấu hình Build & Deploy trên Cloudflare Dashboard (Workers Builds)

Trong Cloudflare Dashboard → Worker `wedding-invitation-website` → **Settings → Build**:

- **Build command:** `npm run cf:build`
- **Deploy command:** `npx wrangler deploy` (hoặc `npx opennextjs-cloudflare deploy`)

> Việc đổi Build command từ `npm run build` sang `npm run cf:build` giúp build đúng bundle `.open-next/worker.js` và tránh build Next.js 2 lần.

---

## 2. Gắn Cloudflare D1 (để lưu lời chúc, cấu hình `/admin` và upload <= 25 MB)

1. Tạo D1 database (chạy trên máy hoặc tạo trong Cloudflare Dashboard → **Storage & Databases → D1 SQL Database**):
   ```bash
   npx wrangler d1 create wedding-invitation-db
   ```
2. Copy `database_id` vừa tạo, mở file `wrangler.jsonc`, bỏ comment khối `d1_databases` và dán `database_id` vào:
   ```jsonc
   ,"d1_databases": [
     {
       "binding": "DB",
       "database_name": "wedding-invitation-db",
       "database_id": "<DÁN_DATABASE_ID_CỦA_BẠN>"
     }
   ]
   ```
3. Push code hoặc chạy `npm run cf:deploy`. Lần request đầu tiên hệ thống sẽ **tự động tạo toàn bộ bảng và seed dữ liệu mẫu + tài khoản admin mặc định** (`admin` / `admin@123`).

---

## 3. Tùy chọn: Gắn Cloudflare R2 (nếu cần upload file > 25 MB)

Nếu bạn đã bật R2 trên Cloudflare:
1. Tạo bucket:
   ```bash
   npx wrangler r2 bucket create wedding-invitation-uploads
   ```
2. Bỏ comment khối `r2_buckets` trong `wrangler.jsonc` rồi deploy lại. Hệ thống sẽ tự ưu tiên R2 khi binding `UPLOADS_BUCKET` tồn tại.

---

## 4. Tùy chọn: Biến bí mật phiên đăng nhập

Để cố định khóa ký cookie admin trên Cloudflare (khuyến nghị cho production):
```bash
npx wrangler secret put ADMIN_SESSION_SECRET
```
(Nếu không đặt, hệ thống sẽ tự sinh và lưu khóa bền vững trong bảng `app_secrets` của D1.)
