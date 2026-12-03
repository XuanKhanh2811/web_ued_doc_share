-- ============================================================================
-- HỆ THỐNG QUẢN LÝ TÀI LIỆU HỌC TẬP THEO HỌC PHẦN CHO SINH VIÊN CNTT UED
-- Tên cơ sở dữ liệu: ued_docshare
-- Hệ quản trị: MySQL 8.0+ (InnoDB, utf8mb4_unicode_ci)
-- Tổng số bảng: 20 bảng (ENT-01 đến ENT-20)
-- ============================================================================

DROP DATABASE IF EXISTS ued_docshare;
CREATE DATABASE ued_docshare
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ued_docshare;

-- ----------------------------------------------------------------------------
-- 1. Bảng TB_VAI_TRO (ENT-01 – Vai trò người dùng)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_VAI_TRO (
    id_vai_tro INT NOT NULL AUTO_INCREMENT,
    ma_vai_tro VARCHAR(20) NOT NULL,
    ten_vai_tro VARCHAR(50) NOT NULL,
    mo_ta VARCHAR(255) NULL DEFAULT NULL,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_vai_tro),
    UNIQUE KEY uq_vai_tro_ma (ma_vai_tro)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Bảng TB_TAI_KHOAN (ENT-02 – Tài khoản đăng nhập)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_TAI_KHOAN (
    id_tai_khoan INT NOT NULL AUTO_INCREMENT,
    id_vai_tro INT NOT NULL DEFAULT 1,
    email VARCHAR(100) NOT NULL,
    mat_khau_hash VARCHAR(255) NOT NULL,
    trang_thai VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    so_lan_sai TINYINT NOT NULL DEFAULT 0,
    khoa_den_luc DATETIME NULL DEFAULT NULL,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ngay_cap_nhat DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_tai_khoan),
    UNIQUE KEY uq_tai_khoan_email (email),
    CONSTRAINT chk_tai_khoan_trang_thai CHECK (trang_thai IN ('ACTIVE', 'LOCKED')),
    CONSTRAINT fk_tai_khoan_vai_tro FOREIGN KEY (id_vai_tro)
        REFERENCES TB_VAI_TRO (id_vai_tro)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Bảng TB_HO_SO_SINH_VIEN (ENT-03 – Hồ sơ sinh viên)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_HO_SO_SINH_VIEN (
    id_ho_so INT NOT NULL AUTO_INCREMENT,
    id_tai_khoan INT NOT NULL,
    ma_sinh_vien VARCHAR(20) NOT NULL,
    ho_ten VARCHAR(100) NOT NULL,
    lop_sinh_hoat VARCHAR(30) NOT NULL,
    khoa_hoc VARCHAR(20) NOT NULL,
    chuyen_nganh VARCHAR(100) NULL DEFAULT NULL,
    so_dien_thoai VARCHAR(15) NULL DEFAULT NULL,
    anh_dai_dien VARCHAR(255) NULL DEFAULT NULL,
    ngay_cap_nhat DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_ho_so),
    UNIQUE KEY uq_ho_so_tai_khoan (id_tai_khoan),
    UNIQUE KEY uq_ho_so_ma_sv (ma_sinh_vien),
    CONSTRAINT fk_ho_so_tai_khoan FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Bảng TB_LOG_DANG_NHAP (ENT-04 – Nhật ký đăng nhập)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_LOG_DANG_NHAP (
    id_log BIGINT NOT NULL AUTO_INCREMENT,
    id_tai_khoan INT NULL DEFAULT NULL,
    email_thu_nghiem VARCHAR(100) NOT NULL,
    trang_thai_dang_nhap VARCHAR(20) NOT NULL,
    dia_chi_ip VARCHAR(45) NOT NULL,
    thiet_bi_trinh_duyet VARCHAR(255) NULL DEFAULT NULL,
    thoi_gian_dang_nhap DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_log),
    INDEX idx_log_dn_email (email_thu_nghiem),
    INDEX idx_log_dn_thoi_gian (thoi_gian_dang_nhap),
    CONSTRAINT chk_log_dn_trang_thai CHECK (trang_thai_dang_nhap IN ('SUCCESS', 'FAILED', 'LOGOUT')),
    CONSTRAINT fk_log_dn_tai_khoan FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Bảng TB_HOC_KY (ENT-05 – Học kỳ đào tạo)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_HOC_KY (
    id_hoc_ky INT NOT NULL AUTO_INCREMENT,
    ma_hoc_ky VARCHAR(20) NOT NULL,
    ten_hoc_ky VARCHAR(100) NOT NULL,
    nam_hoc VARCHAR(20) NOT NULL,
    trang_thai TINYINT(1) NOT NULL DEFAULT 1,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_hoc_ky),
    UNIQUE KEY uq_hoc_ky_ma (ma_hoc_ky)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Bảng TB_HOC_PHAN (ENT-06 – Học phần môn học)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_HOC_PHAN (
    id_hoc_phan INT NOT NULL AUTO_INCREMENT,
    id_hoc_ky INT NOT NULL,
    ma_hoc_phan VARCHAR(20) NOT NULL,
    ten_hoc_phan VARCHAR(150) NOT NULL,
    so_tin_chi TINYINT NOT NULL DEFAULT 3,
    mo_ta TEXT NULL,
    trang_thai TINYINT(1) NOT NULL DEFAULT 1,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_hoc_phan),
    UNIQUE KEY uq_hoc_phan_ma (ma_hoc_phan),
    CONSTRAINT chk_hoc_phan_tin_chi CHECK (so_tin_chi > 0 AND so_tin_chi <= 10),
    CONSTRAINT fk_hoc_phan_hoc_ky FOREIGN KEY (id_hoc_ky)
        REFERENCES TB_HOC_KY (id_hoc_ky)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Bảng TB_LOAI_TAI_LIEU (ENT-07 – Loại tài liệu)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_LOAI_TAI_LIEU (
    id_loai INT NOT NULL AUTO_INCREMENT,
    ma_loai VARCHAR(30) NOT NULL,
    ten_loai VARCHAR(100) NOT NULL,
    mo_ta VARCHAR(255) NULL DEFAULT NULL,
    trang_thai TINYINT(1) NOT NULL DEFAULT 1,
    PRIMARY KEY (id_loai),
    UNIQUE KEY uq_loai_tai_lieu_ma (ma_loai)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Bảng TB_TAI_LIEU (ENT-08 – Tài liệu học tập)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_TAI_LIEU (
    id_tai_lieu INT NOT NULL AUTO_INCREMENT,
    id_hoc_phan INT NOT NULL,
    id_loai INT NOT NULL,
    id_nguoi_dang INT NOT NULL,
    id_nguoi_duyet INT NULL DEFAULT NULL,
    tieu_de VARCHAR(255) NOT NULL,
    mo_ta TEXT NULL,
    duong_dan_tep VARCHAR(255) NOT NULL,
    dinh_dang_tep VARCHAR(15) NOT NULL,
    dung_luong_byte BIGINT NOT NULL,
    trang_thai_duyet VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    ly_do_tu_choi VARCHAR(500) NULL DEFAULT NULL,
    luot_xem INT NOT NULL DEFAULT 0,
    luot_tai INT NOT NULL DEFAULT 0,
    diem_danh_gia_tb DECIMAL(3,2) NOT NULL DEFAULT 0.00,
    tong_luot_danh_gia INT NOT NULL DEFAULT 0,
    ngay_dang DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ngay_duyet DATETIME NULL DEFAULT NULL,
    PRIMARY KEY (id_tai_lieu),
    INDEX idx_tai_lieu_trang_thai (trang_thai_duyet),
    INDEX idx_tai_lieu_ngay_dang (ngay_dang),
    FULLTEXT INDEX ft_tai_lieu_tim_kiem (tieu_de, mo_ta),
    CONSTRAINT chk_tai_lieu_dung_luong CHECK (dung_luong_byte > 0 AND dung_luong_byte <= 26214400),
    CONSTRAINT chk_tai_lieu_trang_thai CHECK (trang_thai_duyet IN ('PENDING', 'APPROVED', 'REJECTED', 'HIDDEN')),
    CONSTRAINT fk_tai_lieu_hoc_phan FOREIGN KEY (id_hoc_phan)
        REFERENCES TB_HOC_PHAN (id_hoc_phan)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_tai_lieu_loai FOREIGN KEY (id_loai)
        REFERENCES TB_LOAI_TAI_LIEU (id_loai)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_tai_lieu_nguoi_dang FOREIGN KEY (id_nguoi_dang)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_tai_lieu_nguoi_duyet FOREIGN KEY (id_nguoi_duyet)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Bảng TB_BINH_LUAN (ENT-09 – Bình luận học liệu)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_BINH_LUAN (
    id_binh_luan INT NOT NULL AUTO_INCREMENT,
    id_tai_lieu INT NOT NULL,
    id_tai_khoan INT NOT NULL,
    id_binh_luan_cha INT NULL DEFAULT NULL,
    noi_dung TEXT NOT NULL,
    trang_thai TINYINT(1) NOT NULL DEFAULT 1,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_binh_luan),
    CONSTRAINT fk_binh_luan_tai_lieu FOREIGN KEY (id_tai_lieu)
        REFERENCES TB_TAI_LIEU (id_tai_lieu)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_binh_luan_tai_khoan FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_binh_luan_cha FOREIGN KEY (id_binh_luan_cha)
        REFERENCES TB_BINH_LUAN (id_binh_luan)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Bảng TB_DANH_GIA_TAI_LIEU (ENT-10 – Đánh giá chất lượng)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_DANH_GIA_TAI_LIEU (
    id_danh_gia INT NOT NULL AUTO_INCREMENT,
    id_tai_lieu INT NOT NULL,
    id_tai_khoan INT NOT NULL,
    so_sao TINYINT NOT NULL,
    nhan_xet VARCHAR(500) NULL DEFAULT NULL,
    ngay_danh_gia DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ngay_cap_nhat DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_danh_gia),
    UNIQUE KEY uq_danh_gia_tai_lieu_user (id_tai_lieu, id_tai_khoan),
    CONSTRAINT chk_danh_gia_so_sao CHECK (so_sao BETWEEN 1 AND 5),
    CONSTRAINT fk_danh_gia_tai_lieu FOREIGN KEY (id_tai_lieu)
        REFERENCES TB_TAI_LIEU (id_tai_lieu)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_danh_gia_tai_khoan FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Bảng TB_TU_SACH_CA_NHAN (ENT-11 – Tủ sách cá nhân)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_TU_SACH_CA_NHAN (
    id_tu_sach INT NOT NULL AUTO_INCREMENT,
    id_tai_khoan INT NOT NULL,
    id_tai_lieu INT NOT NULL,
    ghi_chu_on_tap VARCHAR(255) NULL DEFAULT NULL,
    ngay_luu DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_tu_sach),
    UNIQUE KEY uq_tu_sach_user_tai_lieu (id_tai_khoan, id_tai_lieu),
    CONSTRAINT fk_tu_sach_tai_khoan FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_tu_sach_tai_lieu FOREIGN KEY (id_tai_lieu)
        REFERENCES TB_TAI_LIEU (id_tai_lieu)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. Bảng TB_THONG_BAO (ENT-12 – Thông báo hệ thống)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_THONG_BAO (
    id_thong_bao INT NOT NULL AUTO_INCREMENT,
    id_tai_khoan INT NOT NULL,
    loai_thong_bao VARCHAR(30) NOT NULL,
    tieu_de VARCHAR(150) NOT NULL,
    noi_dung VARCHAR(500) NOT NULL,
    lien_ket_dich VARCHAR(255) NULL DEFAULT NULL,
    trang_thai_doc TINYINT(1) NOT NULL DEFAULT 0,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_thong_bao),
    INDEX idx_thong_bao_doc (trang_thai_doc),
    CONSTRAINT fk_thong_bao_tai_khoan FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 13. Bảng TB_DAT_LAI_MAT_KHAU (ENT-13 – Mã khôi phục mật khẩu)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_DAT_LAI_MAT_KHAU (
    id_khoi_phuc INT NOT NULL AUTO_INCREMENT,
    id_tai_khoan INT NOT NULL,
    ma_xac_thuc_hash VARCHAR(255) NOT NULL,
    het_han_luc DATETIME NOT NULL,
    da_su_dung TINYINT(1) NOT NULL DEFAULT 0,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_khoi_phuc),
    INDEX idx_dat_lai_mk_hash (ma_xac_thuc_hash),
    CONSTRAINT fk_dat_lai_mk_tai_khoan FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 14. Bảng TB_LICH_SU_KIEM_DUYET (ENT-14 – Lịch sử kiểm duyệt)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_LICH_SU_KIEM_DUYET (
    id_kiem_duyet INT NOT NULL AUTO_INCREMENT,
    id_tai_lieu INT NOT NULL,
    id_nguoi_duyet INT NOT NULL,
    hanh_dong VARCHAR(20) NOT NULL,
    ghi_chu_ly_do VARCHAR(500) NULL DEFAULT NULL,
    thoi_gian_duyet DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_kiem_duyet),
    CONSTRAINT chk_lich_su_kd_hanh_dong CHECK (hanh_dong IN ('APPROVED', 'REJECTED', 'HIDDEN')),
    CONSTRAINT fk_lich_su_kd_tai_lieu FOREIGN KEY (id_tai_lieu)
        REFERENCES TB_TAI_LIEU (id_tai_lieu)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_lich_su_kd_nguoi_duyet FOREIGN KEY (id_nguoi_duyet)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 15. Bảng TB_BAO_CAO_VI_PHAM (ENT-15 – Báo cáo vi phạm)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_BAO_CAO_VI_PHAM (
    id_bao_cao INT NOT NULL AUTO_INCREMENT,
    id_nguoi_bao_cao INT NOT NULL,
    loai_doi_tuong VARCHAR(20) NOT NULL,
    id_doi_tuong INT NOT NULL,
    ly_do VARCHAR(500) NOT NULL,
    trang_thai_xu_ly VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    id_nguoi_xu_ly INT NULL DEFAULT NULL,
    ket_qua_xu_ly VARCHAR(500) NULL DEFAULT NULL,
    ngay_bao_cao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ngay_xu_ly DATETIME NULL DEFAULT NULL,
    PRIMARY KEY (id_bao_cao),
    INDEX idx_bao_cao_doi_tuong (loai_doi_tuong, id_doi_tuong),
    CONSTRAINT chk_bao_cao_loai_dt CHECK (loai_doi_tuong IN ('DOCUMENT', 'COMMENT')),
    CONSTRAINT chk_bao_cao_trang_thai CHECK (trang_thai_xu_ly IN ('PENDING', 'RESOLVED', 'DISMISSED')),
    CONSTRAINT fk_bao_cao_nguoi_bao_cao FOREIGN KEY (id_nguoi_bao_cao)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_bao_cao_nguoi_xu_ly FOREIGN KEY (id_nguoi_xu_ly)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 16. Bảng TB_PHIEN_BAN_TAI_LIEU (ENT-16 – Phiên bản tài liệu)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_PHIEN_BAN_TAI_LIEU (
    id_phien_ban INT NOT NULL AUTO_INCREMENT,
    id_tai_lieu INT NOT NULL,
    so_phien_ban INT NOT NULL DEFAULT 1,
    duong_dan_tep VARCHAR(255) NOT NULL,
    dung_luong_byte BIGINT NOT NULL,
    ghi_chu_cap_nhat VARCHAR(255) NULL DEFAULT NULL,
    ngay_tai_len DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_phien_ban),
    CONSTRAINT fk_phien_ban_tai_lieu FOREIGN KEY (id_tai_lieu)
        REFERENCES TB_TAI_LIEU (id_tai_lieu)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 17. Bảng TB_THE_TU_KHOA (ENT-17 – Thẻ từ khóa học thuật)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_THE_TU_KHOA (
    id_the INT NOT NULL AUTO_INCREMENT,
    ten_the VARCHAR(30) NOT NULL,
    slug_the VARCHAR(40) NOT NULL,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_the),
    UNIQUE KEY uq_the_ten (ten_the),
    UNIQUE KEY uq_the_slug (slug_the)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 18. Bảng TB_TAI_LIEU_THE (ENT-18 – Liên kết Tài liệu – Thẻ)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_TAI_LIEU_THE (
    id_tai_lieu INT NOT NULL,
    id_the INT NOT NULL,
    ngay_gan DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_tai_lieu, id_the),
    CONSTRAINT fk_tai_lieu_the_doc FOREIGN KEY (id_tai_lieu)
        REFERENCES TB_TAI_LIEU (id_tai_lieu)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_tai_lieu_the_tag FOREIGN KEY (id_the)
        REFERENCES TB_THE_TU_KHOA (id_the)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 19. Bảng TB_LICH_SU_TAI_XUONG (ENT-19 – Lịch sử tải xuống)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_LICH_SU_TAI_XUONG (
    id_lich_su_tai BIGINT NOT NULL AUTO_INCREMENT,
    id_tai_lieu INT NOT NULL,
    id_tai_khoan INT NOT NULL,
    dia_chi_ip VARCHAR(45) NOT NULL,
    thoi_gian_tai DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_lich_su_tai),
    INDEX idx_lich_su_tai_thoi_gian (thoi_gian_tai),
    CONSTRAINT fk_lich_su_tai_doc FOREIGN KEY (id_tai_lieu)
        REFERENCES TB_TAI_LIEU (id_tai_lieu)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_lich_su_tai_user FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 20. Bảng TB_NHAT_KY_HE_THONG (ENT-20 – Nhật ký thao tác hệ thống)
-- ----------------------------------------------------------------------------
CREATE TABLE TB_NHAT_KY_HE_THONG (
    id_nhat_ky BIGINT NOT NULL AUTO_INCREMENT,
    id_tai_khoan INT NOT NULL,
    ma_module VARCHAR(20) NOT NULL,
    hanh_dong VARCHAR(100) NOT NULL,
    doi_tuong_tac_dong VARCHAR(100) NULL DEFAULT NULL,
    chi_tiet TEXT NULL,
    dia_chi_ip VARCHAR(45) NULL DEFAULT NULL,
    thoi_gian DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_nhat_ky),
    INDEX idx_nhat_ky_module (ma_module),
    INDEX idx_nhat_ky_thoi_gian (thoi_gian),
    CONSTRAINT fk_nhat_ky_tai_khoan FOREIGN KEY (id_tai_khoan)
        REFERENCES TB_TAI_KHOAN (id_tai_khoan)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- DỮ LIỆU MẪU KHỞI TẠO (SEED DATA) ĐỂ KIỂM THỬ & CHỤP HÌNH BÁO CÁO
-- ============================================================================

INSERT INTO TB_VAI_TRO (ma_vai_tro, ten_vai_tro, mo_ta) VALUES
('STUDENT', 'Sinh viên', 'Thành viên tra cứu, tải xuống, đóng góp, bình luận và đánh giá tài liệu'),
('MODERATOR', 'Kiểm duyệt viên', 'Cán bộ lớp / Giảng viên thẩm định chất lượng học liệu và xử lý vi phạm'),
('ADMIN', 'Quản trị viên', 'Quản trị toàn diện danh mục đào tạo, phân quyền RBAC và giám sát hệ thống');

INSERT INTO TB_TAI_KHOAN (id_vai_tro, email, mat_khau_hash, trang_thai) VALUES
(3, 'admin.cntt@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(2, 'mod.cntt@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv1.24cntt1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv2.24cntt1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv3.24cntt1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv4.24cntt2@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv5.24cntt2@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv6.23cntt1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv7.23cntt1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv8.23cntt2@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv9.22cntt1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv10.22cntt1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv11.24spth1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv12.24spth1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
(1, 'sv13.24cntt1@ued.udn.vn', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE');

INSERT INTO TB_HO_SO_SINH_VIEN (id_tai_khoan, ma_sinh_vien, ho_ten, lop_sinh_hoat, khoa_hoc, chuyen_nganh) VALUES
(1, 'GV001', 'Quản trị Hệ thống UED DocShare', 'KHOA-CNTT', '2024-2028', 'Công nghệ thông tin'),
(2, '24CNTT001', 'Nguyễn Minh Khoa', '24CNTT1', 'K2024-2028', 'Công nghệ phần mềm'),
(3, '24CNTT029', 'Trần Quốc Trường', '24CNTT1', 'K2024-2028', 'Công nghệ thông tin'),
(4, '24CNTT012', 'Lê Hoàng Nam', '24CNTT1', 'K2024-2028', 'Công nghệ thông tin'),
(5, '24CNTT018', 'Phạm Thị Minh Thư', '24CNTT1', 'K2024-2028', 'Công nghệ phần mềm'),
(6, '24CNTT035', 'Nguyễn Văn Đức', '24CNTT2', 'K2024-2028', 'Hệ thống thông tin'),
(7, '24CNTT042', 'Trần Thị Ngọc Ánh', '24CNTT2', 'K2024-2028', 'Công nghệ thông tin'),
(8, '23CNTT008', 'Võ Đình Khải', '23CNTT1', 'K2023-2027', 'Công nghệ phần mềm'),
(9, '23CNTT019', 'Đặng Bảo Trâm', '23CNTT1', 'K2023-2027', 'Hệ thống thông tin'),
(10, '23CNTT041', 'Huỳnh Tấn Phát', '23CNTT2', 'K2023-2027', 'Công nghệ thông tin'),
(11, '22CNTT007', 'Phan Nhật Hào', '22CNTT1', 'K2022-2026', 'Công nghệ phần mềm'),
(12, '22CNTT024', 'Ngô Quỳnh Như', '22CNTT1', 'K2022-2026', 'Hệ thống thông tin'),
(13, '24SPTH011', 'Bùi Gia Huy', '24SPTH1', 'K2024-2028', 'Sư phạm Tin học'),
(14, '24SPTH027', 'Đoàn Thanh Thảo', '24SPTH1', 'K2024-2028', 'Sư phạm Tin học'),
(15, '24CNTT055', 'Bùi Xuân Khánh', '24CNTT1', 'K2024-2028', 'Công nghệ thông tin');

INSERT INTO TB_HOC_KY (ma_hoc_ky, ten_hoc_ky, nam_hoc) VALUES
('HK1_2026_2027', 'Học kỳ 1 năm học 2026–2027', '2026–2027'),
('HK2_2026_2027', 'Học kỳ 2 năm học 2026–2027', '2026–2027');

INSERT INTO TB_HOC_PHAN (id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta) VALUES
(1, 'CNTT301', 'Phân tích và Thiết kế Hệ thống Thông tin', 3, 'Mô hình hóa nghiệp vụ, DFD, ma trận CRUD và thiết kế CSDL quan hệ'),
(1, 'CNTT305', 'Hệ quản trị Cơ sở dữ liệu', 3, 'Thiết kế lược đồ, chỉ mục, giao dịch ACID và tối ưu hóa truy vấn SQL'),
(1, 'CNTT312', 'Khai phá Dữ liệu', 3, 'Tiền xử lý dữ liệu, PCA, phân cụm K-Means và khai phá luật kết hợp'),
(1, 'CNTT201', 'Cấu trúc Dữ liệu và Giải thuật', 3, 'Danh sách liên kết, Ngăn xếp, Hàng đợi, Cây nhị phân tìm kiếm, Đồ thị và các thuật toán sắp xếp'),
(1, 'CNTT204', 'Lập trình Hướng đối tượng với Java', 3, 'Đóng gói, Kế thừa, Đa hình, Trừu tượng, Interface, Exception và Java Collections'),
(1, 'CNTT210', 'Mạng Máy tính và Truyền thông Dữ liệu', 3, 'Mô hình OSI, TCP/IP, chia địa chỉ IPv4 Subnetting, định tuyến và giao thức tầng ứng dụng'),
(2, 'CNTT308', 'Công nghệ Phần mềm và Kiểm thử', 3, 'Quy trình phát triển Agile/Scrum, phân tích yêu cầu, thiết kế kiến trúc và kỹ thuật kiểm thử phần mềm'),
(2, 'CNTT315', 'Phát triển Ứng dụng Web (Node.js & MVC)', 3, 'HTTP, Express.js, kiến trúc MVC, EJS template engine, Session/Auth và kết nối MySQL'),
(2, 'CNTT320', 'Trí tuệ Nhân tạo và Học máy', 3, 'Tìm kiếm heuristic A*, logic vị từ, học có giám sát KNN, Decision Tree và đánh giá mô hình'),
(2, 'CNTT325', 'An toàn và Bảo mật Hệ thống Thông tin', 3, 'Mã hóa đối xứng AES, bất đối xứng RSA, hàm băm, xác thực và phòng chống lỗ hổng OWASP Top 10');

INSERT INTO TB_LOAI_TAI_LIEU (ma_loai, ten_loai, mo_ta) VALUES
('SLIDE', 'Slide bài giảng', 'Bài giảng trình chiếu của giảng viên theo từng chương học'),
('DE_THI', 'Đề thi & Đáp án', 'Đề thi giữa kỳ, cuối kỳ các khóa trước kèm hướng dẫn giải'),
('DO_AN', 'Báo cáo Đồ án / Tiểu luận', 'Tài liệu tham khảo đồ án môn học và báo cáo thực hành'),
('BAI_TAP', 'Bài tập & Lab thực hành', 'Phiếu bài tập thực hành trên lớp và bài lab tự luyện có hướng dẫn'),
('TAI_LIEU_ON', 'Đề cương & Tài liệu ôn tập', 'Tóm tắt trọng tâm lý thuyết, công thức và câu hỏi ôn thi cuối kỳ');

INSERT INTO TB_THE_TU_KHOA (ten_the, slug_the) VALUES
('MySQL', 'mysql'),
('ERD', 'erd'),
('Khai phá dữ liệu', 'khai-pha-du-lieu'),
('Đề thi cuối kỳ', 'de-thi-cuoi-ky');

INSERT INTO TB_TAI_LIEU (
    id_hoc_phan, id_loai, id_nguoi_dang, id_nguoi_duyet,
    tieu_de, mo_ta, duong_dan_tep, dinh_dang_tep, dung_luong_byte,
    trang_thai_duyet, luot_xem, luot_tai, diem_danh_gia_tb, tong_luot_danh_gia, ngay_duyet
) VALUES
(1, 1, 3, 2,
 'Slide Bài giảng Phân tích & Thiết kế Hệ thống Thông tin (Full 6 Chương)',
 'Tổng hợp slide lý thuyết về quy trình phát triển phần mềm, sơ đồ Use Case, DFD, ma trận CRUD và thiết kế ERD.',
 '/uploads/documents/2026/11/slide_pttkhttt_full.pdf', 'PDF', 4521984,
 'APPROVED', 142, 68, 4.85, 12, NOW()),
(3, 2, 3, 2,
 'Tổng hợp Đề thi & Bài tập thực hành Khai phá Dữ liệu (K-Means, Apriori, PCA)',
 'Bộ đề ôn tập kèm lời giải chi tiết bằng Python và Weka cho sinh viên năm 3 CNTT UED.',
 '/uploads/documents/2026/11/de_thi_khai_pha_du_lieu.pdf', 'PDF', 3145728,
 'APPROVED', 95, 51, 4.90, 8, NOW());

INSERT INTO TB_TAI_LIEU_THE (id_tai_lieu, id_the) VALUES
(1, 1),
(1, 2),
(2, 3),
(2, 4);

INSERT INTO TB_PHIEN_BAN_TAI_LIEU (id_tai_lieu, so_phien_ban, duong_dan_tep, dung_luong_byte, ghi_chu_cap_nhat) VALUES
(1, 1, '/uploads/documents/2026/11/slide_pttkhttt_full.pdf', 4521984, 'Phiên bản khởi tạo ban đầu'),
(2, 1, '/uploads/documents/2026/11/de_thi_khai_pha_du_lieu.pdf', 3145728, 'Phiên bản khởi tạo ban đầu');

INSERT INTO TB_TU_SACH_CA_NHAN (id_tai_khoan, id_tai_lieu, ghi_chu_on_tap) VALUES
(3, 1, 'Ôn kỹ phần ma trận CRUD và chuẩn hóa 3NF trước khi thi cuối kỳ');

INSERT INTO TB_LICH_SU_KIEM_DUYET (id_tai_lieu, id_nguoi_duyet, hanh_dong, ghi_chu_ly_do) VALUES
(1, 2, 'APPROVED', 'Tài liệu rõ nét, đúng đề cương học phần CNTT301.'),
(2, 2, 'APPROVED', 'Nội dung đầy đủ bài giải mẫu, đạt chuẩn xuất bản.');

-- Kiểm tra danh sách 20 bảng đã khởi tạo thành công
SHOW TABLES;
