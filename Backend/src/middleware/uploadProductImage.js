// middleware/uploadProductImage.js
import multer from "multer";
import { Upload } from "@aws-sdk/lib-storage";
import { s3Client } from "../config/spaces.js";
import env from "../config/env.js";
import { v4 as uuidv4 } from "uuid";
import path from "path";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

const memoryStorage = multer.memoryStorage();
const upload = multer({
  storage: memoryStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB limit
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext) || !ALLOWED_IMAGE_MIMES.has(mime)) {
      const err = new Error("Unsupported image type. Allowed: PNG, JPG, WEBP.");
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

export const uploadToSpacesSingle = (fieldName = "image") => {
  return [
    upload.single(fieldName),
    async (req, res, next) => {
      try {
        if (!req.file) return next();

        const ext = path.extname(req.file.originalname).toLowerCase() || ".jpg";
        const key = `products/${uuidv4()}${ext}`;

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
        return next(err);
      }
    },
  ];
};

export default uploadToSpacesSingle;
