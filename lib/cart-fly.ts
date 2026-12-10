/** @purpose Add-to-cart flourish: a product thumbnail arcs from the clicked button into the header cart, which then bumps. */
const DURATION = 780;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function visibleCart(): HTMLElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLElement>("[data-cart-target]")).find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) ?? null
  );
}

function thumbnail(source: HTMLElement): string | null {
  const scope = source.closest("article, dialog") ?? document;
  const img = scope.querySelector<HTMLImageElement>("img");
  return img?.currentSrc || img?.src || null;
}

export function flyToCart(source: HTMLElement) {
  if (typeof window === "undefined" || reducedMotion()) return;
  const target = visibleCart();
  if (!target) return;
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const size = 56;
  const startX = from.left + from.width / 2 - size / 2;
  const startY = from.top + from.height / 2 - size / 2;
  const dx = to.left + to.width / 2 - size / 2 - startX;
  const dy = to.top + to.height / 2 - size / 2 - startY;
  const lift = Math.min(160, Math.abs(dy) * 0.35 + 70);

  const orb = document.createElement("div");
  orb.className = "cart-fly-orb";
  orb.setAttribute("aria-hidden", "true");
  orb.setAttribute("popover", "manual");
  const src = thumbnail(source);
  if (src) orb.style.backgroundImage = `url("${src.replace(/"/g, "%22")}")`;
  else orb.dataset.empty = "true";
  Object.assign(orb.style, { left: `${startX}px`, top: `${startY}px`, width: `${size}px`, height: `${size}px` });
  document.body.appendChild(orb);
  try {
    (orb as HTMLElement & { showPopover?: () => void }).showPopover?.();
  } catch {
    // Fallback cleanly to z-index when Top Layer Popover API is unavailable.
  }

  // Parabolic arc: sample the path so x eases out while y rises then falls.
  const steps = 14;
  const frames: Keyframe[] = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const ease = 1 - Math.pow(1 - t, 2.2);
    const x = dx * ease;
    const y = dy * t * t * (3 - 2 * t) - Math.sin(Math.PI * t) * lift;
    const scale = 1 - 0.72 * t;
    return { offset: t, opacity: t > 0.92 ? 1 - (t - 0.92) / 0.08 : 1, transform: `translate(${x}px, ${y}px) scale(${scale}) rotate(${t * 200}deg)` };
  });
  const anim = orb.animate(frames, { duration: DURATION, easing: "linear", fill: "forwards" });
  anim.onfinish = anim.oncancel = () => {
    try {
      (orb as HTMLElement & { hidePopover?: () => void }).hidePopover?.();
    } catch {
      // Ignore if already detached.
    }
    orb.remove();
    target.removeAttribute("data-bump");
    void target.offsetWidth; // restart the CSS animation if it is still running
    target.setAttribute("data-bump", "true");
    window.setTimeout(() => target.removeAttribute("data-bump"), 700);
  };
}

export const CART_ADDED_EVENT = "aia:cart-added";
export type CartAddedDetail = { name: string; image: string | null; quantity: number; locale: "en" | "bn"; storageNote: boolean };
/** Tells the global CartToast what was just added. */
export const announceCartAdded = (detail: CartAddedDetail) =>
  window.dispatchEvent(new CustomEvent<CartAddedDetail>(CART_ADDED_EVENT, { detail }));
