"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { GalleryPhoto } from "../../lib/gallery";

export function PhotoGallery({ photos }: { photos: GalleryPhoto[] }) {
  const [current, setCurrent] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const swipeStart = useRef<number | null>(null);
  const open = current !== null;
  const photo = current === null ? null : photos[current];

  const step = (delta: number) =>
    setCurrent((index) =>
      index === null ? index : (index + delta + photos.length) % photos.length,
    );

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const endSwipe = (event: PointerEvent) => {
    if (swipeStart.current === null) return;
    const distance = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(distance) > 48) step(distance < 0 ? 1 : -1);
  };

  return (
    <>
      <ul className="udk-gallery">
        {photos.map((item, index) => (
          <li key={item.src} style={{ "--ratio": item.width / item.height } as React.CSSProperties}>
            <button type="button" onClick={() => setCurrent(index)}>
              <Image
                src={item.src}
                alt={item.alt}
                fill
                sizes={
                  item.width > item.height
                    ? "(max-width: 760px) 100vw, 40vw"
                    : "(max-width: 760px) 50vw, 20vw"
                }
                loading={index < 4 ? "eager" : "lazy"}
              />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className="udk-lightbox"
        aria-label="Foto ampliada"
        onClose={() => setCurrent(null)}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") step(1);
          if (event.key === "ArrowLeft") step(-1);
        }}
      >
        {photo && current !== null ? (
          <>
            <div className="udk-lightbox-bar">
              <span aria-live="polite">
                {current + 1} de {photos.length}
              </span>
              <a href={photo.src} download={`udk-2026-${photo.src.split("/").slice(-2).join("-")}`}>
                <Download aria-hidden="true" /> Baixar
              </a>
              <button type="button" aria-label="Fechar" onClick={() => dialogRef.current?.close()}>
                <X aria-hidden="true" />
              </button>
            </div>
            <div
              className="udk-lightbox-stage"
              onPointerDown={(event) => {
                swipeStart.current = event.clientX;
              }}
              onPointerUp={endSwipe}
              onPointerCancel={() => {
                swipeStart.current = null;
              }}
            >
              <Image
                key={photo.src}
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="100vw"
                draggable={false}
              />
            </div>
            <div className="udk-lightbox-nav">
              <button type="button" aria-label="Foto anterior" onClick={() => step(-1)}>
                <ChevronLeft aria-hidden="true" />
              </button>
              <p>{photo.alt}</p>
              <button type="button" aria-label="Próxima foto" onClick={() => step(1)}>
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
          </>
        ) : null}
      </dialog>
    </>
  );
}
