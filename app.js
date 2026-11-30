const express = require('express');
const path = require('path');
const session = require('express-session');
require('dotenv').config();

const db = require('./config/db');
const { attachUserToViews } = require('./middlewares/authMiddleware');
const authRoutes = require('./routes/authRoutes');
const documentRoutes = require('./routes/documentRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Cấu hình View Engine EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middlewares hệ thống
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'ued_docshare_secret_2026',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
  })
);

app.use(attachUserToViews);

// Định tuyến MVC
app.use('/', authRoutes);
app.use('/', documentRoutes);
app.use('/admin', adminRoutes);

// Xử lý lỗi upload Multer hoặc lỗi hệ thống
app.use((err, req, res, next) => {
  console.error(err);
  req.session.flashError = err.message || 'Đã xảy ra lỗi xử lý trên máy chủ.';
  res.redirect(req.get('Referrer') || '/');
});

// Kiểm tra kết nối MySQL và khởi chạy server
db.query('SELECT 1')
  .then(() => {
    console.log(`[DB] Kết nối thành công tới MySQL database "${process.env.DB_NAME || 'ued_docshare'}"`);
    app.listen(PORT, () => {
      console.log(`[SERVER] UED DocShare đang chạy tại: http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[DB ERROR] Không thể kết nối MySQL:', err.message);
    console.error('=> Hãy kiểm tra XAMPP/MySQL đã bật chưa và file database/ued_docshare_mysql.sql đã được import chưa.');
  });
