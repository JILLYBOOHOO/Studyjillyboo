import { useEffect, useRef, useState } from 'react';
import { getRelativeLuminance } from '../lib/themeContrast';
import { useAccessibility } from './AccessibilityContext';

export function ThemeBackgroundLayer() {
  const { themeConfig, colorMode, sciFiMode, highContrast, reducedMotion: userReducedMotion } =
    useAccessibility();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mediaError, setMediaError] = useState(false);
  const [lowDataMode, setLowDataMode] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('low-data-mode'),
  );

  // Sync with html.low-data-mode toggled by 2G / Offline Lite Mode
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setLowDataMode(root.classList.contains('low-data-mode'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Reset media error whenever URL or mode changes
  useEffect(() => {
    setMediaError(false);
  }, [themeConfig.backgroundMode, themeConfig.backgroundImageUrl, themeConfig.backgroundVideoUrl]);

  // Procedural futuristic holographic prism + floating starfield canvas for 'ambient_canvas' mode
  useEffect(() => {
    if (themeConfig.backgroundMode !== 'ambient_canvas' || highContrast || lowDataMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      userReducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const stars = Array.from({ length: 64 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.6,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.22,
      phase: Math.random() * Math.PI * 2,
    }));

    let t = 0;
    let rafId = 0;

    const draw = () => {
      t += reducedMotion ? 0 : 0.008;
      ctx.fillStyle = colorMode === 'dark' ? '#04060d' : '#f1f5f9';
      ctx.fillRect(0, 0, width, height);

      // Slow-drifting holographic prism aurora blobs
      const orbs = [
        {
          x: width * (0.2 + Math.sin(t * 0.8) * 0.12),
          y: height * (0.25 + Math.cos(t * 0.6) * 0.1),
          r: Math.max(width, height) * 0.36,
          color: themeConfig.neonPrimary,
          alpha: colorMode === 'dark' ? 0.22 : 0.16,
        },
        {
          x: width * (0.78 + Math.cos(t * 0.7) * 0.12),
          y: height * (0.3 + Math.sin(t * 0.9) * 0.12),
          r: Math.max(width, height) * 0.34,
          color: themeConfig.neonSecondary,
          alpha: colorMode === 'dark' ? 0.2 : 0.14,
        },
        {
          x: width * (0.5 + Math.sin(t * 0.5) * 0.16),
          y: height * (0.78 + Math.cos(t * 0.75) * 0.08),
          r: Math.max(width, height) * 0.3,
          color: themeConfig.metallicGoldAccents ? '#fbbf24' : themeConfig.neonPrimary,
          alpha: colorMode === 'dark' ? 0.14 : 0.1,
        },
      ];

      for (const orb of orbs) {
        const grad = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
        grad.addColorStop(0, orb.color);
        grad.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalAlpha = orb.alpha;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // Drifting micro-constellation particles
      for (const s of stars) {
        if (!reducedMotion) {
          s.x = (s.x + s.vx + width) % width;
          s.y = (s.y + s.vy + height) % height;
        }
        const twinkle = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3 + s.phase));
        ctx.save();
        ctx.globalAlpha = colorMode === 'dark' ? twinkle * 0.7 : twinkle * 0.35;
        ctx.fillStyle = colorMode === 'dark' ? '#e2e8f0' : '#334155';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    window.addEventListener('resize', resize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [
    colorMode,
    highContrast,
    lowDataMode,
    themeConfig.backgroundMode,
    themeConfig.metallicGoldAccents,
    themeConfig.neonPrimary,
    themeConfig.neonSecondary,
    userReducedMotion,
  ]);

  if (highContrast) {
    return (
      <div
        aria-hidden="true"
        className={`fixed inset-0 -z-20 pointer-events-none ${
          colorMode === 'dark' ? 'bg-slate-950' : 'bg-white'
        }`}
      />
    );
  }

  const gradientIsLight = getRelativeLuminance(themeConfig.gradientColor1) > 0.45;
  const solidIsLight = getRelativeLuminance(themeConfig.solidColor || '#faf7f0') > 0.45;

  const darkFallbackGradient = `linear-gradient(${themeConfig.gradientAngle}deg, #050814, #0b1430 52%, #120d26)`;
  const lightFallbackGradient = `linear-gradient(${themeConfig.gradientAngle}deg, #fcfaf4, #f6f0e3 52%, #faf6ec)`;

  const fallbackGradient =
    colorMode === 'dark'
      ? !gradientIsLight
        ? `linear-gradient(${themeConfig.gradientAngle}deg, ${themeConfig.gradientColor1}, ${themeConfig.gradientColor2} 52%, ${themeConfig.gradientColor3})`
        : darkFallbackGradient
      : gradientIsLight
        ? `linear-gradient(${themeConfig.gradientAngle}deg, ${themeConfig.gradientColor1}, ${themeConfig.gradientColor2} 52%, ${themeConfig.gradientColor3})`
        : lightFallbackGradient;

  const activeGradient =
    colorMode === 'dark'
      ? !gradientIsLight || themeConfig.customPaletteEnabled
        ? `linear-gradient(${themeConfig.gradientAngle}deg, ${themeConfig.gradientColor1} 0%, ${themeConfig.gradientColor2} 50%, ${themeConfig.gradientColor3} 100%)`
        : darkFallbackGradient
      : gradientIsLight || themeConfig.customPaletteEnabled
        ? `linear-gradient(${themeConfig.gradientAngle}deg, ${themeConfig.gradientColor1} 0%, ${themeConfig.gradientColor2} 50%, ${themeConfig.gradientColor3} 100%)`
        : lightFallbackGradient;

  const resolvedSolidColor =
    colorMode === 'dark'
      ? !solidIsLight || themeConfig.customPaletteEnabled
        ? themeConfig.solidColor || '#050814'
        : '#050814'
      : solidIsLight || themeConfig.customPaletteEnabled
        ? themeConfig.solidColor || '#faf7f0'
        : '#faf7f0';

  const dimAlpha = Math.max(0, Math.min(0.88, themeConfig.backgroundDimOpacity));
  const blurPx = Math.max(0, Math.min(20, themeConfig.backgroundBlurPx));

  return (
    <div aria-hidden="true" className="fixed inset-0 -z-20 pointer-events-none overflow-hidden">
      {/* Base Layer */}
      {themeConfig.backgroundMode === 'solid' && (
        <div
          className="absolute inset-0 transition-colors duration-300"
          style={{
            backgroundColor: resolvedSolidColor,
          }}
        />
      )}

      {themeConfig.backgroundMode === 'gradient' && (
        <div
          className={`absolute inset-0 ${themeConfig.animatedGradient && !lowDataMode ? 'theme-animated-gradient' : ''}`}
          style={{ backgroundImage: activeGradient }}
        />
      )}

      {themeConfig.backgroundMode === 'notebook_paper' && (
        <div className="absolute inset-0 notebook-paper-bg">
          {/* 3-ring binder punch holes along the left stationery margin */}
          <div className="hidden sm:flex flex-col justify-around h-full pl-3.5 py-20 pointer-events-none">
            <span className="w-5 h-5 rounded-full bg-slate-200/85 dark:bg-slate-800/80 border border-slate-300/90 dark:border-slate-700 shadow-inner" />
            <span className="w-5 h-5 rounded-full bg-slate-200/85 dark:bg-slate-800/80 border border-slate-300/90 dark:border-slate-700 shadow-inner" />
            <span className="w-5 h-5 rounded-full bg-slate-200/85 dark:bg-slate-800/80 border border-slate-300/90 dark:border-slate-700 shadow-inner" />
          </div>
        </div>
      )}

      {themeConfig.backgroundMode === 'ambient_canvas' &&
        (lowDataMode ? (
          <div className="absolute inset-0" style={{ backgroundImage: fallbackGradient }} />
        ) : (
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        ))}

      {themeConfig.backgroundMode === 'image' && (
        <>
          <div className="absolute inset-0" style={{ backgroundImage: fallbackGradient }} />
          {themeConfig.backgroundImageUrl && !mediaError && (
            <img
              src={themeConfig.backgroundImageUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setMediaError(true)}
              style={{
                filter: blurPx > 0 && !lowDataMode ? `blur(${blurPx}px)` : undefined,
                transform: blurPx > 0 && !lowDataMode ? 'scale(1.06)' : undefined,
              }}
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-300"
            />
          )}
        </>
      )}

      {themeConfig.backgroundMode === 'video' && (
        <>
          <div className="absolute inset-0" style={{ backgroundImage: fallbackGradient }} />
          {themeConfig.backgroundVideoUrl && !mediaError && !lowDataMode && (
            <video
              key={themeConfig.backgroundVideoUrl}
              src={themeConfig.backgroundVideoUrl}
              autoPlay
              loop
              muted
              playsInline
              onError={() => setMediaError(true)}
              style={{
                filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
                transform: blurPx > 0 ? 'scale(1.06)' : undefined,
              }}
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
        </>
      )}

      {/* Subtle Sci-Fi Neon Aura Blooms (when Sci-Fi FX is on and not notebook paper) */}
      {sciFiMode && themeConfig.backgroundMode !== 'notebook_paper' && !lowDataMode && (
        <div
          className="absolute inset-0 opacity-75"
          style={{
            backgroundImage: `radial-gradient(circle at 14% 4%, rgba(var(--theme-neon-1-rgb), ${
              colorMode === 'dark' ? '0.18' : '0.1'
            }), transparent 38%), radial-gradient(circle at 86% 12%, rgba(var(--theme-neon-2-rgb), ${
              colorMode === 'dark' ? '0.16' : '0.09'
            }), transparent 36%)`,
          }}
        />
      )}

      {/* Optional Architectural Cyber HUD Grid */}
      {sciFiMode && themeConfig.cyberGridOverlay && themeConfig.backgroundMode !== 'notebook_paper' && !lowDataMode && (
        <div className="absolute inset-0 theme-cyber-grid opacity-70" />
      )}

      {/* Readability Contrast Scrim */}
      {dimAlpha > 0 && (
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{
            backgroundColor:
              colorMode === 'dark'
                ? `rgba(4, 7, 18, ${dimAlpha})`
                : `rgba(248, 250, 252, ${dimAlpha})`,
          }}
        />
      )}
    </div>
  );
}
