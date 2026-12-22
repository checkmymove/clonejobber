"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { ErrorText, attempt } from "@/components/app/ui";
import { outlineButton } from "@/components/app/styles";
import { addRequestPhoto } from "@/lib/app/funnel-actions";
import { compressImages } from "@/lib/images/compress";

const PHOTO_BUDGET = 900 * 1024;

/** Photos of the items to move, added to a saved request one by one. */
export function AddRequestPhotos({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const upload = async (files: File[]) => {
    setMessage(null);
    let failed = "";
    for (const [i, file] of files.entries()) {
      setProgress(`Uploading photo ${i + 1} of ${files.length}…`);
      const result = await attempt(async () => {
        const [small] = await compressImages([file], PHOTO_BUDGET);
        const form = new FormData();
        form.set("requestId", requestId);
        form.set("photo", small);
        return addRequestPhoto(form);
      });
      if (!result.ok) failed = result.message ?? "A photo did not upload.";
    }
    setProgress(null);
    if (failed) setMessage(failed);
    router.refresh();
  };

  return (
    <div className="mt-3 space-y-2">
      <label className={`${outlineButton} ${progress ? "opacity-60" : "cursor-pointer"}`}>
        <Camera size={18} aria-hidden /> {progress ?? "Add photos"}
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={Boolean(progress)}
          aria-label="Add photos"
          className="sr-only"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void upload(files);
          }}
        />
      </label>
      <ErrorText>{message}</ErrorText>
    </div>
  );
}
