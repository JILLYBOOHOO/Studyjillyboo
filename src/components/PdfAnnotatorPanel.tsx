import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  FileText,
  GripHorizontal,
  Highlighter,
  Loader2,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  StickyNote,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { loadPdfBlob, savePdfBlob } from '../lib/pdfStorage';
import type {
  ModuleAnnotation,
  ModuleGuide,
  PdfAnnotationColor,
  PdfAnnotationKind,
  PdfHighlightRect,
} from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfAnnotatorPanelProps {
  module: ModuleGuide;
  annotations: ModuleAnnotation[];
  onCreateAnnotation: (
    annotation: Omit<ModuleAnnotation, 'id' | 'createdAt'>,
  ) => Promise<string>;
  onUpdateAnnotation: (
    annotationId: string,
    updates: {
      noteText?: string;
      color?: PdfAnnotationColor;
      anchorX?: number;
      anchorY?: number;
    },
    kind?: PdfAnnotationKind,
  ) => Promise<void>;
  onDeleteAnnotation: (annotationId: string) => Promise<void>;
  onSaveToNotebook?: (title: string, content: string, courseCode: string) => Promise<void>;
}

type ToolMode = 'select' | 'highlight' | 'sticky_note';
type AnnotationFilter = 'all' | 'highlight' | 'sticky_note';

interface PendingPdfSelection {
  pageNumber: number;
  selectedText: string;
  rects: PdfHighlightRect[];
  anchorX: number;
  anchorY: number;
}

interface PendingDocSelection {
  sectionKey: string;
  startOffset: number;
  endOffset: number;
  selectedText: string;
  anchorX: number;
  anchorY: number;
}

interface DraftStickyNote {
  pageNumber: number;
  targetSurface: 'pdf_page' | 'document_text';
  anchorX: number;
  anchorY: number;
  color: PdfAnnotationColor;
  noteText: string;
}

const COLOR_OPTIONS: Array<{
  id: PdfAnnotationColor;
  label: string;
  swatchHex: string;
  highlightRgba: string;
  highlightMarkBg: string;
  noteBgHex: string;
  noteBorderHex: string;
  noteInkHex: string;
  pinBgClass: string;
}> = [
  {
    id: 'amber',
    label: 'Amber',
    swatchHex: '#f59e0b',
    highlightRgba: 'rgba(251, 191, 36, 0.42)',
    highlightMarkBg: '#fde68a',
    noteBgHex: '#fef3c7',
    noteBorderHex: '#f59e0b',
    noteInkHex: '#451a03',
    pinBgClass: 'bg-amber-400 text-amber-950 border-amber-600',
  },
  {
    id: 'emerald',
    label: 'Mint',
    swatchHex: '#10b981',
    highlightRgba: 'rgba(52, 211, 153, 0.36)',
    highlightMarkBg: '#a7f3d0',
    noteBgHex: '#d1fae5',
    noteBorderHex: '#10b981',
    noteInkHex: '#064e3b',
    pinBgClass: 'bg-emerald-400 text-emerald-950 border-emerald-600',
  },
  {
    id: 'sky',
    label: 'Sky',
    swatchHex: '#0ea5e9',
    highlightRgba: 'rgba(56, 189, 248, 0.36)',
    highlightMarkBg: '#bae6fd',
    noteBgHex: '#e0f2fe',
    noteBorderHex: '#0ea5e9',
    noteInkHex: '#0c4a6e',
    pinBgClass: 'bg-sky-400 text-sky-950 border-sky-600',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatchHex: '#f43f5e',
    highlightRgba: 'rgba(251, 113, 133, 0.36)',
    highlightMarkBg: '#fecdd3',
    noteBgHex: '#ffe4e6',
    noteBorderHex: '#f43f5e',
    noteInkHex: '#881337',
    pinBgClass: 'bg-rose-400 text-rose-950 border-rose-600',
  },
];

function getColorMeta(color: PdfAnnotationColor) {
  return COLOR_OPTIONS.find((c) => c.id === color) || COLOR_OPTIONS[0];
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function mergeLineRects(rawRects: PdfHighlightRect[]): PdfHighlightRect[] {
  if (rawRects.length <= 1) return rawRects;
  const sorted = [...rawRects].sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: PdfHighlightRect[] = [];
  for (const r of sorted) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Math.abs(prev.y - r.y) < 1.0 &&
      Math.abs(prev.h - r.h) < 1.2 &&
      r.x <= prev.x + prev.w + 1.4
    ) {
      const right = Math.max(prev.x + prev.w, r.x + r.w);
      const bottom = Math.max(prev.y + prev.h, r.y + r.h);
      prev.x = Math.min(prev.x, r.x);
      prev.y = Math.min(prev.y, r.y);
      prev.w = clamp(right - prev.x, 0.1, 100);
      prev.h = clamp(bottom - prev.y, 0.1, 100);
    } else {
      merged.push({ ...r });
    }
  }
  return merged.slice(0, 60);
}

function getTextOffsetsInElement(
  container: HTMLElement,
  range: Range,
): { startOffset: number; endOffset: number } | null {
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) {
    return null;
  }
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let startOffset: number | null = null;
  let endOffset: number | null = null;
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const len = (node.textContent || '').length;
    if (node === range.startContainer) {
      startOffset = offset + range.startOffset;
    }
    if (node === range.endContainer) {
      endOffset = offset + range.endOffset;
    }
    offset += len;
    if (startOffset !== null && endOffset !== null) break;
  }
  if (startOffset === null || endOffset === null) return null;
  const start = Math.min(startOffset, endOffset);
  const end = Math.max(startOffset, endOffset);
  if (end <= start) return null;
  return { startOffset: start, endOffset: end };
}

function renderSegmentedHighlightText(
  text: string,
  highlights: ModuleAnnotation[],
  activeAnnotationId: string | null,
  onSelectHighlight: (ann: ModuleAnnotation) => void,
) {
  if (!text) return null;
  const valid = highlights.filter(
    (h) => h.endOffset > h.startOffset && h.startOffset < text.length,
  );
  if (valid.length === 0) {
    return text;
  }

  const cuts = new Set<number>([0, text.length]);
  for (const h of valid) {
    cuts.add(clamp(h.startOffset, 0, text.length));
    cuts.add(clamp(h.endOffset, 0, text.length));
  }
  const points = Array.from(cuts).sort((a, b) => a - b);

  const nodes: React.ReactNode[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (b <= a) continue;
    const chunk = text.slice(a, b);
    const covering = valid.filter((h) => h.startOffset <= a && h.endOffset >= b);
    const top = covering[covering.length - 1];
    if (!top) {
      nodes.push(<span key={`${a}-${b}`}>{chunk}</span>);
    } else {
      const meta = getColorMeta(top.color);
      const isActive = activeAnnotationId === top.id;
      nodes.push(
        <mark
          key={`${a}-${b}-${top.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelectHighlight(top);
          }}
          title={top.noteText ? `Note: ${top.noteText}` : 'Click to inspect or add a note'}
          style={{
            backgroundColor: meta.highlightMarkBg,
            color: '#0f172a',
            outline: isActive ? `2px solid ${meta.noteBorderHex}` : undefined,
          }}
          className="rounded-xs px-0.5 cursor-pointer transition-all"
        >
          {chunk}
        </mark>,
      );
    }
  }
  return nodes;
}

export function PdfAnnotatorPanel({
  module,
  annotations,
  onCreateAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onSaveToNotebook,
}: PdfAnnotatorPanelProps) {
  const isPdfModule = module.fileName.toLowerCase().endsWith('.pdf');

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [activeColor, setActiveColor] = useState<PdfAnnotationColor>('amber');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarFilter, setSidebarFilter] = useState<AnnotationFilter>('all');

  // Native PDF state
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(1);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoomScale, setZoomScale] = useState(1.15);
  const [renderingPage, setRenderingPage] = useState(false);

  // Annotation editing & popovers
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savedNotebookId, setSavedNotebookId] = useState<string | null>(null);

  const [pendingPdfSel, setPendingPdfSel] = useState<PendingPdfSelection | null>(null);
  const [pendingDocSel, setPendingDocSel] = useState<PendingDocSelection | null>(null);
  const [draftSticky, setDraftSticky] = useState<DraftStickyNote | null>(null);

  // Dragging sticky note pins
  const [dragPos, setDragPos] = useState<{
    id: string;
    anchorX: number;
    anchorY: number;
  } | null>(null);

  const pageSurfaceRef = useRef<HTMLDivElement | null>(null);
  const docSheetRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const attachFileInputRef = useRef<HTMLInputElement | null>(null);

  const moduleAnnotations = useMemo(
    () => annotations.filter((a) => a.moduleId === module.id),
    [annotations, module.id],
  );

  const filteredSidebarAnnotations = useMemo(() => {
    if (sidebarFilter === 'all') return moduleAnnotations;
    return moduleAnnotations.filter((a) => a.kind === sidebarFilter);
  }, [moduleAnnotations, sidebarFilter]);

  const pageAnnotations = useMemo(
    () =>
      moduleAnnotations.filter(
        (a) => a.targetSurface === 'pdf_page' && a.pageNumber === pageNumber,
      ),
    [moduleAnnotations, pageNumber],
  );

  const docSheetAnnotations = useMemo(
    () => moduleAnnotations.filter((a) => a.targetSurface === 'document_text'),
    [moduleAnnotations],
  );

  const selectedAnnotation = useMemo(
    () => moduleAnnotations.find((a) => a.id === selectedAnnotationId) || null,
    [moduleAnnotations, selectedAnnotationId],
  );

  useEffect(() => {
    setSelectedAnnotationId(null);
    setPendingPdfSel(null);
    setPendingDocSel(null);
    setDraftSticky(null);
    setActionError(null);
    setPageNumber(1);
  }, [module.id]);

  useEffect(() => {
    if (selectedAnnotation) {
      setEditingNoteText(selectedAnnotation.noteText || '');
    } else {
      setEditingNoteText('');
    }
  }, [selectedAnnotation?.id, selectedAnnotation?.noteText]);

  // Load cached PDF bytes from IndexedDB when switching modules
  useEffect(() => {
    let cancelled = false;
    setPdfBuffer(null);
    setPdfError(null);
    if (!isPdfModule) return;

    setPdfLoading(true);
    loadPdfBlob(module.id)
      .then((entry) => {
        if (cancelled) return;
        if (entry?.data) {
          setPdfBuffer(entry.data);
        }
      })
      .finally(() => {
        if (!cancelled) setPdfLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [module.id, isPdfModule]);

  // Parse PDF document via pdfjs-dist when pdfBuffer changes
  useEffect(() => {
    if (!pdfBuffer) {
      setPdfDoc(null);
      setNumPages(1);
      return;
    }
    let cancelled = false;
    setPdfLoading(true);
    setPdfError(null);

    const loadingTask = pdfjsLib.getDocument({
      data: pdfBuffer.slice(0),
    });

    loadingTask.promise
      .then((docProxy) => {
        if (cancelled) {
          void docProxy.cleanup();
          return;
        }
        setPdfDoc(docProxy);
        setNumPages(docProxy.numPages || 1);
        setPageNumber((prev) => clamp(prev, 1, docProxy.numPages || 1));
      })
      .catch((err) => {
        if (cancelled) return;
        setPdfError(
          err instanceof Error
            ? `Could not open PDF (${err.message}). Showing extracted study text instead.`
            : 'Could not open PDF file. Showing extracted study text instead.',
        );
        setPdfDoc(null);
      })
      .finally(() => {
        if (!cancelled) setPdfLoading(false);
      });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
    };
  }, [pdfBuffer]);

  // Render active PDF page canvas + text layer
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let textLayer: pdfjsLib.TextLayer | null = null;

    const renderPage = async () => {
      const canvas = canvasRef.current;
      const textLayerEl = textLayerRef.current;
      const pageSurface = pageSurfaceRef.current;
      if (!canvas || !textLayerEl || !pageSurface) return;

      setRenderingPage(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: zoomScale });
        const outputScale = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

        pageSurface.style.width = `${Math.floor(viewport.width)}px`;
        pageSurface.style.height = `${Math.floor(viewport.height)}px`;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform =
          outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

        renderTask = page.render({
          canvas,
          viewport,
          transform,
        });
        await renderTask.promise;
        if (cancelled) return;

        textLayerEl.innerHTML = '';
        textLayerEl.style.width = `${Math.floor(viewport.width)}px`;
        textLayerEl.style.height = `${Math.floor(viewport.height)}px`;
        textLayerEl.style.setProperty('--total-scale-factor', String(viewport.scale));

        const textContent = await page.getTextContent();
        if (cancelled) return;

        textLayer = new pdfjsLib.TextLayer({
          textContentSource: textContent,
          container: textLayerEl,
          viewport,
        });
        await textLayer.render();
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!msg.toLowerCase().includes('cancel')) {
            setPdfError(`Failed to render page ${pageNumber}: ${msg}`);
          }
        }
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
      if (textLayer) {
        try {
          textLayer.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, zoomScale]);

  const handleAttachLocalPdf = async (file: File | null) => {
    if (!file) return;
    setPdfError(null);
    try {
      const buf = await file.arrayBuffer();
      await savePdfBlob(module.id, file.name, buf.slice(0));
      setPdfBuffer(buf);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Could not read selected PDF file.');
    }
  };

  const commitHighlight = useCallback(
    async (
      payload: Omit<ModuleAnnotation, 'id' | 'createdAt'>,
      openNoteEditor: boolean,
    ) => {
      setActionError(null);
      try {
        const newId = await onCreateAnnotation(payload);
        if (openNoteEditor) {
          setSelectedAnnotationId(newId);
          setEditingNoteText('');
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Could not save highlight.');
      }
    },
    [onCreateAnnotation],
  );

  // Handle text selection on Native PDF Page
  const handlePdfMouseUp = async () => {
    if (toolMode === 'sticky_note') return;
    const surface = pageSurfaceRef.current;
    if (!surface) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;

    const range = sel.getRangeAt(0);
    if (!surface.contains(range.startContainer) || !surface.contains(range.endContainer)) {
      return;
    }

    const selectedText = sel.toString().replace(/\s+/g, ' ').trim().slice(0, 2000);
    if (!selectedText) return;

    const surfaceRect = surface.getBoundingClientRect();
    if (surfaceRect.width <= 0 || surfaceRect.height <= 0) return;

    const rawRects: PdfHighlightRect[] = Array.from(range.getClientRects())
      .filter((r) => r.width >= 2 && r.height >= 2)
      .map((r) => ({
        x: clamp(((r.left - surfaceRect.left) / surfaceRect.width) * 100, 0, 100),
        y: clamp(((r.top - surfaceRect.top) / surfaceRect.height) * 100, 0, 100),
        w: clamp((r.width / surfaceRect.width) * 100, 0.2, 100),
        h: clamp((r.height / surfaceRect.height) * 100, 0.2, 100),
      }));

    if (rawRects.length === 0) return;
    const rects = mergeLineRects(rawRects);
    const first = rects[0];
    const anchorX = clamp(first.x + first.w / 2, 4, 96);
    const anchorY = clamp(first.y, 4, 95);

    if (toolMode === 'highlight') {
      sel.removeAllRanges();
      setPendingPdfSel(null);
      await commitHighlight(
        {
          moduleId: module.id,
          kind: 'highlight',
          color: activeColor,
          pageNumber,
          selectedText,
          noteText: '',
          targetSurface: 'pdf_page',
          anchorX,
          anchorY,
          rects,
          sectionKey: '',
          startOffset: 0,
          endOffset: 0,
        },
        false,
      );
    } else {
      setPendingPdfSel({
        pageNumber,
        selectedText,
        rects,
        anchorX,
        anchorY,
      });
    }
  };

  // Handle text selection on Fallback Document Sheet
  const handleDocSheetMouseUp = async () => {
    if (toolMode === 'sticky_note') return;
    const sheet = docSheetRef.current;
    if (!sheet) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;

    const range = sel.getRangeAt(0);
    if (!sheet.contains(range.startContainer) || !sheet.contains(range.endContainer)) {
      return;
    }

    const startEl =
      range.startContainer instanceof Element
        ? range.startContainer.closest('[data-section-key]')
        : range.startContainer.parentElement?.closest('[data-section-key]');
    const endEl =
      range.endContainer instanceof Element
        ? range.endContainer.closest('[data-section-key]')
        : range.endContainer.parentElement?.closest('[data-section-key]');

    if (!startEl || !endEl || startEl !== endEl) {
      return;
    }

    const sectionKey = startEl.getAttribute('data-section-key') || '';
    if (!sectionKey) return;

    const offsets = getTextOffsetsInElement(startEl as HTMLElement, range);
    if (!offsets) return;

    const selectedText = sel.toString().replace(/\s+/g, ' ').trim().slice(0, 2000);
    if (!selectedText) return;

    const sheetRect = sheet.getBoundingClientRect();
    const rangeRect = range.getBoundingClientRect();
    const anchorX =
      sheetRect.width > 0
        ? clamp(((rangeRect.left + rangeRect.width / 2 - sheetRect.left) / sheetRect.width) * 100, 4, 94)
        : 50;
    const anchorY =
      sheetRect.height > 0
        ? clamp(((rangeRect.top - sheetRect.top) / sheetRect.height) * 100, 3, 94)
        : 20;

    if (toolMode === 'highlight') {
      sel.removeAllRanges();
      setPendingDocSel(null);
      await commitHighlight(
        {
          moduleId: module.id,
          kind: 'highlight',
          color: activeColor,
          pageNumber: 1,
          selectedText,
          noteText: '',
          targetSurface: 'document_text',
          anchorX,
          anchorY,
          rects: [],
          sectionKey,
          startOffset: clamp(offsets.startOffset, 0, 20000),
          endOffset: clamp(offsets.endOffset, 0, 20000),
        },
        false,
      );
    } else {
      setPendingDocSel({
        sectionKey,
        startOffset: clamp(offsets.startOffset, 0, 20000),
        endOffset: clamp(offsets.endOffset, 0, 20000),
        selectedText,
        anchorX,
        anchorY,
      });
    }
  };

  // Place Sticky Note on click in sticky_note mode
  const handleSurfaceClickForSticky = (
    e: React.MouseEvent<HTMLDivElement>,
    targetSurface: 'pdf_page' | 'document_text',
  ) => {
    if (toolMode !== 'sticky_note') {
      setPendingPdfSel(null);
      setPendingDocSel(null);
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('[data-annotation-ui="true"]')) return;

    const container =
      targetSurface === 'pdf_page' ? pageSurfaceRef.current : docSheetRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const anchorX = clamp(((e.clientX - rect.left) / rect.width) * 100, 4, 94);
    const anchorY = clamp(((e.clientY - rect.top) / rect.height) * 100, 4, 94);

    setSelectedAnnotationId(null);
    setDraftSticky({
      pageNumber: targetSurface === 'pdf_page' ? pageNumber : 1,
      targetSurface,
      anchorX,
      anchorY,
      color: activeColor,
      noteText: '',
    });
  };

  const handleSaveDraftSticky = async () => {
    if (!draftSticky) return;
    const text = draftSticky.noteText.trim();
    if (!text) return;
    setSavingNote(true);
    setActionError(null);
    try {
      const newId = await onCreateAnnotation({
        moduleId: module.id,
        kind: 'sticky_note',
        color: draftSticky.color,
        pageNumber: draftSticky.pageNumber,
        selectedText: '',
        noteText: text.slice(0, 2000),
        targetSurface: draftSticky.targetSurface,
        anchorX: draftSticky.anchorX,
        anchorY: draftSticky.anchorY,
        rects: [],
        sectionKey: '',
        startOffset: 0,
        endOffset: 0,
      });
      setDraftSticky(null);
      setSelectedAnnotationId(newId);
      setToolMode('select');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save sticky note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveSelectedNoteEdit = async (ann: ModuleAnnotation) => {
    const trimmed = editingNoteText.trim();
    if (ann.kind === 'sticky_note' && !trimmed) {
      setActionError('Sticky note text cannot be empty. Delete the sticky note to remove it.');
      return;
    }
    setSavingNote(true);
    setActionError(null);
    try {
      await onUpdateAnnotation(ann.id, { noteText: trimmed }, ann.kind);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleStartPinDrag = (
    e: React.PointerEvent,
    ann: ModuleAnnotation,
    container: HTMLElement | null,
  ) => {
    if (!container) return;
    e.preventDefault();
    e.stopPropagation();

    const startRect = container.getBoundingClientRect();
    let latestX = ann.anchorX;
    let latestY = ann.anchorY;
    let moved = false;

    const onMove = (moveEvent: PointerEvent) => {
      if (startRect.width <= 0 || startRect.height <= 0) return;
      moved = true;
      latestX = clamp(((moveEvent.clientX - startRect.left) / startRect.width) * 100, 3, 95);
      latestY = clamp(((moveEvent.clientY - startRect.top) / startRect.height) * 100, 3, 95);
      setDragPos({ id: ann.id, anchorX: latestX, anchorY: latestY });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDragPos(null);
      if (moved) {
        void onUpdateAnnotation(
          ann.id,
          { anchorX: latestX, anchorY: latestY },
          ann.kind,
        );
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSaveAnnotationToNotebook = async (ann: ModuleAnnotation) => {
    if (!onSaveToNotebook) return;
    const title =
      ann.kind === 'sticky_note'
        ? `PDF Note (p.${ann.pageNumber}): ${ann.noteText.slice(0, 48)}`
        : `PDF Highlight (p.${ann.pageNumber}): ${ann.selectedText.slice(0, 48)}`;
    const lines = [
      `Source: ${module.fileName} (${module.title}) — Page ${ann.pageNumber}`,
      ann.selectedText ? `Highlighted Text:\n"${ann.selectedText}"` : '',
      ann.noteText ? `Note:\n${ann.noteText}` : '',
    ].filter(Boolean);
    await onSaveToNotebook(title, lines.join('\n\n'), module.courseCode);
    setSavedNotebookId(ann.id);
    window.setTimeout(() => {
      setSavedNotebookId((prev) => (prev === ann.id ? null : prev));
    }, 2000);
  };

  const renderFloatingStickyCard = (
    ann: ModuleAnnotation,
    containerRef: React.RefObject<HTMLDivElement | null>,
  ) => {
    const pos = dragPos?.id === ann.id ? dragPos : { anchorX: ann.anchorX, anchorY: ann.anchorY };
    const meta = getColorMeta(ann.color);
    const placeLeft = pos.anchorX > 62;
    const placeAbove = pos.anchorY > 68;

    return (
      <div
        data-annotation-ui="true"
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `${pos.anchorX}%`,
          top: `${pos.anchorY}%`,
          transform: `translate(${placeLeft ? '-92%' : '10px'}, ${placeAbove ? '-94%' : '10px'})`,
          backgroundColor: meta.noteBgHex,
          borderColor: meta.noteBorderHex,
          color: meta.noteInkHex,
        }}
        className="absolute z-30 w-64 rounded-lg border-2 shadow-xl p-3 space-y-2.5 text-xs"
      >
        <div
          onPointerDown={(e) => handleStartPinDrag(e, ann, containerRef.current)}
          title="Drag to move note on document"
          className="flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none pb-1.5 border-b border-black/10"
        >
          <span className="inline-flex items-center gap-1 font-semibold">
            <GripHorizontal className="w-3.5 h-3.5 opacity-70" />
            {ann.kind === 'sticky_note' ? 'Sticky Note' : 'Highlight Note'} · p.{ann.pageNumber}
          </span>
          <button
            type="button"
            onClick={() => setSelectedAnnotationId(null)}
            aria-label="Close annotation card"
            className="p-0.5 rounded hover:bg-black/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {ann.selectedText && (
          <p className="text-[11px] italic opacity-85 line-clamp-3 border-l-2 border-black/25 pl-2">
            &ldquo;{ann.selectedText}&rdquo;
          </p>
        )}

        <textarea
          rows={3}
          value={editingNoteText}
          onChange={(e) => setEditingNoteText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSaveSelectedNoteEdit(ann);
            }
          }}
          placeholder="Add your study note..."
          style={{
            backgroundColor: 'rgba(255,255,255,0.78)',
            color: '#0f172a',
          }}
          className="w-full rounded-md border border-black/15 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="group" aria-label="Change color">
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={`Set ${c.label} color`}
                onClick={() => void onUpdateAnnotation(ann.id, { color: c.id }, ann.kind)}
                style={{ backgroundColor: c.swatchHex }}
                className={`w-4 h-4 rounded-full border ${
                  ann.color === c.id ? 'border-slate-900 scale-110 ring-1 ring-slate-900' : 'border-black/25'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1">
            {onSaveToNotebook && (
              <button
                type="button"
                onClick={() => void handleSaveAnnotationToNotebook(ann)}
                title="Save to Smart Notebook"
                className="p-1 rounded hover:bg-black/10"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void onDeleteAnnotation(ann.id);
                setSelectedAnnotationId(null);
              }}
              title="Delete annotation"
              className="p-1 rounded hover:bg-red-600/15 text-red-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={savingNote}
              onClick={() => void handleSaveSelectedNoteEdit(ann)}
              className="px-2.5 py-1 rounded bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {savingNote ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderDraftStickyCard = () => {
    if (!draftSticky) return null;
    const meta = getColorMeta(draftSticky.color);
    const placeLeft = draftSticky.anchorX > 62;
    const placeAbove = draftSticky.anchorY > 68;

    return (
      <div
        data-annotation-ui="true"
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `${draftSticky.anchorX}%`,
          top: `${draftSticky.anchorY}%`,
          transform: `translate(${placeLeft ? '-92%' : '10px'}, ${placeAbove ? '-94%' : '10px'})`,
          backgroundColor: meta.noteBgHex,
          borderColor: meta.noteBorderHex,
          color: meta.noteInkHex,
        }}
        className="absolute z-30 w-64 rounded-lg border-2 shadow-xl p-3 space-y-2.5 text-xs"
      >
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-black/10">
          <span className="font-semibold">New Sticky Note · p.{draftSticky.pageNumber}</span>
          <button
            type="button"
            onClick={() => setDraftSticky(null)}
            aria-label="Cancel sticky note"
            className="p-0.5 rounded hover:bg-black/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <textarea
          autoFocus
          rows={3}
          value={draftSticky.noteText}
          onChange={(e) =>
            setDraftSticky((prev) => (prev ? { ...prev, noteText: e.target.value } : null))
          }
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSaveDraftSticky();
            } else if (e.key === 'Escape') {
              setDraftSticky(null);
            }
          }}
          placeholder="Write a sticky note directly on the document..."
          style={{
            backgroundColor: 'rgba(255,255,255,0.85)',
            color: '#0f172a',
          }}
          className="w-full rounded-md border border-black/15 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={`Choose ${c.label}`}
                onClick={() =>
                  setDraftSticky((prev) => (prev ? { ...prev, color: c.id } : null))
                }
                style={{ backgroundColor: c.swatchHex }}
                className={`w-4 h-4 rounded-full border ${
                  draftSticky.color === c.id
                    ? 'border-slate-900 scale-110 ring-1 ring-slate-900'
                    : 'border-black/25'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDraftSticky(null)}
              className="px-2 py-1 rounded hover:bg-black/10 font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingNote || !draftSticky.noteText.trim()}
              onClick={() => void handleSaveDraftSticky()}
              className="px-2.5 py-1 rounded bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {savingNote ? 'Saving...' : 'Pin Note'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderSelectionPopover = (
    coords: { anchorX: number; anchorY: number },
    onHighlight: (color: PdfAnnotationColor, openNote: boolean) => void,
    onDismiss: () => void,
  ) => {
    const placeAbove = coords.anchorY > 14;
    return (
      <div
        data-annotation-ui="true"
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `${clamp(coords.anchorX, 18, 82)}%`,
          top: `${coords.anchorY}%`,
          transform: `translate(-50%, ${placeAbove ? '-115%' : '18px'})`,
        }}
        className="absolute z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0f172a] text-white border border-slate-700 shadow-xl text-xs whitespace-nowrap"
      >
        {COLOR_OPTIONS.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-label={`Highlight ${c.label}`}
            title={`Highlight ${c.label}`}
            onClick={() => onHighlight(c.id, false)}
            style={{ backgroundColor: c.swatchHex }}
            className="w-4 h-4 rounded-full border border-white/50 hover:scale-110 transition-transform"
          />
        ))}
        <span className="h-3.5 w-px bg-slate-700 mx-0.5" aria-hidden="true" />
        <button
          type="button"
          onClick={() => onHighlight(activeColor, true)}
          className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium whitespace-nowrap"
        >
          + Note
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close selection menu"
          className="p-0.5 text-slate-400 hover:text-white"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact Annotation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          {/* Tool Mode Switcher */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-slate-200"
            role="group"
            aria-label="Annotation tools"
          >
            <button
              type="button"
              onClick={() => {
                setToolMode('select');
                setDraftSticky(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                toolMode === 'select'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              Select
            </button>
            <button
              type="button"
              onClick={() => {
                setToolMode('highlight');
                setDraftSticky(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                toolMode === 'highlight'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              Highlight
            </button>
            <button
              type="button"
              onClick={() => {
                setToolMode('sticky_note');
                setPendingPdfSel(null);
                setPendingDocSel(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                toolMode === 'sticky_note'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" />
              Sticky Note
            </button>
          </div>

          {/* Color Palette */}
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
            role="group"
            aria-label="Annotation color"
          >
            {COLOR_OPTIONS.map((c) => {
              const active = activeColor === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveColor(c.id)}
                  aria-label={`${c.label} annotation color`}
                  aria-pressed={active}
                  title={c.label}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'bg-slate-100 text-slate-900 ring-1 ring-slate-300' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: c.swatchHex }}
                    className="w-2.5 h-2.5 rounded-full border border-black/20"
                  />
                  <span className="hidden sm:inline">{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Page, Zoom, Local PDF Attach & Sidebar Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {pdfDoc && (
            <>
              <div className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white border border-slate-200 text-xs">
                <button
                  type="button"
                  disabled={pageNumber <= 1}
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  aria-label="Previous PDF page"
                  className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                  {pageNumber} / {numPages}
                </span>
                <button
                  type="button"
                  disabled={pageNumber >= numPages}
                  onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                  aria-label="Next PDF page"
                  className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setZoomScale((s) => clamp(Number((s - 0.15).toFixed(2)), 0.7, 2.2))}
                  aria-label="Zoom out"
                  className="p-1 rounded hover:bg-slate-100"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomScale((s) => clamp(Number((s + 0.15).toFixed(2)), 0.7, 2.2))}
                  aria-label="Zoom in"
                  className="p-1 rounded hover:bg-slate-100"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {isPdfModule && (
            <>
              <input
                ref={attachFileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => void handleAttachLocalPdf(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                onClick={() => attachFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {pdfDoc ? 'Replace .pdf' : 'Open Local .pdf'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {sidebarOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            Notes ({moduleAnnotations.length})
          </button>
        </div>
      </div>

      {/* Helpful Mode Hint */}
      <p className="text-xs text-slate-500">
        {toolMode === 'highlight'
          ? 'Highlight mode active: drag across any text on the document to highlight it immediately.'
          : toolMode === 'sticky_note'
            ? 'Sticky Note mode active: click anywhere on the document sheet to pin a sticky note.'
            : 'Select text to highlight or attach a note, or switch to Sticky Note mode to pin notes directly on the page.'}
      </p>

      {(pdfError || actionError) && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-center justify-between gap-2"
          role="alert"
        >
          <span>{actionError || pdfError}</span>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setPdfError(null);
            }}
            className="font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Document Canvas / Sheet Area */}
        <div className={sidebarOpen ? 'xl:col-span-8' : 'xl:col-span-12'}>
          {pdfLoading ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-12 flex items-center justify-center gap-2.5 text-xs text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
              Loading PDF pages...
            </div>
          ) : pdfDoc ? (
            <div className="rounded-xl border border-slate-200 bg-slate-100/90 p-3 sm:p-5 overflow-auto max-h-[760px]">
              <div className="flex justify-center min-w-fit">
                <div
                  ref={pageSurfaceRef}
                  onMouseUp={() => void handlePdfMouseUp()}
                  onClick={(e) => handleSurfaceClickForSticky(e, 'pdf_page')}
                  className={`pdf-annotator-page relative shadow-md border border-slate-300 select-text ${
                    toolMode === 'sticky_note' ? 'is-sticky-mode cursor-crosshair' : ''
                  }`}
                  style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                >
                  <canvas ref={canvasRef} className="block" />

                  {/* Highlight Rectangles Layer */}
                  <div className="absolute inset-0 pointer-events-none z-[1]">
                    {pageAnnotations
                      .filter((a) => a.kind === 'highlight')
                      .map((ann) => {
                        const meta = getColorMeta(ann.color);
                        const isSelected = selectedAnnotationId === ann.id;
                        return ann.rects.map((rect, rIdx) => (
                          <button
                            key={`${ann.id}-${rIdx}`}
                            type="button"
                            data-annotation-ui="true"
                            aria-label={`Highlight: ${ann.selectedText.slice(0, 40)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAnnotationId(isSelected ? null : ann.id);
                            }}
                            style={{
                              left: `${rect.x}%`,
                              top: `${rect.y}%`,
                              width: `${rect.w}%`,
                              height: `${rect.h}%`,
                              backgroundColor: meta.highlightRgba,
                              outline: isSelected ? `2px solid ${meta.noteBorderHex}` : undefined,
                            }}
                            className="absolute pointer-events-auto rounded-[2px] mix-blend-multiply transition-all hover:brightness-95"
                          />
                        ));
                      })}
                  </div>

                  {/* PDF.js Selectable TextLayer */}
                  <div ref={textLayerRef} className="textLayer" />

                  {/* Sticky Note Pins + Highlight Note Badges */}
                  {pageAnnotations.map((ann) => {
                    if (ann.kind === 'highlight' && !ann.noteText) return null;
                    const pos =
                      dragPos?.id === ann.id
                        ? dragPos
                        : { anchorX: ann.anchorX, anchorY: ann.anchorY };
                    const meta = getColorMeta(ann.color);
                    const isOpen = selectedAnnotationId === ann.id;
                    return (
                      <button
                        key={`pin-${ann.id}`}
                        type="button"
                        data-annotation-ui="true"
                        onPointerDown={(e) => handleStartPinDrag(e, ann, pageSurfaceRef.current)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAnnotationId(isOpen ? null : ann.id);
                        }}
                        title={ann.noteText || 'View note'}
                        style={{
                          left: `${pos.anchorX}%`,
                          top: `${pos.anchorY}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className={`absolute z-20 inline-flex items-center justify-center w-7 h-7 rounded-full border-2 shadow-md transition-transform hover:scale-110 ${meta.pinBgClass} ${
                          isOpen ? 'ring-2 ring-slate-900 scale-110' : ''
                        }`}
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}

                  {/* Active Annotation Card */}
                  {selectedAnnotation &&
                    selectedAnnotation.targetSurface === 'pdf_page' &&
                    selectedAnnotation.pageNumber === pageNumber &&
                    renderFloatingStickyCard(selectedAnnotation, pageSurfaceRef)}

                  {/* Draft Sticky Note Card */}
                  {draftSticky &&
                    draftSticky.targetSurface === 'pdf_page' &&
                    renderDraftStickyCard()}

                  {/* Selection Floating Popover */}
                  {pendingPdfSel &&
                    pendingPdfSel.pageNumber === pageNumber &&
                    renderSelectionPopover(
                      pendingPdfSel,
                      (color, openNote) => {
                        const selData = pendingPdfSel;
                        setPendingPdfSel(null);
                        window.getSelection()?.removeAllRanges();
                        void commitHighlight(
                          {
                            moduleId: module.id,
                            kind: 'highlight',
                            color,
                            pageNumber: selData.pageNumber,
                            selectedText: selData.selectedText,
                            noteText: '',
                            targetSurface: 'pdf_page',
                            anchorX: selData.anchorX,
                            anchorY: selData.anchorY,
                            rects: selData.rects,
                            sectionKey: '',
                            startOffset: 0,
                            endOffset: 0,
                          },
                          openNote,
                        );
                      },
                      () => setPendingPdfSel(null),
                    )}

                  {renderingPage && (
                    <div className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900/80 text-white text-[11px]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Rendering...
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Fallback Paginated Document Sheet when PDF binary isn't cached locally */
            <div className="space-y-3">
              {isPdfModule && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                    Showing extracted study document text. Highlights and sticky notes work directly
                    below — or open the original <span className="font-mono">.pdf</span> file to
                    annotate raw pages.
                  </span>
                  <button
                    type="button"
                    onClick={() => attachFileInputRef.current?.click()}
                    className="font-semibold text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Attach .pdf file
                  </button>
                </div>
              )}

              <div
                ref={docSheetRef}
                onMouseUp={() => void handleDocSheetMouseUp()}
                onClick={(e) => handleSurfaceClickForSticky(e, 'document_text')}
                style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                className={`doc-sheet-surface relative rounded-xl border border-slate-300 shadow-sm p-6 sm:p-8 space-y-6 select-text ${
                  toolMode === 'sticky_note' ? 'cursor-crosshair select-none' : ''
                }`}
              >
                <div className="border-b border-[#e2e8f0] pb-4 space-y-1">
                  <p className="text-xs font-mono text-[#475569]">
                    {module.courseCode} · {module.fileName}
                  </p>
                  <h3 className="text-lg font-semibold text-[#0f172a]">{module.title}</h3>
                </div>

                {module.overview && (
                  <section className="space-y-1.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                      Document Overview
                    </h4>
                    <p
                      data-section-key="overview"
                      className="text-sm leading-relaxed text-[#1e293b]"
                    >
                      {renderSegmentedHighlightText(
                        module.overview,
                        docSheetAnnotations.filter(
                          (a) => a.kind === 'highlight' && a.sectionKey === 'overview',
                        ),
                        selectedAnnotationId,
                        (ann) => setSelectedAnnotationId(ann.id),
                      )}
                    </p>
                  </section>
                )}

                {module.learningObjectives.length > 0 && (
                  <section className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                      Learning Objectives
                    </h4>
                    <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#1e293b]">
                      {module.learningObjectives.map((obj, idx) => {
                        const key = `objective_${idx}`;
                        return (
                          <li key={key} data-section-key={key}>
                            {renderSegmentedHighlightText(
                              obj,
                              docSheetAnnotations.filter(
                                (a) => a.kind === 'highlight' && a.sectionKey === key,
                              ),
                              selectedAnnotationId,
                              (ann) => setSelectedAnnotationId(ann.id),
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}

                {module.topicBreakdowns.length > 0 && (
                  <section className="space-y-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                      Core Document Sections
                    </h4>
                    <div className="space-y-4">
                      {module.topicBreakdowns.map((topic, idx) => {
                        const plainKey = `topic_${idx}_plain`;
                        const takeKey = `topic_${idx}_takeaway`;
                        return (
                          <div
                            key={idx}
                            className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 space-y-2"
                          >
                            <h5 className="text-sm font-semibold text-[#0f172a]">
                              {String(idx + 1).padStart(2, '0')}. {topic.topic}
                            </h5>
                            <p
                              data-section-key={plainKey}
                              className="text-sm leading-relaxed text-[#1e293b]"
                            >
                              {renderSegmentedHighlightText(
                                topic.plainEnglish,
                                docSheetAnnotations.filter(
                                  (a) => a.kind === 'highlight' && a.sectionKey === plainKey,
                                ),
                                selectedAnnotationId,
                                (ann) => setSelectedAnnotationId(ann.id),
                              )}
                            </p>
                            {topic.keyTakeaway && (
                              <p
                                data-section-key={takeKey}
                                className="text-xs font-medium text-[#1e40af]"
                              >
                                {renderSegmentedHighlightText(
                                  topic.keyTakeaway,
                                  docSheetAnnotations.filter(
                                    (a) => a.kind === 'highlight' && a.sectionKey === takeKey,
                                  ),
                                  selectedAnnotationId,
                                  (ann) => setSelectedAnnotationId(ann.id),
                                )}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {module.extractedTextPreview && (
                  <section className="space-y-1.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                      Extracted Document Excerpt
                    </h4>
                    <div
                      data-section-key="extracted"
                      className="text-xs font-mono leading-relaxed text-[#1e293b] whitespace-pre-wrap rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4"
                    >
                      {renderSegmentedHighlightText(
                        module.extractedTextPreview,
                        docSheetAnnotations.filter(
                          (a) => a.kind === 'highlight' && a.sectionKey === 'extracted',
                        ),
                        selectedAnnotationId,
                        (ann) => setSelectedAnnotationId(ann.id),
                      )}
                    </div>
                  </section>
                )}

                {/* Document-Sheet Sticky Note Pins */}
                {docSheetAnnotations.map((ann) => {
                  if (ann.kind === 'highlight' && !ann.noteText) return null;
                  const pos =
                    dragPos?.id === ann.id
                      ? dragPos
                      : { anchorX: ann.anchorX, anchorY: ann.anchorY };
                  const meta = getColorMeta(ann.color);
                  const isOpen = selectedAnnotationId === ann.id;
                  return (
                    <button
                      key={`doc-pin-${ann.id}`}
                      type="button"
                      data-annotation-ui="true"
                      onPointerDown={(e) => handleStartPinDrag(e, ann, docSheetRef.current)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedAnnotationId(isOpen ? null : ann.id);
                      }}
                      title={ann.noteText || 'View sticky note'}
                      style={{
                        left: `${pos.anchorX}%`,
                        top: `${pos.anchorY}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute z-20 inline-flex items-center justify-center w-7 h-7 rounded-full border-2 shadow-md transition-transform hover:scale-110 ${meta.pinBgClass} ${
                        isOpen ? 'ring-2 ring-slate-900 scale-110' : ''
                      }`}
                    >
                      <StickyNote className="w-3.5 h-3.5" />
                    </button>
                  );
                })}

                {selectedAnnotation &&
                  selectedAnnotation.targetSurface === 'document_text' &&
                  renderFloatingStickyCard(selectedAnnotation, docSheetRef)}

                {draftSticky &&
                  draftSticky.targetSurface === 'document_text' &&
                  renderDraftStickyCard()}

                {pendingDocSel &&
                  renderSelectionPopover(
                    pendingDocSel,
                    (color, openNote) => {
                      const selData = pendingDocSel;
                      setPendingDocSel(null);
                      window.getSelection()?.removeAllRanges();
                      void commitHighlight(
                        {
                          moduleId: module.id,
                          kind: 'highlight',
                          color,
                          pageNumber: 1,
                          selectedText: selData.selectedText,
                          noteText: '',
                          targetSurface: 'document_text',
                          anchorX: selData.anchorX,
                          anchorY: selData.anchorY,
                          rects: [],
                          sectionKey: selData.sectionKey,
                          startOffset: selData.startOffset,
                          endOffset: selData.endOffset,
                        },
                        openNote,
                      );
                    },
                    () => setPendingDocSel(null),
                  )}
              </div>
            </div>
          )}
        </div>

        {/* Annotations Side Panel */}
        {sidebarOpen && (
          <aside className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Highlights &amp; Sticky Notes ({moduleAnnotations.length})
              </h3>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 text-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'highlight', label: 'Highlights' },
                  { id: 'sticky_note', label: 'Sticky Notes' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSidebarFilter(tab.id)}
                  className={`flex-1 px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    sidebarFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredSidebarAnnotations.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center space-y-1.5">
                <p className="text-xs font-medium text-slate-700">No annotations yet</p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Select text on the document to highlight it, or choose Sticky Note and click
                  anywhere on a page.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-1">
                {filteredSidebarAnnotations.map((ann) => {
                  const meta = getColorMeta(ann.color);
                  const isActive = selectedAnnotationId === ann.id;
                  return (
                    <div
                      key={ann.id}
                      onClick={() => {
                        if (ann.targetSurface === 'pdf_page' && pdfDoc) {
                          setPageNumber(clamp(ann.pageNumber, 1, numPages));
                        }
                        setSelectedAnnotationId(ann.id);
                      }}
                      className={`rounded-lg border p-3 space-y-2 cursor-pointer transition-colors ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/40'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: meta.swatchHex }}
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                          />
                          {ann.kind === 'sticky_note' ? 'Sticky Note' : 'Highlight'} · p.
                          {ann.pageNumber}
                        </span>
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {onSaveToNotebook && (
                            <button
                              type="button"
                              onClick={() => void handleSaveAnnotationToNotebook(ann)}
                              title="Save to Smart Notebook"
                              className="p-1 rounded text-slate-500 hover:text-blue-700 hover:bg-slate-100"
                            >
                              <BookmarkPlus className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteAnnotation(ann.id);
                              if (selectedAnnotationId === ann.id) {
                                setSelectedAnnotationId(null);
                              }
                            }}
                            aria-label="Delete annotation"
                            className="p-1 rounded text-slate-400 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {ann.selectedText && (
                        <p className="text-xs text-slate-700 italic line-clamp-3">
                          &ldquo;{ann.selectedText}&rdquo;
                        </p>
                      )}

                      {ann.noteText && (
                        <p className="text-xs text-slate-900 font-medium whitespace-pre-wrap">
                          {ann.noteText}
                        </p>
                      )}

                      {savedNotebookId === ann.id && (
                        <p className="text-[11px] font-medium text-emerald-700">
                          Saved to Smart Notebook
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
