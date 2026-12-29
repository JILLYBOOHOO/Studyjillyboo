import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  Activity,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Expand,
  Eye,
  Focus,
  Layers,
  Loader2,
  Minimize2,
  Orbit,
  RotateCcw,
  Send,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { MathText } from './MathText';
import { useAccessibility } from './AccessibilityContext';
import type { DigitalTwinBlueprint, DigitalTwinPart } from '../types';
import { safeFetchJson } from '../lib/safeFetchJson';

interface Explodable3DTwinViewerProps {
  blueprint: DigitalTwinBlueprint;
  sourceContext?: string;
  onBlueprintChange?: (next: DigitalTwinBlueprint) => void;
  onExportToGoogleViewer?: (glbUrl: string, title: string, description: string) => void;
}

type CameraPreset = 'iso' | 'front' | 'top' | 'focus';
type RenderStyle = 'studio' | 'hologram' | 'xray';

interface PartRuntimeEntry {
  part: DigitalTwinPart;
  group: THREE.Group;
  basePos: THREE.Vector3;
  explodedOffset: THREE.Vector3;
  shellMaterials: THREE.MeshStandardMaterial[];
  coreMaterials: THREE.MeshStandardMaterial[];
  holoEdges: THREE.LineSegments[];
  holoEdgeMaterials: THREE.LineBasicMaterial[];
  guideLine: THREE.Line;
  guideGeo: THREE.BufferGeometry;
  selectionRing: THREE.Mesh;
}

interface ConnectionRuntimeEntry {
  fromId: string;
  toId: string;
  line: THREE.Line;
  lineGeo: THREE.BufferGeometry;
  pulseMesh: THREE.Mesh;
  phase: number;
}

interface AnatomyTextureSet {
  muscleBump: THREE.CanvasTexture;
  boneBump: THREE.CanvasTexture;
  cortexBump: THREE.CanvasTexture;
  cardiacBump: THREE.CanvasTexture;
}

function createAnatomicalTextureSet(): AnatomyTextureSet {
  const buildCanvasTex = (
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  ): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) draw(ctx, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  };

  // Parallel skeletal muscle fascicle striations
  const muscleBump = buildCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      const shade = 100 + Math.round(Math.sin(y * 0.45) * 45 + (y % 12 === 0 ? 35 : -20));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, w, 3);
    }
    ctx.strokeStyle = 'rgba(220,220,220,0.22)';
    for (let x = 0; x < w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 12, h);
      ctx.stroke();
    }
  });

  // Compact & cortical bone porous trabecular grain
  const boneBump = buildCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i += 1) {
      const x = (i * 53) % w;
      const y = (i * 97) % h;
      const r = 1 + (i % 3);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130,130,130,0.35)' : 'rgba(240,240,240,0.3)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Folded cerebral cortex gyri/sulci pattern
  const cortexBump = buildCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#9a9a9a';
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (let i = 0; i < 28; i += 1) {
      const y0 = ((i * 29) % (h - 24)) + 12;
      ctx.strokeStyle = i % 2 === 0 ? '#404040' : '#dadada';
      ctx.lineWidth = i % 2 === 0 ? 5 : 9;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(w * 0.3, y0 + 22 * Math.sin(i), w * 0.7, y0 - 22 * Math.cos(i), w, y0);
      ctx.stroke();
    }
  });

  // Helical myocardial fiber weave + fine coronary branching
  const cardiacBump = buildCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#8e8e8e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(210,210,210,0.3)';
    ctx.lineWidth = 2;
    for (let i = -w; i < w * 2; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 80, h);
      ctx.stroke();
    }
  });

  return { muscleBump, boneBump, cortexBump, cardiacBump };
}

function buildCompositePartMesh(
  part: DigitalTwinPart,
  textures?: AnatomyTextureSet,
): {
  group: THREE.Group;
  shellMaterials: THREE.MeshStandardMaterial[];
  coreMaterials: THREE.MeshStandardMaterial[];
  holoEdges: THREE.LineSegments[];
  holoEdgeMaterials: THREE.LineBasicMaterial[];
  selectionRing: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = part.id;
  group.userData = { partId: part.id };

  const primaryColor = new THREE.Color(part.colorHex || '#0ea5e9');
  const accentColor = new THREE.Color(part.accentHex || '#eab308');

  const isBoneShape =
    part.shape === 'cranium_skull' ||
    part.shape === 'ribcage_thorax' ||
    part.shape === 'spine_vertebrae' ||
    part.shape === 'pelvis_bone' ||
    part.shape === 'long_bone_femur';
  const isMuscleShape = part.shape === 'muscle_striated' || part.shape === 'muscle_bundle';
  const isBrainShape = part.shape === 'brain_cortex';
  const isHeartShape = part.shape === 'heart_chamber' || part.shape === 'aorta_arch';

  const bumpMap = isBoneShape
    ? textures?.boneBump
    : isMuscleShape
      ? textures?.muscleBump
      : isBrainShape
        ? textures?.cortexBump
        : isHeartShape
          ? textures?.cardiacBump
          : undefined;

  const shellMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: isBoneShape ? 0.56 : isMuscleShape ? 0.42 : 0.34,
    metalness: isBoneShape ? 0.04 : isMuscleShape || isBrainShape || isHeartShape ? 0.08 : 0.22,
    bumpMap: bumpMap || null,
    bumpScale: isBrainShape ? 0.045 : isMuscleShape ? 0.032 : isBoneShape ? 0.018 : 0.02,
    transparent: true,
    opacity: 0.96,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: isBoneShape || isMuscleShape ? 0.38 : 0.24,
    metalness: isBoneShape || isMuscleShape ? 0.12 : 0.72,
    transparent: true,
    opacity: 1,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: primaryColor.clone().lerp(new THREE.Color('#ffffff'), 0.32),
    emissive: primaryColor,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.18,
    transparent: true,
    opacity: 1,
  });

  const darkMat = new THREE.MeshStandardMaterial({
    color: isMuscleShape ? 0xe2e8f0 : 0x1e293b,
    roughness: 0.5,
    metalness: isMuscleShape ? 0.08 : 0.42,
    transparent: true,
    opacity: 1,
  });

  const shellMaterials: THREE.MeshStandardMaterial[] = [shellMat];
  const coreMaterials: THREE.MeshStandardMaterial[] = [coreMat];
  const holoEdges: THREE.LineSegments[] = [];
  const holoEdgeMaterials: THREE.LineBasicMaterial[] = [];

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos?: [number, number, number],
    rot?: [number, number, number],
    meshScale?: [number, number, number],
    withHoloContour = false,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (meshScale) m.scale.set(meshScale[0], meshScale[1], meshScale[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData = { partId: part.id };
    group.add(m);

    if (withHoloContour) {
      const edgesGeo = new THREE.EdgesGeometry(geo, 24);
      const edgeMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
      });
      const edges = new THREE.LineSegments(edgesGeo, edgeMat);
      edges.visible = false;
      m.add(edges);
      holoEdges.push(edges);
      holoEdgeMaterials.push(edgeMat);
    }
    return m;
  };

  switch (part.shape) {
    case 'heart_chamber': {
      // Sculpted LatheGeometry conical ventricular chamber + coronary arteries
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 14; i += 1) {
        const t = i / 14; // 0 = apex, 1 = AV base
        const r = t < 0.15 ? t * 1.45 : Math.sin(Math.pow(t, 0.72) * Math.PI * 0.85) * 0.48;
        pts.push(new THREE.Vector2(Math.max(0.02, r), -0.58 + t * 1.12));
      }
      addMesh(new THREE.LatheGeometry(pts, 28), shellMat, [0, 0, 0], [0, 0, -0.14], [1.05, 1.0, 0.86], true);
      // Coronary sulcus ring & LAD epicardial branch
      addMesh(new THREE.TorusGeometry(0.42, 0.036, 10, 28), trimMat, [0.02, 0.36, 0], [Math.PI / 2, -0.15, 0]);
      const ladCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.06, 0.38, 0.38),
        new THREE.Vector3(0.14, 0.12, 0.44),
        new THREE.Vector3(0.08, -0.18, 0.33),
        new THREE.Vector3(0.02, -0.45, 0.14),
      ]);
      addMesh(new THREE.TubeGeometry(ladCurve, 20, 0.028, 8, false), trimMat);
      addMesh(new THREE.SphereGeometry(0.18, 16, 16), coreMat, [0, 0.08, 0]);
      break;
    }
    case 'aorta_arch': {
      // True curved aortic arch / tracheal bronchial bifurcation conduit
      const archCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.18, -0.42, 0.08),
        new THREE.Vector3(-0.08, 0.12, 0.12),
        new THREE.Vector3(0.12, 0.42, 0.0),
        new THREE.Vector3(0.32, 0.18, -0.22),
        new THREE.Vector3(0.26, -0.36, -0.28),
      ]);
      addMesh(new THREE.TubeGeometry(archCurve, 32, 0.17, 16, false), shellMat, undefined, undefined, undefined, true);
      // 3 superior arterial trunks (brachiocephalic, left carotid, left subclavian)
      [-0.08, 0.08, 0.22].forEach((bx, bIdx) => {
        addMesh(
          new THREE.CylinderGeometry(0.055, 0.065, 0.32, 12),
          trimMat,
          [bx, 0.52 - bIdx * 0.04, 0.04 - bIdx * 0.05],
          [0, 0, -0.12 * (bIdx - 1)],
        );
      });
      addMesh(new THREE.TorusGeometry(0.21, 0.032, 10, 24), coreMat, [-0.18, -0.42, 0.08], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'cranium_skull': {
      // Cranial vault + brow ridge + bilateral orbits + hinged mandible
      addMesh(new THREE.SphereGeometry(0.56, 28, 22), shellMat, [0, 0.14, -0.05], undefined, [0.92, 1.02, 1.08], true);
      addMesh(new THREE.BoxGeometry(0.68, 0.32, 0.44), shellMat, [0, -0.24, 0.18]);
      // Eye orbits
      [-0.2, 0.2].forEach((ex) => {
        addMesh(new THREE.TorusGeometry(0.13, 0.035, 10, 20), trimMat, [ex, 0.02, 0.46]);
        addMesh(new THREE.SphereGeometry(0.09, 12, 12), darkMat, [ex, 0.02, 0.42]);
      });
      // Mandible jaw U-arc
      addMesh(new THREE.TorusGeometry(0.32, 0.075, 10, 20, Math.PI * 1.05), shellMat, [0, -0.44, 0.2], [Math.PI * 0.46, 0, Math.PI]);
      break;
    }
    case 'ribcage_thorax': {
      // Manubrium + body sternum + 6 visible bilateral curved rib pairs
      addMesh(new THREE.BoxGeometry(0.22, 0.88, 0.08), trimMat, [0, 0.05, 0.56], undefined, undefined, true);
      addMesh(new THREE.ConeGeometry(0.08, 0.18, 8), coreMat, [0, -0.45, 0.56], [Math.PI, 0, 0]);
      for (let r = 0; r < 6; r += 1) {
        const ry = 0.42 - r * 0.17;
        const radX = 0.52 + Math.sin((r / 5) * Math.PI) * 0.24;
        const radZ = 0.44 + Math.sin((r / 5) * Math.PI) * 0.14;
        for (const side of [-1, 1]) {
          const ribCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.11, ry + 0.06, -0.48),
            new THREE.Vector3(side * radX, ry + 0.02, 0.0),
            new THREE.Vector3(side * 0.12, ry - 0.06, radZ),
          ]);
          addMesh(new THREE.TubeGeometry(ribCurve, 16, 0.036, 8, false), shellMat);
        }
      }
      break;
    }
    case 'spine_vertebrae': {
      // 7 articulated vertebral bodies + intervertebral discs + spinous processes
      for (let v = 0; v < 7; v += 1) {
        const vy = 0.54 - v * 0.18;
        const sCurveZ = Math.sin((v / 6) * Math.PI * 1.4) * 0.06;
        addMesh(new THREE.CylinderGeometry(0.22 + v * 0.014, 0.23 + v * 0.014, 0.11, 16), shellMat, [0, vy, sCurveZ], undefined, undefined, v === 3);
        if (v < 6) {
          addMesh(new THREE.CylinderGeometry(0.21 + v * 0.012, 0.21 + v * 0.012, 0.045, 16), trimMat, [0, vy - 0.09, sCurveZ]);
        }
        // Posterior spinous process + transverse wings
        addMesh(new THREE.BoxGeometry(0.08, 0.07, 0.24), shellMat, [0, vy - 0.02, sCurveZ - 0.24], [-0.25, 0, 0]);
        addMesh(new THREE.BoxGeometry(0.56, 0.055, 0.07), coreMat, [0, vy, sCurveZ - 0.14]);
      }
      break;
    }
    case 'pelvis_bone': {
      // Bilateral flared iliac crests + sacral core + pubic arch
      addMesh(new THREE.BoxGeometry(0.34, 0.42, 0.22), trimMat, [0, 0.08, -0.22], [0.22, 0, 0], undefined, true);
      for (const side of [-1, 1]) {
        addMesh(new THREE.CylinderGeometry(0.42, 0.24, 0.48, 16), shellMat, [side * 0.46, 0.12, -0.02], [0.25, 0, side * -0.45], [0.38, 1, 1.15]);
        addMesh(new THREE.TorusGeometry(0.18, 0.05, 10, 20), trimMat, [side * 0.34, -0.26, 0.16], [0.4, side * 0.3, 0]);
        addMesh(new THREE.SphereGeometry(0.14, 14, 14), coreMat, [side * 0.48, -0.18, 0.04]);
      }
      break;
    }
    case 'long_bone_femur': {
      // Anatomical femur: medial hip ball head + angled neck + shaft + distal knee condyles
      addMesh(new THREE.CylinderGeometry(0.14, 0.15, 0.96, 20), shellMat, [0, -0.04, 0], undefined, undefined, true);
      addMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.34, 14), shellMat, [-0.14, 0.48, 0], [0, 0, 0.85]);
      addMesh(new THREE.SphereGeometry(0.17, 18, 16), coreMat, [-0.28, 0.62, 0]);
      addMesh(new THREE.SphereGeometry(0.13, 14, 12), trimMat, [0.12, 0.44, -0.04]);
      // Distal bicondylar knee knuckles
      addMesh(new THREE.SphereGeometry(0.17, 16, 14), shellMat, [-0.11, -0.54, 0.04]);
      addMesh(new THREE.SphereGeometry(0.17, 16, 14), shellMat, [0.11, -0.54, 0.04]);
      break;
    }
    case 'lung_lobe': {
      // Tapered curved conical pulmonary lobe + fissure band + bronchial hilum
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 14; i += 1) {
        const t = i / 14;
        const r = Math.sin(Math.pow(t, 0.65) * Math.PI * 0.92) * 0.46;
        pts.push(new THREE.Vector2(Math.max(0.03, r), -0.56 + t * 1.12));
      }
      addMesh(new THREE.LatheGeometry(pts, 26), shellMat, [0, 0, 0], undefined, [0.92, 1.08, 1.1], true);
      addMesh(new THREE.TorusGeometry(0.39, 0.028, 8, 28), trimMat, [0, -0.04, 0], [Math.PI / 2 + 0.35, 0, 0]);
      addMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.3, 14), coreMat, [0, 0.18, -0.2], [Math.PI / 2, 0, 0.35]);
      break;
    }
    case 'brain_cortex': {
      // Folded gyri cerebral hemisphere + temporal lobe bulge + deep white-matter core
      addMesh(new THREE.SphereGeometry(0.46, 32, 24), shellMat, [0, 0.06, 0], undefined, [0.84, 0.98, 1.24], true);
      addMesh(new THREE.SphereGeometry(0.28, 24, 18), shellMat, [0.06, -0.18, 0.08], undefined, [0.76, 0.68, 1.12]);
      addMesh(new THREE.SphereGeometry(0.22, 16, 14), coreMat, [0, -0.02, 0]);
      break;
    }
    case 'digestive_organ': {
      // Asymmetric hepatic right + left lobes + inferior gallbladder sac
      addMesh(new THREE.SphereGeometry(0.48, 26, 20), shellMat, [-0.14, 0.04, 0], [0, 0, -0.25], [1.22, 0.86, 0.88], true);
      addMesh(new THREE.SphereGeometry(0.32, 20, 16), shellMat, [0.34, 0.12, 0.06], [0, 0, 0.35], [1.0, 0.68, 0.78]);
      addMesh(new THREE.CapsuleGeometry(0.11, 0.18, 8, 14), trimMat, [-0.08, -0.32, 0.24], [0.4, 0, -0.3]);
      break;
    }
    case 'kidney_bean': {
      // True curved bean silhouette via curved TubeGeometry + renal artery/vein/ureter hilum
      const beanCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.14, 0.42, 0),
        new THREE.Vector3(-0.14, 0.24, 0),
        new THREE.Vector3(-0.18, 0, 0),
        new THREE.Vector3(-0.14, -0.24, 0),
        new THREE.Vector3(0.14, -0.42, 0),
      ]);
      addMesh(new THREE.TubeGeometry(beanCurve, 26, 0.25, 18, false), shellMat, undefined, undefined, [1.0, 1.0, 0.78], true);
      addMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 12), trimMat, [0.22, 0.04, 0], [0, 0, Math.PI / 2]);
      addMesh(new THREE.CylinderGeometry(0.04, 0.05, 0.46, 12), coreMat, [0.2, -0.34, 0], [0, 0, -0.22]);
      break;
    }
    case 'muscle_striated': {
      // Fusiform striated muscle belly via LatheGeometry + white fibrous tendon ends
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 14; i += 1) {
        const t = i / 14;
        const r = Math.sin(t * Math.PI) * 0.36 + 0.07;
        pts.push(new THREE.Vector2(r, -0.58 + t * 1.16));
      }
      addMesh(new THREE.LatheGeometry(pts, 24), shellMat, [0, 0, 0], undefined, [1.05, 1.0, 0.88], true);
      addMesh(new THREE.LatheGeometry(pts, 20), shellMat, [0.16, 0.04, 0.06], [0, 0, -0.06], [0.65, 0.92, 0.7]);
      addMesh(new THREE.CylinderGeometry(0.09, 0.17, 0.22, 16), darkMat, [0, 0.62, 0]);
      addMesh(new THREE.CylinderGeometry(0.17, 0.08, 0.22, 16), darkMat, [0, -0.62, 0]);
      break;
    }
    case 'organ_chamber': {
      // Sculpted asymmetrical organic chamber/lobe with superior vessel collars & inner core
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12;
        const r = Math.sin(Math.pow(t, 0.78) * Math.PI) * 0.44 + 0.06;
        pts.push(new THREE.Vector2(r, -0.5 + t * 1.0));
      }
      addMesh(new THREE.LatheGeometry(pts, 24), shellMat, [0, -0.04, 0], [0, 0, -0.18], [1.0, 1.15, 0.88], true);
      addMesh(new THREE.SphereGeometry(0.28, 22, 18), shellMat, [-0.24, 0.32, 0.08], [0, 0, 0.25], [1.05, 0.95, 0.92]);
      addMesh(new THREE.CylinderGeometry(0.13, 0.16, 0.36, 18), trimMat, [0.14, 0.54, -0.04], [0.12, 0, -0.2]);
      addMesh(new THREE.TorusGeometry(0.145, 0.03, 10, 24), coreMat, [0.17, 0.7, -0.02], [Math.PI / 2, -0.2, 0]);
      addMesh(new THREE.SphereGeometry(0.18, 16, 16), coreMat, [0, 0.02, 0]);
      break;
    }
    case 'muscle_bundle': {
      // Striated anatomical muscle fascicle bundle with tendon attachment caps & nerve core
      const offsets: [number, number][] = [
        [0, 0.16],
        [-0.17, -0.1],
        [0.17, -0.1],
      ];
      offsets.forEach(([oy, oz], bIdx) => {
        addMesh(
          new THREE.CapsuleGeometry(0.16, 0.68, 10, 18),
          bIdx === 0 ? shellMat : coreMat,
          [0, oy, oz],
          [0, 0, Math.PI / 2],
          [1, 1, 1],
          bIdx === 0,
        );
      });
      addMesh(new THREE.TorusGeometry(0.31, 0.045, 10, 28), trimMat, [0, 0.02, 0], [0, Math.PI / 2, 0]);
      addMesh(new THREE.CylinderGeometry(0.11, 0.24, 0.22, 16), darkMat, [0.56, 0.02, 0], [0, 0, -Math.PI / 2]);
      addMesh(new THREE.CylinderGeometry(0.11, 0.24, 0.22, 16), darkMat, [-0.56, 0.02, 0], [0, 0, Math.PI / 2]);
      break;
    }
    case 'core_cube': {
      addMesh(new THREE.BoxGeometry(0.92, 0.78, 0.92), shellMat, undefined, undefined, undefined, true);
      addMesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), coreMat);
      addMesh(new THREE.BoxGeometry(0.98, 0.1, 0.98), trimMat, [0, 0.36, 0]);
      addMesh(new THREE.BoxGeometry(0.98, 0.1, 0.98), trimMat, [0, -0.36, 0]);
      addMesh(new THREE.CylinderGeometry(0.22, 0.26, 0.14, 16), darkMat, [0, 0.46, 0]);
      break;
    }
    case 'layered_slab': {
      addMesh(new THREE.BoxGeometry(1.38, 0.18, 0.96), shellMat, [0, -0.22, 0], undefined, undefined, true);
      addMesh(new THREE.BoxGeometry(1.26, 0.16, 0.86), shellMat, [0, 0.02, 0]);
      addMesh(new THREE.BoxGeometry(1.12, 0.14, 0.74), coreMat, [0, 0.24, 0]);
      addMesh(new THREE.BoxGeometry(1.42, 0.05, 0.08), trimMat, [0, -0.22, 0.49]);
      addMesh(new THREE.BoxGeometry(1.42, 0.05, 0.08), trimMat, [0, -0.22, -0.49]);
      addMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.52, 12), darkMat, [-0.48, 0, 0.32]);
      addMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.52, 12), darkMat, [0.48, 0, -0.32]);
      break;
    }
    case 'cylinder_node': {
      addMesh(new THREE.CylinderGeometry(0.46, 0.52, 0.88, 24), shellMat, undefined, undefined, undefined, true);
      addMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.94, 18), coreMat);
      addMesh(new THREE.TorusGeometry(0.5, 0.055, 12, 28), trimMat, [0, 0.28, 0], [Math.PI / 2, 0, 0]);
      addMesh(new THREE.TorusGeometry(0.53, 0.055, 12, 28), trimMat, [0, -0.28, 0], [Math.PI / 2, 0, 0]);
      addMesh(new THREE.CylinderGeometry(0.32, 0.44, 0.14, 24), darkMat, [0, 0.5, 0]);
      break;
    }
    case 'sphere_hub': {
      addMesh(new THREE.IcosahedronGeometry(0.5, 2), shellMat, undefined, undefined, undefined, true);
      addMesh(new THREE.OctahedronGeometry(0.28, 0), coreMat);
      addMesh(new THREE.TorusGeometry(0.68, 0.045, 12, 36), trimMat, [0, 0, 0], [Math.PI / 3, 0.4, 0]);
      addMesh(new THREE.TorusGeometry(0.62, 0.035, 12, 36), darkMat, [0, 0, 0], [-Math.PI / 3, -0.3, 0]);
      break;
    }
    case 'torus_ring': {
      addMesh(new THREE.TorusGeometry(0.64, 0.16, 16, 36), shellMat, [0, 0, 0], [Math.PI / 2, 0, 0], undefined, true);
      addMesh(new THREE.SphereGeometry(0.22, 18, 18), coreMat);
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        addMesh(
          new THREE.BoxGeometry(0.14, 0.26, 0.22),
          trimMat,
          [Math.cos(a) * 0.64, 0, Math.sin(a) * 0.64],
          [0, -a, 0],
        );
      }
      break;
    }
    case 'prism_tower': {
      addMesh(new THREE.CylinderGeometry(0.36, 0.48, 1.15, 6), shellMat, undefined, undefined, undefined, true);
      addMesh(new THREE.CylinderGeometry(0.54, 0.58, 0.14, 6), darkMat, [0, -0.58, 0]);
      addMesh(new THREE.CylinderGeometry(0.18, 0.22, 1.24, 6), coreMat);
      addMesh(new THREE.TorusGeometry(0.41, 0.045, 10, 24), trimMat, [0, 0.42, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'capsule_module': {
      addMesh(new THREE.CapsuleGeometry(0.34, 0.56, 10, 20), shellMat, [0, 0, 0], [0, 0, Math.PI / 2], undefined, true);
      addMesh(new THREE.CylinderGeometry(0.39, 0.39, 0.14, 20), trimMat, [0, 0, 0], [0, 0, Math.PI / 2]);
      addMesh(new THREE.SphereGeometry(0.18, 16, 16), coreMat, [0.46, 0, 0]);
      addMesh(new THREE.SphereGeometry(0.18, 16, 16), darkMat, [-0.46, 0, 0]);
      break;
    }
    case 'hex_shield':
    default: {
      addMesh(new THREE.CylinderGeometry(0.64, 0.64, 0.22, 6), shellMat, [0, 0, 0], [Math.PI / 2, 0, 0], undefined, true);
      addMesh(new THREE.TorusGeometry(0.66, 0.05, 8, 6), trimMat, [0, 0, 0], [0, 0, Math.PI / 6]);
      addMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.28, 6), coreMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
      break;
    }
  }

  // Selection highlight halo ring underneath each part
  const selectionRingGeo = new THREE.TorusGeometry(0.78, 0.03, 10, 36);
  const selectionRingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.92,
  });
  const selectionRing = new THREE.Mesh(selectionRingGeo, selectionRingMat);
  selectionRing.rotation.x = Math.PI / 2;
  selectionRing.position.y = -0.52;
  selectionRing.visible = false;
  selectionRing.userData = { partId: part.id };
  group.add(selectionRing);

  const [sx, sy, sz] = part.scale || [1, 1, 1];
  group.scale.set(sx, sy, sz);

  return { group, shellMaterials, coreMaterials, holoEdges, holoEdgeMaterials, selectionRing };
}

export function Explodable3DTwinViewer({
  blueprint,
  sourceContext = '',
  onBlueprintChange,
  onExportToGoogleViewer,
}: Explodable3DTwinViewerProps) {
  const { speak, stopSpeaking } = useAccessibility();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const twinRootRef = useRef<THREE.Group | null>(null);
  const partEntriesRef = useRef<Map<string, PartRuntimeEntry>>(new Map());
  const cameraPresetTargetRef = useRef<{
    pos: THREE.Vector3;
    lookAt: THREE.Vector3;
    active: boolean;
  }>({
    pos: new THREE.Vector3(6.8, 4.9, 7.6),
    lookAt: new THREE.Vector3(0, 1.9, 0),
    active: false,
  });

  const [explodePct, setExplodePct] = useState<number>(35);
  const explodeTargetRef = useRef<number>(0.35);

  const [selectedPartId, setSelectedPartId] = useState<string>(blueprint.parts[0]?.id || '');
  const selectedPartIdRef = useRef<string>(blueprint.parts[0]?.id || '');

  const isAnatomyTwin = /anatomy|medical|nursing|cardio|osteo|myology|neuro|pulmonary|visceral|heart|skeleton|muscle|brain|lung|renal|kidney|organ/i.test(
    `${blueprint.domainTag} ${blueprint.title}`,
  );
  const [renderStyle, setRenderStyle] = useState<RenderStyle>(isAnatomyTwin ? 'studio' : 'hologram');
  const renderStyleRef = useRef<RenderStyle>(isAnatomyTwin ? 'studio' : 'hologram');

  const [focusedLayer, setFocusedLayer] = useState<string>('ALL');
  const focusedLayerRef = useRef<string>('ALL');

  const [showFlow, setShowFlow] = useState<boolean>(true);
  const showFlowRef = useRef<boolean>(true);

  const [autoOrbit, setAutoOrbit] = useState<boolean>(true);
  const autoOrbitRef = useRef<boolean>(true);

  const [dockOpen, setDockOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : false,
  );
  const [webglContextLost, setWebglContextLost] = useState<boolean>(false);
  const [exportingGlb, setExportingGlb] = useState<boolean>(false);
  const [speakingPartId, setSpeakingPartId] = useState<string | null>(null);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const tourCancelRef = useRef<boolean>(false);

  // Live 3D Twin Iteration state (Grid 360-style)
  const [historyStack, setHistoryStack] = useState<DigitalTwinBlueprint[]>([]);
  const [iterateInput, setIterateInput] = useState<string>('');
  const [iterating, setIterating] = useState<boolean>(false);
  const [iterateError, setIterateError] = useState<string | null>(null);
  const [lastChangeBanner, setLastChangeBanner] = useState<string | null>(
    blueprint.iterationNote || null,
  );

  useEffect(() => {
    explodeTargetRef.current = explodePct / 100;
  }, [explodePct]);

  useEffect(() => {
    renderStyleRef.current = renderStyle;
  }, [renderStyle]);

  useEffect(() => {
    focusedLayerRef.current = focusedLayer;
  }, [focusedLayer]);

  useEffect(() => {
    showFlowRef.current = showFlow;
  }, [showFlow]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    selectedPartIdRef.current = selectedPartId;
  }, [selectedPartId]);

  // Keep selectedPartId, layer filter, and anatomy Studio PBR default valid whenever blueprint changes
  useEffect(() => {
    const anatomyMode = /anatomy|medical|nursing|cardio|osteo|myology|neuro|pulmonary|visceral|heart|skeleton|muscle|brain|lung|renal|kidney|organ/i.test(
      `${blueprint.domainTag} ${blueprint.title}`,
    );
    setRenderStyle(anatomyMode ? 'studio' : 'hologram');
    renderStyleRef.current = anatomyMode ? 'studio' : 'hologram';

    if (!blueprint.parts.some((p) => p.id === selectedPartId)) {
      const firstId = blueprint.parts[0]?.id || '';
      setSelectedPartId(firstId);
      selectedPartIdRef.current = firstId;
    }
    if (
      focusedLayer !== 'ALL' &&
      !blueprint.parts.some((p) => p.layer === focusedLayer)
    ) {
      setFocusedLayer('ALL');
      focusedLayerRef.current = 'ALL';
    }
    if (blueprint.iterationNote) {
      setLastChangeBanner(blueprint.iterationNote);
    }
  }, [blueprint, selectedPartId, focusedLayer]);

  const uniqueLayers = useMemo(() => {
    const seen = new Set<string>();
    blueprint.parts.forEach((p) => {
      if (p.layer) seen.add(p.layer);
    });
    return Array.from(seen);
  }, [blueprint.parts]);

  const selectedPart = useMemo(
    () => blueprint.parts.find((p) => p.id === selectedPartId) || blueprint.parts[0] || null,
    [blueprint.parts, selectedPartId],
  );

  const selectedIndex = useMemo(
    () => blueprint.parts.findIndex((p) => p.id === selectedPart?.id),
    [blueprint.parts, selectedPart?.id],
  );

  const relatedConnections = useMemo(() => {
    if (!selectedPart) return [];
    return blueprint.connections
      .filter((c) => c.fromPartId === selectedPart.id || c.toPartId === selectedPart.id)
      .map((c) => {
        const isOutgoing = c.fromPartId === selectedPart.id;
        const otherId = isOutgoing ? c.toPartId : c.fromPartId;
        const otherPart = blueprint.parts.find((p) => p.id === otherId);
        return {
          ...c,
          isOutgoing,
          otherPart,
        };
      })
      .filter((c) => Boolean(c.otherPart));
  }, [blueprint.connections, blueprint.parts, selectedPart]);

  const applyCameraPreset = useCallback((preset: CameraPreset) => {
    if (preset === 'iso') {
      cameraPresetTargetRef.current = {
        pos: new THREE.Vector3(6.8, 4.9, 7.6),
        lookAt: new THREE.Vector3(0, 1.9, 0),
        active: true,
      };
    } else if (preset === 'front') {
      cameraPresetTargetRef.current = {
        pos: new THREE.Vector3(0.1, 2.5, 9.2),
        lookAt: new THREE.Vector3(0, 1.9, 0),
        active: true,
      };
    } else if (preset === 'top') {
      cameraPresetTargetRef.current = {
        pos: new THREE.Vector3(0.05, 10.6, 2.2),
        lookAt: new THREE.Vector3(0, 1.6, 0),
        active: true,
      };
    } else if (preset === 'focus') {
      const entry = partEntriesRef.current.get(selectedPartIdRef.current);
      if (entry) {
        const target = entry.group.position.clone();
        cameraPresetTargetRef.current = {
          pos: target.clone().add(new THREE.Vector3(3.1, 1.9, 3.6)),
          lookAt: target,
          active: true,
        };
      }
    }
  }, []);

  // Build & manage Three.js scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090f1e');
    scene.fog = new THREE.Fog('#090f1e', 16, 36);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    camera.position.set(6.8, 4.9, 7.6);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|softpipe|mesa|microsoft basic render/i.test(rendererStr);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // PBR Environment lighting via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // 3-point warm key + cool fill + rim lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(7, 11, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 30;
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    // Grounded architectural pedestal & subtle calibration rings
    const pedestalGroup = new THREE.Group();
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.45, 0.16, 48),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.72,
        metalness: 0.35,
      }),
    );
    baseDisc.position.y = -0.08;
    baseDisc.receiveShadow = true;
    pedestalGroup.add(baseDisc);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.25, 0.032, 10, 64),
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.28,
        metalness: 0.85,
      }),
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.01;
    pedestalGroup.add(goldRing);

    const gridHelper = new THREE.PolarGridHelper(4.1, 12, 6, 48, 0x1e3a5f, 0x172554);
    gridHelper.position.y = 0.015;
    pedestalGroup.add(gridHelper);
    scene.add(pedestalGroup);

    // Root container for exportable 3D Digital Twin
    const twinRoot = new THREE.Group();
    twinRoot.name = blueprint.title.replace(/[^a-zA-Z0-9_-]+/g, '_');
    scene.add(twinRoot);
    twinRootRef.current = twinRoot;

    const anatomyTextures = createAnatomicalTextureSet();
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglContextLost(true);
    };
    const onContextRestored = () => {
      setWebglContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Build all composite parts + explosion guide rails
    const partEntries = new Map<string, PartRuntimeEntry>();
    const clickableMeshes: THREE.Object3D[] = [];

    for (const part of blueprint.parts) {
      const { group, shellMaterials, coreMaterials, holoEdges, holoEdgeMaterials, selectionRing } =
        buildCompositePartMesh(part, anatomyTextures);
      const basePos = new THREE.Vector3(part.position[0], part.position[1], part.position[2]);
      const explodedOffset = new THREE.Vector3(
        part.explodedOffset[0],
        part.explodedOffset[1],
        part.explodedOffset[2],
      );

      const initialExplode = explodeTargetRef.current;
      group.position.copy(basePos).addScaledVector(explodedOffset, initialExplode);
      twinRoot.add(group);
      clickableMeshes.push(group);

      // Explosion CAD guide rail from assembled origin to exploded location
      const guideGeo = new THREE.BufferGeometry().setFromPoints([
        basePos.clone(),
        group.position.clone(),
      ]);
      const guideMat = new THREE.LineDashedMaterial({
        color: 0x38bdf8,
        dashSize: 0.14,
        gapSize: 0.09,
        transparent: true,
        opacity: 0.6,
      });
      const guideLine = new THREE.Line(guideGeo, guideMat);
      guideLine.computeLineDistances();
      scene.add(guideLine);

      partEntries.set(part.id, {
        part,
        group,
        basePos,
        explodedOffset,
        shellMaterials,
        coreMaterials,
        holoEdges,
        holoEdgeMaterials,
        guideLine,
        guideGeo,
        selectionRing,
      });
    }
    partEntriesRef.current = partEntries;

    // Build dynamic connections & signal pulse spheres
    const connectionEntries: ConnectionRuntimeEntry[] = [];
    const pulseGeo = new THREE.SphereGeometry(0.085, 12, 12);

    blueprint.connections.forEach((conn, idx) => {
      const fromEntry = partEntries.get(conn.fromPartId);
      const toEntry = partEntries.get(conn.toPartId);
      if (!fromEntry || !toEntry) return;

      const connColor = new THREE.Color(conn.colorHex || '#38bdf8');
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        fromEntry.group.position.clone(),
        toEntry.group.position.clone(),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: connColor,
        transparent: true,
        opacity: 0.65,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      scene.add(line);

      const pulseMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: connColor,
        emissiveIntensity: 1.6,
        roughness: 0.15,
      });
      const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
      scene.add(pulseMesh);

      connectionEntries.push({
        fromId: conn.fromPartId,
        toId: conn.toPartId,
        line,
        lineGeo,
        pulseMesh,
        phase: (idx * 0.27) % 1,
      });
    });

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.9, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.6;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = !isSoftwareGl && autoOrbitRef.current;
    controls.autoRotateSpeed = 0.85;

    controls.addEventListener('start', () => {
      cameraPresetTargetRef.current.active = false;
    });

    // Raycasting for Click-to-Inspect & Hover
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHoverTime = 0;

    const getHitPartId = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (obj.userData?.partId) return String(obj.userData.partId);
          obj = obj.parent;
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return;
      const hitId = getHitPartId(e.clientX, e.clientY);
      if (hitId) {
        selectedPartIdRef.current = hitId;
        setSelectedPartId(hitId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 60) return;
      lastHoverTime = now;
      const hitId = getHitPartId(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // ResizeObserver for crisp responsive viewport
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(Math.floor(entry.contentRect.width), 280);
      const nextH = Math.max(Math.floor(entry.contentRect.height), 320);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    });
    resizeObserver.observe(container);

    // Animation loop with smooth damping + software WebGL pacing
    let currentExplode = explodeTargetRef.current;
    let disposed = false;
    let rafId = 0;
    let softTimer: ReturnType<typeof setTimeout> | null = null;
    const clock = new THREE.Clock();
    const tmpPos = new THREE.Vector3();
    const pixelBuf = new Uint8Array(4);

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixelBuf);
        softTimer = setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        }, 32);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      currentExplode = THREE.MathUtils.damp(currentExplode, explodeTargetRef.current, 6.5, dt);
      const styleMode = renderStyleRef.current;
      const isXray = styleMode === 'xray';
      const isHolo = styleMode === 'hologram';
      const layerFilter = focusedLayerRef.current;
      const activeId = selectedPartIdRef.current;
      const flowOn = showFlowRef.current;

      controls.autoRotate = !isSoftwareGl && autoOrbitRef.current && !cameraPresetTargetRef.current.active;

      // Smooth camera preset damping
      if (cameraPresetTargetRef.current.active) {
        const goal = cameraPresetTargetRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 5.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.lookAt.x, 5.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.lookAt.y, 5.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.lookAt.z, 5.5, dt);
        if (camera.position.distanceTo(goal.pos) < 0.06) {
          goal.active = false;
        }
      }

      // Update parts position, subtle float when exploded, Hologram/X-Ray, layer focus & selection highlight
      let idx = 0;
      partEntries.forEach((entry) => {
        const isSelected = entry.part.id === activeId;
        const layerMatch = layerFilter === 'ALL' || entry.part.layer === layerFilter;
        const bob =
          currentExplode > 0.08 || isHolo
            ? Math.sin(elapsed * 1.6 + idx * 0.9) * (0.045 * Math.max(currentExplode, isHolo ? 0.45 : 0))
            : 0;

        entry.group.position.set(
          entry.basePos.x + entry.explodedOffset.x * currentExplode,
          entry.basePos.y + entry.explodedOffset.y * currentExplode + bob,
          entry.basePos.z + entry.explodedOffset.z * currentExplode,
        );

        // Subtle rotation on selected part
        if (isSelected && !isSoftwareGl) {
          entry.group.rotation.y += dt * 0.42;
        }

        // Selection halo ring
        entry.selectionRing.visible = isSelected;
        if (isSelected) {
          entry.selectionRing.rotation.z = elapsed * 1.2;
        }

        // Holographic contour lines
        entry.holoEdges.forEach((edge, eIdx) => {
          edge.visible = isHolo || isSelected;
          const edgeMat = entry.holoEdgeMaterials[eIdx];
          if (edgeMat) {
            edgeMat.color.set(isSelected ? '#facc15' : '#38bdf8');
            edgeMat.opacity = !layerMatch ? 0.14 : isSelected ? 0.95 : isHolo ? 0.72 : 0;
          }
        });

        // Shell & core materials (Studio PBR, Hologram Scan, X-Ray + layer filter dimming)
        for (const mat of entry.shellMaterials) {
          mat.wireframe = isXray;
          if (!layerMatch) {
            mat.opacity = 0.14;
            mat.emissiveIntensity = 0.02;
          } else if (isHolo) {
            mat.opacity = isSelected ? 0.68 : 0.46;
            mat.emissive.set(entry.part.colorHex || '#0ea5e9');
            mat.emissiveIntensity = isSelected ? 0.85 : 0.48 + Math.sin(elapsed * 2.2 + idx) * 0.1;
          } else if (isXray) {
            mat.opacity = isSelected ? 0.65 : 0.3;
            mat.emissive.set(entry.part.colorHex || '#0ea5e9');
            mat.emissiveIntensity = isSelected ? 0.45 : 0.12;
          } else {
            mat.opacity = isSelected ? 1 : 0.94;
            mat.emissive.set(entry.part.colorHex || '#0ea5e9');
            mat.emissiveIntensity = isSelected ? 0.34 : 0.04;
          }
        }
        for (const mat of entry.coreMaterials) {
          mat.opacity = layerMatch ? 1 : 0.18;
          mat.emissiveIntensity = !layerMatch
            ? 0.05
            : isSelected
              ? 1.15
              : isHolo
                ? 0.85
                : isXray
                  ? 0.72
                  : 0.35;
        }

        // Update CAD explosion guide rail
        const showGuide = currentExplode > 0.04;
        entry.guideLine.visible = showGuide;
        if (showGuide) {
          const posAttr = entry.guideGeo.getAttribute('position') as THREE.BufferAttribute;
          posAttr.setXYZ(0, entry.basePos.x, entry.basePos.y, entry.basePos.z);
          posAttr.setXYZ(1, entry.group.position.x, entry.group.position.y, entry.group.position.z);
          posAttr.needsUpdate = true;
          entry.guideLine.computeLineDistances();
        }
        idx += 1;
      });

      // Update dynamic connections & signal pulses
      for (const conn of connectionEntries) {
        const fromEntry = partEntries.get(conn.fromId);
        const toEntry = partEntries.get(conn.toId);
        if (!fromEntry || !toEntry) continue;

        conn.line.visible = flowOn;
        conn.pulseMesh.visible = flowOn;

        if (flowOn) {
          const a = fromEntry.group.position;
          const b = toEntry.group.position;
          const posAttr = conn.lineGeo.getAttribute('position') as THREE.BufferAttribute;
          posAttr.setXYZ(0, a.x, a.y, a.z);
          posAttr.setXYZ(1, b.x, b.y, b.z);
          posAttr.needsUpdate = true;

          const t = (elapsed * 0.42 + conn.phase) % 1;
          tmpPos.lerpVectors(a, b, t);
          conn.pulseMesh.position.copy(tmpPos);
        }
      }

      controls.update();
      renderer.render(scene, camera);
      scheduleNext();
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (softTimer) clearTimeout(softTimer);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      anatomyTextures.muscleBump.dispose();
      anatomyTextures.boneBump.dispose();
      anatomyTextures.cortexBump.dispose();
      anatomyTextures.cardiacBump.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const m = mesh.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else m?.dispose();
        }
      });
      envTarget.dispose();
      renderer.dispose();
    };
  }, [blueprint]);

  // Export current 3D Twin as .glb (Download OR open in Google 3D / AR Viewer)
  const handleExportGlb = async (mode: 'download' | 'google') => {
    if (!twinRootRef.current) return;
    setExportingGlb(true);
    try {
      const exporter = new GLTFExporter();
      const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        exporter.parse(
          twinRootRef.current!,
          (result) => {
            if (result instanceof ArrayBuffer) {
              resolve(result);
            } else {
              const json = JSON.stringify(result);
              resolve(new TextEncoder().encode(json).buffer);
            }
          },
          (err) => reject(err),
          { binary: true },
        );
      });
      const blob = new Blob([buffer], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      if (mode === 'google' && onExportToGoogleViewer) {
        onExportToGoogleViewer(
          url,
          blueprint.title,
          `${blueprint.subtitle} (${blueprint.parts.length} explodable parts)`,
        );
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = `${blueprint.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-3d-twin.glb`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } catch {
      setIterateError('Could not export 3D GLB file right now. Try again in a moment.');
    } finally {
      setExportingGlb(false);
    }
  };

  // Live Grid 360-Style AI Iteration on this 3D Digital Twin
  const runTwinIteration = async (promptOverride?: string) => {
    const instruction = (promptOverride ?? iterateInput).trim();
    if (!instruction || iterating) return;
    setIterating(true);
    setIterateError(null);
    try {
      const { ok, data } = await safeFetchJson<{
        twin3d?: DigitalTwinBlueprint;
        changeSummary?: string;
      }>('/api/visualize/iterate-3d', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentTwin: blueprint,
          instruction,
          selectedPartId: selectedPart?.id || '',
          sourceContext,
        }),
      });
      if (!ok) {
        throw new Error(data.error || 'Could not update the 3D Digital Twin.');
      }
      if (data.twin3d) {
        setHistoryStack((prev) => [...prev.slice(-6), blueprint]);
        setLastChangeBanner(data.changeSummary || 'Updated 3D Digital Twin.');
        setIterateInput('');
        onBlueprintChange?.(data.twin3d as DigitalTwinBlueprint);
      }
    } catch (err) {
      setIterateError(err instanceof Error ? err.message : 'Failed to iterate on 3D Twin.');
    } finally {
      setIterating(false);
    }
  };

  const handleUndoIteration = () => {
    if (historyStack.length === 0) return;
    const previous = historyStack[historyStack.length - 1];
    setHistoryStack((prev) => prev.slice(0, -1));
    setLastChangeBanner('Reverted to previous 3D Twin version.');
    onBlueprintChange?.(previous);
  };

  const handleSpeakPart = (part: DigitalTwinPart) => {
    tourCancelRef.current = true;
    setTourActive(false);
    if (speakingPartId === part.id) {
      stopSpeaking();
      setSpeakingPartId(null);
      return;
    }
    setSpeakingPartId(part.id);
    const speech = `${part.name}. Layer: ${part.layer}. Role: ${part.role}. ${part.plainEnglishExplanation} Everyday analogy: ${part.realWorldAnalogy}`;
    void speak(speech, { interrupt: true }).finally(() => {
      setSpeakingPartId((prev) => (prev === part.id ? null : prev));
    });
  };

  const handleToggleAudioTour = async () => {
    if (tourActive) {
      tourCancelRef.current = true;
      stopSpeaking();
      setTourActive(false);
      setSpeakingPartId(null);
      return;
    }
    tourCancelRef.current = false;
    setTourActive(true);
    setExplodePct(85);
    await speak(`${blueprint.title}. ${blueprint.systemOverview}`, { interrupt: true });
    for (const part of blueprint.parts) {
      if (tourCancelRef.current) break;
      setSelectedPartId(part.id);
      selectedPartIdRef.current = part.id;
      setSpeakingPartId(part.id);
      await speak(
        `Part ${part.name}, in ${part.layer}. ${part.role}. ${part.plainEnglishExplanation} Analogy: ${part.realWorldAnalogy}`,
        { interrupt: true },
      );
    }
    setTourActive(false);
    setSpeakingPartId(null);
  };

  const stepSelectedPart = (delta: number) => {
    if (blueprint.parts.length === 0) return;
    const nextIdx = (selectedIndex + delta + blueprint.parts.length) % blueprint.parts.length;
    const nextPart = blueprint.parts[nextIdx];
    setSelectedPartId(nextPart.id);
    selectedPartIdRef.current = nextPart.id;
  };

  const quickIterationChips = [
    selectedPart
      ? `Break "${selectedPart.name}" into 2–3 sub-components and explain each`
      : 'Add 2 more sub-components for deeper detail',
    'Rearrange all parts into a vertical bottom-to-top learning tower',
    'Highlight the trickiest exam concept in bright gold & add a warning shield',
    'Simplify explanations for an absolute beginner with stronger everyday analogies',
  ];

  return (
    <div className="space-y-4">
      {/* Main 3D Viewport + Side Inspector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left/Center: Interactive Three.js Explodable Digital Twin Viewport */}
        <div className="xl:col-span-8 relative rounded-xl overflow-hidden border border-slate-800 bg-[#090f1e] min-h-[460px] lg:min-h-[540px] flex flex-col">
          {/* Non-Overlapping Responsive Header Bar (Mobile-safe flex layout) */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 bg-slate-950/95 border-b border-slate-800">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Box className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-cyan-300 truncate">
                  {blueprint.domainTag} ·{' '}
                  {renderStyle === 'studio'
                    ? 'Realistic PBR 3D'
                    : renderStyle === 'hologram'
                      ? 'Holographic 3D'
                      : 'X-Ray 3D'}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-white truncate mt-0.5">
                {blueprint.title}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleToggleAudioTour()}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold border transition-colors ${
                  tourActive
                    ? 'bg-amber-500 border-amber-400 text-slate-950'
                    : 'bg-slate-900 border-slate-700 text-slate-100 hover:border-cyan-400'
                }`}
              >
                {tourActive ? (
                  <VolumeX className="w-3 h-3" />
                ) : (
                  <Volume2 className="w-3 h-3 text-cyan-400" />
                )}
                {tourActive ? 'Stop Tour' : 'Audio Tour'}
              </button>
              <span className="rounded-md bg-slate-900 border border-slate-700/90 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-cyan-300">
                {blueprint.parts.length} parts · {explodePct}%
              </span>
            </div>
          </div>

          {webglContextLost && (
            <div className="px-3 py-2 bg-amber-950/90 border-b border-amber-700 text-xs text-amber-200">
              WebGL 3D context paused by browser — tap Controls or reload view to resume rendering.
            </div>
          )}

          {/* Live WebGL Canvas Mount */}
          <div
            ref={mountRef}
            className="w-full flex-1 min-h-[370px] sm:min-h-[420px] lg:min-h-[480px]"
            aria-label={`Interactive 3D Digital Twin of ${blueprint.title}`}
          />

          {/* Collapsible Bottom Control Dock (Zero backdrop-filter over WebGL) */}
          <div className="absolute bottom-3 left-3 right-3 z-10">
            <div className="rounded-xl bg-slate-950/95 border border-slate-700/90 text-slate-100 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                {/* Explode Slider + 1-Click Explode/Assemble */}
                <div className="flex items-center gap-2.5 flex-1 min-w-[210px]">
                  <button
                    type="button"
                    onClick={() => setExplodePct((prev) => (prev >= 80 ? 0 : 100))}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                      explodePct >= 80
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                    }`}
                  >
                    {explodePct >= 80 ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        Reassemble
                      </>
                    ) : (
                      <>
                        <Expand className="w-3.5 h-3.5" />
                        Explode All
                      </>
                    )}
                  </button>

                  <label className="flex items-center gap-2 flex-1 text-[11px] text-slate-300">
                    <span className="font-mono whitespace-nowrap hidden sm:inline">Explode</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={explodePct}
                      onChange={(e) => setExplodePct(Number(e.target.value))}
                      aria-label="Explode 3D Digital Twin parts percentage"
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                    <span className="font-mono tabular-nums text-amber-300 w-9 text-right">{explodePct}%</span>
                  </label>
                </div>

                {/* Collapse Toggle */}
                <button
                  type="button"
                  onClick={() => setDockOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white border border-slate-700 rounded-md"
                >
                  Controls
                  {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
              </div>

              {dockOpen && (
                <div className="px-3 pb-2.5 pt-1.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  {/* Camera Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyCameraPreset('iso')}
                      className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                    >
                      Isometric
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCameraPreset('front')}
                      className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                    >
                      Cutaway Front
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCameraPreset('top')}
                      className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200"
                    >
                      Top Blueprint
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCameraPreset('focus')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-slate-900 hover:bg-slate-800 border border-amber-500/50 text-amber-300"
                    >
                      <Focus className="w-3 h-3" />
                      Focus Part
                    </button>
                  </div>

                  {/* Render Style Toggles (Hologram / X-Ray / Studio PBR) & Export */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setRenderStyle((prev) =>
                          prev === 'hologram' ? 'studio' : 'hologram',
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                        renderStyle === 'hologram'
                          ? 'bg-cyan-600 border-cyan-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      Hologram
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRenderStyle((prev) =>
                          prev === 'xray' ? 'studio' : 'xray',
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                        renderStyle === 'xray'
                          ? 'bg-indigo-600 border-indigo-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      X-Ray
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFlow((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                        showFlow
                          ? 'bg-cyan-700 border-cyan-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Activity className="w-3 h-3" />
                      Signals
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoOrbit((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                        autoOrbit
                          ? 'bg-slate-800 border-slate-500 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Orbit className="w-3 h-3" />
                      Orbit
                    </button>
                    <button
                      type="button"
                      disabled={exportingGlb}
                      onClick={() => void handleExportGlb('download')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" />
                      .GLB
                    </button>
                    {onExportToGoogleViewer && (
                      <button
                        type="button"
                        disabled={exportingGlb}
                        onClick={() => void handleExportGlb('google')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 disabled:opacity-50"
                      >
                        <Sparkles className="w-3 h-3" />
                        AR / 3D Viewer
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Interactive Part Inspector & Exploded Parts Directory */}
        <div className="xl:col-span-4 flex flex-col gap-3">
          {/* Selected Part Deep Explanation Card */}
          {selectedPart && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-sm shrink-0 border border-slate-300 dark:border-slate-600"
                    style={{ backgroundColor: selectedPart.colorHex }}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Part {selectedIndex + 1} of {blueprint.parts.length} · {selectedPart.layer}
                    </p>
                    <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {selectedPart.name}
                    </h4>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepSelectedPart(-1)}
                    aria-label="Previous 3D part"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepSelectedPart(1)}
                    aria-label="Next 3D part"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSpeakPart(selectedPart)}
                    aria-label={speakingPartId === selectedPart.id ? 'Stop reading' : 'Read explanation aloud'}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold ${
                      speakingPartId === selectedPart.id
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {speakingPartId === selectedPart.id ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
                        Listen
                      </>
                    )}
                  </button>
                </div>
              </div>

              <p className="text-xs font-medium text-blue-800 dark:text-cyan-200 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-lg px-2.5 py-1.5">
                Role: {selectedPart.role}
              </p>

              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Plain-English Explanation</p>
                <div className="text-slate-700 dark:text-slate-300">
                  <MathText text={selectedPart.plainEnglishExplanation} />
                </div>
              </div>

              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-2.5 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                  Visual Analogy
                </p>
                <p className="text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
                  {selectedPart.realWorldAnalogy}
                </p>
              </div>

              {selectedPart.formulaOrCode && (
                <div className="rounded-lg bg-slate-900 text-slate-100 p-2.5 text-xs font-mono overflow-x-auto border border-slate-800">
                  <MathText text={selectedPart.formulaOrCode} />
                </div>
              )}

              {selectedPart.keyFacts.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                  {selectedPart.keyFacts.map((fact, i) => (
                    <li key={i}>
                      <MathText text={fact} />
                    </li>
                  ))}
                </ul>
              )}

              {relatedConnections.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Connected Parts (Click to Jump)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {relatedConnections.map((conn, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          if (!conn.otherPart) return;
                          setSelectedPartId(conn.otherPart.id);
                          selectedPartIdRef.current = conn.otherPart.id;
                          applyCameraPreset('focus');
                        }}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-800 dark:hover:text-cyan-200 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                      >
                        <span
                          className="w-2 h-2 rounded-sm"
                          style={{ backgroundColor: conn.otherPart?.colorHex || '#38bdf8' }}
                        />
                        <span>
                          {conn.isOutgoing ? '→' : '←'} {conn.otherPart?.name}
                        </span>
                        <span className="text-slate-400">({conn.label})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Clickable All-Parts Selector + Layer Isolation Filter */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <Layers className="w-3.5 h-3.5 text-blue-700 dark:text-cyan-400" />
                All {blueprint.parts.length} Explodable Parts
              </span>
              <button
                type="button"
                onClick={() => {
                  setExplodePct(100);
                  applyCameraPreset('iso');
                }}
                className="text-[11px] font-medium text-blue-700 dark:text-cyan-400 hover:underline"
              >
                Explode &amp; Inspect
              </button>
            </div>

            {uniqueLayers.length > 1 && (
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setFocusedLayer('ALL')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                    focusedLayer === 'ALL'
                      ? 'bg-slate-900 dark:bg-cyan-600 text-white border-slate-900 dark:border-cyan-500'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  All Layers
                </button>
                {uniqueLayers.map((layerName) => {
                  const activeLayer = focusedLayer === layerName;
                  return (
                    <button
                      key={layerName}
                      type="button"
                      onClick={() => setFocusedLayer(activeLayer ? 'ALL' : layerName)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                        activeLayer
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {layerName}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
              {blueprint.parts.map((part, i) => {
                const active = part.id === selectedPart?.id;
                const dimmed = focusedLayer !== 'ALL' && part.layer !== focusedLayer;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => {
                      setSelectedPartId(part.id);
                      selectedPartIdRef.current = part.id;
                    }}
                    className={`w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-400 text-blue-950 dark:text-blue-100 font-semibold'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    } ${dimmed ? 'opacity-45' : ''}`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: part.colorHex }}
                    />
                    <span className="truncate flex-1">
                      {i + 1}. {part.name}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                      {part.layer}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Grid 360-Style Live 3D Model Iterator Studio */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-blue-700 dark:text-cyan-400" />
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Iterate on This 3D Digital Twin (Live AI Builder)
            </h4>
          </div>

          <div className="flex items-center gap-2">
            {historyStack.length > 0 && (
              <button
                type="button"
                onClick={handleUndoIteration}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo ({historyStack.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setExplodePct(35);
                setRenderStyle('hologram');
                setFocusedLayer('ALL');
                applyCameraPreset('iso');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300"
            >
              <RotateCcw className="w-3 h-3" />
              Reset View
            </button>
          </div>
        </div>

        {lastChangeBanner && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
            <span className="font-semibold">Latest 3D Twin Update:</span> {lastChangeBanner}
          </div>
        )}

        {iterateError && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
            {iterateError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runTwinIteration();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={iterateInput}
            onChange={(e) => setIterateInput(e.target.value)}
            disabled={iterating}
            placeholder={`Tell AI how to evolve this 3D model (e.g., "Split ${selectedPart?.name || 'the core'} into sub-parts", "Add an error-checking shield", "Arrange as a pipeline")...`}
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={iterating || !iterateInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
          >
            {iterating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Rebuilding 3D Twin...
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                Iterate 3D Model
              </>
            )}
          </button>
        </form>

        {/* One-Click Iteration Suggestions */}
        <div className="flex flex-wrap gap-1.5">
          {quickIterationChips.map((chip, idx) => (
            <button
              key={idx}
              type="button"
              disabled={iterating}
              onClick={() => void runTwinIteration(chip)}
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-900 text-[11px] font-medium text-slate-700 transition-colors disabled:opacity-50 text-left"
            >
              + {chip}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
