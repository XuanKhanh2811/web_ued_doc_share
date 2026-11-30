# UED DocShare — Hệ thống Quản lý & Chia sẻ Tài liệu Học tập theo Học phần (Khoa CNTT - UED)

## 1. Kiến trúc hệ thống
- **Mô hình:** Node.js + Express + EJS theo kiến trúc **MVC** (`config`, `models`, `views`, `controllers`, `routes`, `middlewares`).
- **Cơ sở dữ liệu:** MySQL 8.0+ (`ued_docshare` — 20 bảng chuẩn hóa trong `database/ued_docshare_mysql.sql`).
- **Giao diện:** Bootstrap 5 + Bootstrap Icons.

## 2. Hướng dẫn cài đặt và chạy nhanh
1. Mở MySQL Workbench / phpMyAdmin (XAMPP) và chạy toàn bộ file `database/ued_docshare_mysql.sql`.
2. Kiểm tra file `.env` ở thư mục gốc (`DB_USER`, `DB_PASSWORD`, `DB_NAME=ued_docshare`).
3. Mở terminal tại thư mục dự án và chạy:
   ```bash
   npm install
   node app.js
   ```
4. Truy cập trình duyệt tại: `http://localhost:3000`

## 3. Tài khoản kiểm thử có sẵn (Mật khẩu chung: `123456`)
- **Quản trị viên (Admin):** `admin.cntt@ued.udn.vn`
- **Kiểm duyệt viên (Moderator):** `mod.cntt@ued.udn.vn`
- **Sinh viên (Student):** `sv1.24cntt1@ued.udn.vn`
