'use client';
// Nov 30: the Candlelight Home background (the steam and the candle) runs on, without starting over: the clips are
// made to loop seamlessly (the smoke never drops back to nothing), and leaving Home and coming back picks up where
// it would be now, as if it had kept going.
import { useEffect, useRef } from 'react';

const where = new Map<string, { t: number; at: number }>();

export default function LoopVideo({ id, src, poster, className }: { id: string; src: string; poster: string; className: string }) {
  const v = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = v.current; if (!el) return;
    const resume = () => {
      const w = where.get(id);
      if (w && el.duration) el.currentTime = (w.t + (Date.now() - w.at) / 1000) % el.duration;
      el.play().catch(() => {});
    };
    if (el.readyState >= 1) resume(); else el.addEventListener('loadedmetadata', resume, { once: true });
    const save = () => { if (el.duration) where.set(id, { t: el.currentTime, at: Date.now() }); };
    el.addEventListener('timeupdate', save);
    return () => { save(); el.removeEventListener('timeupdate', save); el.removeEventListener('loadedmetadata', resume); };
  }, [id]);
  return <video ref={v} className={className} muted loop playsInline autoPlay preload="auto" poster={poster}><source src={src} type="video/mp4" /></video>;
}
