import type { PointerEvent } from "react";

/** Onda de toque nos botões do wizard. Não roda com prefers-reduced-motion. */
export function rippleOnPress(event: PointerEvent<HTMLElement>) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const button = event.currentTarget;
  const rect = button.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  const span = document.createElement("span");
  span.className = "udk-reg-rip";
  span.style.width = `${size}px`;
  span.style.height = `${size}px`;
  span.style.left = `${event.clientX - rect.left - size / 2}px`;
  span.style.top = `${event.clientY - rect.top - size / 2}px`;
  button.appendChild(span);
  window.setTimeout(() => span.remove(), 650);
}
