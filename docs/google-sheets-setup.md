# Hướng Dẫn Kết Nối Lưu Lời Chúc & RSVP Vào Google Sheets Miễn Phí (1 Phút)

1. Tạo một bảng tính mới trên [Google Sheets](https://sheets.new) và đặt tên dòng tiêu đề:
   `Thời gian | Tên khách | Mối quan hệ | Tham dự | Số người | Lời chúc`
2. Trên thanh menu Google Sheets, chọn **Tiện ích mở rộng (Extensions) → Apps Script** và dán đoạn mã sau:

```javascript
function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var data = JSON.parse(e.postData.contents);
  sheet.appendRow([
    data.timestamp,
    data.guestName,
    data.relation,
    data.attending,
    data.guestCount,
    data.message
  ]);
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

3. Bấm **Triển khai (Deploy) → Triển khai mới (New deployment) → Ứng dụng web (Web app)**:
   - *Thực thi dưới tên*: **Tôi (Me)**
   - *Ai có quyền truy cập*: **Bất kỳ ai (Anyone)**
4. Sao chép đường dẫn `https://script.google.com/macros/s/.../exec` và dán vào file `.env.local`:

```env
NEXT_PUBLIC_GOOGLE_SHEETS_WEBHOOK_URL="https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec"
```
