"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, type PointerEvent } from "react";
import { OfficialLogo } from "../race/official-logo";
import { useReducedMotion } from "./use-reduced-motion";

export const AUTH_VIDEO_SRC = "/media/official/auth/pista-noturna.mp4";
export const AUTH_POSTER_SRC = "/media/official/auth/pista-noturna-poster.jpg";

function videoMayAutoplay(reduced: boolean): boolean {
  if (reduced) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !connection?.saveData;
}

/**
 * Painel de vídeo da pista (esquerda no desktop, fundo fixo no celular).
 * Com prefers-reduced-motion ou economia de dados, mostra só o pôster.
 * O vídeo acompanha levemente o ponteiro (paralaxe).
 */
export function AuthStage() {
  const reduced = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    if (!videoMayAutoplay(reduced)) {
      video.pause();
      return;
    }
    void video.play().catch(() => undefined);
  }, [reduced]);

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const bg = bgRef.current;
    if (reduced || !bg) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    bg.style.setProperty("--par-x", `${(-x * 14).toFixed(1)}px`);
    bg.style.setProperty("--par-y", `${(-y * 10).toFixed(1)}px`);
  }

  return (
    <>
      <div className="udk-auth-bg" ref={bgRef} aria-hidden="true">
        <video
          ref={videoRef}
          className="udk-auth-video"
          src={AUTH_VIDEO_SRC}
          poster={AUTH_POSTER_SRC}
          loop
          playsInline
          preload="metadata"
        />
        <div className="udk-auth-shade" />
        <div className="udk-auth-light" />
      </div>

      <section className="udk-auth-hero" onPointerMove={onPointerMove}>
        <div className="udk-auth-topbar">
          <Link href="/" className="udk-auth-back-link">
            <ArrowLeft aria-hidden="true" />
            Voltar ao portal
          </Link>
        </div>

        <div className="udk-auth-copy">
          <Link href="/" className="udk-auth-brand" aria-label="Voltar para o portal UDK">
            <OfficialLogo variant="negative" width={168} priority />
          </Link>
          <h2>Área do piloto</h2>
          <p>Inscrição, credencial e resultados da temporada em um só lugar.</p>
          <span className="udk-auth-live">
            <i aria-hidden="true" />
            Kartódromo de Betim
          </span>
        </div>
      </section>
    </>
  );
}
