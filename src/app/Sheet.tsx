import type { ComponentChildren } from 'preact';
export function Sheet({ onClose, children }: { onClose: () => void; children: ComponentChildren }) {
  return (
    <>
      <div class="scrim" onClick={onClose} />
      <section class="sheet" role="dialog" aria-modal="true"><div class="grabber" />{children}</section>
    </>
  );
}
