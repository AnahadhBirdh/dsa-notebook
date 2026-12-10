// photo.crop(): add or change your profile photo. Pick a picture, drag it inside the square and zoom
// until it looks right (arrow keys and + / − work too), then save: the browser crops it to 256 × 256
// and only that small picture is uploaded (src/account/avatar.ts). "Remove photo" goes back to the
// initials.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clampCrop, MAX_ZOOM, MIN_ZOOM, photoSize, removeAvatar, renderCrop, saveAvatar, type Crop } from '../../account/avatar';

const FRAME = 240;
const MAX_INPUT = 15 * 1024 * 1024;

export function PhotoEditor({ userId, hasPhoto, onClose, onSaved }: { userId: string; hasPhoto: boolean; onClose: () => void; onSaved: (text: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>({ zoom: 1, x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => { if (src) URL.revokeObjectURL(src); };
  }, [src]);

  const set = (next: Crop) => { if (img) setCrop(clampCrop(next, img.naturalWidth, img.naturalHeight)); };

  function pick(f: File | undefined) {
    setError('');
    if (!f) return;
    if (!f.type.startsWith('image/')) { setError('That file is not a picture. Pick a JPG, PNG or WebP photo.'); return; }
    if (f.size > MAX_INPUT) { setError('That photo is over 15 MB. Pick a smaller one.'); return; }
    const url = URL.createObjectURL(f);
    const image = new Image();
    image.onload = () => {
      if (src) URL.revokeObjectURL(src);
      setSrc(url);
      setImg(image);
      setCrop({ zoom: 1, x: 0, y: 0 });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setError('This browser could not open that photo (iPhone HEIC photos often can\'t). Try a JPG or PNG.');
    };
    image.src = url;
  }

  async function save() {
    if (!img || busy) return;
    setBusy(true);
    setError('');
    try {
      await saveAvatar(userId, await renderCrop(img, crop));
      onSaved('Photo saved. Classmates who can see your profile see it too.');
    } catch {
      setError('Could not save the photo. Check your connection and try again.');
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await removeAvatar(userId);
      onSaved('Photo removed: your initials are back.');
    } catch {
      setError('Could not remove the photo. Try again.');
      setBusy(false);
    }
  }

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!img) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    set({ ...crop, x: crop.x + (e.clientX - d.x) / FRAME, y: crop.y + (e.clientY - d.y) / FRAME });
    drag.current = { id: d.id, x: e.clientX, y: e.clientY };
  };
  const up = () => { drag.current = null; };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, Partial<Crop>> = {
      ArrowLeft: { x: crop.x - step }, ArrowRight: { x: crop.x + step }, ArrowUp: { y: crop.y - step }, ArrowDown: { y: crop.y + step },
      '+': { zoom: crop.zoom + 0.1 }, '=': { zoom: crop.zoom + 0.1 }, '-': { zoom: crop.zoom - 0.1 },
    };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    set({ ...crop, ...m });
  };

  const size = img ? photoSize(img.naturalWidth, img.naturalHeight, crop.zoom) : null;
  return (
    <dialog ref={dialog} className="acct-photo" aria-labelledby={titleId} onClose={onClose} onCancel={(e) => { if (busy) e.preventDefault(); }}>
      <span className="acct-tab" aria-hidden="true">photo.crop()</span>
      <h2 className="acct-h2" id={titleId}>Your profile photo</h2>
      <p className="acct-note">Pick a photo, then drag it and zoom until your face sits in the square.</p>

      <div
        className={`acct-photo__frame${img ? '' : ' is-empty'}`}
        style={{ width: FRAME, height: FRAME }}
        role={img ? 'img' : undefined}
        aria-label={img ? 'Your photo in the frame. Drag it, or use the arrow keys to move and + or − to zoom.' : undefined}
        tabIndex={img ? 0 : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={keys}
        onWheel={(e) => { if (img) set({ ...crop, zoom: crop.zoom - e.deltaY / 600 }); }}
      >
        {img && size && src ? (
          <img
            src={src}
            alt=""
            draggable={false}
            style={{ width: size.w * FRAME, height: size.h * FRAME, left: FRAME / 2 - (size.w * FRAME) / 2 + crop.x * FRAME, top: FRAME / 2 - (size.h * FRAME) / 2 + crop.y * FRAME }}
          />
        ) : (
          <button type="button" className="acct-btn acct-btn--primary" onClick={() => file.current?.click()}>choose photo</button>
        )}
      </div>

      {img && (
        <label className="acct-photo__zoom">
          <span className="acct-mono">zoom</span>
          <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={0.01} value={crop.zoom} onChange={(e) => set({ ...crop, zoom: Number(e.target.value) })} />
        </label>
      )}
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} aria-label="Photo file" />

      {error && <p className="acct-status is-bad" role="alert">{error}</p>}
      <p className="acct-note acct-mono acct-faint">{'// only a small 256 × 256 copy is uploaded; your batch sees it only if your profile is public'}</p>

      <div className="acct-actions">
        {img && <button type="button" className="acct-btn acct-btn--primary" onClick={() => void save()} disabled={busy}>{busy ? 'saving…' : 'save()'}</button>}
        {img && <button type="button" className="acct-btn" onClick={() => file.current?.click()} disabled={busy}>another photo</button>}
        {hasPhoto && <button type="button" className="acct-btn acct-btn--danger" onClick={() => void remove()} disabled={busy}>remove photo</button>}
        <button type="button" className="acct-btn" onClick={() => dialog.current?.close()} disabled={busy}>cancel</button>
      </div>
    </dialog>
  );
}
