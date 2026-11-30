# Wedding 3D Crystal Sky — Thiệp Cưới 3D Tương Tác

Website thiệp cưới 3D xây dựng bằng **Next.js 16**, **React 19**, **Three.js / React Three Fiber** và lưu trữ dữ liệu cục bộ bằng **SQLite (`node:sqlite`)**.

## 1. Yêu cầu môi trường

- **Node.js >= 22.5** (bắt buộc vì backend sử dụng module `node:sqlite` tích hợp sẵn trong Node.js).
- **npm** đi kèm Node.js.

Kiểm tra nhanh phiên bản Node:

```bash
node -v
```

## 2. Cài đặt

```bash
npm install
```

## 3. Chạy dự án

### Chạy phát triển (Development)

```bash
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.
*(Lưu ý: ở chế độ dev, Service Worker tự động gỡ bỏ để tránh cache tài nguyên cũ.)*

### Build và chạy Production (Local / LAN / Server)

```bash
npm run build
npm run start
```

- `npm run build`: chạy `next build --webpack`.
- `npm run start`: chạy `next start -H 0.0.0.0 -p 3000`, lắng nghe trên mọi giao diện mạng:
  - Truy cập trên máy: `http://localhost:3000`
  - Truy cập từ thiết bị khác cùng mạng LAN: `http://<IP_MAY_CHU>:3000`

### Chạy Public Internet qua Cloudflare Tunnel (Windows)

- **Cách nhanh**: click đúp vào [start-public.cmd](start-public.cmd) ở thư mục gốc (tự tắt tiến trình cũ trên port `3000`, build production và khởi chạy server).
- **Hoặc chạy qua PowerShell**:

```powershell
# Build mới nhất & chạy production (báo lỗi nếu port 3000 đang bận)
npm run start:public

# Tự tắt server cũ đang giữ port 3000 rồi build & chạy production
npm run start:public -- -StopExisting

# Bỏ qua bước build nếu đã build sẵn (.next/BUILD_ID)
npm run start:public -- -StopExisting -SkipBuild
```

Xem chi tiết cấu hình và xử lý sự cố Cloudflare Tunnel tại [docs/cloudflare-tunnel-setup.md](docs/cloudflare-tunnel-setup.md).

## 4. Trang quản trị (`/admin`) & Dữ liệu

- Đường dẫn quản trị: `http://localhost:3000/admin`
- Tài khoản mặc định khởi tạo lần đầu: `admin` / `admin@123` *(khuyến nghị đổi mật khẩu ngay sau lần đăng nhập đầu tiên)*.
- Toàn bộ dữ liệu (SQLite `data/wedding.db`, ảnh/nhạc tải lên trong `data/uploads/`, khóa phiên `data/.session-secret`) được tự động tạo khi chạy và nằm trong thư mục `data/` (đã loại trừ khỏi Git).

## 5. Biến môi trường tùy chọn (`.env.local`)

Dự án có thể chạy ngay mà không cần tạo `.env.local`. Nếu cần tùy chỉnh, tạo file `.env.local` ở thư mục gốc:

```env
# Khóa ký cookie đăng nhập /admin (nếu bỏ trống sẽ tự tạo tại data/.session-secret)
ADMIN_SESSION_SECRET="chuoi-bi-mat-dai-va-ngau-nhien"

# (Tùy chọn) Đồng bộ lời chúc & RSVP sang Google Sheets
NEXT_PUBLIC_GOOGLE_SHEETS_WEBHOOK_URL="https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec"
```

Hướng dẫn kết nối Google Sheets: [docs/google-sheets-setup.md](docs/google-sheets-setup.md).

## 6. Các lệnh tiện ích khác

| Lệnh | Mô tả |
| --- | --- |
| `npm run typecheck` | Kiểm tra kiểu TypeScript (`tsc --noEmit`) |
| `npm run lint` | Alias chạy `npx tsc --noEmit` |
| `npm run generate:glb` | Tạo lại PBR atlas và các mô hình GLB hoa/cây trong `public/models/` |
| `npm run generate:gate` | Tạo lại mô hình GLB cổng Rồng Phượng |
