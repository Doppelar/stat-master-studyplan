import { useState, useCallback } from "react";
import { upload } from "@vercel/blob/client";

interface UploadMetadata {
  name: string;
  size: number;
  contentType: string;
}

interface UploadResponse {
  uploadURL: string;
  objectPath: string;
  metadata: UploadMetadata;
}

interface UseUploadOptions {
  onSuccess?: (response: UploadResponse) => void;
  onError?: (error: Error) => void;
}

/**
 * React hook that uploads an image straight from the browser to Vercel Blob.
 * The API (/api/blob/upload) only issues a short-lived upload token for logged-in users.
 * `objectPath` is the public URL stored on the question.
 */
export function useUpload(options: UseUploadOptions = {}) {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [progress, setProgress] = useState(0);

  const uploadFile = useCallback(
    async (file: File): Promise<UploadResponse | null> => {
      setIsUploading(true);
      setError(null);
      setProgress(0);

      try {
        const contentType = file.type || "application/octet-stream";
        const blob = await upload(`images/${file.name}`, file, {
          access: "public",
          handleUploadUrl: "/api/blob/upload",
          contentType,
          onUploadProgress: ({ percentage }) => setProgress(percentage),
        });

        const response: UploadResponse = {
          uploadURL: blob.url,
          objectPath: blob.url,
          metadata: { name: file.name, size: file.size, contentType },
        };
        setProgress(100);
        options.onSuccess?.(response);
        return response;
      } catch (err) {
        const error = err instanceof Error ? err : new Error("Upload failed");
        setError(error);
        options.onError?.(error);
        return null;
      } finally {
        setIsUploading(false);
      }
    },
    [options]
  );

  return {
    uploadFile,
    isUploading,
    error,
    progress,
  };
}
