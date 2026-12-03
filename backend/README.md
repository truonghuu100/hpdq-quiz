# HPDQ Quiz backend

Backend Express phục vụ API và các file frontend ở thư mục gốc. Cả hai dùng chung một địa chỉ và cổng.

## Chạy thử

Cần Node.js 20.6 trở lên.

```powershell
cd backend
npm install
npm start
```

Tạo `backend/.env` trước khi chạy:

```env
PORT=3000
ADMIN_USERNAME=admin
ADMIN_PASSWORD=thay-bang-mat-khau-manh
```

Mở `http://localhost:3000`. Máy khác trong mạng truy cập `http://<IP-server>:3000`; nếu bị chặn, cho phép TCP 3000 qua Windows Firewall.

## Tự chạy khi Windows khởi động

1. Chép toàn bộ thư mục dự án lên server, tạo `backend/.env`, rồi mở PowerShell bằng **Run as administrator**.
2. Từ thư mục gốc dự án, chạy `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\deploy\install-autostart.ps1`. Script đăng ký tác vụ Task Scheduler tên **HPDQ Quiz**, chạy dưới tài khoản `SYSTEM` khi Windows khởi động và thử khởi động lại nếu tiến trình lỗi. Script cũng mở TCP port trong `.env` (mặc định 3000) trên các network profile Domain/Private.
3. Kiểm tra `http://localhost:3000` trên server. Nếu đặt `PORT` khác trong `.env`, dùng cổng đó.

Gỡ tác vụ và quy tắc tường lửa bằng `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\deploy\remove-autostart.ps1` trong PowerShell Administrator. Cả hai script đều nằm ở thư mục gốc `deploy`.

Tài khoản `SYSTEM` cần quyền đọc toàn bộ dự án và quyền ghi vào `backend` để SQLite cập nhật `data.db`. Không đặt dự án trong thư mục cá nhân bị khóa quyền truy cập. Giữ lại `backend/data.db` khi cập nhật mã để bảo toàn dữ liệu.
