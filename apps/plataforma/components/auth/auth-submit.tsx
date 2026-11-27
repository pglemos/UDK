"use client";

import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { rippleOnPress } from "../registration/ripple";
import { useReducedMotion } from "./use-reduced-motion";

type Particle = { angle: number; distance: number; kind: "cyan" | "white" | "checker" };

const KINDS: Particle["kind"][] = ["cyan", "white", "checker"];
const PARTICLES: Particle[] = Array.from({ length: 12 }, (_, index) => ({
  angle: index * 30,
  distance: 72 + (index % 3) * 14,
  kind: KINDS[index % KINDS.length] ?? "cyan",
}));

type AuthSubmitProps = {
  label: string;
  loading: boolean;
  done: boolean;
  disabled: boolean;
};

/**
 * Botão principal: gradiente ciano, onda de toque, varredura de luz no carregamento
 * e, ao concluir (cadastro ou e-mail enviado), vira um check com um pequeno estouro de partículas.
 */
export function AuthSubmit({ label, loading, done, disabled }: AuthSubmitProps) {
  const reduced = useReducedMotion();
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (done) setBurst((count) => count + 1);
  }, [done]);

  const state = done ? "done" : loading ? "loading" : "idle";
  const Icon = done ? Check : loading ? LoaderCircle : ArrowRight;

  return (
    <button
      type="submit"
      className="udk-auth-submit"
      data-state={state}
      disabled={disabled}
      aria-busy={loading || undefined}
      onPointerDown={rippleOnPress}
    >
      <span className="udk-auth-sweep" aria-hidden="true" />
      <Icon className={loading ? "udk-auth-spin" : undefined} aria-hidden="true" />
      <span>{label}</span>
      {done && !reduced ? (
        <span key={burst} className="udk-auth-burst" aria-hidden="true">
          {PARTICLES.map((particle, index) => (
            <i
              key={index}
              className={`is-${particle.kind}`}
              style={
                {
                  "--ua-angle": `${particle.angle}deg`,
                  "--ua-dist": `${particle.distance}px`,
                } as CSSProperties
              }
            />
          ))}
        </span>
      ) : null}
    </button>
  );
}
