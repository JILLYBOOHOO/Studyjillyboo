import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useAccessibility } from './AccessibilityContext';

interface CursorParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  shape: 'circle' | 'diamond' | 'ring';
}

export function SciFiCursor() {
  const { customCursorEnabled, sciFiMode, themeConfig } = useAccessibility();
  const ringRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<CursorParticle[]>([]);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const hoverRef = useRef(false);

  const [active, setActive] = useState(false);
  const [hoverInteractive, setHoverInteractive] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shouldActivate = Boolean(customCursorEnabled && sciFiMode && finePointer && !reducedMotion);

    setActive(shouldActivate);
    document.documentElement.classList.toggle('custom-cursor-active', shouldActivate);

    return () => {
      document.documentElement.classList.remove('custom-cursor-active');
    };
  }, [customCursorEnabled, sciFiMode]);

  useEffect(() => {
    if (!active || !ringRef.current || !dotRef.current) return;

    const ring = ringRef.current;
    const dot = dotRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') || null;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      if (!canvas) return;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resizeCanvas();

    const moveRingX = gsap.quickTo(ring, 'x', { duration: 0.2, ease: 'power3.out' });
    const moveRingY = gsap.quickTo(ring, 'y', { duration: 0.2, ease: 'power3.out' });
    const moveDotX = gsap.quickTo(dot, 'x', { duration: 0.05, ease: 'power2.out' });
    const moveDotY = gsap.quickTo(dot, 'y', { duration: 0.05, ease: 'power2.out' });

    const pickPaletteColor = () => {
      const style = themeConfig.cursorParticleStyle;
      if (style === 'gold_shimmer') {
        const golds = ['#fde68a', '#fbbf24', '#f59e0b', '#fffbeb'];
        return golds[Math.floor(Math.random() * golds.length)];
      }
      if (style === 'orbital_stardust') {
        const palette = [themeConfig.neonPrimary, themeConfig.neonSecondary, '#e2e8f0', '#fbbf24'];
        return palette[Math.floor(Math.random() * palette.length)];
      }
      const sparks = [
        themeConfig.neonPrimary,
        themeConfig.neonSecondary,
        themeConfig.metallicGoldAccents ? '#fbbf24' : themeConfig.neonPrimary,
      ];
      return sparks[Math.floor(Math.random() * sparks.length)];
    };

    const spawnTrailParticles = (x: number, y: number, speed: number) => {
      if (themeConfig.cursorParticleStyle === 'off') return;
      const density = Math.max(1, Math.min(10, themeConfig.cursorParticleDensity));
      const count = Math.min(4, Math.max(1, Math.floor((speed / 14) * (density / 5))));
      for (let i = 0; i < count; i++) {
        if (particlesRef.current.length > 140) {
          particlesRef.current.shift();
        }
        const angle = Math.random() * Math.PI * 2;
        const mag =
          themeConfig.cursorParticleStyle === 'orbital_stardust'
            ? 0.25 + Math.random() * 0.9
            : 0.45 + Math.random() * 1.4;
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag - (themeConfig.cursorParticleStyle === 'gold_shimmer' ? 0.35 : 0),
          size:
            themeConfig.cursorParticleStyle === 'orbital_stardust'
              ? 1.5 + Math.random() * 2.8
              : 1.4 + Math.random() * 2.2,
          alpha: 0.85,
          decay: 0.02 + Math.random() * 0.022,
          color: pickPaletteColor(),
          shape: themeConfig.cursorParticleStyle === 'gold_shimmer' ? 'diamond' : 'circle',
        });
      }
    };

    const spawnBurst = (x: number, y: number) => {
      if (themeConfig.cursorParticleStyle === 'off') return;
      const count = Math.max(10, Math.min(20, themeConfig.cursorParticleDensity * 2 + 4));
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 1.8 + Math.random() * 3.4;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2 + Math.random() * 2.4,
          alpha: 1,
          decay: 0.028 + Math.random() * 0.02,
          color: pickPaletteColor(),
          shape: i % 2 === 0 ? 'diamond' : 'circle',
        });
      }
      // Subtle shockwave ring
      particlesRef.current.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 6,
        alpha: 0.75,
        decay: 0.045,
        color: themeConfig.metallicGoldAccents ? '#fbbf24' : themeConfig.neonPrimary,
        shape: 'ring',
      });
    };

    let rafId = 0;
    const renderLoop = () => {
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        const list = particlesRef.current;
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i];
          p.alpha -= p.decay;
          if (p.alpha <= 0.01) {
            list.splice(i, 1);
            continue;
          }

          if (p.shape === 'ring') {
            p.size += 2.6;
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            continue;
          }

          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.96;
          p.vy *= 0.96;

          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.color;
          if (p.shape === 'diamond') {
            ctx.translate(p.x, p.y);
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') {
        setVisible(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'IFRAME') {
        setVisible(false);
        return;
      }

      setVisible(true);
      moveRingX(e.clientX);
      moveRingY(e.clientY);
      moveDotX(e.clientX);
      moveDotY(e.clientY);

      const prev = lastPosRef.current;
      if (prev) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          spawnTrailParticles(e.clientX, e.clientY, dist);
          lastPosRef.current = { x: e.clientX, y: e.clientY };
        }
      } else {
        lastPosRef.current = { x: e.clientX, y: e.clientY };
      }

      const interactive = Boolean(
        target?.closest(
          'button, a, [role="tab"], [role="button"], select, [draggable="true"], [data-tilt-card="true"]',
        ),
      );
      hoverRef.current = interactive;
      setHoverInteractive(interactive);
    };

    const onDown = (e: PointerEvent) => {
      gsap.to(ring, { scale: 0.74, duration: 0.12, ease: 'power2.out' });
      spawnBurst(e.clientX, e.clientY);
    };

    const onUp = () => {
      gsap.to(ring, { scale: hoverRef.current ? 1.48 : 1, duration: 0.2, ease: 'power2.out' });
    };

    const onLeaveWindow = () => {
      setVisible(false);
      lastPosRef.current = null;
    };

    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseleave', onLeaveWindow);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onLeaveWindow);
    };
  }, [
    active,
    themeConfig.cursorParticleDensity,
    themeConfig.cursorParticleStyle,
    themeConfig.metallicGoldAccents,
    themeConfig.neonPrimary,
    themeConfig.neonSecondary,
  ]);

  useEffect(() => {
    if (!active || !ringRef.current) return;
    gsap.to(ringRef.current, {
      scale: hoverInteractive ? 1.48 : 1,
      duration: 0.2,
      ease: 'power2.out',
    });
  }, [active, hoverInteractive]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[9999] transition-opacity duration-150 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Interactive Particle Trail & Click Burst Canvas */}
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none" />

      {/* Outer Neon / Metallic Gold Lock-On Reticle */}
      <div
        ref={ringRef}
        style={{
          borderColor: hoverInteractive
            ? themeConfig.metallicGoldAccents
              ? '#fbbf24'
              : themeConfig.neonSecondary
            : themeConfig.neonPrimary,
          boxShadow: hoverInteractive
            ? `0 0 18px ${themeConfig.metallicGoldAccents ? 'rgba(251,191,36,0.72)' : 'rgba(var(--theme-neon-2-rgb), 0.72)'}`
            : `0 0 14px rgba(var(--theme-neon-1-rgb), 0.58)`,
        }}
        className={`fixed top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full border-2 transition-colors duration-150 ${
          hoverInteractive ? 'bg-amber-400/10' : ''
        }`}
      />

      {/* Inner Precision Diamond */}
      <div
        ref={dotRef}
        style={{
          background: themeConfig.metallicGoldAccents
            ? 'linear-gradient(135deg, #fef08a 0%, #fbbf24 55%, #ca8a04 100%)'
            : `linear-gradient(135deg, ${themeConfig.neonPrimary}, ${themeConfig.neonSecondary})`,
        }}
        className="fixed top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rotate-45 shadow-[0_0_10px_rgba(251,191,36,0.85)]"
      />
    </div>
  );
}
