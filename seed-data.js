const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const PDFDocument = require('pdfkit');
const PptxGenJS = require('pptxgenjs');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  ShadingType
} = require('docx');
require('dotenv').config();

const db = require('./config/db');
const { hashPassword } = require('./models/userModel');
const { sanitizePptxBuffer } = require('./utils/pptxExtractor');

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

function drawPdfHeaderFooter(doc, code, title, pageNum, totalPages) {
  const W = doc.page.width;
  const H = doc.page.height;
  doc.rect(0, 0, W, 56).fill('#0D47A1');
  doc.fillColor('#FFFFFF').font('Bold').fontSize(13)
    .text(`${code} — ${title}`, 40, 19, { width: W - 150 });
  doc.font('Regular').fontSize(10.5)
    .text(`Trang ${pageNum}/${totalPages}`, W - 105, 21, { width: 65, align: 'right' });

  doc.moveTo(40, H - 38).lineTo(W - 40, H - 38).strokeColor('#CFD8DC').lineWidth(1).stroke();
  doc.fillColor('#607D8B').font('Italic').fontSize(9)
    .text('UED DocShare — Khoa Tin học, Trường Đại học Sư phạm - Đại học Đà Nẵng', 40, H - 28);
}

function drawPdfSections(doc, sections, startY) {
  let y = startY;
  const maxW = doc.page.width - 90;
  for (const sec of sections) {
    doc.fillColor('#0D47A1').font('Bold').fontSize(13).text(`▪  ${sec.heading}`, 45, y, { width: maxW });
    y = doc.y + 4;
    for (const p of sec.points) {
      doc.fillColor('#212529').font('Regular').fontSize(11.5).text(`•  ${p}`, 62, y, { width: maxW - 20, lineGap: 3 });
      y = doc.y + 4;
    }
    y += 8;
  }
}

function buildPdfFile(relPath, layout, pagesFn) {
  const outputPath = path.join(__dirname, 'public', relPath.replace(/^\//, ''));
  if (!process.argv.includes('--regen') && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 2048) {
    return Promise.resolve(fs.statSync(outputPath).size);
  }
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

async function buildPptxDeck(relPath, spec) {
  const outputPath = path.join(__dirname, 'public', relPath.replace(/^\//, ''));
  if (!process.argv.includes('--regen') && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 2048) {
    return fs.statSync(outputPath).size;
  }
  return buildPptxDeckToPath(outputPath, spec);
}

async function buildPptxDeckToPath(outputPath, spec) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'UED DocShare - Khoa CNTT';
  pptx.subject = spec.courseCode;
  pptx.title = spec.title;

  const totalSlides = spec.slides.length + 1;

  // Slide 1: Cover Slide
  const cover = pptx.addSlide();
  cover.background = { color: '0D47A1' };
  cover.addShape(pptx.ShapeType.rect, {
    x: 0.4,
    y: 0.4,
    w: 9.2,
    h: 4.825,
    line: { color: '64B5F6', width: 1.5 },
    fill: { color: '0D47A1' }
  });
  cover.addText('ĐẠI HỌC ĐÀ NẴNG — TRƯỜNG ĐẠI HỌC SƯ PHẠM — KHOA TIN HỌC', {
    x: 0.7,
    y: 0.85,
    w: 8.6,
    h: 0.4,
    align: 'center',
    fontFace: 'Arial',
    fontSize: 12,
    bold: true,
    color: 'BBDEFB'
  });
  cover.addText(spec.coverTitle, {
    x: 0.8,
    y: 1.55,
    w: 8.4,
    h: 1.35,
    align: 'center',
    valign: 'middle',
    fontFace: 'Arial',
    fontSize: 24,
    bold: true,
    color: 'FFFFFF'
  });
  cover.addShape(pptx.ShapeType.roundRect, {
    x: 3.4,
    y: 3.1,
    w: 3.2,
    h: 0.48,
    fill: { color: '1976D2' },
    line: { color: '90CAF9', width: 1 }
  });
  cover.addText(`MÃ HỌC PHẦN: ${spec.courseCode}`, {
    x: 3.4,
    y: 3.1,
    w: 3.2,
    h: 0.48,
    align: 'center',
    valign: 'middle',
    fontFace: 'Arial',
    fontSize: 13,
    bold: true,
    color: 'FFFFFF'
  });
  cover.addText(spec.subtitle, {
    x: 0.9,
    y: 3.85,
    w: 8.2,
    h: 0.9,
    align: 'center',
    fontFace: 'Arial',
    fontSize: 12.5,
    color: 'E3F2FD'
  });
  cover.addNotes(`Slide bìa bài giảng ${spec.courseCode}: ${spec.title}`);

  // Content slides
  spec.slides.forEach((s, idx) => {
    const slide = pptx.addSlide();
    slide.background = { color: 'F8FAFC' };

    // Top banner
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 10,
      h: 0.78,
      fill: { color: '0D47A1' }
    });
    slide.addText(`${spec.courseCode} — ${s.heading}`, {
      x: 0.45,
      y: 0.16,
      w: 7.9,
      h: 0.46,
      fontFace: 'Arial',
      fontSize: 17,
      bold: true,
      color: 'FFFFFF'
    });
    slide.addText(`Slide ${idx + 2}/${totalSlides}`, {
      x: 8.5,
      y: 0.2,
      w: 1.1,
      h: 0.36,
      align: 'right',
      fontFace: 'Arial',
      fontSize: 11,
      color: 'BBDEFB'
    });

    // Main content card
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.45,
      y: 1.0,
      w: s.table ? 5.3 : 9.1,
      h: 3.95,
      fill: { color: 'FFFFFF' },
      line: { color: 'CBD5E1', width: 1 }
    });

    const bulletItems = s.bullets.map((b) => ({
      text: b,
      options: { bullet: true, breakLine: true, fontFace: 'Arial', fontSize: 13.5, color: '1E293B', paraSpaceAfter: 8 }
    }));
    slide.addText(bulletItems, {
      x: 0.65,
      y: 1.18,
      w: s.table ? 4.9 : 8.7,
      h: 3.6,
      valign: 'top'
    });

    // Optional right-hand comparison table
    if (s.table) {
      slide.addTable(s.table, {
        x: 5.95,
        y: 1.0,
        w: 3.6,
        fontFace: 'Arial',
        fontSize: 11,
        border: { pt: 1, color: 'CBD5E1' },
        fill: { color: 'FFFFFF' },
        color: '1E293B'
      });
    }

    // Footer
    slide.addText('UED DocShare — Học liệu Sinh viên CNTT ĐH Sư phạm Đà Nẵng', {
      x: 0.45,
      y: 5.18,
      w: 9.1,
      h: 0.3,
      fontFace: 'Arial',
      fontSize: 9.5,
      italic: true,
      color: '64748B'
    });

    if (s.notes) {
      slide.addNotes(s.notes);
    }
  });

  await pptx.writeFile({ fileName: outputPath });
  const rawBuf = await fs.promises.readFile(outputPath);
  const cleanBuf = await sanitizePptxBuffer(rawBuf);
  if (cleanBuf !== rawBuf) {
    await fs.promises.writeFile(outputPath, cleanBuf);
  }
  return fs.statSync(outputPath).size;
}

function runOfficeComConvert(mode, inputPath, outputPath) {
  const scriptPath = path.join(__dirname, 'utils', 'convertOfficeCom.ps1');
  execFileSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-Mode', mode, '-InputPath', inputPath, '-OutputPath', outputPath],
    { timeout: 60000, windowsHide: true }
  );
}

async function buildWordDocxBuffer(spec) {
  const children = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: 'TRƯỜNG ĐẠI HỌC SƯ PHẠM - ĐẠI HỌC ĐÀ NẴNG | KHOA TIN HỌC',
          bold: true,
          size: 20,
          color: '1565C0',
          font: 'Arial'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: spec.docHeading,
          bold: true,
          size: 32,
          color: '0D47A1',
          font: 'Arial'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      children: [
        new TextRun({
          text: `Học phần: ${spec.courseCode} — ${spec.docSubtitle}`,
          italics: true,
          size: 21,
          color: '475569',
          font: 'Arial'
        })
      ]
    })
  ];

  for (const sec of spec.sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 180, after: 100 },
        children: [
          new TextRun({
            text: sec.heading,
            bold: true,
            size: 26,
            color: '0D47A1',
            font: 'Arial'
          })
        ]
      })
    );

    if (sec.intro) {
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [new TextRun({ text: sec.intro, size: 22, font: 'Arial', color: '1E293B' })]
        })
      );
    }

    for (const item of sec.bullets || []) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 70 },
          children: [new TextRun({ text: item, size: 22, font: 'Arial', color: '1E293B' })]
        })
      );
    }
  }

  if (spec.table && spec.table.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 100 },
        children: [
          new TextRun({
            text: spec.tableTitle || 'Bảng tổng hợp so sánh',
            bold: true,
            size: 26,
            color: '0D47A1',
            font: 'Arial'
          })
        ]
      })
    );

    const rows = spec.table.map((rowCells, rowIdx) =>
      new TableRow({
        tableHeader: rowIdx === 0,
        children: rowCells.map((cellText) =>
          new TableCell({
            shading: rowIdx === 0 ? { fill: '0D47A1', type: ShadingType.CLEAR, color: 'auto' } : undefined,
            children: [
              new Paragraph({
                spacing: { before: 60, after: 60 },
                children: [
                  new TextRun({
                    text: cellText,
                    bold: rowIdx === 0,
                    size: 20,
                    color: rowIdx === 0 ? 'FFFFFF' : '1E293B',
                    font: 'Arial'
                  })
                ]
              })
            ]
          })
        )
      })
    );

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { before: 240 },
      children: [
        new TextRun({
          text: 'Nguồn học liệu: UED DocShare — Hệ thống Chia sẻ Học liệu Sinh viên CNTT',
          italics: true,
          size: 19,
          color: '64748B',
          font: 'Arial'
        })
      ]
    })
  );

  const doc = new Document({
    creator: 'UED DocShare - Khoa CNTT',
    title: spec.title,
    sections: [{ children }]
  });
  return Packer.toBuffer(doc);
}

async function buildDocxFile(relPath, spec) {
  const outputPath = path.join(__dirname, 'public', relPath.replace(/^\//, ''));
  if (!process.argv.includes('--regen') && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 2048) {
    return fs.statSync(outputPath).size;
  }
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const buf = await buildWordDocxBuffer(spec);
  await fs.promises.writeFile(outputPath, buf);
  return buf.length;
}

async function buildDocFile(relPath, spec) {
  const outputPath = path.join(__dirname, 'public', relPath.replace(/^\//, ''));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const forceRegen = process.argv.includes('--regen-legacy');
  if (!forceRegen && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 2048) {
    return fs.statSync(outputPath).size;
  }

  if (process.platform !== 'win32') {
    throw new Error(`Thieu tep mau .doc (${outputPath}) va khong co Word COM tren he dieu hanh nay.`);
  }

  const tempDocx = path.join(os.tmpdir(), `ued_seed_${Date.now()}_${Math.random().toString(16).slice(2)}.docx`);
  try {
    const buf = await buildWordDocxBuffer(spec);
    await fs.promises.writeFile(tempDocx, buf);
    runOfficeComConvert('DOCX_TO_DOC', tempDocx, outputPath);
    return fs.statSync(outputPath).size;
  } finally {
    await fs.promises.unlink(tempDocx).catch(() => {});
  }
}

async function buildPptFile(relPath, spec) {
  const outputPath = path.join(__dirname, 'public', relPath.replace(/^\//, ''));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const forceRegen = process.argv.includes('--regen-legacy');
  if (!forceRegen && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 4096) {
    return fs.statSync(outputPath).size;
  }

  if (process.platform !== 'win32') {
    throw new Error(`Thieu tep mau .ppt (${outputPath}) va khong co PowerPoint COM tren he dieu hanh nay.`);
  }

  const tempPptx = path.join(os.tmpdir(), `ued_seed_${Date.now()}_${Math.random().toString(16).slice(2)}.pptx`);
  try {
    await buildPptxDeckToPath(tempPptx, spec);
    runOfficeComConvert('PPTX_TO_PPT', tempPptx, outputPath);
    return fs.statSync(outputPath).size;
  } finally {
    await fs.promises.unlink(tempPptx).catch(() => {});
  }
}

const STUDENT_ACCOUNTS = [
  { email: 'sv2.24cntt1@ued.udn.vn', ma_sinh_vien: '24CNTT012', ho_ten: 'Lê Hoàng Nam', lop_sinh_hoat: '24CNTT1', khoa_hoc: 'K2024-2028', chuyen_nganh: 'Công nghệ thông tin' },
  { email: 'sv3.24cntt1@ued.udn.vn', ma_sinh_vien: '24CNTT018', ho_ten: 'Phạm Thị Minh Thư', lop_sinh_hoat: '24CNTT1', khoa_hoc: 'K2024-2028', chuyen_nganh: 'Công nghệ phần mềm' },
  { email: 'sv4.24cntt2@ued.udn.vn', ma_sinh_vien: '24CNTT035', ho_ten: 'Nguyễn Văn Đức', lop_sinh_hoat: '24CNTT2', khoa_hoc: 'K2024-2028', chuyen_nganh: 'Hệ thống thông tin' },
  { email: 'sv5.24cntt2@ued.udn.vn', ma_sinh_vien: '24CNTT042', ho_ten: 'Trần Thị Ngọc Ánh', lop_sinh_hoat: '24CNTT2', khoa_hoc: 'K2024-2028', chuyen_nganh: 'Công nghệ thông tin' },
  { email: 'sv6.23cntt1@ued.udn.vn', ma_sinh_vien: '23CNTT008', ho_ten: 'Võ Đình Khải', lop_sinh_hoat: '23CNTT1', khoa_hoc: 'K2023-2027', chuyen_nganh: 'Công nghệ phần mềm' },
  { email: 'sv7.23cntt1@ued.udn.vn', ma_sinh_vien: '23CNTT019', ho_ten: 'Đặng Bảo Trâm', lop_sinh_hoat: '23CNTT1', khoa_hoc: 'K2023-2027', chuyen_nganh: 'Hệ thống thông tin' },
  { email: 'sv8.23cntt2@ued.udn.vn', ma_sinh_vien: '23CNTT041', ho_ten: 'Huỳnh Tấn Phát', lop_sinh_hoat: '23CNTT2', khoa_hoc: 'K2023-2027', chuyen_nganh: 'Công nghệ thông tin' },
  { email: 'sv9.22cntt1@ued.udn.vn', ma_sinh_vien: '22CNTT007', ho_ten: 'Phan Nhật Hào', lop_sinh_hoat: '22CNTT1', khoa_hoc: 'K2022-2026', chuyen_nganh: 'Công nghệ phần mềm' },
  { email: 'sv10.22cntt1@ued.udn.vn', ma_sinh_vien: '22CNTT024', ho_ten: 'Ngô Quỳnh Như', lop_sinh_hoat: '22CNTT1', khoa_hoc: 'K2022-2026', chuyen_nganh: 'Hệ thống thông tin' },
  { email: 'sv11.24spth1@ued.udn.vn', ma_sinh_vien: '24SPTH011', ho_ten: 'Bùi Gia Huy', lop_sinh_hoat: '24SPTH1', khoa_hoc: 'K2024-2028', chuyen_nganh: 'Sư phạm Tin học' },
  { email: 'sv12.24spth1@ued.udn.vn', ma_sinh_vien: '24SPTH027', ho_ten: 'Đoàn Thanh Thảo', lop_sinh_hoat: '24SPTH1', khoa_hoc: 'K2024-2028', chuyen_nganh: 'Sư phạm Tin học' },
  { email: 'sv13.24cntt1@ued.udn.vn', ma_sinh_vien: '24CNTT055', ho_ten: 'Bùi Xuân Khánh', lop_sinh_hoat: '24CNTT1', khoa_hoc: 'K2024-2028', chuyen_nganh: 'Công nghệ thông tin' }
];

const COURSES = [
  { id_hoc_ky: 1, ma_hoc_phan: 'CNTT201', ten_hoc_phan: 'Cấu trúc Dữ liệu và Giải thuật', so_tin_chi: 3, mo_ta: 'Danh sách liên kết, Ngăn xếp, Hàng đợi, Cây nhị phân tìm kiếm, Đồ thị và các thuật toán sắp xếp' },
  { id_hoc_ky: 1, ma_hoc_phan: 'CNTT204', ten_hoc_phan: 'Lập trình Hướng đối tượng với Java', so_tin_chi: 3, mo_ta: 'Đóng gói, Kế thừa, Đa hình, Trừu tượng, Interface, Exception và Java Collections' },
  { id_hoc_ky: 1, ma_hoc_phan: 'CNTT210', ten_hoc_phan: 'Mạng Máy tính và Truyền thông Dữ liệu', so_tin_chi: 3, mo_ta: 'Mô hình OSI, TCP/IP, chia địa chỉ IPv4 Subnetting, định tuyến và giao thức tầng ứng dụng' },
  { id_hoc_ky: 2, ma_hoc_phan: 'CNTT308', ten_hoc_phan: 'Công nghệ Phần mềm và Kiểm thử', so_tin_chi: 3, mo_ta: 'Quy trình phát triển Agile/Scrum, phân tích yêu cầu, thiết kế kiến trúc và kỹ thuật kiểm thử phần mềm' },
  { id_hoc_ky: 2, ma_hoc_phan: 'CNTT315', ten_hoc_phan: 'Phát triển Ứng dụng Web (Node.js & MVC)', so_tin_chi: 3, mo_ta: 'HTTP, Express.js, kiến trúc MVC, EJS template engine, Session/Auth và kết nối MySQL' },
  { id_hoc_ky: 2, ma_hoc_phan: 'CNTT320', ten_hoc_phan: 'Trí tuệ Nhân tạo và Học máy', so_tin_chi: 3, mo_ta: 'Tìm kiếm heuristic A*, logic vị từ, học có giám sát KNN, Decision Tree và đánh giá mô hình' },
  { id_hoc_ky: 2, ma_hoc_phan: 'CNTT325', ten_hoc_phan: 'An toàn và Bảo mật Hệ thống Thông tin', so_tin_chi: 3, mo_ta: 'Mã hóa đối xứng AES, bất đối xứng RSA, hàm băm, xác thực và phòng chống lỗ hổng OWASP Top 10' }
];

const DOC_TYPES = [
  { ma_loai: 'BAI_TAP', ten_loai: 'Bài tập & Lab thực hành', mo_ta: 'Phiếu bài tập thực hành trên lớp và bài lab tự luyện có hướng dẫn' },
  { ma_loai: 'TAI_LIEU_ON', ten_loai: 'Đề cương & Tài liệu ôn tập', mo_ta: 'Tóm tắt trọng tâm lý thuyết, công thức và câu hỏi ôn thi cuối kỳ' }
];

const TAGS = [
  { ten_the: 'Slide PPTX', slug_the: 'slide-pptx' },
  { ten_the: 'CTDL&GT', slug_the: 'ctdl-gt' },
  { ten_the: 'Java OOP', slug_the: 'java-oop' },
  { ten_the: 'Mạng máy tính', slug_the: 'mang-may-tinh' },
  { ten_the: 'Node.js MVC', slug_the: 'nodejs-mvc' },
  { ten_the: 'Machine Learning', slug_the: 'machine-learning' },
  { ten_the: 'An toàn thông tin', slug_the: 'an-toan-thong-tin' },
  { ten_the: 'Ôn thi cuối kỳ', slug_the: 'on-thi-cuoi-ky' }
];

const PPTX_SPECS = [
  {
    relPath: '/uploads/documents/2026/12/slide_ctdl_gt_cntt201.pptx',
    courseCode: 'CNTT201',
    typeCode: 'SLIDE',
    authorEmail: 'sv6.23cntt1@ued.udn.vn',
    title: 'Slide Bài giảng Cấu trúc Dữ liệu & Giải thuật (Stack, Queue, BST, Đồ thị)',
    description: 'Bộ slide tổng hợp trực quan các cấu trúc dữ liệu cốt lõi, đánh giá độ phức tạp Big-O và chiến lược duyệt cây/đồ thị.',
    status: 'APPROVED',
    views: 184,
    downloads: 92,
    tags: ['slide-pptx', 'ctdl-gt'],
    coverTitle: 'CẤU TRÚC DỮ LIỆU VÀ GIẢI THUẬT\nTỔNG HỢP CHƯƠNG 1 – CHƯƠNG 5',
    subtitle: 'Danh sách liên kết • Stack & Queue • Cây BST & AVL • Đồ thị BFS/DFS & Dijkstra',
    slides: [
      {
        heading: 'Chương 1: Đánh giá Độ phức tạp Thuật toán (Big-O)',
        bullets: [
          'Ký hiệu Big-O mô tả tốc độ tăng trưởng thời gian chạy theo kích thước dữ liệu n.',
          'O(1): Truy cập phần tử mảng theo chỉ số; O(log n): Tìm kiếm nhị phân.',
          'O(n log n): Merge Sort, Quick Sort trung bình; O(n^2): Bubble Sort, Insertion Sort.',
          'Nguyên tắc chọn cấu trúc dữ liệu phù hợp giúp giảm chi phí CPU và bộ nhớ RAM.'
        ],
        table: [
          [{ text: 'Cấu trúc', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }, { text: 'Truy cập', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }, { text: 'Chèn/Xóa', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }],
          ['Mảng (Array)', 'O(1)', 'O(n)'],
          ['Linked List', 'O(n)', 'O(1) đầu'],
          ['Hash Table', 'O(1) TB', 'O(1) TB'],
          ['BST cân bằng', 'O(log n)', 'O(log n)']
        ],
        notes: 'Nhấn mạnh cho sinh viên cách phân tích vòng lặp lồng nhau và đệ quy bằng định lý Thợ (Master Theorem).'
      },
      {
        heading: 'Chương 2: Ngăn xếp (Stack) và Hàng đợi (Queue)',
        bullets: [
          'Stack hoạt động theo nguyên lý LIFO (Last In, First Out) với 2 thao tác chính: push() và pop().',
          'Ứng dụng Stack: Lưu lịch sử Undo/Redo, kiểm tra dấu ngoặc hợp lệ, chuyển biểu thức trung tố sang hậu tố.',
          'Queue hoạt động theo nguyên lý FIFO (First In, First Out) với enqueue() và dequeue().',
          'Ứng dụng Queue: Lập lịch tiến trình CPU, hàng đợi in ấn, duyệt đồ thị theo chiều rộng (BFS).'
        ],
        notes: 'Yêu cầu sinh viên tự cài đặt Stack và Queue bằng cả mảng vòng và danh sách liên kết đơn.'
      },
      {
        heading: 'Chương 3: Cây Nhị phân Tìm kiếm (BST) & Cây AVL',
        bullets: [
          'Mỗi nút trên cây BST thỏa mãn: khóa cây con trái < khóa nút cha < khóa cây con phải.',
          'Ba phép duyệt cây kinh điển: Tiền tự (NLR), Trung tự (LNR - cho dãy tăng dần), Hậu tự (LRN).',
          'Cây BST suy biến thành danh sách liên kết khi chèn dữ liệu đã sắp xếp -> chi phí O(n).',
          'Cây AVL tự cân bằng bằng 4 phép xoay (LL, RR, LR, RL) để giữ độ cao <= 1.44 log2(n).'
        ],
        notes: 'Phép duyệt LNR trên BST luôn trả về các khóa theo thứ tự tăng dần.'
      },
      {
        heading: 'Chương 4: Đồ thị & Thuật toán Duyệt BFS / DFS',
        bullets: [
          'Biểu diễn đồ thị G = (V, E) bằng Ma trận kề O(V^2) hoặc Danh sách kề O(V + E).',
          'DFS (Duyệt theo chiều sâu): Dùng Stack hoặc đệ quy, phù hợp tìm thành phần liên thông, kiểm tra chu trình.',
          'BFS (Duyệt theo chiều rộng): Dùng Queue, tìm đường đi ngắn nhất trên đồ thị không trọng số.',
          'Thuật toán Dijkstra tìm đường đi ngắn nhất từ một đỉnh với trọng số cạnh không âm.'
        ],
        notes: 'Phân biệt rõ trường hợp dùng ma trận kề (đồ thị dày) và danh sách kề (đồ thị thưa).'
      },
      {
        heading: 'Chương 5: Tổng kết Trọng tâm Ôn thi Cuối kỳ CNTT201',
        bullets: [
          'Bài tập cài đặt: Danh sách liên kết đơn quản lý sinh viên, Stack/Queue.',
          'Bài tập tự luận: Vẽ cây BST/AVL sau từng bước thêm và xóa khóa.',
          'Mô phỏng tay các bước chạy thuật toán Quick Sort, Heap Sort, BFS, DFS và Dijkstra.',
          'Kiểm tra kỹ điều kiện dừng của hàm đệ quy và quản lý con trỏ tránh rò rỉ bộ nhớ.'
        ],
        notes: 'Ôn kỹ dạng bài vẽ cây AVL khi thêm dãy 7-8 số nguyên.'
      }
    ]
  },
  {
    relPath: '/uploads/documents/2026/12/slide_java_oop_cntt204.pptx',
    courseCode: 'CNTT204',
    typeCode: 'SLIDE',
    authorEmail: 'sv2.24cntt1@ued.udn.vn',
    title: 'Slide Lập trình Hướng đối tượng Java (4 Tính chất OOP & Collection)',
    description: 'Bài giảng chi tiết về Class/Object, Đóng gói, Kế thừa, Đa hình, Interface và xử lý ngoại lệ trong Java.',
    status: 'APPROVED',
    views: 156,
    downloads: 79,
    tags: ['slide-pptx', 'java-oop'],
    coverTitle: 'LẬP TRÌNH HƯỚNG ĐỐI TƯỢNG VỚI JAVA\nNỀN TẢNG OOP & COLLECTIONS FRAMEWORK',
    subtitle: 'Encapsulation • Inheritance • Polymorphism • Abstraction • Exception Handling',
    slides: [
      {
        heading: '1. Lớp (Class), Đối tượng (Object) & Đóng gói',
        bullets: [
          'Class là bản thiết kế định nghĩa thuộc tính (fields) và hành vi (methods); Object là thể hiện cụ thể.',
          'Tính đóng gói (Encapsulation): Ẩn dữ liệu bằng từ khóa private, cung cấp getter/setter hợp lệ hóa.',
          'Constructor dùng để khởi tạo trạng thái ban đầu; hỗ trợ nạp chồng (Overloading) nhiều constructor.',
          'Từ khóa this tham chiếu tới chính đối tượng hiện tại đang gọi phương thức.'
        ],
        notes: 'Luôn kiểm tra dữ liệu đầu vào trong setter để đảm bảo tính toàn vẹn đối tượng.'
      },
      {
        heading: '2. Kế thừa (Inheritance) & Đa hình (Polymorphism)',
        bullets: [
          'Java hỗ trợ đơn kế thừa lớp thông qua từ khóa extends; lớp con kế thừa thuộc tính và phương thức protected/public.',
          'Ghi đè phương thức (@Override): Lớp con định nghĩa lại hành vi của lớp cha với cùng chữ ký.',
          'Đa hình lúc chạy (Runtime Polymorphism): Biến kiểu lớp cha có thể tham chiếu tới đối tượng lớp con.',
          'Từ khóa super dùng để gọi constructor hoặc phương thức của lớp cha trực tiếp.'
        ],
        notes: 'Phân biệt rõ Overloading (cùng tên, khác tham số) và Overriding (ghi đè ở lớp con).'
      },
      {
        heading: '3. Trừu tượng hóa: Abstract Class vs Interface',
        bullets: [
          'Abstract Class có thể chứa cả phương thức trừu tượng lẫn phương thức đã cài đặt và thuộc tính trạng thái.',
          'Interface định nghĩa hợp đồng hành vi (contract); một lớp có thể implements nhiều Interface.',
          'Từ Java 8+, Interface hỗ trợ thêm default method và static method.',
          'Nguyên tắc thiết kế: Lập trình hướng tới Interface thay vì gắn chặt vào cài đặt cụ thể.'
        ],
        table: [
          [{ text: 'Tiêu chí', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }, { text: 'Abstract Class', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }, { text: 'Interface', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }],
          ['Kế thừa', 'Đơn kế thừa', 'Đa cài đặt'],
          ['Thuộc tính', 'Mọi phạm vi', 'public static final'],
          ['Constructor', 'Có', 'Không'],
          ['Mục đích', 'Quan hệ IS-A', 'Khả năng CAN-DO']
        ],
        notes: 'Lấy ví dụ lớp Shape (abstract) và interface Drawable / Comparable.'
      },
      {
        heading: '4. Java Collections Framework & Xử lý Ngoại lệ',
        bullets: [
          'List (ArrayList, LinkedList): Lưu trữ có thứ tự, cho phép phần tử trùng lặp.',
          'Set (HashSet, TreeSet): Không chứa phần tử trùng lặp; Map (HashMap, TreeMap): Cặp Key-Value.',
          'Xử lý ngoại lệ bằng try - catch - finally; phân biệt Checked Exception và Unchecked Exception.',
          'Sử dụng try-with-resources để tự động đóng luồng đọc/ghi tệp (AutoCloseable).'
        ],
        notes: 'HashMap cho phép tìm kiếm theo khóa với độ phức tạp trung bình O(1).'
      },
      {
        heading: '5. Quy ước Viết mã Sạch & Bài tập Thực hành',
        bullets: [
          'Đặt tên Class theo PascalCase (SinhVien), biến/hàm theo camelCase (tinhDiemTrungBinh).',
          'Ghi đè equals(), hashCode() và toString() khi lưu đối tượng vào HashSet hoặc HashMap.',
          'Bài tập mẫu: Xây dựng hệ thống quản lý Học liệu / Sinh viên sử dụng ArrayList và File I/O.',
          'Áp dụng nguyên lý SOLID cơ bản để tách lớp Model, Service và giao diện nhập xuất.'
        ],
        notes: 'Sinh viên thực hành bài tập quản lý thư viện sách trong 2 tuần.'
      }
    ]
  },
  {
    relPath: '/uploads/documents/2026/12/slide_mang_may_tinh_cntt210.pptx',
    courseCode: 'CNTT210',
    typeCode: 'SLIDE',
    authorEmail: 'sv4.24cntt2@ued.udn.vn',
    title: 'Slide Mạng Máy tính (Mô hình OSI, TCP/IP & Chia địa chỉ IP Subnet)',
    description: 'Tổng hợp kiến thức trọng tâm 7 tầng OSI, bộ giao thức TCP/IP, bắt tay 3 bước và bài tập chia mạng con Subnetting.',
    status: 'APPROVED',
    views: 138,
    downloads: 64,
    tags: ['slide-pptx', 'mang-may-tinh'],
    coverTitle: 'MẠNG MÁY TÍNH & TRUYỀN THÔNG DỮ LIỆU\nMÔ HÌNH OSI, TCP/IP & SUBNETTING',
    subtitle: '7 Tầng OSI • Tầng Giao vận TCP/UDP • Định tuyến IPv4 • DNS & HTTP/HTTPS',
    slides: [
      {
        heading: '1. So sánh Mô hình Tham chiếu OSI và TCP/IP',
        bullets: [
          'Mô hình OSI gồm 7 tầng: Physical, Data Link, Network, Transport, Session, Presentation, Application.',
          'Mô hình TCP/IP thực tế gồm 4 tầng (hoặc 5 tầng lai): Truy nhập mạng, Internet, Giao vận, Ứng dụng.',
          'Quá trình đóng gói (Encapsulation) đi từ trên xuống: Data -> Segment -> Packet -> Frame -> Bit.',
          'Switch hoạt động ở tầng 2 (địa chỉ MAC); Router hoạt động ở tầng 3 (địa chỉ IP).'
        ],
        table: [
          [{ text: 'Tầng', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }, { text: 'Đơn vị PDU', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }, { text: 'Giao thức / Thiết bị', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }],
          ['Ứng dụng', 'Data', 'HTTP, DNS, SMTP'],
          ['Giao vận', 'Segment', 'TCP, UDP'],
          ['Mạng', 'Packet', 'IPv4, ICMP, Router'],
          ['Liên kết', 'Frame', 'Ethernet, Switch']
        ],
        notes: 'Nhớ thứ tự PDU: Data - Segment - Packet - Frame - Bit.'
      },
      {
        heading: '2. Giao thức Giao vận TCP và UDP',
        bullets: [
          'TCP: Hướng kết nối, thiết lập bằng bắt tay 3 bước (SYN -> SYN-ACK -> ACK), đảm bảo tin cậy.',
          'TCP hỗ trợ điều khiển luồng (Sliding Window) và điều khiển tắc nghẽn mạng.',
          'UDP: Không kết nối, gói tin nhẹ (header 8 bytes), độ trễ thấp nhưng không đảm bảo thứ tự.',
          'Ứng dụng thực tế: Web/Email/SSH dùng TCP; Video Call, DNS query, Streaming game dùng UDP.'
        ],
        notes: 'Giải thích rõ port phổ biến: HTTP (80), HTTPS (443), SSH (22), DNS (53), MySQL (3306).'
      },
      {
        heading: '3. Địa chỉ IPv4 & Kỹ thuật Chia mạng con (Subnetting)',
        bullets: [
          'Địa chỉ IPv4 dài 32 bit chia thành 4 octet, gồm phần Network ID và Host ID.',
          'Ký pháp CIDR (ví dụ 192.168.10.0/26): 26 bit mạng, còn lại 32 - 26 = 6 bit host.',
          'Số lượng địa chỉ host khả dụng trên mỗi mạng con = 2^(số bit host) - 2.',
          'Địa chỉ đầu tiên là Network Address, địa chỉ cuối cùng là Broadcast Address (không gán cho máy).'
        ],
        notes: 'Với /26: 2^6 - 2 = 62 host khả dụng, bước nhảy block size = 64.'
      },
      {
        heading: '4. Ví dụ Chia Subnet theo Yêu cầu VLSM',
        bullets: [
          'Cho dải 192.168.1.0/24 cần chia cho: Phòng Lab (50 máy), Phòng GV (25 máy), Phòng Server (10 máy).',
          'Ưu tiên chia từ mạng lớn nhất trước (VLSM): Phòng Lab cần /26 (62 host): 192.168.1.0/26.',
          'Phòng GV cần /27 (30 host): 192.168.1.64/27 (dải host .65 đến .94, broadcast .95).',
          'Phòng Server cần /28 (14 host): 192.168.1.96/28 (dải host .97 đến .110, broadcast .111).'
        ],
        notes: 'VLSM giúp tiết kiệm địa chỉ IP so với chia đều cố định FLSM.'
      },
      {
        heading: '5. Giao thức Tầng Ứng dụng: DNS, DHCP & HTTP/HTTPS',
        bullets: [
          'DHCP tự động cấp phát IP, Subnet Mask, Default Gateway và DNS Server cho máy trạm (DORA).',
          'DNS phân giải tên miền (ued.udn.vn) thành địa chỉ IP tương ứng qua hệ thống phân cấp.',
          'HTTP truyền dữ liệu dạng rõ; HTTPS bổ sung tầng mã hóa TLS/SSL bảo vệ toàn vẹn và bí mật.',
          'Thực hành kiểm tra mạng bằng lệnh ping, tracert, nslookup, ipconfig và phân tích gói tin Wireshark.'
        ],
        notes: 'Quy trình DHCP 4 bước: Discover - Offer - Request - Acknowledge.'
      }
    ]
  },
  {
    relPath: '/uploads/documents/2026/12/slide_hqt_csdl_cntt305.pptx',
    courseCode: 'CNTT305',
    typeCode: 'SLIDE',
    authorEmail: 'sv7.23cntt1@ued.udn.vn',
    title: 'Slide Hệ quản trị CSDL (Chỉ mục B-Tree, Giao dịch ACID & Tối ưu SQL)',
    description: 'Slide tóm tắt cơ chế lưu trữ, chỉ mục B+Tree, quản lý đồng thời giao dịch ACID và phân tích kế hoạch thực thi EXPLAIN.',
    status: 'APPROVED',
    views: 162,
    downloads: 88,
    tags: ['slide-pptx', 'mysql'],
    coverTitle: 'HỆ QUẢN TRỊ CƠ SỞ DỮ LIỆU\nCHỈ MỤC, GIAO DỊCH ACID & TỐI ƯU SQL',
    subtitle: 'Index B+Tree • Transaction ACID • Isolation Levels • Stored Procedure & Trigger',
    slides: [
      {
        heading: '1. Chỉ mục (Index) và Cấu trúc Cây B+Tree trong MySQL',
        bullets: [
          'Index giúp tăng tốc độ truy vấn SELECT từ quét toàn bảng O(N) xuống tìm kiếm cây O(log N).',
          'InnoDB dùng Clustered Index cho Khóa chính (PRIMARY KEY), lưu trực tiếp bản ghi tại nút lá.',
          'Secondary Index lưu khóa chỉ mục kèm con trỏ trỏ về Khóa chính.',
          'Không nên tạo Index tràn lan vì làm chậm thao tác INSERT, UPDATE, DELETE và tốn dung lượng.'
        ],
        notes: 'Giải thích quy tắc cột trái nhất (Leftmost Prefix) cho Composite Index (a, b, c).'
      },
      {
        heading: '2. Giao dịch (Transaction) & 4 Tính chất ACID',
        bullets: [
          'Atomicity (Nguyên tử): Toàn bộ lệnh trong giao dịch hoặc thành công hết, hoặc ROLLBACK toàn bộ.',
          'Consistency (Nhất quán): Dữ liệu luôn chuyển từ trạng thái hợp lệ này sang trạng thái hợp lệ khác.',
          'Isolation (Cô lập): Các giao dịch chạy đồng thời không can thiệp sai lệch lẫn nhau.',
          'Durability (Bền vững): Khi đã COMMIT, thay đổi được ghi bền vững vào đĩa qua Redo Log.'
        ],
        notes: 'Liên hệ thực tế với transaction tạo tài khoản và hồ sơ sinh viên trong UED DocShare.'
      },
      {
        heading: '3. Các Mức Cô lập (Isolation Levels) & Hiện tượng Xung đột',
        bullets: [
          '3 hiện tượng đọc lỗi đồng thời: Dirty Read, Non-Repeatable Read và Phantom Read.',
          'READ UNCOMMITTED: Nhanh nhất nhưng có thể xảy ra Dirty Read.',
          'READ COMMITTED: Tránh được Dirty Read; REPEATABLE READ (mặc định MySQL InnoDB): Tránh Non-Repeatable Read.',
          'SERIALIZABLE: Cô lập nghiêm ngặt nhất nhưng dễ gây khóa chờ (Lock contention).'
        ],
        table: [
          [{ text: 'Mức cô lập', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }, { text: 'Dirty Read', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }, { text: 'Phantom', options: { bold: true, fill: '0D47A1', color: 'FFFFFF' } }],
          ['Read Uncommitted', 'Có thể', 'Có thể'],
          ['Read Committed', 'Không', 'Có thể'],
          ['Repeatable Read', 'Không', 'InnoDB khóa gap'],
          ['Serializable', 'Không', 'Không']
        ],
        notes: 'MySQL InnoDB sử dụng cơ chế MVCC + Next-Key Lock ở mức Repeatable Read.'
      },
      {
        heading: '4. Stored Procedure, Function và Trigger',
        bullets: [
          'Stored Procedure đóng gói luồng xử lý SQL phức tạp trên máy chủ DB, hỗ trợ tham số IN/OUT.',
          'Trigger tự động kích hoạt BEFORE hoặc AFTER các sự kiện INSERT, UPDATE, DELETE trên bảng.',
          'Ví dụ: Trigger tự động cập nhật điểm đánh giá trung bình khi có đánh giá mới trong TB_DANH_GIA.',
          'Lưu ý tránh lạm dụng Trigger phức tạp gây khó gỡ lỗi và vòng lặp đệ quy.'
        ],
        notes: 'So sánh dùng Transaction trong tầng Model với Trigger trong CSDL.'
      },
      {
        heading: '5. Kinh nghiệm Tối ưu Truy vấn SQL với EXPLAIN',
        bullets: [
          'Luôn kiểm tra EXPLAIN trước câu truy vấn lớn để tránh type = ALL (Full Table Scan).',
          'Hạn chế SELECT *, chỉ lấy các cột cần thiết và tận dụng Covering Index.',
          'Tránh bọc hàm lên cột đã đánh Index trong WHERE (ví dụ YEAR(ngay_dang) = 2026 -> dùng khoảng BETWEEN).',
          'Sử dụng Prepared Statement / Parameterized Query để tái sử dụng kế hoạch thực thi và chống SQL Injection.'
        ],
        notes: 'Câu query trong documentModel.js luôn dùng dấu ? (Parameterized Query) của mysql2.'
      }
    ]
  },
  {
    relPath: '/uploads/documents/2026/12/slide_web_mvc_nodejs_cntt315.pptx',
    courseCode: 'CNTT315',
    typeCode: 'SLIDE',
    authorEmail: 'sv13.24cntt1@ued.udn.vn',
    title: 'Slide Phát triển Ứng dụng Web MVC với Node.js, Express & EJS',
    description: 'Kiến trúc MVC thực chiến cho đồ án UED DocShare: Routing, Middleware, Multer Upload, Session Auth và MySQL2 Pool.',
    status: 'APPROVED',
    views: 215,
    downloads: 114,
    tags: ['slide-pptx', 'nodejs-mvc', 'mysql'],
    coverTitle: 'PHÁT TRIỂN ỨNG DỤNG WEB MVC\nVỚI NODE.JS, EXPRESS, EJS & MYSQL',
    subtitle: 'Kiến trúc MVC • Middleware Xác thực • Upload Multer • Bảo mật Ứng dụng Web',
    slides: [
      {
        heading: '1. Kiến trúc Model – View – Controller (MVC) trong Express',
        bullets: [
          'Routes: Tiếp nhận HTTP Request (GET, POST) và ánh xạ về Controller tương ứng.',
          'Controllers: Kiểm tra dữ liệu đầu vào, phân quyền, điều phối Model và trả về View hoặc JSON.',
          'Models: Thực thi câu truy vấn SQL, quản lý Connection Pool và giao dịch Transaction.',
          'Views (EJS): Kết xuất HTML động ở phía máy chủ kết hợp Bootstrap 5 cho giao diện đáp ứng.'
        ],
        notes: 'Liên hệ trực tiếp với cấu trúc thư mục controllers/, models/, views/, routes/ của UED DocShare.'
      },
      {
        heading: '2. Luồng Xử lý Middleware & Phân quyền RBAC',
        bullets: [
          'Middleware chạy tuần tự qua req, res, next() trước khi tới hàm xử lý chính của Route.',
          'attachUserToViews: Đưa currentUser và flash message vào res.locals cho toàn bộ file EJS.',
          'requireAuth: Chặn khách chưa đăng nhập truy cập trang upload hoặc tủ sách cá nhân.',
          'requireStaff: Chỉ cho phép vai trò ADMIN hoặc MODERATOR truy cập bảng kiểm duyệt /admin.'
        ],
        notes: 'Phân quyền phải kiểm tra cả trên giao diện lẫn ở tầng backend Controller/Route.'
      },
      {
        heading: '3. Tải tệp lên An toàn với Multer & Xem trước Trình duyệt',
        bullets: [
          'Cấu hình Multer diskStorage để đổi tên tệp an toàn (timestamp + random) tránh ghi đè và path traversal.',
          'Lọc đuôi tệp hợp lệ (.pdf, .pptx, .docx, .zip...) và giới hạn dung lượng 25MB khớp ràng buộc SQL.',
          'Bảo vệ tệp chưa duyệt (PENDING/REJECTED) bằng route /documents/:id/file có kiểm tra quyền.',
          'Tích hợp xem trực tiếp PDF (iframe) và Slide PPTX (pptx-preview + trích xuất outline JSZip).'
        ],
        notes: 'Nếu DB lưu thất bại sau khi Multer ghi tệp, phải xóa tệp tạm để tránh rác ổ đĩa.'
      },
      {
        heading: '4. Bảo mật Xác thực & Phòng chống Lỗ hổng Cơ bản',
        bullets: [
          'Băm mật khẩu với thuật toán có muối (scrypt hoặc bcrypt), không bao giờ lưu mật khẩu dạng rõ.',
          'Khóa tạm thời tài khoản sau 5 lần đăng nhập sai liên tiếp (so_lan_sai, khoa_den_luc).',
          'Chống SQL Injection triệt để bằng Parameterized Query (?) trong thư viện mysql2.',
          'Chống XSS bằng cú pháp thoát ký tự <%= ... %> của EJS; cấu hình cookie HttpOnly & SameSite.'
        ],
        notes: 'Phân biệt <%= %> (escape HTML an toàn) và <%- %> (render HTML thô, chỉ dùng cho partial).'
      },
      {
        heading: '5. Quy trình Kiểm thử & Triển khai Đồ án Web',
        bullets: [
          'Kiểm thử chức năng: Đăng ký SV, Đăng nhập phân quyền, Tìm kiếm lọc đa điều kiện, Upload & Duyệt bài.',
          'Kiểm thử bảo mật: Thử truy cập /admin bằng tài khoản SV, thử mở tài liệu PENDING từ tài khoản khác.',
          'Quản lý cấu hình nhạy cảm qua biến môi trường .env (DB_PASSWORD, SESSION_SECRET).',
          'Đóng gói script khởi tạo SQL + seed dữ liệu mẫu giúp giảng viên chấm bài chạy nhanh trên mọi máy.'
        ],
        notes: 'Nhắc sinh viên luôn kiểm tra log terminal và console trình duyệt khi demo.'
      }
    ]
  }
];

const PDF_SPECS = [
  {
    relPath: '/uploads/documents/2026/12/de_thi_hqt_csdl_cntt305.pdf',
    courseCode: 'CNTT305',
    typeCode: 'DE_THI',
    authorEmail: 'sv9.22cntt1@ued.udn.vn',
    title: 'Bộ Đề thi Cuối kỳ Hệ quản trị Cơ sở dữ liệu (SQL, Trigger, Procedure) kèm Đáp án',
    description: 'Đề thi mẫu học kỳ I kèm hướng dẫn giải chi tiết các câu hỏi truy vấn nâng cao, Trigger và Stored Procedure MySQL.',
    status: 'APPROVED',
    views: 198,
    downloads: 105,
    tags: ['mysql', 'on-thi-cuoi-ky'],
    layout: 'portrait',
    pages: (doc) => {
      drawPdfHeaderFooter(doc, 'CNTT305', 'ĐỀ THI CUỐI KỲ HỆ QUẢN TRỊ CƠ SỞ DỮ LIỆU', 1, 2);
      drawPdfSections(doc, [
        {
          heading: 'CẤU TRÚC ĐỀ THI MẪU — THỜI GIAN: 90 PHÚT',
          points: [
            'Lược đồ cho trước: SINHVIEN(MaSV, HoTen, Lop), HOCPHAN(MaHP, TenHP, SoTC), DANGKY(MaSV, MaHP, HocKy, Diem).',
            'Câu 1 (2.5 điểm): Viết câu lệnh SQL tạo bảng kèm ràng buộc CHECK (Diem BETWEEN 0 AND 10) và khóa ngoại CASCADE.',
            'Câu 2 (2.5 điểm): Tìm sinh viên đạt điểm trung bình tích lũy >= 8.0 và đã đăng ký ít nhất 3 học phần.',
            'Câu 3 (2.5 điểm): Viết Stored Procedure sp_ThongKeHocPhan(IN p_MaHP VARCHAR(20)) trả về số lượng SV qua môn.',
            'Câu 4 (2.5 điểm): Viết Trigger kiểm tra không cho phép một sinh viên đăng ký quá 24 tín chỉ trong cùng một học kỳ.'
          ]
        }
      ], 75);

      doc.addPage();
      drawPdfHeaderFooter(doc, 'CNTT305', 'HƯỚNG DẪN GIẢI CHI TIẾT CÂU 2, 3, 4', 2, 2);
      drawPdfSections(doc, [
        {
          heading: 'ĐÁP ÁN THAM KHẢO CHI TIẾT',
          points: [
            'Câu 2: SELECT sv.MaSV, sv.HoTen, AVG(dk.Diem) AS DTB FROM SINHVIEN sv JOIN DANGKY dk ON sv.MaSV = dk.MaSV GROUP BY sv.MaSV, sv.HoTen HAVING COUNT(*) >= 3 AND AVG(dk.Diem) >= 8.0;',
            'Câu 3: Dùng COUNT(CASE WHEN Diem >= 4.0 THEN 1 END) trong Stored Procedure kết hợp tham số IN p_MaHP.',
            'Câu 4: Sử dụng BEFORE INSERT TRIGGER, tính SUM(hp.SoTC) của sinh viên trong HocKy mới; nếu vượt 24 gọi SIGNAL SQLSTATE "45000".',
            'Lưu ý chấm điểm: Sinh viên phải đánh Index trên khóa ngoại MaHP và sử dụng đúng kiểu dữ liệu DECIMAL(4,2) cho điểm.'
          ]
        }
      ], 75);
    }
  },
  {
    relPath: '/uploads/documents/2026/12/ngan_hang_bai_tap_ctdl_cntt201.pdf',
    courseCode: 'CNTT201',
    typeCode: 'BAI_TAP',
    authorEmail: 'sv3.24cntt1@ued.udn.vn',
    title: 'Ngân hàng Bài tập Thực hành Cấu trúc Dữ liệu & Giải thuật (Kèm lời giải)',
    description: 'Tuyển tập 15 bài tập thực hành từ cơ bản đến nâng cao về Linked List, Stack, Queue, Cây BST và sắp xếp.',
    status: 'APPROVED',
    views: 147,
    downloads: 76,
    tags: ['ctdl-gt'],
    layout: 'portrait',
    pages: (doc) => {
      drawPdfHeaderFooter(doc, 'CNTT201', 'BÀI TẬP THỰC HÀNH CẤU TRÚC DỮ LIỆU & GIẢI THUẬT', 1, 2);
      drawPdfSections(doc, [
        {
          heading: 'PHẦN A: DANH SÁCH LIÊN KẾT & NGĂN XẾP',
          points: [
            'Bài 1: Cài đặt danh sách liên kết đơn lưu thông tin Học liệu (Mã, Tên, Số lượt tải) và sắp xếp giảm dần theo lượt tải.',
            'Bài 2: Dùng Stack kiểm tra tính cân bằng của chuỗi ngoặc (), [], {} trong biểu thức toán học.',
            'Bài 3: Cài đặt thuật toán tính giá trị biểu thức hậu tố (Reverse Polish Notation) bằng Stack.'
          ]
        },
        {
          heading: 'PHẦN B: CÂY NHỊ PHÂN TÌM KIẾM & ĐỒ THỊ',
          points: [
            'Bài 4: Cho dãy khóa {45, 20, 65, 10, 30, 55, 80, 25}. Dựng cây BST và thực hiện xóa nút 20 theo quy tắc thế mạng.',
            'Bài 5: Viết hàm đếm số nút lá và tính chiều cao của cây nhị phân bằng đệ quy.',
            'Bài 6: Cài đặt thuật toán BFS tìm đường đi ngắn nhất từ đỉnh S đến đỉnh T trên đồ thị vô hướng.'
          ]
        }
      ], 75);

      doc.addPage();
      drawPdfHeaderFooter(doc, 'CNTT201', 'GỢI Ý CÀI ĐẶT VÀ PHÂN TÍCH ĐỘ PHỨC TẠP', 2, 2);
      drawPdfSections(doc, [
        {
          heading: 'GỢI Ý LỜI GIẢI TRỌNG TÂM',
          points: [
            'Bài 2: Gặp ngoặc mở thì push vào Stack; gặp ngoặc đóng kiểm tra Stack rỗng hoặc đỉnh không khớp thì trả về false. Kết thúc kiểm tra Stack phải rỗng.',
            'Bài 4: Khi xóa nút 20 (có 2 con là 10 và 30), thay thế bằng phần tử nhỏ nhất của cây con phải (25) hoặc lớn nhất của cây con trái (10).',
            'Bài 5: Chiều cao cây rỗng = 0; node != null -> 1 + max(height(left), height(right)). Độ phức tạp O(N).'
          ]
        }
      ], 75);
    }
  },
  {
    relPath: '/uploads/documents/2026/12/slide_cong_nghe_phan_mem_cntt308.pdf',
    courseCode: 'CNTT308',
    typeCode: 'SLIDE',
    authorEmail: 'sv10.22cntt1@ued.udn.vn',
    title: 'Slide Bài giảng Công nghệ Phần mềm (Agile/Scrum & Kiểm thử phần mềm)',
    description: 'Tóm tắt quy trình phát triển phần mềm linh hoạt Scrum, viết User Story và kỹ thuật kiểm thử hộp đen / hộp trắng.',
    status: 'APPROVED',
    views: 119,
    downloads: 54,
    tags: ['on-thi-cuoi-ky'],
    layout: 'landscape',
    pages: (doc) => {
      drawPdfHeaderFooter(doc, 'CNTT308', 'BÀI GIẢNG CÔNG NGHỆ PHẦN MỀM & KIỂM THỬ', 1, 2);
      drawPdfSections(doc, [
        {
          heading: '1. QUY TRÌNH PHÁT TRIỂN LINH HOẠT AGILE / SCRUM',
          points: [
            '3 vai trò trong Scrum: Product Owner (quản lý Backlog), Scrum Master (điều phối), Development Team.',
            'Chu kỳ Sprint kéo dài 1–4 tuần, kết thúc bằng sản phẩm có khả năng bàn giao (Increment).',
            '4 sự kiện chính: Sprint Planning, Daily Stand-up (15 phút), Sprint Review và Sprint Retrospective.'
          ]
        },
        {
          heading: '2. ĐẶC TẢ YÊU CẦU BẰNG USER STORY & TIÊU CHÍ INVEST',
          points: [
            'Mẫu chuẩn: "Với vai trò [Người dùng], tôi muốn [Chức năng], để [Giá trị mang lại]".',
            'Tiêu chí INVEST: Independent, Negotiable, Valuable, Estimable, Small, Testable.'
          ]
        }
      ], 78);

      doc.addPage();
      drawPdfHeaderFooter(doc, 'CNTT308', 'KỸ THUẬT KIỂM THỬ PHẦN MỀM', 2, 2);
      drawPdfSections(doc, [
        {
          heading: '3. KIỂM THỬ HỘP ĐEN (BLACK-BOX) & HỘP TRẮNG (WHITE-BOX)',
          points: [
            'Black-box: Phân vùng tương đương (Equivalence Partitioning) và Phân tích giá trị biên (Boundary Value Analysis).',
            'Ví dụ giá trị biên: Với dung lượng tệp tối đa 25MB -> kiểm thử các biên 0 byte, 1 byte, 25MB và 25MB + 1 byte.',
            'White-box: Kiểm thử độ phủ câu lệnh, độ phủ nhánh và độ phức tạp Cyclomatic McCabe V(G) = E - N + 2.'
          ]
        }
      ], 78);
    }
  },
  {
    relPath: '/uploads/documents/2026/12/de_cuong_on_tap_pttkhttt_cntt301.pdf',
    courseCode: 'CNTT301',
    typeCode: 'TAI_LIEU_ON',
    authorEmail: 'sv5.24cntt2@ued.udn.vn',
    title: 'Đề cương Ôn tập Trọng tâm Phân tích & Thiết kế Hệ thống Thông tin',
    description: 'Hệ thống hóa toàn bộ câu hỏi lý thuyết và bài tập vẽ sơ đồ Use Case, DFD, Sequence và chuẩn hóa CSDL 3NF.',
    status: 'APPROVED',
    views: 175,
    downloads: 96,
    tags: ['erd', 'on-thi-cuoi-ky'],
    layout: 'portrait',
    pages: (doc) => {
      drawPdfHeaderFooter(doc, 'CNTT301', 'ĐỀ CƯƠNG ÔN TẬP PHÂN TÍCH & THIẾT KẾ HTTT', 1, 2);
      drawPdfSections(doc, [
        {
          heading: 'TRỌNG TÂM 1: MÔ HÌNH HÓA NGHIỆP VỤ & USE CASE',
          points: [
            'Phân biệt quan hệ <<include>> (bắt buộc gọi) và <<extend>> (mở rộng có điều kiện) trong biểu đồ Use Case.',
            'Đặc tả Use Case đầy đủ gồm: Tác nhân, Tiền điều kiện, Luồng sự kiện chính, Luồng rẽ nhánh và Hậu điều kiện.',
            'Biểu đồ DFD mức ngữ cảnh chỉ có duy nhất 1 tiến trình trung tâm biểu diễn toàn hệ thống.'
          ]
        },
        {
          heading: 'TRỌNG TÂM 2: CHUYỂN ĐỔI ERD SANG LƯỢC ĐỒ QUAN HỆ & 3NF',
          points: [
            'Quan hệ 1–N: Đem khóa chính của bảng phía 1 sang làm khóa ngoại ở bảng phía N.',
            'Quan hệ N–N: Tách thành bảng trung gian chứa cặp khóa chính của 2 bảng (ví dụ TB_TAI_LIEU_THE).',
            'Kiểm tra dạng chuẩn 3NF: Mọi thuộc tính không khóa phải phụ thuộc trực tiếp vào khóa chính, không phụ thuộc bắc cầu.'
          ]
        }
      ], 75);

      doc.addPage();
      drawPdfHeaderFooter(doc, 'CNTT301', 'BỘ CÂU HỎI ÔN TẬP TỰ LUẬN THAM KHẢO', 2, 2);
      drawPdfSections(doc, [
        {
          heading: 'CÂU HỎI TỰ LUẬN THƯỜNG GẶP',
          points: [
            'Câu 1: Thiết kế ERD cho hệ thống chia sẻ học liệu sinh viên gồm Sinh viên, Học phần, Tài liệu, Bình luận và Đánh giá.',
            'Câu 2: Lập ma trận CRUD giữa các tiến trình nghiệp vụ (Upload, Duyệt bài, Tìm kiếm, Xóa) và các thực thể dữ liệu.',
            'Câu 3: Vẽ biểu đồ Tuần tự (Sequence Diagram) cho ca sử dụng "Sinh viên tải lên tài liệu học phần".'
          ]
        }
      ], 75);
    }
  },
  {
    relPath: '/uploads/documents/2026/12/do_an_web_docshare_cntt315.pdf',
    courseCode: 'CNTT315',
    typeCode: 'DO_AN',
    authorEmail: 'sv13.24cntt1@ued.udn.vn',
    title: 'Báo cáo Đồ án Học phần: Xây dựng Hệ thống Chia sẻ Học liệu UED DocShare',
    description: 'Báo cáo đồ án mẫu hoàn chỉnh trình bày phân tích bài toán, thiết kế 20 bảng MySQL, kiến trúc MVC và kết quả triển khai.',
    status: 'APPROVED',
    views: 210,
    downloads: 118,
    tags: ['nodejs-mvc', 'mysql', 'erd'],
    layout: 'portrait',
    pages: (doc) => {
      drawPdfHeaderFooter(doc, 'CNTT315', 'BÁO CÁO ĐỒ ÁN MÔN HỌC — HỆ THỐNG UED DOCSHARE', 1, 2);
      drawPdfSections(doc, [
        {
          heading: 'CHƯƠNG 1: ĐẶT VẤN ĐỀ & MỤC TIÊU ĐỒ ÁN',
          points: [
            'Sinh viên Khoa CNTT UED thường chia sẻ slide, đề thi qua nhóm chat rời rạc, khó tìm kiếm theo học phần và dễ thất lạc.',
            'Mục tiêu: Xây dựng cổng học liệu tập trung phân loại theo Học kỳ, Học phần, Loại tài liệu, hỗ trợ đọc trực tiếp PDF và PPTX.',
            'Phân quyền 3 vai trò: Sinh viên (STUDENT), Kiểm duyệt viên (MODERATOR) và Quản trị viên (ADMIN).'
          ]
        },
        {
          heading: 'CHƯƠNG 2: THIẾT KẾ KIẾN TRÚC & CƠ SỞ DỮ LIỆU',
          points: [
            'Ngôn ngữ & Framework: Node.js + Express.js + EJS + Bootstrap 5 theo chuẩn MVC.',
            'CSDL MySQL 8.0 gồm 20 bảng chuẩn hóa 3NF (TB_TAI_KHOAN, TB_HO_SO_SINH_VIEN, TB_HOC_PHAN, TB_TAI_LIEU, TB_TU_SACH_CA_NHAN...).',
            'Tích hợp trích xuất nội dung Slide PowerPoint (.pptx) và trình chiếu trực tuyến ngay trên trình duyệt.'
          ]
        }
      ], 75);

      doc.addPage();
      drawPdfHeaderFooter(doc, 'CNTT315', 'CHƯƠNG 3: KẾT QUẢ TRIỂN KHAI & HƯỚNG PHÁT TRIỂN', 2, 2);
      drawPdfSections(doc, [
        {
          heading: 'KẾT QUẢ ĐẠT ĐƯỢC & KẾ HOẠCH MỞ RỘNG',
          points: [
            'Hoàn thiện đầy đủ luồng nghiệp vụ: Đăng ký/Đăng nhập, Tìm kiếm đa bộ lọc, Đọc trực tuyến PDF/PPTX, Đánh giá 5 sao, Bình luận.',
            'Bổ sung tính năng Tủ sách cá nhân kèm ghi chú ôn tập và trang Quản trị kiểm duyệt tài liệu, khóa/mở khóa tài khoản.',
            'Hướng phát triển: Tích hợp tìm kiếm ngữ nghĩa AI, xuất chứng chỉ đóng góp học liệu tích cực cho sinh viên Khoa.'
          ]
        }
      ], 75);
    }
  },
  {
    relPath: '/uploads/documents/2026/12/slide_ai_hoc_may_cntt320.pdf',
    courseCode: 'CNTT320',
    typeCode: 'SLIDE',
    authorEmail: 'sv8.23cntt2@ued.udn.vn',
    title: 'Slide Nhập môn Trí tuệ Nhân tạo & Học máy (A*, Decision Tree, KNN)',
    description: 'Tài liệu tổng hợp thuật toán tìm kiếm có thông tin A*, cây quyết định ID3 theo Entropy và phân lớp láng giềng gần KNN.',
    status: 'APPROVED',
    views: 131,
    downloads: 67,
    tags: ['machine-learning'],
    layout: 'landscape',
    pages: (doc) => {
      drawPdfHeaderFooter(doc, 'CNTT320', 'TRÍ TUỆ NHÂN TẠO & HỌC MÁY — TÌM KIẾM & PHÂN LỚP', 1, 2);
      drawPdfSections(doc, [
        {
          heading: '1. THUẬT TOÁN TÌM KIẾM HEURISTIC A*',
          points: [
            'Hàm đánh giá f(n) = g(n) + h(n), với g(n) là chi phí thực từ trạng thái đầu đến n, h(n) là ước lượng đến đích.',
            'Điều kiện để A* tìm ra lời giải tối ưu: h(n) chấp nhận được (admissible), tức h(n) <= h*(n) với mọi nút n.'
          ]
        },
        {
          heading: '2. THUẬT TOÁN CÂY QUYẾT ĐỊNH ID3 & K-NEAREST NEIGHBORS',
          points: [
            'ID3 chọn thuộc tính phân nhánh dựa trên Information Gain lớn nhất (giảm độ hỗn loạn Entropy).',
            'KNN phân lớp mẫu mới dựa vào đa số nhãn của K láng giềng gần nhất theo khoảng cách Euclidean hoặc Manhattan.'
          ]
        }
      ], 78);

      doc.addPage();
      drawPdfHeaderFooter(doc, 'CNTT320', 'ĐÁNH GIÁ MÔ HÌNH PHÂN LỚP (CONFUSION MATRIX)', 2, 2);
      drawPdfSections(doc, [
        {
          heading: '3. CÁC CHỈ SỐ ĐÁNH GIÁ MÔ HÌNH HỌC MÁY',
          points: [
            'Accuracy = (TP + TN) / (TP + TN + FP + FN); tuy nhiên dễ gây hiểu nhầm khi dữ liệu mất cân bằng.',
            'Precision = TP / (TP + FP); Recall = TP / (TP + FN); F1-Score = 2 * Precision * Recall / (Precision + Recall).',
            'Phòng tránh Overfitting bằng Cross-Validation (K-Fold), Regularization và tăng dữ liệu huấn luyện.'
          ]
        }
      ], 78);
    }
  },
  {
    relPath: '/uploads/documents/2026/12/tai_lieu_an_toan_thong_tin_cntt325.pdf',
    courseCode: 'CNTT325',
    typeCode: 'TAI_LIEU_ON',
    authorEmail: 'sv11.24spth1@ued.udn.vn',
    title: 'Tài liệu Ôn tập An toàn & Bảo mật Hệ thống Thông tin (AES, RSA & OWASP Top 10)',
    description: 'Tóm tắt mật mã học đối xứng, bất đối xứng RSA, chữ ký số và cách phòng chống các lỗ hổng web phổ biến OWASP Top 10.',
    status: 'APPROVED',
    views: 112,
    downloads: 58,
    tags: ['an-toan-thong-tin', 'on-thi-cuoi-ky'],
    layout: 'portrait',
    pages: (doc) => {
      drawPdfHeaderFooter(doc, 'CNTT325', 'AN TOÀN & BẢO MẬT HỆ THỐNG THÔNG TIN', 1, 1);
      drawPdfSections(doc, [
        {
          heading: '1. MẬT MÃ ĐỐI XỨNG (AES) VÀ BẤT ĐỐI XỨNG (RSA)',
          points: [
            'Mã hóa đối xứng (AES-128/256): Dùng chung 1 khóa bí mật, tốc độ rất nhanh, phù hợp mã hóa dữ liệu lớn.',
            'Mã hóa bất đối xứng (RSA): Cặp khóa Công khai (Public) và Bí mật (Private); bài toán tính d = e^(-1) mod phi(n).',
            'Hàm băm mật mã (SHA-256) và KDF (scrypt, bcrypt, Argon2) dùng để bảo vệ mật khẩu người dùng có kèm Salt ngẫu nhiên.'
          ]
        },
        {
          heading: '2. PHÒNG CHỐNG LỖ HỔNG WEB OWASP TOP 10',
          points: [
            'Broken Access Control: Luôn kiểm tra quyền sở hữu tài nguyên trên máy chủ (ví dụ chặn xem tài liệu PENDING trái phép).',
            'Injection (SQLi): Dùng Prepared Statement / Parameterized Query thay cho nối chuỗi SQL trực tiếp.',
            'XSS (Cross-Site Scripting): Thoát mã HTML đầu ra người dùng và thiết lập cờ HttpOnly cho Session Cookie.'
          ]
        }
      ], 75);
    }
  },
  {
    relPath: '/uploads/documents/2026/12/lab_thuc_hanh_hoc_may_cntt320.pdf',
    courseCode: 'CNTT320',
    typeCode: 'BAI_TAP',
    authorEmail: 'sv12.24spth1@ued.udn.vn',
    title: 'Bài tập Thực hành Lab 1–3: Tiền xử lý Dữ liệu & Phân lớp KNN bằng Python',
    description: 'Hướng dẫn thực hành Pandas, Scikit-learn xử lý dữ liệu khuyết thiếu, chuẩn hóa và huấn luyện mô hình KNN (đang chờ kiểm duyệt).',
    status: 'PENDING',
    views: 6,
    downloads: 1,
    tags: ['machine-learning'],
    layout: 'portrait',
    pages: (doc) => {
      drawPdfHeaderFooter(doc, 'CNTT320', 'BÀI TẬP LAB HỌC MÁY VỚI PYTHON & SCIKIT-LEARN', 1, 1);
      drawPdfSections(doc, [
        {
          heading: 'NỘI DUNG THỰC HÀNH LAB 1 – LAB 3',
          points: [
            'Lab 1: Đọc dữ liệu CSV bằng Pandas, xử lý giá trị NaN bằng SimpleImputer và mã hóa OneHotEncoder.',
            'Lab 2: Chia tập Train/Test theo tỷ lệ 80/20 (stratify=y), chuẩn hóa đặc trưng với StandardScaler.',
            'Lab 3: Huấn luyện KNeighborsClassifier với K = 3, 5, 7; vẽ ma trận nhầm lẫn và chọn K tối ưu bằng GridSearchCV.'
          ]
        }
      ], 75);
    }
  }
];

const DOCX_SPECS = [
  {
    relPath: '/uploads/documents/2026/12/huong_dan_thuc_hanh_oop_java_cntt204.docx',
    courseCode: 'CNTT204',
    typeCode: 'BAI_TAP',
    authorEmail: 'sv2.24cntt1@ued.udn.vn',
    title: 'Hướng dẫn Thực hành Lập trình Hướng đối tượng Java (Class, Interface & Collections)',
    description: 'Tài liệu Word (.docx) tổng hợp bài tập thực hành đóng gói, kế thừa, đa hình, phân biệt Abstract Class với Interface và Java Collections.',
    status: 'APPROVED',
    views: 138,
    downloads: 67,
    tags: ['java-oop', 'on-thi-cuoi-ky'],
    docHeading: 'HƯỚNG DẪN THỰC HÀNH LẬP TRÌNH HƯỚNG ĐỐI TƯỢNG JAVA',
    docSubtitle: 'Bài tập Class, Kế thừa, Đa hình, Interface & Collections Framework',
    sections: [
      {
        heading: '1. Mục tiêu buổi thực hành',
        intro: 'Sinh viên nắm vững cách thiết kế lớp đối tượng theo 4 tính chất OOP, viết mã sạch và xử lý ngoại lệ an toàn.',
        bullets: [
          'Áp dụng đóng gói (Encapsulation) với thuộc tính private và getter/setter có kiểm tra dữ liệu đầu vào.',
          'Triển khai kế thừa (Inheritance) và ghi đè phương thức @Override để đạt đa hình tại thời điểm chạy.',
          'Tách biệt hành vi chuẩn thông qua Interface và sử dụng ArrayList / HashMap để quản lý danh sách sinh viên.'
        ]
      },
      {
        heading: '2. Yêu cầu bài tập trên lớp (90 phút)',
        bullets: [
          'Bài 1: Xây dựng lớp trừu tượng TaiLieu gồm mã tài liệu, tiêu đề, năm phát hành và phương thức trừu tượng tinhDiemUuTien().',
          'Bài 2: Tạo hai lớp con GiaoTrinh và DeThi kế thừa TaiLieu, cài đặt thêm giao diện IXepLoai và ITimKiem.',
          'Bài 3: Quản lý danh sách học liệu bằng HashMap<String, TaiLieu>, viết chức năng tìm theo mã và xử lý NullPointerException / InputMismatchException.'
        ]
      }
    ],
    tableTitle: '3. Bảng so sánh Abstract Class và Interface trong Java',
    table: [
      ['Tiêu chí', 'Abstract Class', 'Interface'],
      ['Mức độ kế thừa', 'Đơn kế thừa (extends 1 lớp)', 'Đa kế thừa hành vi (implements nhiều interface)'],
      ['Thuộc tính (Field)', 'Có thể khai báo thuộc tính instance thường', 'Mặc định là hằng số public static final'],
      ['Hàm khởi tạo', 'Có Constructor (dùng cho lớp con gọi super)', 'Không có Constructor'],
      ['Khi nào nên dùng', 'Các lớp cùng bản chất (Quan hệ IS-A)', 'Chia sẻ khả năng / vai trò chung (CAN-DO)']
    ]
  }
];

const DOC_SPECS = [
  {
    relPath: '/uploads/documents/2026/12/de_cuong_on_tap_mang_may_tinh_cntt210.doc',
    courseCode: 'CNTT210',
    typeCode: 'TAI_LIEU_ON',
    authorEmail: 'sv7.23cntt1@ued.udn.vn',
    title: 'Đề cương Ôn tập Mạng Máy tính (OSI 7 tầng, IPv4 Subnetting & TCP/UDP)',
    description: 'Tài liệu Word (.doc) tóm tắt lý thuyết trọng tâm 7 tầng mô hình OSI, chia địa chỉ mạng con IPv4 Subnetting và bắt tay 3 bước TCP.',
    status: 'APPROVED',
    views: 152,
    downloads: 79,
    tags: ['mang-may-tinh', 'on-thi-cuoi-ky'],
    docHeading: 'ĐỀ CƯƠNG ÔN TẬP MẠNG MÁY TÍNH & TRUYỀN THÔNG DỮ LIỆU',
    docSubtitle: 'Mô hình OSI 7 tầng • IPv4 Subnetting • Giao thức TCP/UDP & DNS/HTTP',
    sections: [
      {
        heading: '1. Tổng hợp kiến thức trọng tâm thi cuối kỳ',
        intro: 'Đề thi học phần CNTT210 thường gồm 40% lý thuyết mô hình phân tầng và 60% bài tập chia mạng con + phân tích gói tin.',
        bullets: [
          'Mô hình OSI có 7 tầng; mô hình TCP/IP thực tế gồm 4 tầng (Application, Transport, Internet, Network Access).',
          'Bắt tay 3 bước TCP (3-Way Handshake): SYN -> SYN-ACK -> ACK giúp thiết lập kết nối tin cậy trước khi truyền dữ liệu.',
          'Công thức chia mạng con: mượn k bit -> tạo được 2^k mạng con; số host khả dụng mỗi mạng = 2^(32 - prefix) - 2.'
        ]
      },
      {
        heading: '2. Bài tập mẫu IPv4 Subnetting',
        bullets: [
          'Đề bài: Cho mạng 192.168.10.0/24, hãy chia thành 4 mạng con bằng nhau phục vụ 4 phòng máy.',
          'Lời giải nhanh: Cần 4 = 2^2 mạng con -> mượn thêm 2 bit -> Subnet Mask mới /26 (255.255.255.192), bước nhảy = 64.',
          'Mạng 1: 192.168.10.0/26 (Host đầu .1, Host cuối .62, Broadcast .63).'
        ]
      }
    ],
    tableTitle: '3. Bảng tổng hợp 7 tầng OSI và giao thức tiêu biểu',
    table: [
      ['Tầng OSI', 'Đơn vị dữ liệu (PDU)', 'Thiết bị / Giao thức tiêu biểu'],
      ['Tầng 7–5 (Application)', 'Data / Message', 'HTTP, HTTPS, DNS, FTP, SMTP'],
      ['Tầng 4 (Transport)', 'Segment / Datagram', 'TCP (tin cậy), UDP (tốc độ cao)'],
      ['Tầng 3 (Network)', 'Packet', 'Router, IPv4, IPv6, ICMP'],
      ['Tầng 2 (Data Link)', 'Frame', 'Switch, Bridge, Ethernet, địa chỉ MAC'],
      ['Tầng 1 (Physical)', 'Bit', 'Cáp xoắn đôi RJ45, Cáp quang, Hub']
    ]
  }
];

const PPT_SPECS = [
  {
    relPath: '/uploads/documents/2026/12/slide_gioi_thieu_csdl_quan_he_cntt305.ppt',
    courseCode: 'CNTT305',
    typeCode: 'SLIDE',
    authorEmail: 'sv9.22cntt1@ued.udn.vn',
    title: 'Slide Bài giảng Tổng quan Cơ sở Dữ liệu Quan hệ & Đại số Quan hệ (Phiên bản .PPT)',
    description: 'Bộ slide PowerPoint (.ppt) trình bày mô hình quan hệ Codd, khóa chính/khóa ngoại, các phép toán đại số quan hệ và chuẩn hóa 1NF-3NF.',
    status: 'APPROVED',
    views: 126,
    downloads: 61,
    tags: ['mysql', 'erd'],
    coverTitle: 'CƠ SỞ DỮ LIỆU QUAN HỆ\nVÀ ĐẠI SỐ QUAN HỆ',
    subtitle: 'Lược đồ quan hệ • Ràng buộc toàn vẹn • Phép chọn / chiếu / kết nối • Dạng chuẩn 1NF–3NF',
    slides: [
      {
        heading: '1. Các khái niệm cốt lõi của Mô hình Quan hệ',
        bullets: [
          'Quan hệ (Relation / Table): Tập hợp các bộ (Tuple / Row) có cùng tập thuộc tính (Attribute / Column).',
          'Siêu khóa (Super Key) và Khóa dự tuyển (Candidate Key): Tập thuộc tính xác định duy nhất một bộ.',
          'Khóa chính (Primary Key): Khóa dự tuyển được chọn, không nhận giá trị NULL và không trùng lặp.',
          'Khóa ngoại (Foreign Key): Đảm bảo toàn vẹn tham chiếu giữa hai bảng liên kết với nhau.'
        ],
        notes: 'Phân biệt rõ NULL không phải là số 0 hay chuỗi rỗng mà biểu thị giá trị chưa xác định.'
      },
      {
        heading: '2. Các phép toán Đại số Quan hệ cơ bản',
        bullets: [
          'Phép chọn (Sigma): Lọc các dòng thỏa mãn điều kiện logic, tương ứng mệnh đề WHERE trong SQL.',
          'Phép chiếu (Pi): Trích chọn các cột cần thiết và loại bỏ bộ trùng, tương ứng SELECT DISTINCT.',
          'Phép kết tự nhiên (Natural Join): Ghép nối các dòng có cùng giá trị trên thuộc tính chung.',
          'Phép chia (Division): Giải các bài toán truy vấn toàn bộ (ví dụ SV đã học tất cả các môn bắt buộc).'
        ],
        table: [
          ['Ký hiệu', 'Tên phép toán', 'SQL tương đương'],
          ['Sigma', 'Chọn (Selection)', 'WHERE ...'],
          ['Pi', 'Chiếu (Projection)', 'SELECT DISTINCT ...'],
          ['Join', 'Kết nối (Join)', 'INNER JOIN ... ON'],
          ['Union', 'Hội (Union)', 'SELECT ... UNION ...']
        ],
        notes: 'Lưu ý quy tắc kết hợp khả hợp (Union Compatibility) khi thực hiện hội, giao, hiệu.'
      },
      {
        heading: '3. Chuẩn hóa Lược đồ Quan hệ (1NF -> 3NF)',
        bullets: [
          '1NF: Mọi thuộc tính đều mang giá trị nguyên tố (không chứa danh sách lặp hay nhóm lặp).',
          '2NF: Đạt 1NF và mọi thuộc tính không khóa phụ thuộc đầy đủ vào toàn bộ khóa chính.',
          '3NF: Đạt 2NF và không tồn tại phụ thuộc bắc cầu từ khóa chính qua thuộc tính không khóa.',
          'Mục tiêu chuẩn hóa: Loại bỏ dư thừa dữ liệu và các dị thường thêm, sửa, xóa (Anomalies).'
        ],
        notes: 'Ví dụ dị thường xóa: Xóa thông tin sinh viên cuối cùng của một lớp làm mất luôn tên lớp đó.'
      }
    ]
  }
];

async function ensureStudentAccounts() {
  const pwHash = hashPassword('123456');
  const idByEmail = {};

  const [existingRows] = await db.query(`SELECT id_tai_khoan, email FROM TB_TAI_KHOAN`);
  for (const row of existingRows) {
    idByEmail[row.email.toLowerCase()] = row.id_tai_khoan;
  }

  let addedUsers = 0;
  for (const sv of STUDENT_ACCOUNTS) {
    const emailKey = sv.email.toLowerCase();
    if (idByEmail[emailKey]) continue;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [accRes] = await conn.query(
        `INSERT INTO TB_TAI_KHOAN (id_vai_tro, email, mat_khau_hash, trang_thai) VALUES (1, ?, ?, 'ACTIVE')`,
        [emailKey, pwHash]
      );
      const userId = accRes.insertId;
      await conn.query(
        `INSERT INTO TB_HO_SO_SINH_VIEN (id_tai_khoan, ma_sinh_vien, ho_ten, lop_sinh_hoat, khoa_hoc, chuyen_nganh)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [userId, sv.ma_sinh_vien, sv.ho_ten, sv.lop_sinh_hoat, sv.khoa_hoc, sv.chuyen_nganh]
      );
      await conn.commit();
      idByEmail[emailKey] = userId;
      addedUsers++;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
  return { idByEmail, addedUsers };
}

async function ensureCoursesAndMeta() {
  const courseIdByCode = {};
  const [existingCourses] = await db.query(`SELECT id_hoc_phan, ma_hoc_phan FROM TB_HOC_PHAN`);
  for (const c of existingCourses) courseIdByCode[c.ma_hoc_phan] = c.id_hoc_phan;

  let addedCourses = 0;
  for (const c of COURSES) {
    if (courseIdByCode[c.ma_hoc_phan]) continue;
    const [res] = await db.query(
      `INSERT INTO TB_HOC_PHAN (id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta, trang_thai)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [c.id_hoc_ky, c.ma_hoc_phan, c.ten_hoc_phan, c.so_tin_chi, c.mo_ta]
    );
    courseIdByCode[c.ma_hoc_phan] = res.insertId;
    addedCourses++;
  }

  const typeIdByCode = {};
  const [existingTypes] = await db.query(`SELECT id_loai, ma_loai FROM TB_LOAI_TAI_LIEU`);
  for (const t of existingTypes) typeIdByCode[t.ma_loai] = t.id_loai;

  for (const t of DOC_TYPES) {
    if (typeIdByCode[t.ma_loai]) continue;
    const [res] = await db.query(
      `INSERT INTO TB_LOAI_TAI_LIEU (ma_loai, ten_loai, mo_ta, trang_thai) VALUES (?, ?, ?, 1)`,
      [t.ma_loai, t.ten_loai, t.mo_ta]
    );
    typeIdByCode[t.ma_loai] = res.insertId;
  }

  const tagIdBySlug = {};
  const [existingTags] = await db.query(`SELECT id_the, slug_the FROM TB_THE_TU_KHOA`);
  for (const tg of existingTags) tagIdBySlug[tg.slug_the] = tg.id_the;

  for (const tg of TAGS) {
    if (tagIdBySlug[tg.slug_the]) continue;
    const [res] = await db.query(
      `INSERT INTO TB_THE_TU_KHOA (ten_the, slug_the) VALUES (?, ?)`,
      [tg.ten_the, tg.slug_the]
    );
    tagIdBySlug[tg.slug_the] = res.insertId;
  }

  return { courseIdByCode, typeIdByCode, tagIdBySlug, addedCourses };
}

async function insertDocumentIfMissing({
  courseId,
  typeId,
  authorId,
  modId,
  title,
  description,
  relPath,
  ext,
  size,
  status,
  views,
  downloads,
  tags,
  tagIdBySlug
}) {
  const [existing] = await db.query(`SELECT id_tai_lieu FROM TB_TAI_LIEU WHERE duong_dan_tep = ? LIMIT 1`, [relPath]);
  if (existing.length > 0) {
    await db.query(`UPDATE TB_TAI_LIEU SET dung_luong_byte = ? WHERE id_tai_lieu = ?`, [size, existing[0].id_tai_lieu]);
    return { id: existing[0].id_tai_lieu, inserted: false };
  }

  const isApproved = status === 'APPROVED';
  const [res] = await db.query(
    `INSERT INTO TB_TAI_LIEU (
       id_hoc_phan, id_loai, id_nguoi_dang, id_nguoi_duyet,
       tieu_de, mo_ta, duong_dan_tep, dinh_dang_tep, dung_luong_byte,
       trang_thai_duyet, luot_xem, luot_tai, ngay_duyet
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      courseId,
      typeId,
      authorId,
      isApproved ? modId : null,
      title,
      description,
      relPath,
      ext,
      size,
      status,
      views,
      downloads,
      isApproved ? new Date() : null
    ]
  );

  const docId = res.insertId;

  await db.query(
    `INSERT INTO TB_PHIEN_BAN_TAI_LIEU (id_tai_lieu, so_phien_ban, duong_dan_tep, dung_luong_byte, ghi_chu_cap_nhat)
     VALUES (?, 1, ?, ?, ?)`,
    [docId, relPath, size, 'Khởi tạo học liệu mẫu chuẩn UED DocShare']
  );

  if (isApproved) {
    await db.query(
      `INSERT INTO TB_LICH_SU_KIEM_DUYET (id_tai_lieu, id_nguoi_duyet, hanh_dong, ghi_chu_ly_do)
       VALUES (?, ?, 'APPROVED', ?)`,
      [docId, modId, 'Nội dung chuẩn xác, đạt tiêu chuẩn học liệu khoa CNTT UED.']
    );
  }

  for (const slug of tags || []) {
    const tagId = tagIdBySlug[slug];
    if (tagId) {
      await db.query(`INSERT IGNORE INTO TB_TAI_LIEU_THE (id_tai_lieu, id_the) VALUES (?, ?)`, [docId, tagId]);
    }
  }

  return { id: docId, inserted: true };
}

async function seedInteractions(docIdsByPath, idByEmail) {
  const interactions = [
    {
      relPath: '/uploads/documents/2026/12/slide_ctdl_gt_cntt201.pptx',
      comments: [
        { email: 'sv2.24cntt1@ued.udn.vn', text: 'Slide phần cây AVL và xoay LL/RR trình bày rất dễ hiểu, cảm ơn anh Khải!' },
        { email: 'sv13.24cntt1@ued.udn.vn', text: 'Mình mới xem trực tiếp trên web từng slide rất mượt, phần bảng Big-O ôn thi cực tiện.' }
      ],
      ratings: [
        { email: 'sv2.24cntt1@ued.udn.vn', stars: 5, note: 'Slide cô đọng, bảng so sánh độ phức tạp rất hay.' },
        { email: 'sv13.24cntt1@ued.udn.vn', stars: 5, note: 'Đúng trọng tâm đề cương thầy cô giảng trên lớp.' },
        { email: 'sv3.24cntt1@ued.udn.vn', stars: 4, note: 'Rất hữu ích cho ôn kiểm tra giữa kỳ.' }
      ]
    },
    {
      relPath: '/uploads/documents/2026/12/slide_web_mvc_nodejs_cntt315.pptx',
      comments: [
        { email: 'sv4.24cntt2@ued.udn.vn', text: 'Phần giải thích luồng Request -> Route -> Controller -> Model giúp nhóm mình hiểu rõ hơn về MVC.' }
      ],
      ratings: [
        { email: 'sv4.24cntt2@ued.udn.vn', stars: 5, note: 'Bám sát thực hành Express và MySQL2.' },
        { email: 'sv6.23cntt1@ued.udn.vn', stars: 5, note: 'Tài liệu tham khảo đồ án cực kỳ chất lượng.' }
      ]
    },
    {
      relPath: '/uploads/documents/2026/12/slide_java_oop_cntt204.pptx',
      comments: [
        { email: 'sv5.24cntt2@ued.udn.vn', text: 'Bảng so sánh Abstract Class và Interface ở slide 4 giúp phân biệt rất nhanh.' }
      ],
      ratings: [
        { email: 'sv5.24cntt2@ued.udn.vn', stars: 5, note: 'Rõ ràng, dễ nắm bắt 4 tính chất OOP.' },
        { email: 'sv11.24spth1@ued.udn.vn', stars: 4, note: 'Slide đẹp và có ghi chú ôn tập đầy đủ.' }
      ]
    },
    {
      relPath: '/uploads/documents/2026/12/de_thi_hqt_csdl_cntt305.pdf',
      comments: [
        { email: 'sv7.23cntt1@ued.udn.vn', text: 'Câu Trigger giới hạn 24 tín chỉ rất sát dạng thi cuối kỳ năm ngoái!' }
      ],
      ratings: [
        { email: 'sv7.23cntt1@ued.udn.vn', stars: 5, note: 'Có đáp án SQL mẫu chi tiết từng câu.' },
        { email: 'sv1.24cntt1@ued.udn.vn', stars: 5, note: 'Đề thi mẫu cực kỳ hữu ích!' }
      ]
    },
    {
      relPath: '/uploads/documents/2026/12/huong_dan_thuc_hanh_oop_java_cntt204.docx',
      comments: [
        { email: 'sv3.24cntt1@ued.udn.vn', text: 'File DOCX xem trực tiếp giữ nguyên bảng so sánh Abstract Class và Interface rất rõ nét.' }
      ],
      ratings: [
        { email: 'sv3.24cntt1@ued.udn.vn', stars: 5, note: 'Định dạng Word chuẩn, bài tập bám sát thực hành.' },
        { email: 'sv13.24cntt1@ued.udn.vn', stars: 5, note: 'Đọc thẳng trên web không cần tải về cực tiện.' }
      ]
    },
    {
      relPath: '/uploads/documents/2026/12/de_cuong_on_tap_mang_may_tinh_cntt210.doc',
      comments: [
        { email: 'sv8.23cntt2@ued.udn.vn', text: 'Tài liệu .doc cũ vẫn mở đọc được ngay trên trình duyệt, phần bài tập Subnetting rất dễ hiểu.' }
      ],
      ratings: [
        { email: 'sv8.23cntt2@ued.udn.vn', stars: 5, note: 'Bảng 7 tầng OSI và ví dụ chia Subnet rất cô đọng.' },
        { email: 'sv1.24cntt1@ued.udn.vn', stars: 4, note: 'Ôn thi cuối kỳ nhanh gọn.' }
      ]
    },
    {
      relPath: '/uploads/documents/2026/12/slide_gioi_thieu_csdl_quan_he_cntt305.ppt',
      comments: [
        { email: 'sv6.23cntt1@ued.udn.vn', text: 'Bộ slide .ppt xem được từng slide lẫn chế độ tóm tắt rất mượt!' }
      ],
      ratings: [
        { email: 'sv6.23cntt1@ued.udn.vn', stars: 5, note: 'Slide chuẩn hóa 1NF-3NF trình bày mạch lạc.' },
        { email: 'sv10.22cntt1@ued.udn.vn', stars: 5, note: 'Đọc tốt cả file .ppt đời cũ.' }
      ]
    }
  ];

  for (const item of interactions) {
    const docId = docIdsByPath[item.relPath];
    if (!docId) continue;

    const [[existingComments]] = await db.query(`SELECT COUNT(*) AS c FROM TB_BINH_LUAN WHERE id_tai_lieu = ?`, [docId]);
    if (Number(existingComments.c) === 0) {
      for (const cm of item.comments) {
        const uid = idByEmail[cm.email];
        if (uid) {
          await db.query(`INSERT INTO TB_BINH_LUAN (id_tai_lieu, id_tai_khoan, noi_dung) VALUES (?, ?, ?)`, [docId, uid, cm.text]);
        }
      }
    }

    for (const rt of item.ratings) {
      const uid = idByEmail[rt.email];
      if (uid) {
        await db.query(
          `INSERT INTO TB_DANH_GIA_TAI_LIEU (id_tai_lieu, id_tai_khoan, so_sao, nhan_xet)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE so_sao = VALUES(so_sao), nhan_xet = VALUES(nhan_xet)`,
          [docId, uid, rt.stars, rt.note]
        );
      }
    }

    const [[stats]] = await db.query(
      `SELECT COUNT(*) AS tong, COALESCE(AVG(so_sao), 0) AS tb FROM TB_DANH_GIA_TAI_LIEU WHERE id_tai_lieu = ?`,
      [docId]
    );
    if (Number(stats.tong) > 0) {
      await db.query(
        `UPDATE TB_TAI_LIEU SET diem_danh_gia_tb = ?, tong_luot_danh_gia = ? WHERE id_tai_lieu = ?`,
        [Number(stats.tb).toFixed(2), stats.tong, docId]
      );
    }
  }

  // Lưu một vài tài liệu vào Tủ sách cá nhân cho sinh viên mẫu
  const bookmarks = [
    { email: 'sv1.24cntt1@ued.udn.vn', relPath: '/uploads/documents/2026/12/slide_ctdl_gt_cntt201.pptx', note: 'Ôn kỹ bảng Big-O và xoay cây AVL trước buổi thực hành' },
    { email: 'sv1.24cntt1@ued.udn.vn', relPath: '/uploads/documents/2026/12/de_thi_hqt_csdl_cntt305.pdf', note: 'Luyện lại câu Trigger kiểm tra tín chỉ và Stored Procedure' },
    { email: 'sv13.24cntt1@ued.udn.vn', relPath: '/uploads/documents/2026/12/slide_web_mvc_nodejs_cntt315.pptx', note: 'Tham khảo phần kiến trúc MVC để chuẩn bị báo cáo đồ án' },
    { email: 'sv2.24cntt1@ued.udn.vn', relPath: '/uploads/documents/2026/12/slide_java_oop_cntt204.pptx', note: 'Xem lại phần Interface và HashMap' },
    { email: 'sv3.24cntt1@ued.udn.vn', relPath: '/uploads/documents/2026/12/huong_dan_thuc_hanh_oop_java_cntt204.docx', note: 'Ôn lại bảng so sánh Abstract Class và Interface trước giờ Lab' },
    { email: 'sv8.23cntt2@ued.udn.vn', relPath: '/uploads/documents/2026/12/de_cuong_on_tap_mang_may_tinh_cntt210.doc', note: 'Luyện chia Subnet /26 và ghi nhớ đơn vị dữ liệu từng tầng OSI' }
  ];

  for (const bm of bookmarks) {
    const uid = idByEmail[bm.email];
    const docId = docIdsByPath[bm.relPath];
    if (uid && docId) {
      await db.query(
        `INSERT IGNORE INTO TB_TU_SACH_CA_NHAN (id_tai_khoan, id_tai_lieu, ghi_chu_on_tap) VALUES (?, ?, ?)`,
        [uid, docId, bm.note]
      );
    }
  }
}

async function seedAllData({ exitWhenDone = false } = {}) {
  const { idByEmail, addedUsers } = await ensureStudentAccounts();
  const { courseIdByCode, typeIdByCode, tagIdBySlug, addedCourses } = await ensureCoursesAndMeta();
  const modId = idByEmail['mod.cntt@ued.udn.vn'] || idByEmail['admin.cntt@ued.udn.vn'] || 1;

  const docIdsByPath = {};
  let addedDocs = 0;

  for (const spec of PPTX_SPECS) {
    const size = await buildPptxDeck(spec.relPath, spec);
    const res = await insertDocumentIfMissing({
      courseId: courseIdByCode[spec.courseCode],
      typeId: typeIdByCode[spec.typeCode],
      authorId: idByEmail[spec.authorEmail],
      modId,
      title: spec.title,
      description: spec.description,
      relPath: spec.relPath,
      ext: 'PPTX',
      size,
      status: spec.status,
      views: spec.views,
      downloads: spec.downloads,
      tags: spec.tags,
      tagIdBySlug
    });
    docIdsByPath[spec.relPath] = res.id;
    if (res.inserted) addedDocs++;
    console.log(`[PPTX] ${spec.relPath} (${size} bytes) -> doc #${res.id}`);
  }

  for (const spec of PDF_SPECS) {
    const size = await buildPdfFile(spec.relPath, spec.layout, spec.pages);
    const res = await insertDocumentIfMissing({
      courseId: courseIdByCode[spec.courseCode],
      typeId: typeIdByCode[spec.typeCode],
      authorId: idByEmail[spec.authorEmail],
      modId,
      title: spec.title,
      description: spec.description,
      relPath: spec.relPath,
      ext: 'PDF',
      size,
      status: spec.status,
      views: spec.views,
      downloads: spec.downloads,
      tags: spec.tags,
      tagIdBySlug
    });
    docIdsByPath[spec.relPath] = res.id;
    if (res.inserted) addedDocs++;
    console.log(`[PDF]  ${spec.relPath} (${size} bytes) -> doc #${res.id}`);
  }

  for (const spec of DOCX_SPECS) {
    const size = await buildDocxFile(spec.relPath, spec);
    const res = await insertDocumentIfMissing({
      courseId: courseIdByCode[spec.courseCode],
      typeId: typeIdByCode[spec.typeCode],
      authorId: idByEmail[spec.authorEmail],
      modId,
      title: spec.title,
      description: spec.description,
      relPath: spec.relPath,
      ext: 'DOCX',
      size,
      status: spec.status,
      views: spec.views,
      downloads: spec.downloads,
      tags: spec.tags,
      tagIdBySlug
    });
    docIdsByPath[spec.relPath] = res.id;
    if (res.inserted) addedDocs++;
    console.log(`[DOCX] ${spec.relPath} (${size} bytes) -> doc #${res.id}`);
  }

  for (const spec of DOC_SPECS) {
    const size = await buildDocFile(spec.relPath, spec);
    const res = await insertDocumentIfMissing({
      courseId: courseIdByCode[spec.courseCode],
      typeId: typeIdByCode[spec.typeCode],
      authorId: idByEmail[spec.authorEmail],
      modId,
      title: spec.title,
      description: spec.description,
      relPath: spec.relPath,
      ext: 'DOC',
      size,
      status: spec.status,
      views: spec.views,
      downloads: spec.downloads,
      tags: spec.tags,
      tagIdBySlug
    });
    docIdsByPath[spec.relPath] = res.id;
    if (res.inserted) addedDocs++;
    console.log(`[DOC]  ${spec.relPath} (${size} bytes) -> doc #${res.id}`);
  }

  for (const spec of PPT_SPECS) {
    const size = await buildPptFile(spec.relPath, spec);
    const res = await insertDocumentIfMissing({
      courseId: courseIdByCode[spec.courseCode],
      typeId: typeIdByCode[spec.typeCode],
      authorId: idByEmail[spec.authorEmail],
      modId,
      title: spec.title,
      description: spec.description,
      relPath: spec.relPath,
      ext: 'PPT',
      size,
      status: spec.status,
      views: spec.views,
      downloads: spec.downloads,
      tags: spec.tags,
      tagIdBySlug
    });
    docIdsByPath[spec.relPath] = res.id;
    if (res.inserted) addedDocs++;
    console.log(`[PPT]  ${spec.relPath} (${size} bytes) -> doc #${res.id}`);
  }

  await seedInteractions(docIdsByPath, idByEmail);

  console.log(`\n[DONE] Da them moi: ${addedUsers} tai khoan SV, ${addedCourses} hoc phan, ${addedDocs} tai lieu (bao gom 5 PPTX, 8 PDF, 1 DOCX, 1 DOC, 1 PPT).`);
  if (exitWhenDone) {
    process.exit(0);
  }
  return { addedUsers, addedCourses, addedDocs };
}

if (require.main === module) {
  seedAllData({ exitWhenDone: true }).catch((err) => {
    console.error('[SEED ERROR]', err);
    process.exit(1);
  });
}

module.exports = { seedAllData };
