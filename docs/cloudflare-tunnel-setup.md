# Hướng Dẫn Chạy Public Internet Qua Cloudflare Tunnel

Máy đã cài sẵn Windows Service `Cloudflared` chạy bằng token hệ thống (`C:\ProgramData\cloudflared\token`), nên trong project chỉ cần khởi chạy **Next.js Production** ở port `3000`.

## 1. Cách khởi chạy nhanh

- **Click đúp** vào file [start-public.cmd](../start-public.cmd) ở thư mục gốc (tự động tắt `next dev` cũ trên port `3000`, build bản production và chạy `next start`).
- Hoặc chạy trong terminal tại `d:\Wedding`:

```powershell
# Build mới nhất & chạy production (báo lỗi nếu port 3000 đang bận)
npm run start:public

# Tự tắt dev server cũ đang giữ port 3000 và chạy production
npm run start:public -- -StopExisting

# Bỏ qua bước build nếu vừa build xong trước đó
npm run start:public -- -StopExisting -SkipBuild
```

## 2. Xử lý lỗi `Error 1033 (Cloudflare Tunnel error)` cho `wedding.hieupro.io.vn`

Khi service `Cloudflared` trên máy đã chạy (`http://127.0.0.1:20241/ready` báo `readyConnections: 4`) mà truy cập `https://wedding.hieupro.io.vn` vẫn nhận `HTTP 530 / error code: 1033`, nguyên nhân là record DNS `CNAME` hoặc Public Hostname đang trỏ tới một Tunnel khác với token đang chạy trên máy.

Kiểm tra theo 3 bước sau trên Cloudflare:

1. **Xác định Tunnel đang online trên máy**:
   - Mở **Cloudflare Zero Trust → Networks → Tunnels**.
   - Tìm tunnel đang ở trạng thái **HEALTHY** có `Connector ID` khớp với kết quả từ `http://127.0.0.1:20241/ready`.
   - Ghi lại **Tunnel ID** (chuỗi UUID dạng `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`).
2. **Kiểm tra Public Hostname trong Tunnel đó**:
   - Vào tab **Published application routes** (hoặc **Public Hostname**) của tunnel đang **HEALTHY**.
   - Đảm bảo có route:
     - **Domain / Hostname**: `wedding.hieupro.io.vn`
     - **Service Type**: `HTTP`
     - **URL**: `127.0.0.1:3000` (hoặc `localhost:3000`).
3. **Đối chiếu DNS CNAME của `wedding.hieupro.io.vn`**:
   - Vào **Cloudflare Dashboard → chọn domain `hieupro.io.vn` → DNS → Records**.
   - Kiểm tra dòng `CNAME` có **Name** là `wedding`:
     - **Target** bắt buộc phải là `<ĐÚNG_TUNNEL_ID_ĐANG_HEALTHY>.cfargotunnel.com` và bật **Proxied** (đám mây cam).
     - Nếu đang trỏ tới một UUID khác của tunnel cũ: hãy xóa record `CNAME` cũ đó, sau đó quay lại bước 2 bấm **Save** lại route để Cloudflare tự tạo đúng `CNAME` mới (hoặc sửa Target sang đúng `<TUNNEL_ID_ĐANG_HEALTHY>.cfargotunnel.com`).
