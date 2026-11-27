/** Marca de escolha (check) usada nas opções de categoria e nos aceites de termo. */
export function ChoiceIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true" focusable="false">
      <path d="M3 8.5l3.2 3L13 4.5" />
    </svg>
  );
}
