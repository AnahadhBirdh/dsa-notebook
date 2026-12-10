// Profile photos (supabase/migrations/…0009_profile_photos.sql). The photo is cropped in the browser
// to a 256 × 256 square (the student drags and zooms it), saved to the PRIVATE "avatars" bucket at
// "<user id>/avatar", and its path is kept in profiles.avatar_url as "<user id>/avatar?v=<time>".
// Pictures are shown through short-lived signed links: storage only signs the photos the database
// lets this student see (their own, and classmates who are public and share their score).
import { useEffect, useSyncExternalStore } from 'react';
import { accountClient } from './client';

export const AVATAR_SIZE = 256;
const BUCKET = 'avatars';
const LINK_SECONDS = 3600;

// ---------------------------------------------------------------- the crop (pure maths, tested)

/** How the photo sits in the square frame: zoom ≥ 1 (1 = the short side fills the frame) and the
 *  photo's centre offset from the frame's centre, as a fraction of the frame's side. */
export interface Crop { zoom: number; x: number; y: number }
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

/** The photo's size in frame units (frame side = 1) at this zoom: the short side is exactly `zoom`. */
export function photoSize(width: number, height: number, zoom: number): { w: number; h: number } {
  const short = Math.min(width, height);
  return { w: (width / short) * zoom, h: (height / short) * zoom };
}

/** Keeps the frame covered: the photo may not be moved so far that an empty edge shows. */
export function clampCrop(c: Crop, width: number, height: number): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, c.zoom));
  const { w, h } = photoSize(width, height, zoom);
  const mx = Math.max(0, (w - 1) / 2);
  const my = Math.max(0, (h - 1) / 2);
  // (+ 0 turns -0 into 0)
  return { zoom, x: Math.min(mx, Math.max(-mx, c.x)) + 0, y: Math.min(my, Math.max(-my, c.y)) + 0 };
}

/** The part of the original photo (in its own pixels) that the frame shows. */
export function sourceRect(c: Crop, width: number, height: number): { sx: number; sy: number; sw: number; sh: number } {
  const k = clampCrop(c, width, height);
  const { w } = photoSize(width, height, k.zoom);
  const perUnit = width / w; // photo pixels per frame unit
  const sw = perUnit;
  const sh = perUnit;
  // the frame's centre sits at the photo's centre minus the offset
  const cx = width / 2 - k.x * perUnit;
  const cy = height / 2 - k.y * perUnit;
  return { sx: cx - sw / 2, sy: cy - sh / 2, sw, sh };
}

/** Draws the framed part to a 256 × 256 image (WebP, or JPEG where the browser can't make WebP). */
export async function renderCrop(img: CanvasImageSource & { naturalWidth: number; naturalHeight: number }, c: Crop): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw images');
  ctx.imageSmoothingQuality = 'high';
  const { sx, sy, sw, sh } = sourceRect(c, img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  const as = (type: string, q: number) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, q));
  const webp = await as('image/webp', 0.86);
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await as('image/jpeg', 0.88);
  if (!jpeg) throw new Error('Could not make the picture');
  return jpeg;
}

// ---------------------------------------------------------------- saving and removing

const objectPath = (userId: string) => `${userId}/avatar`;
/** "<id>/avatar?v=123" → "<id>/avatar" (the version only busts caches). */
const fileOf = (path: string) => path.split('?')[0] as string;

export async function saveAvatar(userId: string, photo: Blob): Promise<string> {
  if (!accountClient) throw new Error('Account setup is pending');
  const up = await accountClient.storage.from(BUCKET).upload(objectPath(userId), photo, { upsert: true, contentType: photo.type, cacheControl: '3600' });
  if (up.error) throw up.error;
  const path = `${objectPath(userId)}?v=${Date.now()}`;
  const { error } = await accountClient.from('profiles').update({ avatar_url: path }).eq('id', userId);
  if (error) throw error;
  setMyAvatar(path);
  return path;
}

export async function removeAvatar(userId: string): Promise<void> {
  if (!accountClient) throw new Error('Account setup is pending');
  const { error } = await accountClient.from('profiles').update({ avatar_url: null }).eq('id', userId);
  if (error) throw error;
  await accountClient.storage.from(BUCKET).remove([objectPath(userId)]);
  setMyAvatar(null);
}

// ---------------------------------------------------------------- your own photo's path (shared)

let mine: { path: string | null; loaded: boolean; user: string | null } = { path: null, loaded: false, user: null };
const mineListeners = new Set<() => void>();
function setMyAvatar(path: string | null) {
  mine = { ...mine, path, loaded: true };
  mineListeners.forEach((l) => l());
}

/** The signed-in student's photo path (null: none yet), loaded once per user. */
export function useMyAvatarPath(userId: string | null): string | null {
  const state = useSyncExternalStore((l) => {
    mineListeners.add(l);
    return () => mineListeners.delete(l);
  }, () => mine, () => mine);
  useEffect(() => {
    if (!accountClient || !userId || (mine.user === userId && mine.loaded)) return;
    mine = { path: null, loaded: false, user: userId };
    accountClient.from('profiles').select('avatar_url').eq('id', userId).maybeSingle<{ avatar_url: string | null }>().then(({ data }) => {
      if (mine.user === userId) setMyAvatar(data?.avatar_url ?? null);
    });
  }, [userId]);
  return state.user === userId ? state.path : null;
}

// ---------------------------------------------------------------- signed links (cached, batched)

const links = new Map<string, { url: string; until: number }>();
const pending = new Set<string>();
const linkListeners = new Set<() => void>();
let version = 0;
let queued: ReturnType<typeof setTimeout> | null = null;

function request(path: string) {
  const hit = links.get(path);
  if ((hit && hit.until > Date.now()) || pending.has(path)) return;
  pending.add(path);
  if (queued) return;
  // every photo asked for in the same moment goes in one request (a leaderboard asks for many)
  queued = setTimeout(() => {
    queued = null;
    const batch = [...pending];
    if (!accountClient || batch.length === 0) return;
    accountClient.storage.from(BUCKET).createSignedUrls(batch.map(fileOf), LINK_SECONDS).then(({ data }) => {
      const until = Date.now() + (LINK_SECONDS - 120) * 1000;
      for (const path of batch) {
        pending.delete(path);
        const row = data?.find((d) => d.path === fileOf(path));
        // the version makes the browser fetch a replaced photo instead of its cached copy
        if (row?.signedUrl) links.set(path, { url: `${row.signedUrl}${row.signedUrl.includes('?') ? '&' : '?'}${path.split('?')[1] ?? ''}`, until });
      }
      version += 1;
      linkListeners.forEach((l) => l());
    }, () => {
      batch.forEach((p) => pending.delete(p));
    });
  }, 30);
}

/** A link to show a photo path, or null (none, not allowed, or still loading: show the initials). */
export function useAvatarUrl(path: string | null | undefined): string | null {
  useSyncExternalStore((l) => {
    linkListeners.add(l);
    return () => linkListeners.delete(l);
  }, () => version, () => version);
  useEffect(() => {
    if (path) request(path);
  }, [path]);
  // an expired link is renewed by request() the next time a page asks for this photo
  return path ? links.get(path)?.url ?? null : null;
}
