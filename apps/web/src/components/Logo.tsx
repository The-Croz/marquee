import { useId } from 'react';

/**
 * The Marquee mark: an M drawn in three parallel bands, like the speed lines on a
 * 1930s Streamline Moderne marquee. The middle band is cut out with a mask, so the
 * mark sits on any background. Drawing spans x 14-86, y -1-90 (the pointed corners
 * reach up to y -1).
 */
export const MARK_PATHS = {
  outer: 'M24 82V26l26 30 26-30v56',
  gap: 'M24 86V26l26 30 26-30v60',
  inner: 'M24 90V26l26 30 26-30v64',
} as const;

export function LogoMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="12 -3 76 95" className={className} aria-hidden="true" focusable="false">
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="-10" width="100" height="110">
        <g fill="none" strokeLinejoin="miter" strokeMiterlimit={10}>
          <path d={MARK_PATHS.outer} stroke="#fff" strokeWidth={20} />
          <path d={MARK_PATHS.gap} stroke="#000" strokeWidth={11} />
          <path d={MARK_PATHS.inner} stroke="#fff" strokeWidth={4} />
        </g>
      </mask>
      <rect x="0" y="-10" width="100" height="110" fill="currentColor" mask={`url(#${id})`} />
    </svg>
  );
}
