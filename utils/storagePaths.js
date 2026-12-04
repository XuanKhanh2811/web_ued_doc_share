const fs = require('fs');
const path = require('path');

const PUBLIC_ROOT = path.resolve(__dirname, '..', 'public');
const PUBLIC_UPLOADS_ROOT = path.resolve(PUBLIC_ROOT, 'uploads');
const CUSTOM_UPLOADS_ROOT = process.env.UPLOAD_STORAGE_DIR
  ? path.resolve(process.env.UPLOAD_STORAGE_DIR)
  : PUBLIC_UPLOADS_ROOT;

function ensureUploadRoot() {
  try {
    if (!fs.existsSync(CUSTOM_UPLOADS_ROOT)) {
      fs.mkdirSync(CUSTOM_UPLOADS_ROOT, { recursive: true });
    }
    fs.accessSync(CUSTOM_UPLOADS_ROOT, fs.constants.W_OK);
    return CUSTOM_UPLOADS_ROOT;
  } catch (err) {
    console.warn(`[STORAGE] Khong the ghi vao ${CUSTOM_UPLOADS_ROOT}, chuyen ve ${PUBLIC_UPLOADS_ROOT}:`, err.message);
    if (!fs.existsSync(PUBLIC_UPLOADS_ROOT)) {
      fs.mkdirSync(PUBLIC_UPLOADS_ROOT, { recursive: true });
    }
    return PUBLIC_UPLOADS_ROOT;
  }
}

function isInsideRoot(target, root) {
  return target.startsWith(root + path.sep) || target === root;
}

function resolveDocumentFilePath(doc) {
  if (!doc || !doc.duong_dan_tep) return null;
  const rel = doc.duong_dan_tep.replace(/^\/+/, '');

  if (/^uploads[\\/]/i.test(rel)) {
    const subRel = rel.replace(/^uploads[\\/]+/i, '');
    const customCandidate = path.resolve(CUSTOM_UPLOADS_ROOT, subRel);
    if (isInsideRoot(customCandidate, CUSTOM_UPLOADS_ROOT) && fs.existsSync(customCandidate)) {
      return customCandidate;
    }
    const publicCandidate = path.resolve(PUBLIC_UPLOADS_ROOT, subRel);
    if (isInsideRoot(publicCandidate, PUBLIC_UPLOADS_ROOT)) {
      return publicCandidate;
    }
    return null;
  }

  const publicCandidate = path.resolve(PUBLIC_ROOT, rel);
  if (isInsideRoot(publicCandidate, PUBLIC_UPLOADS_ROOT)) {
    return publicCandidate;
  }
  return null;
}

module.exports = {
  PUBLIC_UPLOADS_ROOT,
  CUSTOM_UPLOADS_ROOT,
  ensureUploadRoot,
  resolveDocumentFilePath
};
