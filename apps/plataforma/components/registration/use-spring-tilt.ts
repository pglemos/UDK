"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

type Spring = { v: number; x: number; t: number };
type Params = [number, number];

export type SpringRigRefs = {
  stageRef: RefObject<HTMLElement | null>;
  rigRef: RefObject<HTMLElement | null>;
  specRef: RefObject<HTMLElement | null>;
  foilRef: RefObject<HTMLElement | null>;
  shadowRef: RefObject<HTMLElement | null>;
};

export type SpringRigControls = {
  /** Gira a credencial com mola (graus). Usado no celebrar e ao trocar de categoria. */
  spin: (degrees: number) => void;
  /** Pequeno empurrão de escala, como o clique em um campo concluído. */
  punch: () => void;
};

const TILT_PARAMS: Params = [120, 13];
const SPIN_PARAMS: Params = [60, 9];
const Y_PARAMS: Params = [90, 11];

function step(o: Spring, [k, d]: Params, dt: number) {
  const a = -k * (o.x - o.t) - d * o.v;
  o.v += a * dt;
  o.x += o.v * dt;
}

/**
 * Física de mola da credencial (portada do protótipo): inclinação que segue o ponteiro,
 * flutuação em repouso, sombra do piso e brilho/foil acompanhando a inclinação.
 * Escreve direto no DOM via refs para não re-renderizar a cada quadro.
 * Com prefers-reduced-motion, as molas assentam sem animação.
 */
export type SpringRigOptions = {
  /** Multiplica a amplitude da inclinação (1 = credencial do cadastro). */
  amplitude?: number;
  /** Quando verdadeiro, a inclinação pelo ponteiro fica pausada (ex.: campo em foco). */
  paused?: RefObject<boolean>;
  /** Estado inicial da entrada: deslocamento vertical (px) e inclinações (graus). Padrão: credencial. */
  entry?: { offset: number; rx: number; ry: number };
};

export function useSpringRig(
  refs: SpringRigRefs,
  reduced: boolean,
  options: SpringRigOptions = {},
): SpringRigControls {
  const amplitude = options.amplitude ?? 1;
  const paused = options.paused;
  const entry = options.entry;
  // Estado mutável estável (não lido durante o render): a física escreve aqui a cada quadro.
  const simRef = useRef({
    S: {
      rx: { v: 0, x: entry?.rx ?? 70, t: 0 },
      ry: { v: 0, x: entry?.ry ?? -25, t: 0 },
      y: { v: 0, x: entry?.offset ?? -420, t: 0 },
      s: { v: 0, x: 0.9, t: 1 },
      spin: { v: 0, x: 0, t: 0 },
    } satisfies Record<string, Spring>,
    p: { hover: false, px: 0.5, py: 0.4 },
  });
  const [controls] = useState<SpringRigControls>(() => ({
    spin: (degrees) => {
      simRef.current.S.spin.v += degrees;
    },
    punch: () => {
      simRef.current.S.s.v += 2.2;
    },
  }));

  useEffect(() => {
    const stage = refs.stageRef.current;
    const { rigRef, specRef, foilRef, shadowRef } = refs;
    if (!stage) return;
    const S = simRef.current.S;
    const p = simRef.current.p;
    const t0 = performance.now();
    let last = t0;
    let frameId = 0;

    const onMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      p.px = (e.clientX - r.left) / r.width;
      p.py = (e.clientY - r.top) / r.height;
      p.hover = true;
    };
    const onLeave = () => {
      p.hover = false;
    };
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);

    const render = () => {
      const rig = rigRef.current;
      if (rig) {
        rig.style.transform = `translateY(${S.y.x}px) scale(${S.s.x}) rotateX(${S.rx.x}deg) rotateY(${S.ry.x + S.spin.x}deg)`;
      }
      const lx = 50 + S.ry.x * 2.2;
      const ly = 40 - S.rx.x * 2.2;
      if (specRef.current) {
        specRef.current.style.background = `radial-gradient(420px circle at ${lx}% ${ly}%, #ffffffcc, transparent 45%)`;
      }
      if (foilRef.current) {
        foilRef.current.style.backgroundPosition = `${50 + S.ry.x * 3}% ${50 + S.rx.x * 3}%`;
      }
      const lift = Math.max(0, -S.y.x) / 400;
      if (shadowRef.current) {
        shadowRef.current.style.transform = `scale(${1 - lift * 0.6 + S.ry.x / 300}) translateX(${S.ry.x * 2}px)`;
        shadowRef.current.style.opacity = String(0.7 - lift * 0.6);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      const follow = p.hover && !paused?.current;
      if (follow) {
        S.ry.t = (p.px - 0.5) * 38 * amplitude;
        S.rx.t = -(p.py - 0.5) * 30 * amplitude;
      } else {
        S.ry.t = Math.sin(t * 0.6) * 9 * amplitude;
        S.rx.t = Math.cos(t * 0.8) * 5 * amplitude;
      }
      S.y.t = p.hover ? 0 : Math.sin(t * 1.1) * 8;
      step(S.rx, TILT_PARAMS, dt);
      step(S.ry, TILT_PARAMS, dt);
      step(S.s, TILT_PARAMS, dt);
      step(S.y, Y_PARAMS, dt);
      step(S.spin, SPIN_PARAMS, dt);
      render();
      frameId = requestAnimationFrame(frame);
    };

    if (reduced) {
      // Sem movimento: assenta tudo no alvo e desenha uma vez.
      S.rx.x = S.rx.t;
      S.ry.x = S.ry.t;
      S.y.x = 0;
      S.s.x = 1;
      S.spin.x = 0;
      render();
    } else {
      frameId = requestAnimationFrame(frame);
    }

    return () => {
      cancelAnimationFrame(frameId);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
    };
    // Refs e o estado da simulação são estáveis; só o modo de movimento reinicia a física.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  return controls;
}
