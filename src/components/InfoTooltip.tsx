import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';

interface TooltipProps {
  content: string;
  title?: string;
  placement?: 'top' | 'bottom';
  children: ReactNode;
  className?: string;
}

/**
 * Precision viewport-clamped tooltip that works cleanly with mouse hover,
 * keyboard focus, and screen readers without clipping inside overflow containers.
 */
export function Tooltip({
  content,
  title,
  placement = 'top',
  children,
  className = 'inline-flex',
}: TooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; actualPlacement: 'top' | 'bottom' } | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipId = useId();

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const preferredTop = placement === 'top' && rect.top > 88;
    const actualPlacement: 'top' | 'bottom' = preferredTop ? 'top' : placement === 'bottom' || rect.top <= 88 ? 'bottom' : 'top';
    const margin = 12;
    const rawLeft = rect.left + rect.width / 2;
    const clampedLeft = Math.max(132, Math.min(window.innerWidth - 132, rawLeft));
    const top = actualPlacement === 'top' ? rect.top - margin : rect.bottom + margin;
    setCoords({ top, left: clampedLeft, actualPlacement });
  }, [placement]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onScrollOrResize = () => updatePosition();
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open, updatePosition]);

  return (
    <span
      ref={triggerRef}
      className={className}
      aria-describedby={open ? tooltipId : undefined}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && coords && (
        <span
          id={tooltipId}
          role="tooltip"
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            transform:
              coords.actualPlacement === 'top'
                ? 'translate(-50%, -100%)'
                : 'translate(-50%, 0)',
          }}
          className="z-[90] pointer-events-none w-60 max-w-[calc(100vw-24px)] rounded-xl bg-slate-950/95 text-slate-100 border border-cyan-400/40 px-3 py-2 text-left shadow-xl backdrop-blur-md"
        >
          {title && (
            <span className="block text-[11px] font-bold text-cyan-300 tracking-wide mb-0.5">
              {title}
            </span>
          )}
          <span className="block text-[11px] leading-snug text-slate-200 font-normal">
            {content}
          </span>
        </span>
      )}
    </span>
  );
}

interface InfoHintProps {
  title?: string;
  content: string;
  placement?: 'top' | 'bottom';
  className?: string;
}

/**
 * Tap + hover + keyboard-focusable "?" help trigger for dense mobile & desktop cards.
 */
export function InfoHint({ title, content, placement = 'top', className = '' }: InfoHintProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; actualPlacement: 'top' | 'bottom' } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const tooltipId = useId();

  const updatePosition = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const actualPlacement: 'top' | 'bottom' =
      placement === 'top' && rect.top > 92 ? 'top' : 'bottom';
    const clampedLeft = Math.max(132, Math.min(window.innerWidth - 132, rect.left + rect.width / 2));
    const top = actualPlacement === 'top' ? rect.top - 10 : rect.bottom + 10;
    setCoords({ top, left: clampedLeft, actualPlacement });
  }, [placement]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onClose = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent && e.key === 'Escape') {
        setOpen(false);
      } else if (e instanceof MouseEvent && btnRef.current && !btnRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onClose);
    window.addEventListener('keydown', onClose);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('mousedown', onClose);
      window.removeEventListener('keydown', onClose);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={title ? `Help: ${title}` : 'Show tip'}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-slate-400 hover:text-cyan-500 dark:hover:text-cyan-300 transition-colors shrink-0 ${className}`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && coords && (
        <div
          id={tooltipId}
          role="tooltip"
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            transform:
              coords.actualPlacement === 'top'
                ? 'translate(-50%, -100%)'
                : 'translate(-50%, 0)',
          }}
          className="z-[95] pointer-events-none w-64 max-w-[calc(100vw-24px)] rounded-xl bg-slate-950/95 text-slate-100 border border-cyan-400/45 px-3 py-2.5 text-left shadow-2xl backdrop-blur-md"
        >
          {title && (
            <p className="text-[11px] font-bold text-cyan-300 tracking-wide mb-0.5">{title}</p>
          )}
          <p className="text-[11px] leading-relaxed text-slate-200">{content}</p>
        </div>
      )}
    </>
  );
}
