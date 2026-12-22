import "server-only";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "job-photos";

function storage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from(BUCKET);
}

/** Saves a photo in the private bucket. Null when it could not: the caller keeps it in the database. */
export async function storePhoto(path: string, bytes: Buffer, mime: string): Promise<string | null> {
  const bucket = storage();
  if (!bucket) return null;
  const { error } = await bucket.upload(path, bytes, { contentType: mime });
  if (error) console.error("photo storage upload failed", error.message);
  return error ? null : path;
}

export async function loadPhoto(path: string): Promise<Blob | null> {
  const { data } = (await storage()?.download(path)) ?? { data: null };
  return data;
}

export async function removePhotos(paths: string[]): Promise<void> {
  if (paths.length) await storage()?.remove(paths);
}
