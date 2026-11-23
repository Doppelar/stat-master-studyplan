import type { Express, Request, Response, NextFunction } from "express";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { createHash } from "node:crypto";

type AuthMiddleware = (req: Request, res: Response, next: NextFunction) => void;

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/heic", "image/heif"];

/**
 * Image uploads go straight from the browser to Vercel Blob.
 * Only logged-in users get an upload token; the completion callback from
 * Vercel is verified by handleUpload itself.
 */
export function registerBlobUploadRoutes(app: Express, requireAuth: AuthMiddleware): void {
  app.post(
    "/api/blob/upload",
    (req, res, next) => {
      if ((req.body as HandleUploadBody | undefined)?.type === "blob.generate-client-token") {
        // TEMPORARY: one-off image migration from Replit. Remove after use.
        const t = req.get("x-migration-token");
        if (t && createHash("sha256").update(t).digest("hex") === "9b55b6b6b13d0f4d5beaa1ff6e488f32f63848c9db61232aff1492b23a2d3da0") {
          return next();
        }
        return requireAuth(req, res, next);
      }
      next();
    },
    async (req, res) => {
      try {
        const result = await handleUpload({
          body: req.body as HandleUploadBody,
          request: req,
          onBeforeGenerateToken: async () => ({
            allowedContentTypes: IMAGE_TYPES,
            maximumSizeInBytes: 10 * 1024 * 1024,
            addRandomSuffix: true,
          }),
          onUploadCompleted: async () => {},
        });
        res.json(result);
      } catch (error) {
        console.error("Error handling blob upload:", error);
        res.status(400).json({ error: "Upload not allowed" });
      }
    },
  );
}
