const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const db = require('./config/db');

const FONT_REGULAR = 'C:\\Windows\\Fonts\\arial.ttf';
const FONT_BOLD = 'C:\\Windows\\Fonts\\arialbd.ttf';
const FONT_ITALIC = 'C:\\Windows\\Fonts\\ariali.ttf';

function setupFonts(doc) {
  if (fs.existsSync(FONT_REGULAR)) {
    doc.registerFont('Regular', FONT_REGULAR);
    doc.registerFont('Bold', fs.existsSync(FONT_BOLD) ? FONT_BOLD : FONT_REGULAR);
    doc.registerFont('Italic', fs.existsSync(FONT_ITALIC) ? FONT_ITALIC : FONT_REGULAR);
  } else {
    doc.registerFont('Regular', 'Helvetica');
    doc.registerFont('Bold', 'Helvetica-Bold');
    doc.registerFont('Italic', 'Helvetica-Oblique');
  }
}

function drawHeaderFooter(doc, code, title, pageNum, totalPages) {
  const W = doc.page.width;
  const H = doc.page.height;
  doc.rect(0, 0, W, 56).fill('#0D47A1');
  doc.fillColor('#FFFFFF').font('Bold').fontSize(14)
    .text(`${code} — ${title}`, 40, 19, { width: W - 150 });
  doc.font('Regular').fontSize(11)
    .text(`Trang ${pageNum}/${totalPages}`, W - 105, 21, { width: 65, align: 'right' });

  doc.moveTo(40, H - 38).lineTo(W - 40, H - 38).strokeColor('#CFD8DC').lineWidth(1).stroke();
  doc.fillColor('#607D8B').font('Italic').fontSize(9.5)
    .text('Hệ thống Quản lý & Chia sẻ Học liệu UED DocShare — Khoa Tin học, Trường Đại học Sư phạm - ĐHĐN', 40, H - 28);
}

function drawSections(doc, sections, startY) {
  let y = startY;
  const maxW = doc.page.width - 90;
  for (const sec of sections) {
    doc.fillColor('#0D47A1').font('Bold').fontSize(13.5).text(`▪  ${sec.heading}`, 45, y, { width: maxW });
    y = doc.y + 4;
    for (const p of sec.points) {
      doc.fillColor('#212529').font('Regular').fontSize(12).text(`•  ${p}`, 65, y, { width: maxW - 22, lineGap: 3 });
      y = doc.y + 4;
    }
    y += 8;
  }
}

function buildPDF(outputPath, layout, pagesFn) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const doc = new PDFDocument({ size: 'A4', layout, margin: 40 });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);
    setupFonts(doc);
    pagesFn(doc);
    doc.end();
    stream.on('finish', () => resolve(fs.statSync(outputPath).size));
    stream.on('error', reject);
  });
}

async function main() {
  // 1. Tạo nội dung cho slide_pttkhttt_full.pdf (4 trang)
  const slideUrl = '/uploads/documents/2026/11/slide_pttkhttt_full.pdf';
  const slideSize = await buildPDF(path.join(__dirname, 'public', slideUrl), 'landscape', (doc) => {
    const W = doc.page.width, H = doc.page.height;
    doc.rect(0, 0, W, H).fill('#0D47A1');
    doc.rect(35, 35, W - 70, H - 70).lineWidth(2).strokeColor('#64B5F6').stroke();
    doc.fillColor('#BBDEFB').font('Bold').fontSize(14)
      .text('ĐẠI HỌC ĐÀ NẴNG — TRƯỜNG ĐẠI HỌC SƯ PHẠM — KHOA TIN HỌC', 60, 80, { align: 'center', width: W - 120 });
    doc.fillColor('#FFFFFF').font('Bold').fontSize(28)
      .text('BÀI GIẢNG HỌC PHẦN:\nPHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG THÔNG TIN', 60, 160, { align: 'center', width: W - 120, lineGap: 8 });
    doc.rect(W / 2 - 115, 270, 230, 36).fill('#1976D2');
    doc.fillColor('#FFFFFF').font('Bold').fontSize(15)
      .text('MÃ HỌC PHẦN: CNTT301', W / 2 - 115, 280, { align: 'center', width: 230 });
    doc.fillColor('#E3F2FD').font('Regular').fontSize(13)
      .text('Chương 1: Tổng quan HTTT & Vòng đời SDLC  •  Chương 2: Đặc tả Use Case & Activity\nChương 3: Thiết kế CSDL ERD & Chuẩn hóa 3NF  •  Chương 4: Kiến trúc phân tầng MVC', 60, 340, { align: 'center', width: W - 120, lineGap: 6 });

    doc.addPage();
    drawHeaderFooter(doc, 'CNTT301', 'CHƯƠNG 1: TỔNG QUAN HỆ THỐNG THÔNG TIN & SDLC', 2, 4);
    drawSections(doc, [
      { heading: '1.1. Thành phần của Hệ thống thông tin (HTTT)', points: [
        'Gồm 5 thành phần cốt lõi: Phần cứng, Phần mềm, Dữ liệu, Quy trình nghiệp vụ và Con người.',
        'Trong môi trường đại học (như UED DocShare), HTTT giúp chuẩn hóa kho học liệu theo từng học phần và đảm bảo chất lượng kiểm duyệt.'
      ]},
      { heading: '1.2. Các giai đoạn vòng đời phát triển phần mềm (SDLC)', points: [
        'Khảo sát & Lập kế hoạch -> Phân tích yêu cầu (FR & NFR) -> Thiết kế hệ thống (MVC, ERD 3NF) -> Cài đặt & Kiểm thử -> Vận hành & Bảo trì.'
      ]}
    ], 80);

    doc.addPage();
    drawHeaderFooter(doc, 'CNTT301', 'CHƯƠNG 2: PHÂN TÍCH YÊU CẦU & MÔ HÌNH HÓA USE CASE', 3, 4);
    drawSections(doc, [
      { heading: '2.1. Phân loại yêu cầu chức năng và phi chức năng', points: [
        'Yêu cầu chức năng (FR): Đăng ký/Đăng nhập, Tìm kiếm đa điều kiện, Đóng góp tệp PDF/DOCX, Bình luận, Đánh giá 5 sao, Kiểm duyệt.',
        'Yêu cầu phi chức năng (NFR): Tốc độ truy vấn < 200ms, Phân quyền RBAC, Giao dịch ACID, Chống SQL Injection & XSS.'
      ]},
      { heading: '2.2. Biểu đồ Ca sử dụng (Use Case) & Biểu đồ Hoạt động (Activity)', points: [
        'Tác nhân: Khách vãng lai, Sinh viên (STUDENT), Kiểm duyệt viên (MODERATOR), Quản trị viên (ADMIN).',
        'Luồng trạng thái kiểm duyệt: PENDING (Chờ duyệt) -> APPROVED (Công khai) hoặc REJECTED (Từ chối).'
      ]}
    ], 80);

    doc.addPage();
    drawHeaderFooter(doc, 'CNTT301', 'CHƯƠNG 3: THIẾT KẾ CSDL QUAN HỆ 3NF & KIẾN TRÚC MVC', 4, 4);
    drawSections(doc, [
      { heading: '3.1. Chuẩn hóa dữ liệu 1NF -> 2NF -> 3NF', points: [
        '1NF: Thuộc tính nguyên tử; 2NF: Phụ thuộc hàm đầy đủ vào khóa chính; 3NF: Loại bỏ phụ thuộc bắc cầu giữa các cột không khóa.',
        'Thiết lập khóa ngoại ON DELETE RESTRICT bảo vệ danh mục học phần và ON DELETE CASCADE dọn dẹp dữ liệu phụ thuộc.'
      ]},
      { heading: '3.2. Kiến trúc tổ chức mã nguồn MVC (Model – View – Controller)', points: [
        'Model: Đóng gói câu lệnh SQL và Transaction; View: Kết xuất giao diện EJS + Bootstrap 5; Controller: Điều phối logic nghiệp vụ.'
      ]}
    ], 80);
  });

  // 2. Tạo nội dung cho de_thi_khai_pha_du_lieu.pdf (2 trang)
  const examUrl = '/uploads/documents/2026/11/de_thi_khai_pha_du_lieu.pdf';
  const examSize = await buildPDF(path.join(__dirname, 'public', examUrl), 'portrait', (doc) => {
    drawHeaderFooter(doc, 'CNTT312', 'ĐỀ THI KẾT THÚC HỌC PHẦN KHAI PHÁ DỮ LIỆU', 1, 2);
    drawSections(doc, [
      { heading: 'THÔNG TIN ĐỀ THI MẪU — HỌC KỲ I NĂM HỌC 2026–2027', points: [
        'Học phần: Khai phá Dữ liệu (CNTT312) — Số tín chỉ: 3 TC — Thời gian làm bài: 90 phút.',
        'Hình thức thi: Tự luận kết hợp phân tích thuật toán (Không sử dụng tài liệu).'
      ]},
      { heading: 'CÂU 1 (3.0 điểm): Tiền xử lý dữ liệu và Giảm chiều PCA', points: [
        'a) Trình bày sự khác biệt giữa chuẩn hóa Min-Max và chuẩn hóa Z-score. Khi nào nên ưu tiên dùng Z-score?',
        'b) Cho tập dữ liệu X gồm 4 mẫu 2 chiều: A(2, 4), B(4, 6), C(6, 8), D(8, 10). Tính vector kỳ vọng và ma trận hiệp phương sai.'
      ]},
      { heading: 'CÂU 2 (4.0 điểm): Khai phá luật kết hợp (Apriori & FP-Growth)', points: [
        'Cho cơ sở dữ liệu giao dịch gồm 6 hóa đơn mua hàng với min_sup = 50% và min_conf = 75%:',
        'T1: {Sữa, Bánh mì, Bơ} | T2: {Bánh mì, Bơ, Trứng} | T3: {Sữa, Bánh mì, Bơ, Trứng}',
        'T4: {Sữa, Trứng} | T5: {Bánh mì, Bơ} | T6: {Sữa, Bánh mì, Trứng}',
        'Yêu cầu: Tìm tất cả tập phổ biến bằng thuật toán Apriori và sinh các luật kết hợp mạnh.'
      ]},
      { heading: 'CÂU 3 (3.0 điểm): Phân cụm K-Means', points: [
        'Thực hiện 2 vòng lặp phân cụm K-Means với K = 2 trên tập điểm 1 chiều {2, 4, 10, 12, 3, 20, 30, 11, 25}, tâm khởi tạo C1 = 2, C2 = 4.'
      ]}
    ], 75);

    doc.addPage();
    drawHeaderFooter(doc, 'CNTT312', 'HƯỚNG DẪN CHẤM VÀ ĐÁP ÁN CHI TIẾT', 2, 2);
    drawSections(doc, [
      { heading: 'ĐÁP ÁN CÂU 1 (3.0 điểm)', points: [
        'Min-Max đưa dữ liệu về đoạn [0, 1] nhưng nhạy cảm với nhiễu ngoại lai (Outliers); Z-score đưa về trung bình 0, độ lệch chuẩn 1.',
        'Vector kỳ vọng của tập X là mu = (5, 7); Ma trận hiệp phương sai Cov(X) = [[6.67, 6.67], [6.67, 6.67]].'
      ]},
      { heading: 'ĐÁP ÁN CÂU 2 (4.0 điểm) — Ngưỡng hỗ trợ tối thiểu = 6 * 50% = 3 giao dịch', points: [
        'Tập phổ biến 1-itemset (L1): {Sữa}: 4, {Bánh mì}: 5, {Bơ}: 4, {Trứng}: 4.',
        'Tập phổ biến 2-itemset (L2): {Sữa, Bánh mì}: 3, {Sữa, Trứng}: 3, {Bánh mì, Bơ}: 4, {Bánh mì, Trứng}: 3.',
        'Tập phổ biến 3-itemset (L3): Không có tập nào đạt ngưỡng >= 3.',
        'Luật kết hợp mạnh (conf >= 75%): Bơ -> Bánh mì (sup = 4/6 = 66.7%, conf = 4/4 = 100%); Bánh mì -> Bơ (conf = 4/5 = 80%).'
      ]},
      { heading: 'ĐÁP ÁN CÂU 3 (3.0 điểm)', points: [
        'Vòng 1: Cụm 1 = {2, 3} -> Tâm mới C1 = 2.5; Cụm 2 = {4, 10, 11, 12, 20, 25, 30} -> Tâm mới C2 = 16.0.',
        'Vòng 2: Cụm 1 = {2, 3, 4} -> Tâm mới C1 = 3.0; Cụm 2 = {10, 11, 12, 20, 25, 30} -> Tâm mới C2 = 18.0.'
      ]}
    ], 75);
  });

  await db.query('UPDATE TB_TAI_LIEU SET dung_luong_byte = ? WHERE duong_dan_tep = ?', [slideSize, slideUrl]);
  await db.query('UPDATE TB_TAI_LIEU SET dung_luong_byte = ? WHERE duong_dan_tep = ?', [examSize, examUrl]);

  console.log(`[OK] Da cap nhat slide_pttkhttt_full.pdf (${slideSize} bytes)`);
  console.log(`[OK] Da cap nhat de_thi_khai_pha_du_lieu.pdf (${examSize} bytes)`);
  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
