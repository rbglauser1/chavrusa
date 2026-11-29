'use client';
// Nov 28: a page shown as a document inside the app (like the source sheet): ✕ Close (or back), Share and Print. On the
// iPhone, Print opens the print screen, where "Save to Files" keeps it as a PDF. Used by the bechina.
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '@/lib/back';
import { printHtml, clearPrint } from '@/lib/printHtml';

export default function DocView({ title, html, extra, onClose }: { title: string; html: string; extra?: ReactNode; onClose: () => void }) {
  useBackLayer(true, onClose);
  useEffect(() => () => clearPrint(), []);
  const share = async () => {
    const file = new File([html], `${title}.html`, { type: 'text/html' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title }); return; } } catch { return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  };
  return createPortal(
    <div className="sheetv" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
      <div className="sheetv-top">
        <button className="sheetv-x" onClick={onClose} aria-label="Close">✕ Close</button>
        <b>📄 {title}</b>
        <span className="sheetv-acts"><button className="sheetv-x" onClick={share}>Share</button><button className="btn primary" onClick={() => printHtml(html)}>Print</button></span>
      </div>
      {extra && <div className="docv-extra">{extra}</div>}
      <iframe className="sheetv-frame" title={title} srcDoc={html} />
    </div>,
    document.body,
  );
}
