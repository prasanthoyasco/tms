// middleware/uploadDocument.js
import multer from "multer";
import { Upload } from "@aws-sdk/lib-storage";
import { s3Client } from "../config/spaces.js";
import env from "../config/env.js";
import { v4 as uuidv4 } from "uuid";
import path from "path";

const ALLOWED_DOCUMENT_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const ALLOWED_DOCUMENT_EXTS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".csv",
  ".txt",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
]);

const memoryStorage = multer.memoryStorage();
const upload = multer({
  storage: memoryStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB limit
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();
    if (!ALLOWED_DOCUMENT_EXTS.has(ext) || !ALLOWED_DOCUMENT_MIMES.has(mime)) {
      const err = new Error(
        `Unsupported file type (${ext || mime}). Allowed: PDF, Word, Excel, CSV, TXT, PNG, JPG, WEBP.`
      );
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

/**
 * Middleware factory: returns [multer.single(field), uploaderMiddleware]
 * Usage: uploadDocument('document') in your route.
 */
export const uploadDocument = (fieldName = "document") => {
  return [
    upload.single(fieldName),
    async (req, res, next) => {
      try {
        if (!req.file) return next();

        const ext = path.extname(req.file.originalname).toLowerCase();
        const key = `documents/${uuidv4()}${ext}`;

        const params = {
          Bucket: env.DO_SPACES_BUCKET,
          Key: key,
          Body: req.file.buffer,
          ContentType: req.file.mimetype || "application/octet-stream",
          ACL: "private",
        };

        const uploader = new Upload({
          client: s3Client,
          params,
        });

        await uploader.done();

        req.file.key = key;
        req.file.location = `/api/v1/tms/files/download?key=${encodeURIComponent(key)}`;

        return next();
      } catch (err) {
        console.error("Upload failed:", err.message);
        return next(err);
      }
    },
  ];
};

export default uploadDocument;
