const fs = require('fs');
const JSZip = require('jszip');

const XML_ENTITY_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'"
};

function decodeXmlEntities(text) {
  if (!text) return '';
  return text
    .replace(/&(amp|lt|gt|quot|apos);/g, (m) => XML_ENTITY_MAP[m] || m)
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/[\uE000-\uF8FF]/g, '—');
}

function normalizeZipTarget(baseDir, target) {
  if (!target) return null;
  if (target.startsWith('/')) {
    return target.replace(/^\/+/, '');
  }
  const parts = (baseDir ? baseDir.split('/') : []).filter(Boolean);
  for (const seg of target.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.join('/');
}

function extractParagraphsFromXml(xml) {
  if (!xml) return [];
  const paragraphs = [];
  const pMatches = xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) || [];
  for (const pXml of pMatches) {
    const tMatches = pXml.match(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g) || [];
    const text = tMatches
      .map((tTag) => decodeXmlEntities(tTag.replace(/^<a:t(?:\s[^>]*)?>|<\/a:t>$/g, '')))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      paragraphs.push(text);
    }
  }
  return paragraphs;
}

function parseSlideIndex(slidePath) {
  const m = slidePath.match(/slide(\d+)\.xml$/i);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

async function resolveOrderedSlidePaths(zip) {
  const presEntry = zip.file('ppt/presentation.xml');
  const relsEntry = zip.file('ppt/_rels/presentation.xml.rels');

  if (presEntry && relsEntry) {
    const [presXml, relsXml] = await Promise.all([
      presEntry.async('string'),
      relsEntry.async('string')
    ]);

    const relMap = {};
    const relTags = relsXml.match(/<Relationship\b[^>]*>/g) || [];
    for (const tag of relTags) {
      const idMatch = tag.match(/\bId="([^"]+)"/);
      const targetMatch = tag.match(/\bTarget="([^"]+)"/);
      if (idMatch && targetMatch) {
        relMap[idMatch[1]] = normalizeZipTarget('ppt', targetMatch[1]);
      }
    }

    const sldIdTags = presXml.match(/<p:sldId\b[^>]*>/g) || [];
    const ordered = [];
    for (const tag of sldIdTags) {
      const ridMatch = tag.match(/\br:id="([^"]+)"/);
      if (ridMatch && relMap[ridMatch[1]] && zip.file(relMap[ridMatch[1]])) {
        ordered.push(relMap[ridMatch[1]]);
      }
    }
    if (ordered.length > 0) {
      return ordered;
    }
  }

  return Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => parseSlideIndex(a) - parseSlideIndex(b));
}

async function extractNotesForSlide(zip, slidePath) {
  const relsPath = slidePath.replace(/^ppt\/slides\/(slide\d+\.xml)$/i, 'ppt/slides/_rels/$1.rels');
  const relsEntry = zip.file(relsPath);
  if (!relsEntry) return [];

  const relsXml = await relsEntry.async('string');
  const relTags = relsXml.match(/<Relationship\b[^>]*>/g) || [];
  for (const tag of relTags) {
    const typeMatch = tag.match(/\bType="([^"]+)"/);
    const targetMatch = tag.match(/\bTarget="([^"]+)"/);
    if (typeMatch && targetMatch && typeMatch[1].endsWith('/notesSlide')) {
      const notesPath = normalizeZipTarget('ppt/slides', targetMatch[1]);
      const notesEntry = notesPath && zip.file(notesPath);
      if (notesEntry) {
        const notesXml = await notesEntry.async('string');
        const notesLines = extractParagraphsFromXml(notesXml);
        return notesLines.filter((line, idx) => !(idx === notesLines.length - 1 && /^\d+$/.test(line)));
      }
    }
  }
  return [];
}

async function extractPptxOutline(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = await resolveOrderedSlidePaths(zip);

  const slides = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    const slideXml = await zip.file(slidePath).async('string');
    const lines = extractParagraphsFromXml(slideXml);
    const notes = await extractNotesForSlide(zip, slidePath);
    const title = lines[0] || `Slide ${i + 1}`;
    const body = lines.slice(1);

    slides.push({
      index: i + 1,
      title,
      lines: body,
      notes
    });
  }

  return {
    slideCount: slides.length,
    slides
  };
}

/**
 * Loại bỏ các thẻ <Override PartName="..."/> trỏ tới tệp không tồn tại trong gói ZIP
 * (ví dụ slideMaster2..N dư thừa từ một số thư viện xuất PPTX như pptxgenjs)
 * để bộ đọc phía trình duyệt tải slideLayouts & slides chính xác.
 */
async function sanitizePptxBuffer(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const ctEntry = zip.file('[Content_Types].xml');
  if (!ctEntry) return buffer;

  const ctXml = await ctEntry.async('string');
  let changed = false;

  const cleanedXml = ctXml.replace(/<Override\b[^>]*\bPartName="([^"]+)"[^>]*\/?>/g, (tag, partName) => {
    const zipPath = partName.replace(/^\/+/, '');
    if (!zip.file(zipPath)) {
      changed = true;
      return '';
    }
    return tag;
  });

  if (!changed) return buffer;

  zip.file('[Content_Types].xml', cleanedXml);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = {
  extractPptxOutline,
  sanitizePptxBuffer
};
