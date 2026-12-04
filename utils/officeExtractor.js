const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const mammoth = require('mammoth');
const WordExtractor = require('word-extractor');
const CFB = require('cfb');

const CACHE_DIR = process.env.PREVIEW_CACHE_DIR
  ? path.resolve(process.env.PREVIEW_CACHE_DIR)
  : process.env.UPLOAD_STORAGE_DIR
    ? path.resolve(process.env.UPLOAD_STORAGE_DIR, '..', 'cache_previews')
    : path.resolve(__dirname, '..', 'public', 'cache_previews');
const COM_SCRIPT = path.resolve(__dirname, 'convertOfficeCom.ps1');
const pendingConversions = new Map();

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function execFileAsync(cmd, args, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      if (err) return reject(err);
      resolve({ stdout, stderr });
    });
  });
}

function findLibreOfficeBinary() {
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
          'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
          'soffice'
        ]
      : ['soffice', 'libreoffice'];

  for (const bin of candidates) {
    if (bin.includes('\\') || bin.includes('/')) {
      if (fs.existsSync(bin)) return bin;
    } else {
      return bin;
    }
  }
  return null;
}

async function convertViaLibreOffice(inputPath, outDir, targetPdfPath) {
  const bin = findLibreOfficeBinary();
  if (!bin) return false;
  try {
    await execFileAsync(bin, ['--headless', '--convert-to', 'pdf', '--outdir', outDir, inputPath], 25000);
    const expectedName = path.basename(inputPath, path.extname(inputPath)) + '.pdf';
    const produced = path.join(outDir, expectedName);
    if (fs.existsSync(produced)) {
      if (path.resolve(produced) !== path.resolve(targetPdfPath)) {
        await fs.promises.rename(produced, targetPdfPath);
      }
      return true;
    }
  } catch (e) {
    // LibreOffice không khả dụng hoặc chuyển đổi lỗi -> chuyển sang phương án dự phòng
  }
  return false;
}

async function convertViaOfficeCom(mode, inputPath, targetPdfPath) {
  if (process.platform !== 'win32' || !fs.existsSync(COM_SCRIPT)) return false;
  try {
    await execFileAsync(
      'powershell',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        COM_SCRIPT,
        '-Mode',
        mode,
        '-InputPath',
        inputPath,
        '-OutputPath',
        targetPdfPath
      ],
      25000
    );
    return fs.existsSync(targetPdfPath) && fs.statSync(targetPdfPath).size > 0;
  } catch (e) {
    return false;
  }
}

async function convertLegacyOfficeToPdf(inputPath, extUpper, docId) {
  if (!['DOC', 'PPT'].includes(extUpper)) return null;
  if (!fs.existsSync(inputPath)) return null;

  ensureCacheDir();
  const stat = await fs.promises.stat(inputPath);
  const cacheKey = `doc_${docId}_${Math.trunc(stat.mtimeMs)}_${stat.size}.pdf`;
  const cachedPdfPath = path.join(CACHE_DIR, cacheKey);

  if (fs.existsSync(cachedPdfPath) && fs.statSync(cachedPdfPath).size > 0) {
    return cachedPdfPath;
  }

  if (pendingConversions.has(cachedPdfPath)) {
    return pendingConversions.get(cachedPdfPath);
  }

  const job = (async () => {
    const tmpOut = path.join(CACHE_DIR, `tmp_${docId}_${Date.now()}.pdf`);
    try {
      const okCom = await convertViaOfficeCom(extUpper, inputPath, tmpOut);
      if (okCom && fs.existsSync(tmpOut)) {
        await fs.promises.rename(tmpOut, cachedPdfPath);
        return cachedPdfPath;
      }
      const okLo = await convertViaLibreOffice(inputPath, CACHE_DIR, cachedPdfPath);
      if (okLo && fs.existsSync(cachedPdfPath)) {
        return cachedPdfPath;
      }
      return null;
    } finally {
      if (fs.existsSync(tmpOut)) {
        fs.promises.unlink(tmpOut).catch(() => {});
      }
      pendingConversions.delete(cachedPdfPath);
    }
  })();

  pendingConversions.set(cachedPdfPath, job);
  return job;
}

async function extractDocxHtml(filePath) {
  const result = await mammoth.convertToHtml({ path: filePath });
  return {
    html: result.value || '',
    warnings: result.messages || []
  };
}

async function extractDocContent(filePath) {
  const extractor = new WordExtractor();
  const doc = await extractor.extract(filePath);
  const body = (doc.getBody() || '').trim();
  const headers = (doc.getHeaders({ includeFooters: false }) || '').trim();
  const footers = (doc.getFooters() || '').trim();
  const footnotes = (doc.getFootnotes() || '').trim();
  const textboxes = (doc.getTextboxes() || '').trim();
  return {
    body,
    headers,
    footers,
    footnotes,
    textboxes
  };
}

function cleanBinaryText(raw) {
  return raw
    .replace(/\u000b/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\x00-\x08\x0e-\x1f]/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function walkPptRecords(buf, offset, end, state, activeContainer, activeLines) {
  let pos = offset;
  while (pos + 8 <= end) {
    const verAndInst = buf.readUInt16LE(pos);
    const recVer = verAndInst & 0x0f;
    const recType = buf.readUInt16LE(pos + 2);
    const recLen = buf.readUInt32LE(pos + 4);
    const payloadStart = pos + 8;
    if (recLen > end - payloadStart) break;
    const payloadEnd = payloadStart + recLen;

    if (recType === 0x03ee) {
      // RT_Slide
      const slideObj = { index: state.slides.length + 1, lines: [] };
      state.slides.push(slideObj);
      walkPptRecords(buf, payloadStart, payloadEnd, state, 'SLIDE', slideObj.lines);
    } else if (recType === 0x03f0) {
      // RT_Notes
      const noteLines = [];
      walkPptRecords(buf, payloadStart, payloadEnd, state, 'NOTES', noteLines);
      const isNotesMaster = noteLines.some((l) => l.includes('Click to edit Master text styles'));
      if (!isNotesMaster && noteLines.length > 0) {
        const cleanedNotes = noteLines.filter((l) => l !== '*' && !/^\d+$/.test(l));
        if (cleanedNotes.length > 0) state.notesBuckets.push(cleanedNotes);
      }
    } else if (recType === 0x03f8) {
      // RT_MainMaster - bỏ qua văn bản mẫu master để tránh nhiễu nội dung slide
    } else if (recVer === 0x0f) {
      walkPptRecords(buf, payloadStart, payloadEnd, state, activeContainer, activeLines);
    } else if (recType === 0x0fa0) {
      // RT_TextCharsAtom (UTF-16LE)
      const text = buf.subarray(payloadStart, payloadEnd).toString('utf16le');
      const lines = cleanBinaryText(text);
      if (activeLines) activeLines.push(...lines);
      else state.orphanLines.push(...lines);
    } else if (recType === 0x0fa8) {
      // RT_TextBytesAtom (single-byte)
      const text = buf.subarray(payloadStart, payloadEnd).toString('latin1');
      const lines = cleanBinaryText(text);
      if (activeLines) activeLines.push(...lines);
      else state.orphanLines.push(...lines);
    }

    pos = payloadEnd;
  }
}

async function extractPptOutline(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  const cfb = CFB.read(buffer, { type: 'buffer' });
  const stream = CFB.find(cfb, 'PowerPoint Document');
  if (!stream || !stream.content) {
    throw new Error('Không tìm thấy luồng dữ liệu PowerPoint Document trong tệp .ppt.');
  }

  const pptBuf = Buffer.from(stream.content);
  const state = { slides: [], notesBuckets: [], orphanLines: [] };
  walkPptRecords(pptBuf, 0, pptBuf.length, state, null, null);

  let slides = state.slides.map((s, idx) => {
    const title = s.lines[0] || `Slide ${idx + 1}`;
    const lines = s.lines.slice(1);
    const notes = state.notesBuckets[idx] || [];
    return {
      index: idx + 1,
      title,
      lines,
      notes
    };
  });

  if (slides.length === 0 && state.orphanLines.length > 0) {
    slides = [
      {
        index: 1,
        title: state.orphanLines[0] || 'Nội dung trình chiếu',
        lines: state.orphanLines.slice(1),
        notes: []
      }
    ];
  }

  return {
    slideCount: slides.length,
    slides
  };
}

module.exports = {
  convertLegacyOfficeToPdf,
  extractDocxHtml,
  extractDocContent,
  extractPptOutline
};
