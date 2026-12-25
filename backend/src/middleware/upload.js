import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

fs.mkdirSync(env.uploadDir, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, env.uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

export const uploadMedicalFile = multer({
  storage,
  limits: {
    fileSize: env.uploadMaxBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new AppError(
          'Unsupported file type. Only PDF, JPG, JPEG, and PNG files are permitted.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

/**
 * Verify magic bytes and run lightweight malware signature heuristic scan.
 * In production, plug in ClamAV daemon (clamdscan) via CLAMAV_HOST/PORT.
 */
export function inspectUploadedFile(filePath, declaredMime) {
  const buffer = fs.readFileSync(filePath);
  const checksumSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  const isPdf = buffer.subarray(0, 4).toString('ascii') === '%PDF';
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;

  const magicValid =
    (declaredMime === 'application/pdf' && isPdf) ||
    ((declaredMime === 'image/jpeg' || declaredMime === 'image/jpg') && isJpeg) ||
    (declaredMime === 'image/png' && isPng);

  if (!magicValid) {
    fs.unlinkSync(filePath);
    throw new AppError(
      'File signature does not match the declared file type.',
      400,
      'MAGIC_BYTES_MISMATCH'
    );
  }

  // Basic EICAR test string check as malware scanner integration point
  const contentPreview = buffer.subarray(0, 4096).toString('latin1');
  if (contentPreview.includes('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*')) {
    fs.unlinkSync(filePath);
    throw new AppError(
      'Uploaded file failed security malware scan.',
      400,
      'MALWARE_DETECTED'
    );
  }

  return { checksumSha256, scanStatus: 'clean', buffer };
}

