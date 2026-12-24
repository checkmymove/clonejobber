"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { ErrorText, attempt } from "@/components/app/ui";
import { Avatar } from "@/components/team/team-ui";
import { removeMemberPhoto, saveMemberPhoto } from "@/lib/location/actions";
import { squarePhoto } from "@/lib/images/square";

/** The person's photo with a button to add, change or remove it. */
export function PhotoPicker({ memberId, name, photo, size = 64 }: { memberId: string; name: string; photo: string | null; size?: number }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (work: () => Promise<{ ok: boolean; message?: string }>) => {
    setPending(true);
    setMessage(null);
    const result = await attempt(work);
    setPending(false);
    if (result.ok) router.refresh();
    else setMessage(result.message ?? "Could not save the photo.");
  };

  const upload = async (file: File) => {
    let small: File;
    try {
      small = await squarePhoto(file);
    } catch {
      setMessage("This photo could not be read. Try another one.");
      return;
    }
    const form = new FormData();
    form.set("memberId", memberId);
    form.set("photo", small);
    await run(() => saveMemberPhoto(form));
  };

  return (
    <div>
      <div className="flex items-center gap-3">
        <Avatar id={memberId} name={name} photo={photo} size={size} />
        <div className="flex flex-wrap items-center gap-x-4">
          <label className={`inline-flex min-h-11 items-center gap-2 text-sm font-bold text-accent focus-within:underline ${pending ? "opacity-60" : "cursor-pointer"}`}>
            <Camera size={18} aria-hidden /> {pending ? "Saving…" : photo ? "Change photo" : "Add photo"}
            <input
              type="file"
              accept="image/*"
              disabled={pending}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void upload(file);
              }}
            />
          </label>
          {photo ? (
            <button type="button" disabled={pending} onClick={() => run(() => removeMemberPhoto(memberId))} className="min-h-11 text-sm font-bold text-rose-700 disabled:opacity-60">
              Remove
            </button>
          ) : null}
        </div>
      </div>
      <ErrorText>{message}</ErrorText>
    </div>
  );
}
