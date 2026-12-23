# 📚 UED DocShare — Hệ thống Quản lý & Chia sẻ Tài liệu Học tập theo Học phần

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-4.x-000000?style=flat-square&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8.0%2B-4479A1?style=flat-square&logo=mysql&logoColor=white)
![EJS](https://img.shields.io/badge/View%20Engine-EJS-B4CA65?style=flat-square)
![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3-7952B3?style=flat-square&logo=bootstrap&logoColor=white)
![Architecture](https://img.shields.io/badge/Architecture-MVC-0D47A1?style=flat-square)

**UED DocShare** là nền tảng web quản lý, lưu trữ, tra cứu và chia sẻ tài liệu học tập được chuẩn hóa theo từng học phần dành riêng cho sinh viên ngành **Công nghệ Thông tin — Trường Đại học Sư phạm, Đại học Đà Nẵng (UED)**.

---

## 📑 Mục lục
1. [Giới thiệu & Bối cảnh bài toán](#-1-giới-thiệu--bối-cảnh-bài-toán)
2. [Mục tiêu & Phạm vi hệ thống](#-2-mục-tiêu--phạm-vi-hệ-thống)
3. [Công nghệ sử dụng](#-3-công-nghệ-sử-dụng)
4. [Kiến trúc thư mục MVC](#-4-kiến-trúc-thư-mục-mvc)
5. [Thiết kế Cơ sở dữ liệu (20 Bảng)](#-5-thiết-kế-cơ-sở-dữ-liệu-20-bảng)
6. [Chức năng chính & Phân quyền RBAC](#-6-chức-năng-chính--phân-quyền-rbac)
7. [Hướng dẫn cài đặt & Chạy dự án](#-7-hướng-dẫn-cài-đặt--chạy-dự-án)
8. [Tài khoản kiểm thử có sẵn](#-8-tài-khoản-kiểm-thử-có-sẵn)
9. [Thông tin nhóm thực hiện](#-9-thông-tin-nhóm-thực-hiện)

---

## 🎯 1. Giới thiệu & Bối cảnh bài toán

Trong quá trình học tập tại Khoa Công nghệ Thông tin (UED), tài liệu học tập như slide bài giảng, đề thi các khóa trước, tài liệu hướng dẫn thực hành và báo cáo đồ án thường bị phân tán trên nhiều nhóm mạng xã hội, tin nhắn cá nhân hoặc các thư mục lưu trữ rời rạc. Điều này khiến sinh viên khóa sau gặp khó khăn khi tìm kiếm học liệu đúng theo mã học phần, khó kiểm chứng chất lượng nội dung và dễ thất lạc tệp tin theo thời gian.

**UED DocShare** được xây dựng nhằm giải quyết triệt để vấn đề trên thông qua một kho học liệu tập trung:
- Phân loại tài liệu khoa học theo **Học kỳ đào tạo**, **Mã học phần** (`CNTT201`, `CNTT204`, `CNTT210`, `CNTT301`, `CNTT305`, `CNTT308`, `CNTT312`, `CNTT315`, `CNTT320`, `CNTT325`) và **Loại tài liệu** (Slide bài giảng, Đề thi & Đáp án, Báo cáo Đồ án / Tiểu luận, Bài tập & Lab thực hành, Đề cương & Tài liệu ôn tập).
- Áp dụng quy trình **kiểm duyệt học liệu** trước khi xuất bản công khai nhằm đảm bảo tính chính xác, đúng đề cương và hạn chế tài liệu rác.
- Xây dựng không gian tương tác học thuật thông qua bình luận hỏi đáp, chấm điểm đánh giá chất lượng và tủ sách cá nhân kèm ghi chú ôn thi.

---

## 🚀 2. Mục tiêu & Phạm vi hệ thống

- **Chuẩn hóa dữ liệu học thuật:** Xây dựng lược đồ cơ sở dữ liệu quan hệ gồm **20 bảng** đạt chuẩn 3NF, đảm bảo toàn vẹn tham chiếu khóa ngoại và hỗ trợ truy vết lịch sử thao tác.
- **Tổ chức mã nguồn theo mô hình MVC:** Tách biệt rõ ràng giữa tầng truy vấn dữ liệu (`Models`), tầng điều hướng và xử lý nghiệp vụ (`Controllers`, `Routes`, `Middlewares`, `Utils`) và tầng hiển thị giao diện (`Views`).
- **Đọc trực tuyến đa định dạng:** Hỗ trợ tìm kiếm đa điều kiện, lọc theo định dạng, sắp xếp, phân trang và **xem trực tiếp trên trình duyệt đối với PDF, PPTX & PPT (trình chiếu từng slide, cuộn toàn bộ, toàn màn hình, chuyển đổi PDF & trích xuất nội dung chữ/ghi chú), DOCX & DOC (render trang Word trực tiếp với `docx-preview`, chuyển đổi PDF và trích xuất văn bản với `mammoth`/`word-extractor`) và TXT**.
- **Bảo mật & Toàn vẹn hệ thống:** Kiểm soát truy cập dựa trên vai trò (RBAC), chặn truy cập trái phép tài liệu chưa duyệt (`PENDING`/`REJECTED`/`HIDDEN`), băm mật khẩu `scrypt` có salt, khóa tạm khi đăng nhập sai nhiều lần, lưu nhật ký đăng nhập và giới hạn dung lượng tệp tải lên tối đa 25MB.

---

## 🛠️ 3. Công nghệ sử dụng

| Thành phần | Công nghệ / Thư viện | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **Runtime Environment** | Node.js | Môi trường thực thi JavaScript phía máy chủ |
| **Web Framework** | Express.js (`^4.21.1`) | Xây dựng định tuyến HTTP, RESTful routes và xử lý request/response |
| **Database** | MySQL 8.0+ (InnoDB, `utf8mb4`) | Hệ quản trị cơ sở dữ liệu quan hệ lưu trữ toàn bộ 20 bảng nghiệp vụ |
| **Database Driver** | `mysql2` (`^3.11.3`) | Kết nối Connection Pool bất đồng bộ (`Promise`) và chống SQL Injection |
| **Template Engine** | EJS (`^3.1.10`) | Render giao diện động phía server và tái sử dụng layout dùng chung |
| **Frontend UI** | Bootstrap 5.3 + Bootstrap Icons | Thiết kế giao diện chuẩn học thuật, tương thích máy tính và điện thoại |
| **PPTX / PPT Viewer** | `pptx-preview`, `jszip`, `cfb` | Trình chiếu `.pptx` trực tiếp, phân tích slide/ghi chú `.pptx` & `.ppt` |
| **Word (.DOCX / .DOC)** | `docx-preview`, `mammoth`, `word-extractor` | Render trang Word `.docx` chuẩn bố cục và trích xuất văn bản `.docx` / `.doc` |
| **Office COM / LibreOffice** | `convertOfficeCom.ps1` / `soffice` | Chuyển `.doc`/`.ppt` sang bản xem PDF có bộ nhớ đệm khi máy có Office |
| **Seed Generators** | `pptxgenjs`, `pdfkit`, `docx` | Sinh bộ tài liệu mẫu `.pptx`, `.pdf`, `.docx`, `.doc` và `.ppt` cho hệ thống |
| **File Upload** | Multer (`^1.4.5-lts.1`) | Tiếp nhận, lọc định dạng và lưu trữ tệp tài liệu vào thư mục máy chủ |
| **Session & Config** | `express-session`, `dotenv` | Quản lý phiên đăng nhập người dùng và biến môi trường cấu hình |

---

## 📂 4. Kiến trúc thư mục MVC

```text
web_ued_doc_share/
├── config/
│   └── db.js                      # Cấu hình Connection Pool kết nối MySQL (mysql2/promise)
├── controllers/
│   ├── adminController.js         # Xử lý kiểm duyệt tài liệu, xóa học liệu, thêm học phần, khóa/mở tài khoản
│   ├── authController.js          # Xử lý đăng ký, đăng nhập, đăng xuất và ghi log phiên
│   └── documentController.js      # Xử lý tìm kiếm, upload, chi tiết, xem PDF/PPT/PPTX/DOC/DOCX, tải về, bình luận
├── database/
│   └── ued_docshare_mysql.sql     # Kịch bản khởi tạo 20 bảng CSDL, ràng buộc và dữ liệu mẫu
├── middlewares/
│   ├── authMiddleware.js          # Kiểm tra đăng nhập (requireAuth) và phân quyền (requireStaff)
│   └── uploadMiddleware.js        # Cấu hình Multer lọc định dạng tệp và giới hạn dung lượng 25MB
├── models/
│   ├── courseModel.js             # Truy vấn danh mục Học kỳ, Học phần và Loại tài liệu
│   ├── documentModel.js           # Truy vấn Tài liệu, Bình luận, Đánh giá, Tủ sách & Kiểm duyệt
│   └── userModel.js               # Truy vấn Tài khoản, Hồ sơ sinh viên, Vai trò và Log đăng nhập
├── public/
│   ├── cache_previews/            # Thư mục cache bản xem PDF sinh tự động từ .doc / .ppt
│   └── uploads/documents/         # Thư mục lưu trữ tệp tin tài liệu mẫu (.pdf, .pptx, .ppt, .docx, .doc)
├── routes/
│   ├── adminRoutes.js             # Định tuyến khu vực quản trị (/admin/*)
│   ├── authRoutes.js              # Định tuyến xác thực (/login, /register, /logout)
│   └── documentRoutes.js          # Định tuyến kho tài liệu, chi tiết, xem trước, upload và tủ sách
├── utils/
│   ├── convertOfficeCom.ps1       # Script chuyển đổi .doc / .ppt trên Windows khi có Microsoft Office
│   ├── officeExtractor.js         # Trích xuất văn bản .docx / .doc, bóc tách slide .ppt và quản lý cache PDF
│   └── pptxExtractor.js           # Trích xuất nội dung slide/ghi chú PPTX & chuẩn hóa tệp khi xem trước
├── views/
│   ├── admin/
│   │   └── dashboard.ejs          # Giao diện kiểm duyệt tài liệu, học phần & tài khoản sinh viên
│   ├── auth/
│   │   ├── login.ejs              # Giao diện đăng nhập hệ thống
│   │   └── register.ejs           # Giao diện đăng ký tài khoản sinh viên mới
│   ├── documents/
│   │   ├── bookshelf.ejs          # Giao diện tủ sách cá nhân & ghi chú ôn tập của sinh viên
│   │   ├── detail.ejs             # Chi tiết tài liệu, trình xem PDF/PPT/PPTX/DOC/DOCX/TXT, bình luận & đánh giá
│   │   ├── index.ejs              # Trang chủ kho học liệu, thống kê, bộ lọc tìm kiếm & phân trang
│   │   └── upload.ejs             # Biểu mẫu đóng góp tài liệu học tập
│   └── partials/
│       ├── footer.ejs             # Chân trang dùng chung
│       └── header.ejs             # Thanh điều hướng (Navbar) và thông báo trạng thái (Flash)
├── .env.example                   # Tệp mẫu cấu hình biến môi trường
├── .gitignore                     # Danh sách tệp/thư mục loại trừ khỏi Git (node_modules, .env, cache_previews)
├── app.js                         # Điểm khởi chạy chính của ứng dụng Express MVC
├── generate-pdfs.js               # Script tạo 2 tệp PDF khởi tạo ban đầu
├── seed-data.js                   # Script sinh tài khoản SV, học phần và tài liệu mẫu PDF/PPTX/PPT/DOCX/DOC
├── package.json                   # Khai báo thông tin dự án và các gói phụ thuộc
└── README.md                      # Tài liệu hướng dẫn và đặc tả dự án
```

---

## 🗄️ 5. Thiết kế Cơ sở dữ liệu (20 Bảng)

Cơ sở dữ liệu `ued_docshare` được thiết kế gồm **20 bảng** chia thành 5 phân hệ nghiệp vụ:

1. **Phân hệ Người dùng & Xác thực:**
   - `TB_VAI_TRO`: Danh mục vai trò phân quyền (`STUDENT`, `MODERATOR`, `ADMIN`).
   - `TB_TAI_KHOAN`: Thông tin đăng nhập, mật khẩu băm, trạng thái khóa và số lần nhập sai.
   - `TB_HO_SO_SINH_VIEN`: Thông tin hồ sơ sinh viên (Mã SV, họ tên, lớp sinh hoạt, khóa học, chuyên ngành).
   - `TB_LOG_DANG_NHAP`: Lịch sử đăng nhập/đăng xuất kèm địa chỉ IP và trình duyệt.
   - `TB_DAT_LAI_MAT_KHAU`: Quản lý mã xác thực khôi phục mật khẩu có thời hạn.
2. **Phân hệ Danh mục Đào tạo:**
   - `TB_HOC_KY`: Danh mục học kỳ và năm học đào tạo.
   - `TB_HOC_PHAN`: Danh mục môn học CNTT (mã học phần, tên học phần, số tín chỉ, mô tả).
   - `TB_LOAI_TAI_LIEU`: Phân loại định dạng học liệu (Slide, Đề thi, Báo cáo đồ án, Bài tập, Đề cương).
3. **Phân hệ Quản lý Học liệu & Phiên bản:**
   - `TB_TAI_LIEU`: Bảng trung tâm lưu thông tin tài liệu, đường dẫn tệp, trạng thái duyệt (`PENDING`, `APPROVED`, `REJECTED`, `HIDDEN`), lượt xem, lượt tải và điểm đánh giá trung bình.
   - `TB_PHIEN_BAN_TAI_LIEU`: Lưu lịch sử cập nhật các phiên bản tệp của từng tài liệu.
   - `TB_THE_TU_KHOA` & `TB_TAI_LIEU_THE`: Hệ thống gắn thẻ từ khóa (Tags) phục vụ phân loại nhanh.
4. **Phân hệ Tương tác Học thuật:**
   - `TB_BINH_LUAN`: Thảo luận, hỏi đáp trên từng tài liệu.
   - `TB_DANH_GIA_TAI_LIEU`: Chấm điểm từ 1–5 sao và nhận xét chất lượng học liệu.
   - `TB_TU_SACH_CA_NHAN`: Lưu trữ danh sách tài liệu yêu thích và ghi chú ôn tập cá nhân.
   - `TB_LICH_SU_TAI_XUONG`: Thống kê chi tiết lượt tải xuống theo người dùng và thời gian.
5. **Phân hệ Kiểm duyệt & Giám sát Hệ thống:**
   - `TB_LICH_SU_KIEM_DUYET`: Ghi nhận người duyệt, hành động duyệt/từ chối/ẩn và lý do phản hồi.
   - `TB_BAO_CAO_VI_PHAM`: Tiếp nhận và xử lý phản ánh vi phạm bản quyền hoặc nội dung không phù hợp.
   - `TB_THONG_BAO`: Thông báo trạng thái duyệt tài liệu và tương tác tới người dùng.
   - `TB_NHAT_KY_HE_THONG`: Nhật ký kiểm toán các thao tác tác động dữ liệu trên toàn hệ thống.

---

## 🔐 6. Chức năng chính & Phân quyền RBAC

| Nhóm chức năng | Khách vãng lai (Guest) | Sinh viên (`STUDENT`) | Kiểm duyệt viên (`MODERATOR`) | Quản trị viên (`ADMIN`) |
| :--- | :---: | :---: | :---: | :---: |
| Xem danh sách, lọc định dạng, tìm kiếm & sắp xếp tài liệu | ✅ | ✅ | ✅ | ✅ |
| Xem chi tiết, đọc trực tiếp PDF/PPT/PPTX/DOC/DOCX/TXT & tải tài liệu | ✅ | ✅ | ✅ | ✅ |
| Đăng ký tài khoản sinh viên & Đăng nhập hệ thống | ✅ | ✅ | ✅ | ✅ |
| Đóng góp (Upload) tài liệu học tập mới | ❌ | ✅ *(Chờ duyệt)* | ✅ *(Duyệt ngay)* | ✅ *(Duyệt ngay)* |
| Bình luận thảo luận & Đánh giá sao chất lượng | ❌ | ✅ | ✅ | ✅ |
| Lưu / Quản lý tài liệu & ghi chú trong Tủ sách cá nhân | ❌ | ✅ | ✅ | ✅ |
| Kiểm duyệt (Duyệt / Từ chối / Ẩn) tài liệu đóng góp | ❌ | ❌ | ✅ | ✅ |
| Quản lý danh mục Học phần đào tạo & Xóa tài liệu | ❌ | ❌ | ✅ | ✅ |
| Xem danh sách thành viên & Khóa/Mở khóa tài khoản SV | ❌ | ❌ | *(Chỉ xem)* | ✅ |

---

## ⚙️ 7. Hướng dẫn cài đặt & Chạy dự án

### Bước 1: Yêu cầu môi trường
- **Node.js** phiên bản `18.x` trở lên.
- **MySQL Server** phiên bản `8.0` trở lên (qua MySQL Workbench hoặc XAMPP).

### Bước 2: Tải mã nguồn về máy
```bash
git clone https://github.com/XuanKhanh2811/web_ued_doc_share.git
cd web_ued_doc_share
```

### Bước 3: Khởi tạo Cơ sở dữ liệu MySQL
1. Mở **MySQL Workbench** hoặc **phpMyAdmin (XAMPP)**.
2. Mở tệp `database/ued_docshare_mysql.sql` và chạy toàn bộ kịch bản SQL để tạo cơ sở dữ liệu `ued_docshare` cùng 20 bảng.

### Bước 4: Cấu hình biến môi trường
Tạo tệp `.env` tại thư mục gốc của dự án (sao chép từ `.env.example`) và điền thông tin kết nối MySQL trên máy của bạn:
```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=mat_khau_mysql_cua_ban
DB_NAME=ued_docshare
SESSION_SECRET=ued_docshare_secret_2026
```

### Bước 5: Cài đặt thư viện, sinh dữ liệu mẫu & Khởi chạy ứng dụng
```bash
npm install
npm run seed
npm start
```
Khi Terminal hiển thị thông báo kết nối MySQL thành công, mở trình duyệt và truy cập địa chỉ: **`http://localhost:3000`**

### Triển khai lên Railway (Cloud 24/7)
Ứng dụng đã cấu hình sẵn để deploy trực tiếp từ GitHub lên **Railway** (`railway.json`, `utils/initDb.js`, `utils/storagePaths.js`):
1. Tạo Project trên Railway → chọn **Deploy from GitHub repo** (`web_ued_doc_share`).
2. Bấm **+ Create** → **Database → MySQL**, sau đó vào phần **Variables** của Web Service kết nối sang các biến MySQL (`MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE` hoặc `MYSQL_URL`). Khi khởi chạy lần đầu trên CSDL trống, hệ thống **tự động tạo 20 bảng** và nạp sẵn tài liệu/tài khoản mẫu.
3. Gắn thêm **Railway Volume** mount vào `/data` và đặt biến môi trường `UPLOAD_STORAGE_DIR=/data/uploads` để tệp sinh viên upload không bị mất khi redeploy.
4. Đặt thêm `SESSION_SECRET`, `ADMIN_PASSWORD` và `MOD_PASSWORD` trong **Variables** để bảo mật tài khoản quản trị khi public web.

---

## 🔑 8. Tài khoản kiểm thử có sẵn

Hệ thống cung cấp sẵn **15 tài khoản** (1 Admin, 1 Kiểm duyệt viên và 13 Sinh viên các lớp `24CNTT1`, `24CNTT2`, `23CNTT1`, `23CNTT2`, `22CNTT1`, `24SPTH1`) với mật khẩu chung là **`123456`**:

| Vai trò | Mã vai trò | Email đăng nhập | Mật khẩu |
| :--- | :--- | :--- | :--- |
| **Quản trị viên** | `ADMIN` | `admin.cntt@ued.udn.vn` | `123456` |
| **Kiểm duyệt viên** | `MODERATOR` | `mod.cntt@ued.udn.vn` | `123456` |
| **Sinh viên** | `STUDENT` | `sv1.24cntt1@ued.udn.vn` ... `sv13.24cntt1@ued.udn.vn` | `123456` |

*(Xem đầy đủ danh sách 13 tài khoản sinh viên tại trang Quản trị `/admin` hoặc dùng nút chọn nhanh tại trang Đăng nhập `/login`.)*

---

## 👥 9. Thông tin nhóm thực hiện

Dự án được xây dựng bởi nhóm sinh viên ngành **Công nghệ Thông tin — Trường Đại học Sư phạm, Đại học Đà Nẵng (UED)**:

- **Repository GitHub:** [https://github.com/XuanKhanh2811/web_ued_doc_share](https://github.com/XuanKhanh2811/web_ued_doc_share)
- **Thành viên tham gia phát triển:**
  - **Bùi Xuân Khánh** (`@XuanKhanh2811`) — Trưởng nhóm, Kiến trúc MVC, Thiết kế CSDL & Tích hợp Backend
  - **Lê Văn Bình** (`@Vanbinh06`) — Phát triển chức năng & Kiểm thử
  - **Trương Quốc Anh** (`@quocanh169206`) — Phát triển chức năng & Giao diện người dùng
  - **Trương Công Khai** (`congkhai23062k5@gmail.com`) — Phân tích nghiệp vụ & Tài liệu báo cáo
  - **Hoàng Hải Anh** (`ucanzero9@gmail.com`) — Phân tích nghiệp vụ & Tài liệu báo cáo
