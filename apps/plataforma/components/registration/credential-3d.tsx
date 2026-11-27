"use client";

import { useEffect, useRef, useState } from "react";
import { OfficialLogo } from "../race/official-logo";
import { useSpringRig } from "./use-spring-tilt";

export type CredentialCategory = "Ultras Insanos" | "Ultras Rápidos" | null;

type Props = {
  name: string;
  category: CredentialCategory;
  paid: boolean;
  sweep: boolean;
  /** Taxa formatada (ex.: "R$ 400") vinda do estado da temporada. Sem valor, o carimbo não mostra taxa. */
  stampFee?: string | undefined;
};

type Stamp = "off" | "slam" | "on";

type Particle = { x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; life: number };

const PARTICLE_COLORS = ["#28cce5", "#69e9ff", "#f7fafb", "check"] as const;
const ODO_ROW = 84;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/**
 * Credencial 3D do piloto. Não mostra número de kart: o kart é sorteado no dia.
 * Celebra (giro, carimbo, anel, partículas) quando `paid` passa de falso para verdadeiro;
 * abrir a página já paga mostra o carimbo aplicado, sem repetir a animação.
 */
export function Credential3D({ name, category, paid, sweep, stampFee }: Props) {
  const reduced = usePrefersReducedMotion();
  const stageRef = useRef<HTMLElement>(null);
  const rigRef = useRef<HTMLDivElement>(null);
  const specRef = useRef<HTMLDivElement>(null);
  const foilRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rig = useSpringRig({ stageRef, rigRef, specRef, foilRef, shadowRef }, reduced);

  const [year, setYear] = useState("2026");
  const [stamp, setStamp] = useState<Stamp>(paid ? "on" : "off");
  const [ringKey, setRingKey] = useState(0);
  const seenPaid = useRef(paid);
  const prevCategory = useRef(category);

  // Ano rola de 2026 para 2027 na entrada.
  useEffect(() => {
    if (reduced) {
      setYear("2027");
      return;
    }
    const id = window.setTimeout(() => setYear("2027"), 900);
    return () => window.clearTimeout(id);
  }, [reduced]);

  // Trocar de categoria gira a credencial.
  useEffect(() => {
    if (category !== prevCategory.current && category) rig.spin(180);
    prevCategory.current = category;
  }, [category, rig]);

  // Canvas acompanha o tamanho do palco.
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const size = () => {
      canvas.width = stage.clientWidth * devicePixelRatio;
      canvas.height = stage.clientHeight * devicePixelRatio;
    };
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, []);

  // Celebração ao pagar: giro completo, carimbo, sacudida, anel e partículas.
  useEffect(() => {
    if (!paid) {
      setStamp("off");
      return;
    }
    if (seenPaid.current) {
      setStamp("on");
      return;
    }
    seenPaid.current = true;
    rig.spin(360);

    const timers: number[] = [];
    let raf = 0;
    let parts: Particle[] = [];
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;

    const tick = () => {
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const dpr = devicePixelRatio;
      parts.forEach((p) => {
        p.vy += 0.35 * dpr;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        p.life -= 0.008;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(1, Math.cos(p.r * 2));
        if (p.c === "check") {
          const h = p.s / 2;
          ctx.fillStyle = "#f7fafb";
          ctx.fillRect(-h, -h, p.s, p.s);
          ctx.fillStyle = "#081116";
          ctx.fillRect(-h, -h, h, h);
          ctx.fillRect(0, 0, h, h);
        } else {
          ctx.fillStyle = p.c;
          ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        }
        ctx.restore();
      });
      parts = parts.filter((p) => p.life > 0 && p.y < canvas.height + 50);
      if (parts.length) raf = requestAnimationFrame(tick);
      else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        raf = 0;
      }
    };

    const burst = () => {
      if (!canvas || reduced) return;
      const dpr = devicePixelRatio;
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 6 + Math.random() * 12;
        parts.push({
          x: canvas.width / 2,
          y: canvas.height / 2,
          vx: Math.cos(a) * sp * dpr,
          vy: (Math.sin(a) * sp - 6) * dpr,
          r: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 0.4,
          s: (6 + Math.random() * 8) * dpr,
          c: PARTICLE_COLORS[i % PARTICLE_COLORS.length] ?? "#28cce5",
          life: 1,
        });
      }
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const shake = () => {
      const stage = stageRef.current;
      if (!stage || reduced) return;
      stage.animate(
        [
          { transform: "translate(0,0)" },
          { transform: "translate(-6px,3px)" },
          { transform: "translate(5px,-4px)" },
          { transform: "translate(-3px,2px)" },
          { transform: "translate(0,0)" },
        ],
        { duration: 380, easing: "ease-out" },
      );
    };

    timers.push(window.setTimeout(() => setStamp("slam"), 650));
    timers.push(
      window.setTimeout(() => {
        rig.punch();
        shake();
        setRingKey((k) => k + 1);
        burst();
      }, 950),
    );
    timers.push(window.setTimeout(() => setStamp("on"), 1200));

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      cancelAnimationFrame(raf);
    };
  }, [paid, reduced, rig]);

  const upper = name.toUpperCase();

  const stripeScale = paid ? 1 : category ? 0.65 : name.trim() ? 0.4 : 0.15;
  const stampClass = stamp === "slam" ? "udk-reg-stamp slam" : stamp === "on" ? "udk-reg-stamp on" : "udk-reg-stamp";
  const stampText = stampFee ? `${stampFee} · 2027.1` : "2027.1";
  const digits = year.split("");

  return (
    <section ref={stageRef} className="udk-reg-stage" aria-label="Credencial de piloto">
      <div className="udk-reg-beam" />
      <div className="udk-reg-floor" />
      <div ref={shadowRef} className="udk-reg-shadow" />
      <div ref={rigRef} className="udk-reg-rig">
        <div className={`udk-reg-card${sweep ? " wait" : ""}`}>
          <div className="udk-reg-edge" style={{ transform: "translateZ(-2px)" }} />
          <div className="udk-reg-edge" style={{ transform: "translateZ(-4px)" }} />
          <div className="udk-reg-edge" style={{ transform: "translateZ(-6px)" }} />
          <div className="udk-reg-face">
            <div className="udk-reg-check" />
            <div className="udk-reg-stripe" style={{ transform: `scaleX(${stripeScale})` }} />
            <div className="udk-reg-layer udk-reg-logo">
              <OfficialLogo variant="negative" width={150} />
              <div className="udk-reg-season">CREDENCIAL DE PILOTO · 1º SEMESTRE</div>
            </div>
            <div className="udk-reg-layer udk-reg-odo">
              <span className="udk-reg-sr">Ano {year}</span>
              <div className="udk-reg-odo-digits" aria-hidden="true">
              {digits.map((d, i) => (
                <div
                  key={i}
                  className="udk-reg-col"
                  style={{ transform: `translateY(${-Number(d) * ODO_ROW}px)`, transitionDelay: `${i * 0.12}s` }}
                >
                  {Array.from({ length: 10 }, (_, n) => (
                    <span key={n}>{n}</span>
                  ))}
                </div>
              ))}
              </div>
            </div>
            <div className="udk-reg-layer udk-reg-name">
              {upper ? (
                upper.split("").map((ch, i) =>
                  ch === " " ? (
                    <span key={`${i}-sp`} className="udk-reg-sp" />
                  ) : (
                    <span
                      key={`${i}-${ch}`}
                      className="udk-reg-ch"
                    >
                      {ch}
                    </span>
                  ),
                )
              ) : (
                <span className="udk-reg-ph">SEU NOME</span>
              )}
            </div>
            <div className="udk-reg-layer udk-reg-catl">
              {category ? (
                <div key={category} className="udk-reg-chip">
                  {category.toUpperCase()}
                </div>
              ) : (
                <div className="udk-reg-chip empty">CATEGORIA</div>
              )}
            </div>
            <div className="udk-reg-layer udk-reg-regrow">
              <span>Kartódromo de Betim</span>
              <span className={`udk-reg-ok${paid ? " on" : ""}`}>
                <i>✓</i>Regulamento
              </span>
            </div>
            {paid && (
              <div className={stampClass}>
                INSCRIÇÃO
                <br />
                PAGA
                <small>{stampText}</small>
              </div>
            )}
            <div className="udk-reg-scan" />
            <div ref={foilRef} className="udk-reg-foil" />
            <div ref={specRef} className="udk-reg-spec" />
          </div>
          <div className="udk-reg-face udk-reg-back" aria-hidden={!paid || undefined}>
            <div className="udk-reg-q" />
            <p>Apresente na secretaria do kartódromo</p>
          </div>
        </div>
      </div>
      <span key={ringKey} className={`udk-reg-ring${ringKey ? " go" : ""}`} aria-hidden="true" />
      <canvas ref={canvasRef} className="udk-reg-fx" aria-hidden="true" />
      <div className={`udk-reg-toast${sweep ? " on" : ""}`} role="status">
        <i aria-hidden="true" />
        <span>{sweep ? "Confirmando com a InfinitePay…" : ""}</span>
      </div>
    </section>
  );
}
