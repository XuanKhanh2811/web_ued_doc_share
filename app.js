const express = require('express');
const path = require('path');
const session = require('express-session');
require('dotenv').config();

const db = require('./config/db');
const { initDbIfNeeded } = require('./utils/initDb');
const { attachUserToViews } = require('./middlewares/authMiddleware');
const authRoutes = require('./routes/authRoutes');
const documentRoutes = require('./routes/documentRoutes');
const moderatorRoutes = require('./routes/moderatorRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', 1);

// Cấu hình View Engine EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middlewares hệ thống
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use('/vendor/pptx-preview', express.static(path.join(__dirname, 'node_modules', 'pptx-preview', 'dist')));
app.use('/vendor/jszip', express.static(path.join(__dirname, 'node_modules', 'jszip', 'dist')));
app.use('/vendor/docx-preview', express.static(path.join(__dirname, 'node_modules', 'docx-preview', 'dist')));
app.use('/uploads', (req, res) => {
  res.status(403).send('Vui lòng xem hoặc tải tài liệu thông qua trang chi tiết của hệ thống.');
});
app.use(express.static(path.join(__dirname, 'public')));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'ued_docshare_secret_2026',
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: 'lax'
    }
  })
);

app.use(attachUserToViews);

app.get('/favicon.ico', (req, res) => res.status(204).end());

// Định tuyến MVC
app.use('/', authRoutes);
app.use('/', documentRoutes);
app.use('/moderator', moderatorRoutes);
app.use('/admin', adminRoutes);

// Xử lý lỗi upload Multer hoặc lỗi hệ thống
app.use((err, req, res, next) => {
  console.error(err);
  const message =
    err && err.code === 'LIMIT_FILE_SIZE'
      ? 'Tệp tải lên vượt quá dung lượng tối đa 25MB.'
      : (err && err.message) || 'Đã xảy ra lỗi xử lý trên máy chủ.';
  if (req.session) {
    req.session.flashError = message;
  }
  res.redirect(req.get('Referrer') || '/');
});

// Kiểm tra kết nối MySQL (có retry khi DB vừa khởi động trên Railway), tự khởi tạo lược đồ nếu trống và mở server
async function startServerWithRetry(maxAttempts = 5, delayMs = 3000) {
  const dbName = db.resolveDbConfig().database;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await db.query('SELECT 1');
      console.log(`[DB] Kết nối thành công tới MySQL database "${dbName}"`);
      await initDbIfNeeded();
      app.listen(PORT, () => {
        console.log(`[SERVER] UED DocShare đang chạy tại: http://localhost:${PORT}`);
      });
      return;
    } catch (err) {
      console.error(`[DB ERROR] Lần ${attempt}/${maxAttempts} không thể kết nối MySQL:`, err.message);
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else {
        console.error('=> Hãy kiểm tra XAMPP/MySQL đã bật chưa và file database/ued_docshare_mysql.sql đã được import chưa.');
        process.exit(1);
      }
    }
  }
}

startServerWithRetry();
