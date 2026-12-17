import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

gsap.defaults({
  duration: 0.72,
  ease: 'power3.out',
});

/**
 * Attaches a 60fps GPU-composited cursor spotlight inside a container using gsap.quickTo().
 * Returns a cleanup function for safe teardown.
 */
export function attachQuickSpotlight(
  container: HTMLElement,
  spotlight: HTMLElement
): () => void {
  const xTo = gsap.quickTo(spotlight, 'x', { duration: 0.35, ease: 'power3.out' });
  const yTo = gsap.quickTo(spotlight, 'y', { duration: 0.35, ease: 'power3.out' });
  const opacityTo = gsap.quickTo(spotlight, 'opacity', { duration: 0.25, ease: 'power2.out' });

  let rect = container.getBoundingClientRect();

  const onEnter = () => {
    rect = container.getBoundingClientRect();
    opacityTo(1);
  };

  const onMove = (e: PointerEvent) => {
    xTo(e.clientX - rect.left);
    yTo(e.clientY - rect.top);
  };

  const onLeave = () => {
    opacityTo(0);
  };

  const onResize = () => {
    rect = container.getBoundingClientRect();
  };

  container.addEventListener('pointerenter', onEnter);
  container.addEventListener('pointermove', onMove);
  container.addEventListener('pointerleave', onLeave);
  window.addEventListener('resize', onResize, { passive: true });

  return () => {
    container.removeEventListener('pointerenter', onEnter);
    container.removeEventListener('pointermove', onMove);
    container.removeEventListener('pointerleave', onLeave);
    window.removeEventListener('resize', onResize);
  };
}

export { gsap, ScrollTrigger, useGSAP };
