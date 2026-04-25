import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";

type UploadableImage = Pick<Express.Multer.File, "buffer" | "mimetype" | "originalname">;

function sanitizeStem(value: string) {
  const sanitized = value
    .normalize("NFKD")
    .replace(/[^\x00-\x7F]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  return sanitized || "image";
}

function inferExtension(mimetype: string) {
  const subtype = mimetype.split("/")[1]?.toLowerCase();
  if (!subtype) {
    return "";
  }
  if (subtype === "jpeg") {
    return ".jpg";
  }
  return `.${subtype.replace(/[^a-z0-9]+/g, "")}`;
}

export function createImageUploadStore(options: { uploadsDir: string }) {
  async function saveImages(files: UploadableImage[]) {
    await fs.mkdir(options.uploadsDir, { recursive: true });

    const imagePaths: string[] = [];
    for (const file of files) {
      if (!file.mimetype.startsWith("image/")) {
        throw new Error(`Unsupported image type: ${file.originalname}`);
      }

      const originalExtension = path.extname(file.originalname);
      const baseName = path.basename(file.originalname, originalExtension);
      const extension = originalExtension || inferExtension(file.mimetype);
      const savedPath = path.join(
        options.uploadsDir,
        `${sanitizeStem(baseName)}-${nanoid(8)}${extension}`
      );

      await fs.writeFile(savedPath, file.buffer);
      imagePaths.push(savedPath);
    }

    return imagePaths;
  }

  return {
    saveImages
  };
}
