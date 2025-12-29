import { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ImageLightboxProps {
  src: string;
  alt: string;
  className?: string;
  thumbnailClassName?: string;
}

export function ImageLightbox({ src, alt, className, thumbnailClassName }: ImageLightboxProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <img
        src={src}
        alt={alt}
        className={`cursor-pointer hover:opacity-80 transition-opacity ${thumbnailClassName || ""}`}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setIsOpen(true);
        }}
        data-testid="image-thumbnail"
      />
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-[90vw] max-h-[90vh] p-0 border-0 bg-transparent shadow-none">
          <div className="relative flex items-center justify-center">
            <Button
              variant="secondary"
              size="icon"
              className="absolute top-2 right-2 z-10"
              onClick={() => setIsOpen(false)}
              data-testid="button-close-lightbox"
            >
              <X className="w-4 h-4" />
            </Button>
            <img
              src={src}
              alt={alt}
              className={`max-w-full max-h-[85vh] object-contain rounded-lg ${className || ""}`}
              data-testid="image-fullsize"
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
