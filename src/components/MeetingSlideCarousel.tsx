import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Grid,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Save,
  Sparkles,
} from 'lucide-react';
import { MathText } from './MathText';
import type { MeetingSlideCapture } from '../types';

export interface SlideCarouselItem extends Omit<MeetingSlideCapture, 'dataUrl' | 'analyzing'> {
  dataUrl?: string;
  analyzing?: boolean;
}

interface MeetingSlideCarouselProps {
  slides: SlideCarouselItem[];
  onCopyCode?: (slide: SlideCarouselItem) => void;
  onSaveCodeCard?: (slide: SlideCarouselItem) => void;
  onFlashcardFromSlide?: (slide: SlideCarouselItem) => void;
  onAnalyzeSlide?: (slide: SlideCarouselItem) => void;
}

export function MeetingSlideCarousel({
  slides,
  onCopyCode,
  onSaveCodeCard,
  onFlashcardFromSlide,
  onAnalyzeSlide,
}: MeetingSlideCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'carousel' | 'grid'>('carousel');
  const [autoPlay, setAutoPlay] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Keep activeIndex in bounds when slides array grows or shrinks
  useEffect(() => {
    if (slides.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= slides.length) {
      setActiveIndex(slides.length - 1);
    }
  }, [slides.length, activeIndex]);

  // Auto-advance slideshow when Auto-Play is toggled on
  useEffect(() => {
    if (!autoPlay || slides.length <= 1 || viewMode !== 'carousel') return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [autoPlay, slides.length, viewMode]);

  if (slides.length === 0) return null;

  const safeIndex = Math.min(activeIndex, slides.length - 1);
  const activeSlide = slides[safeIndex];

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <div
      className="space-y-3"
      tabIndex={0}
      onKeyDown={(e) => {
        if (viewMode !== 'carousel') return;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrev();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNext();
        }
      }}
      aria-label="Meeting Slide Carousel"
    >
      {/* Carousel Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <span className="font-semibold text-slate-900 dark:text-white">
            Slide {safeIndex + 1} of {slides.length}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-slate-500 dark:text-slate-400">
            {activeSlide.timestamp}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-500 dark:text-slate-400">
            {activeSlide.autoTriggered ? 'Auto-captured' : 'Manual capture'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {viewMode === 'carousel' && slides.length > 1 && (
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                autoPlay
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {autoPlay ? 'Pause' : 'Auto-Play'}
            </button>
          )}

          {viewMode === 'carousel' && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              {expanded ? 'Compact' : 'Expand'}
            </button>
          )}

          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('carousel')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                viewMode === 'carousel'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Layers className="w-3 h-3" />
              Carousel
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Grid className="w-3 h-3" />
              All ({slides.length})
            </button>
          </div>
        </div>
      </div>

      {/* CAROUSEL VIEW */}
      {viewMode === 'carousel' ? (
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
          {/* Main Featured Slide Stage */}
          <div className="relative bg-slate-950 flex items-center justify-center">
            {activeSlide.dataUrl ? (
              <img
                src={activeSlide.dataUrl}
                alt={activeSlide.title}
                referrerPolicy="no-referrer"
                className={`w-full object-contain bg-slate-950 transition-all ${
                  expanded ? 'max-h-[520px]' : 'max-h-[300px]'
                }`}
              />
            ) : (
              <div className="w-full min-h-[170px] px-12 py-8 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 flex flex-col items-center justify-center text-center space-y-2">
                <p className="text-xs font-mono text-slate-400">{activeSlide.timestamp}</p>
                <p className="text-base sm:text-lg font-semibold text-white max-w-xl">
                  {activeSlide.title}
                </p>
                <p className="text-xs text-slate-300 max-w-lg line-clamp-3">
                  {activeSlide.caption}
                </p>
              </div>
            )}

            {/* Left / Right Navigation Arrows */}
            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous slide"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next slide"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {/* Bottom Progress Dots */}
            {slides.length > 1 && slides.length <= 14 && (
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-slate-950/85 px-2.5 py-1 rounded-full border border-slate-800">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Jump to slide ${idx + 1}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === safeIndex ? 'w-5 bg-amber-400' : 'w-1.5 bg-slate-500 hover:bg-slate-300'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Active Slide Intelligence Details */}
          <div className="p-4 space-y-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {activeSlide.title}
                </h4>
                {activeSlide.caption && activeSlide.caption !== activeSlide.plainEnglishExplanation && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeSlide.caption}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeSlide.analyzing && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Vision OCR running...
                  </span>
                )}
                {onAnalyzeSlide && !activeSlide.plainEnglishExplanation && activeSlide.dataUrl && !activeSlide.analyzing && (
                  <button
                    type="button"
                    onClick={() => onAnalyzeSlide(activeSlide)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3" />
                    Vision OCR &amp; Extract Code
                  </button>
                )}
                {onFlashcardFromSlide && !activeSlide.analyzing && (
                  <button
                    type="button"
                    onClick={() => onFlashcardFromSlide(activeSlide)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3 text-blue-600 dark:text-cyan-400" />
                    Save Slide Note
                  </button>
                )}
              </div>
            </div>

            {activeSlide.plainEnglishExplanation && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Plain-English Explanation
                </p>
                <MathText text={activeSlide.plainEnglishExplanation} />
              </div>
            )}

            {activeSlide.extractedCode && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-600 dark:text-cyan-300">
                    Extracted {activeSlide.codeLanguage || 'python'} code
                  </span>
                  <div className="flex items-center gap-1.5">
                    {onCopyCode && (
                      <button
                        type="button"
                        onClick={() => onCopyCode(activeSlide)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                    )}
                    {onSaveCodeCard && (
                      <button
                        type="button"
                        onClick={() => onSaveCodeCard(activeSlide)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950"
                      >
                        <Save className="w-3 h-3" />
                        Save Code
                      </button>
                    )}
                  </div>
                </div>
                <pre className="p-3 rounded-lg bg-slate-950 text-cyan-200 text-xs font-mono overflow-x-auto max-h-48">
                  <code>{activeSlide.extractedCode}</code>
                </pre>
              </div>
            )}

            {activeSlide.extractedText && !activeSlide.extractedCode && (
              <details className="text-xs text-slate-600 dark:text-slate-300">
                <summary className="cursor-pointer font-medium hover:text-slate-900 dark:hover:text-white">
                  View raw OCR text extracted from slide
                </summary>
                <pre className="mt-2 p-2.5 rounded-lg bg-slate-100 dark:bg-slate-950 text-[11px] font-mono whitespace-pre-wrap max-h-36 overflow-y-auto">
                  {activeSlide.extractedText}
                </pre>
              </details>
            )}
          </div>

          {/* Horizontal Thumbnail Filmstrip */}
          {slides.length > 1 && (
            <div className="px-3 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center gap-2 overflow-x-auto">
              {slides.map((slide, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`shrink-0 w-32 rounded-lg overflow-hidden border text-left transition-all ${
                      isSelected
                        ? 'border-blue-600 ring-2 ring-blue-600/30 bg-white dark:bg-slate-900'
                        : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 opacity-75 hover:opacity-100'
                    }`}
                  >
                    {slide.dataUrl ? (
                      <img
                        src={slide.dataUrl}
                        alt={slide.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-14 object-cover bg-slate-950"
                      />
                    ) : (
                      <div className="w-full h-14 bg-slate-900 flex items-center justify-center px-2">
                        <span className="text-[10px] font-mono text-slate-300 truncate">
                          #{idx + 1} · {slide.timestamp}
                        </span>
                      </div>
                    )}
                    <div className="px-2 py-1">
                      <p className="text-[10px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {idx + 1}. {slide.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* GRID OVERVIEW MODE */
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {slides.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => {
                setActiveIndex(idx);
                setViewMode('carousel');
              }}
              className="text-left rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors flex flex-col"
            >
              {slide.dataUrl && (
                <img
                  src={slide.dataUrl}
                  alt={slide.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-32 object-cover bg-slate-950"
                />
              )}
              <div className="p-3 space-y-1.5 flex-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="font-mono">
                    Slide {idx + 1} · {slide.timestamp}
                  </span>
                  <span>{slide.autoTriggered ? 'Auto' : 'Manual'}</span>
                </div>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                  {slide.title}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {slide.plainEnglishExplanation || slide.caption}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
