import type { Express, Request, Response, NextFunction } from "express";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";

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
