import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";

const ROOT_UPLOAD_DIR = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads");
const PUBLIC_SUBDIRS = ["images", "notices", "gallery", "committee", "avatars"];
const PRIVATE_SUBDIRS = ["documents"];

const ensureUploadDirs = () => {
  for (const sub of PUBLIC_SUBDIRS) {
    fs.mkdirSync(path.join(ROOT_UPLOAD_DIR, "public", sub), { recursive: true });
  }
  for (const sub of PRIVATE_SUBDIRS) {
    fs.mkdirSync(path.join(ROOT_UPLOAD_DIR, "private", sub), { recursive: true });
  }
};

ensureUploadDirs();

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const DOC_MIMES = new Set(["application/pdf", "image/jpeg", "image/png"]);

const MIME_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const createDiskStorage = (visibility, folder) =>
  multer.diskStorage({
    destination: (_req, _file, cb) => {
      const targetDir = path.join(ROOT_UPLOAD_DIR, visibility, folder);
      fs.mkdirSync(targetDir, { recursive: true });
      cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
      const ext = MIME_EXT[file.mimetype] || ".bin";
      const safeName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
      cb(null, safeName);
    },
  });

export const uploadPublicImage = (folder = "images") =>
  multer({
    storage: createDiskStorage("public", folder),
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!IMAGE_MIMES.has(file.mimetype)) {
        return cb(new Error("Only JPEG, PNG, or WEBP images up to 2 MB are allowed."));
      }
      cb(null, true);
    },
  });

export const uploadNoticeAttachment = multer({
  storage: createDiskStorage("public", "notices"),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!DOC_MIMES.has(file.mimetype)) {
      return cb(new Error("Only PDF, JPEG, or PNG files up to 5 MB are allowed."));
    }
    cb(null, true);
  },
});

export const uploadPrivateDocument = multer({
  storage: createDiskStorage("private", "documents"),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!DOC_MIMES.has(file.mimetype)) {
      return cb(new Error("Only PDF, JPEG, or PNG files up to 5 MB are allowed."));
    }
    cb(null, true);
  },
});

export const getUploadRoot = () => ROOT_UPLOAD_DIR;
