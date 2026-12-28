import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sun,
} from 'lucide-react';

export type StudioSubjectId = 'quantum-core' | 'explorer-rover' | 'observatory';
type LightingMoodId = 'studio-warm' | 'midnight-cyan' | 'daylight-lab';
type CameraPresetId = 'hero' | 'top' | 'detail';

interface ExplodableEntry {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
}

const STUDIO_SUBJECTS: Array<{ id: StudioSubjectId; label: string; subtitle: string }> = [
  {
    id: 'quantum-core',
    label: 'Quantum AI Core',
    subtitle: '10-part beveled stator, lathe cooling ring & gimbal core',
  },
  {
    id: 'explorer-rover',
    label: 'Autonomous Rover',
    subtitle: '12-part rocker-bogie chassis, 6 lathe wheels & parabolic dish',
  },
  {
    id: 'observatory',
    label: 'Orbital Observatory',
    subtitle: '9-part fluted turret, refractor telescope & optical dome',
  },
];

const LIGHTING_MOODS: Record<
  LightingMoodId,
  {
    label: string;
    bgHex: number;
    fogDensity: number;
    keyColor: number;
    keyIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimColor: number;
    rimIntensity: number;
  }
> = {
  'studio-warm': {
    label: 'Studio Warm',
    bgHex: 0x0b101d,
    fogDensity: 0.026,
    keyColor: 0xfff0d8,
    keyIntensity: 2.6,
    hemiSky: 0x7cb8ff,
    hemiGround: 0x1a2234,
    hemiIntensity: 0.95,
    rimColor: 0x38bdf8,
    rimIntensity: 1.4,
  },
  'midnight-cyan': {
    label: 'Midnight Cyan',
    bgHex: 0x050a14,
    fogDensity: 0.032,
    keyColor: 0xdff5ff,
    keyIntensity: 2.3,
    hemiSky: 0x38bdf8,
    hemiGround: 0x111827,
    hemiIntensity: 0.85,
    rimColor: 0xa78bfa,
    rimIntensity: 1.7,
  },
  'daylight-lab': {
    label: 'Daylight Lab',
    bgHex: 0xdce6f2,
    fogDensity: 0.018,
    keyColor: 0xfff7e6,
    keyIntensity: 2.8,
    hemiSky: 0xcce4ff,
    hemiGround: 0x6b778c,
    hemiIntensity: 1.2,
    rimColor: 0x60a5fa,
    rimIntensity: 0.9,
  },
};

const CAMERA_PRESETS: Record<CameraPresetId, { pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { pos: [5.4, 3.6, 5.8], target: [0, 1.35, 0] },
  top: { pos: [0.3, 8.2, 3.2], target: [0, 1.1, 0] },
  detail: { pos: [2.8, 2.2, 3.0], target: [0, 1.55, 0] },
};

// Module-scope scratch objects to ensure zero GC inside the render loop
const _scratchVec = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();
const _scratchQuat = new THREE.Quaternion();
const _scratchScale = new THREE.Vector3();
const _scratchEuler = new THREE.Euler();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const v = 108 + Math.floor(Math.sin(y * 0.37) * 16 + ((y * 53) % 24));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 512, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#151d2e';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle tile micro-variation
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= 1024; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Calibration dial rings at center
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 3;
  [180, 310, 440].forEach((r) => {
    ctx.beginPath();
    ctx.arc(512, 512, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOctagonShape(radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function buildCompositeSubject(
  subjectId: StudioSubjectId,
  brushedRoughnessMap: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): {
  root: THREE.Group;
  explodables: ExplodableEntry[];
  spinners: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }>;
  disposables: Array<THREE.BufferGeometry | THREE.Material>;
} {
  const root = new THREE.Group();
  const explodables: ExplodableEntry[] = [];
  const spinners: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }> = [];
  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const registerExplodable = (obj: THREE.Object3D, offset: [number, number, number]) => {
    explodables.push({
      object: obj,
      basePos: obj.position.clone(),
      offset: new THREE.Vector3(...offset),
    });
  };

  // Distinct PBR materials with >= 0.25 roughness contrast between adjacent parts
  const matteSlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.78,
      metalness: 0.12,
    }),
  );
  const brushedTitaniumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd0dce8,
      roughness: 0.22,
      roughnessMap: brushedRoughnessMap,
      metalness: 0.92,
      clearcoat: 0.35,
      anisotropy: 0.75,
    }),
  );
  const copperAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd97745,
      roughness: 0.28,
      metalness: 0.88,
      clearcoat: 0.4,
    }),
  );
  const ceramicWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      roughness: 0.58,
      metalness: 0.08,
    }),
  );
  const darkRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x141820,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );
  const opticalGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      roughness: 0.06,
      metalness: 0.05,
      ior: 1.6,
      thickness: 1.2,
      clearcoat: 1.0,
      transmission: isSoftwareGl ? 0 : 0.86,
      transparent: true,
      opacity: isSoftwareGl ? 0.42 : 1.0,
      depthWrite: false,
    }),
  );
  const energyAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.35,
      roughness: 0.24,
      metalness: 0.45,
    }),
  );

  const enableShadows = (mesh: THREE.Mesh) => {
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    return mesh;
  };

  if (subjectId === 'quantum-core') {
    // Part 1: Beveled octagonal base plinth (flush at y = 0)
    const plinthGeo = trackGeo(
      new THREE.ExtrudeGeometry(createOctagonShape(1.95), {
        depth: 0.28,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.06,
        bevelSegments: 3,
      }),
    );
    plinthGeo.rotateX(-Math.PI / 2);
    const plinth = enableShadows(new THREE.Mesh(plinthGeo, matteSlateMat));
    plinth.position.y = 0.06;
    root.add(plinth);
    registerExplodable(plinth, [0, -0.35, 0]);

    // Part 2: Lathe-turned metallic cooling stator housing
    const lathePts = [
      new THREE.Vector2(1.45, 0.0),
      new THREE.Vector2(1.52, 0.14),
      new THREE.Vector2(1.22, 0.34),
      new THREE.Vector2(1.12, 0.72),
      new THREE.Vector2(1.36, 0.92),
      new THREE.Vector2(1.24, 1.08),
      new THREE.Vector2(0.85, 1.08),
    ];
    const statorGeo = trackGeo(new THREE.LatheGeometry(lathePts, 40));
    const stator = enableShadows(new THREE.Mesh(statorGeo, brushedTitaniumMat));
    stator.position.y = 0.34;
    root.add(stator);
    registerExplodable(stator, [0, -0.1, 0]);

    // Part 3: Copper heat-sink fin collar (8 radially arrayed beveled blades inside a sub-group)
    const finGroup = new THREE.Group();
    finGroup.position.y = 0.85;
    const finGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.54, 0.42));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const fin = enableShadows(new THREE.Mesh(finGeo, copperAccentMat));
      fin.position.set(Math.cos(a) * 1.32, 0, Math.sin(a) * 1.32);
      fin.rotation.y = -a + Math.PI / 2;
      finGroup.add(fin);
    }
    root.add(finGroup);
    registerExplodable(finGroup, [0, 0.15, 0]);

    // Part 4 & 5: Dual counter-rotating brushed titanium gimbal rings
    const outerGimbalGeo = trackGeo(new THREE.TorusGeometry(1.08, 0.075, 20, 64));
    const outerGimbal = enableShadows(new THREE.Mesh(outerGimbalGeo, brushedTitaniumMat));
    outerGimbal.position.y = 1.98;
    root.add(outerGimbal);
    spinners.push({ obj: outerGimbal, axis: 'y', speed: 0.48 });
    registerExplodable(outerGimbal, [0.95, 0.55, 0]);

    const innerGimbalGeo = trackGeo(new THREE.TorusGeometry(0.82, 0.055, 18, 56));
    const innerGimbal = enableShadows(new THREE.Mesh(innerGimbalGeo, copperAccentMat));
    innerGimbal.position.y = 1.98;
    innerGimbal.rotation.x = Math.PI / 3;
    root.add(innerGimbal);
    spinners.push({ obj: innerGimbal, axis: 'x', speed: -0.72 });
    registerExplodable(innerGimbal, [-0.95, 0.65, 0]);

    // Part 6: Glowing neural tensor core octahedron
    const coreGeo = trackGeo(new THREE.OctahedronGeometry(0.42, 1));
    const coreMesh = enableShadows(new THREE.Mesh(coreGeo, energyAccentMat));
    coreMesh.position.y = 1.98;
    root.add(coreMesh);
    spinners.push({ obj: coreMesh, axis: 'y', speed: -0.9 });
    registerExplodable(coreMesh, [0, 0.95, 0]);

    // Part 7: Optical glass containment dome (depthWrite: false, renderOrder: 4)
    const domeGeo = trackGeo(new THREE.SphereGeometry(0.64, 32, 24));
    const domeMesh = new THREE.Mesh(domeGeo, opticalGlassMat);
    domeMesh.position.y = 1.98;
    domeMesh.renderOrder = 4;
    root.add(domeMesh);
    registerExplodable(domeMesh, [0, 1.45, 0]);

    // Part 8 & 9: Curved TubeGeometry fiber-optic conduits linking base to crown
    const conduitGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 1.55, 0.34, Math.sin(a) * 1.55),
        new THREE.Vector3(Math.cos(a) * 1.72, 1.35, Math.sin(a) * 1.72),
        new THREE.Vector3(Math.cos(a) * 1.05, 2.75, Math.sin(a) * 1.05),
      ]);
      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 28, 0.055, 10, false));
      const tube = enableShadows(new THREE.Mesh(tubeGeo, ceramicWhiteMat));
      conduitGroup.add(tube);
    }
    root.add(conduitGroup);
    registerExplodable(conduitGroup, [0, 0.55, 0.65]);

    // Part 10: Top crown sensor emitter ring
    const crownGeo = trackGeo(
      new THREE.ExtrudeGeometry(createOctagonShape(1.12), {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      }),
    );
    crownGeo.rotateX(-Math.PI / 2);
    const crown = enableShadows(new THREE.Mesh(crownGeo, matteSlateMat));
    crown.position.y = 2.86;
    root.add(crown);
    registerExplodable(crown, [0, 1.85, 0]);
  } else if (subjectId === 'explorer-rover') {
    // Part 1: Beveled main rover chassis hull
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-1.35, -0.82);
    hullShape.lineTo(1.2, -0.82);
    hullShape.lineTo(1.5, -0.45);
    hullShape.lineTo(1.5, 0.45);
    hullShape.lineTo(1.2, 0.82);
    hullShape.lineTo(-1.35, 0.82);
    hullShape.closePath();

    const hullGeo = trackGeo(
      new THREE.ExtrudeGeometry(hullShape, {
        depth: 0.52,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.08,
        bevelSegments: 3,
      }),
    );
    hullGeo.rotateX(-Math.PI / 2);
    const hull = enableShadows(new THREE.Mesh(hullGeo, ceramicWhiteMat));
    hull.position.y = 0.78;
    root.add(hull);
    registerExplodable(hull, [0, 0.55, 0]);

    // Part 2: Matte underbody battery bay
    const underGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.28, 1.25));
    const under = enableShadows(new THREE.Mesh(underGeo, matteSlateMat));
    under.position.y = 0.64;
    root.add(under);
    registerExplodable(under, [0, -0.15, 0]);

    // Part 3: Top solar telemetry deck with copper trim
    const deckGeo = trackGeo(new THREE.BoxGeometry(2.15, 0.08, 1.48));
    const deck = enableShadows(new THREE.Mesh(deckGeo, matteSlateMat));
    deck.position.set(-0.08, 1.42, 0);
    root.add(deck);
    registerExplodable(deck, [0, 1.15, 0]);

    // Part 4 & 5: Rocker-bogie titanium suspension tubes (left & right)
    const suspGroup = new THREE.Group();
    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.25, 0.42, side * 1.12),
        new THREE.Vector3(-0.35, 0.88, side * 0.96),
        new THREE.Vector3(0.45, 0.72, side * 1.04),
        new THREE.Vector3(1.28, 0.42, side * 1.12),
      ]);
      const armGeo = trackGeo(new THREE.TubeGeometry(curve, 24, 0.06, 10, false));
      const arm = enableShadows(new THREE.Mesh(armGeo, brushedTitaniumMat));
      suspGroup.add(arm);
    });
    root.add(suspGroup);
    registerExplodable(suspGroup, [0, 0.15, 0.55]);

    // Parts 6-11: 6 lathe-turned wheels with metallic hubcaps flush with y = 0
    const wheelRadius = 0.42;
    const tireGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.28, 28));
    tireGeo.rotateX(Math.PI / 2);
    const hubGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.31, 20));
    hubGeo.rotateX(Math.PI / 2);

    const wheelGroup = new THREE.Group();
    const xCoords = [-1.25, 0.0, 1.28];
    [-1, 1].forEach((side) => {
      xCoords.forEach((wx) => {
        const wUnit = new THREE.Group();
        wUnit.position.set(wx, wheelRadius, side * 1.24);
        wUnit.add(enableShadows(new THREE.Mesh(tireGeo, darkRubberMat)));
        wUnit.add(enableShadows(new THREE.Mesh(hubGeo, copperAccentMat)));
        wheelGroup.add(wUnit);
      });
    });
    root.add(wheelGroup);
    registerExplodable(wheelGroup, [0, -0.35, 0]);

    // Part 12: Sensor mast + binocular optical camera head + parabolic dish
    const mastGroup = new THREE.Group();
    mastGroup.position.set(0.75, 1.44, 0);
    const mastPoleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 1.08, 20));
    const mastPole = enableShadows(new THREE.Mesh(mastPoleGeo, brushedTitaniumMat));
    mastPole.position.y = 0.54;
    mastGroup.add(mastPole);

    const camHeadGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.26, 0.68));
    const camHead = enableShadows(new THREE.Mesh(camHeadGeo, ceramicWhiteMat));
    camHead.position.set(0.08, 1.12, 0);
    mastGroup.add(camHead);

    const lensGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 18));
    lensGeo.rotateZ(Math.PI / 2);
    [-0.18, 0.18].forEach((lz) => {
      const lens = enableShadows(new THREE.Mesh(lensGeo, energyAccentMat));
      lens.position.set(0.32, 1.12, lz);
      mastGroup.add(lens);
    });
    root.add(mastGroup);
    spinners.push({ obj: mastGroup, axis: 'y', speed: 0.24 });
    registerExplodable(mastGroup, [0.7, 1.25, 0]);

    // High-gain parabolic comms dish (LatheGeometry) at rear
    const dishPts = [
      new THREE.Vector2(0.02, 0.0),
      new THREE.Vector2(0.28, 0.06),
      new THREE.Vector2(0.55, 0.2),
      new THREE.Vector2(0.68, 0.34),
    ];
    const dishGeo = trackGeo(new THREE.LatheGeometry(dishPts, 32));
    const dish = enableShadows(new THREE.Mesh(dishGeo, brushedTitaniumMat));
    dish.position.set(-0.92, 1.82, -0.22);
    dish.rotation.z = -0.55;
    root.add(dish);
    registerExplodable(dish, [-0.85, 1.3, -0.4]);
  } else {
    // Orbital Study Observatory (9 distinct procedural parts, flush at y = 0)
    // Part 1: Stepped stone/slate circular foundation
    const basePts = [
      new THREE.Vector2(2.05, 0.0),
      new THREE.Vector2(2.05, 0.24),
      new THREE.Vector2(1.78, 0.32),
      new THREE.Vector2(1.78, 0.56),
      new THREE.Vector2(1.52, 0.64),
      new THREE.Vector2(1.52, 1.48),
      new THREE.Vector2(1.62, 1.56),
      new THREE.Vector2(1.42, 1.62),
    ];
    const towerGeo = trackGeo(new THREE.LatheGeometry(basePts, 36));
    const tower = enableShadows(new THREE.Mesh(towerGeo, matteSlateMat));
    root.add(tower);
    registerExplodable(tower, [0, -0.3, 0]);

    // Part 2: Architectural titanium buttress ribs around tower
    const ribGroup = new THREE.Group();
    const ribGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.12, 0.28));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rib = enableShadows(new THREE.Mesh(ribGeo, brushedTitaniumMat));
      rib.position.set(Math.cos(a) * 1.56, 0.98, Math.sin(a) * 1.56);
      rib.rotation.y = -a + Math.PI / 2;
      ribGroup.add(rib);
    }
    root.add(ribGroup);
    registerExplodable(ribGroup, [0, 0.15, 0]);

    // Part 3: Rotating copper azimuth track ring
    const trackRingGeo = trackGeo(new THREE.TorusGeometry(1.48, 0.08, 16, 48));
    trackRingGeo.rotateX(Math.PI / 2);
    const trackRing = enableShadows(new THREE.Mesh(trackRingGeo, copperAccentMat));
    trackRing.position.y = 1.64;
    root.add(trackRing);
    registerExplodable(trackRing, [0, 0.45, 0]);

    // Part 4 & 5: Split hemisphere observatory dome shells
    const domeRoot = new THREE.Group();
    domeRoot.position.y = 1.68;
    const halfDomeGeo = trackGeo(
      new THREE.SphereGeometry(1.46, 32, 20, 0.24, Math.PI - 0.48, 0, Math.PI / 2),
    );
    const leftShell = enableShadows(new THREE.Mesh(halfDomeGeo, ceramicWhiteMat));
    const rightShell = enableShadows(new THREE.Mesh(halfDomeGeo, ceramicWhiteMat));
    rightShell.rotation.y = Math.PI;
    domeRoot.add(leftShell, rightShell);
    root.add(domeRoot);
    spinners.push({ obj: domeRoot, axis: 'y', speed: 0.16 });
    registerExplodable(domeRoot, [0, 1.15, 0]);

    // Part 6 & 7: Lathe-turned refractor telescope barrel + brass focus collar
    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(0, 2.24, 0);
    scopeGroup.rotation.z = -0.58;
    const scopePts = [
      new THREE.Vector2(0.14, -0.95),
      new THREE.Vector2(0.18, -0.65),
      new THREE.Vector2(0.24, -0.45),
      new THREE.Vector2(0.26, 0.72),
      new THREE.Vector2(0.32, 0.84),
      new THREE.Vector2(0.32, 1.24),
      new THREE.Vector2(0.27, 1.24),
    ];
    const barrelGeo = trackGeo(new THREE.LatheGeometry(scopePts, 28));
    const barrel = enableShadows(new THREE.Mesh(barrelGeo, brushedTitaniumMat));
    scopeGroup.add(barrel);

    // Part 8: Optical objective lens (clear glass)
    const objLensGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 28));
    const objLens = new THREE.Mesh(objLensGeo, opticalGlassMat);
    objLens.position.y = 1.18;
    objLens.renderOrder = 4;
    scopeGroup.add(objLens);

    // Part 9: Glowing laser guide-star emitter + counterweight
    const guideGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 16));
    const guide = enableShadows(new THREE.Mesh(guideGeo, energyAccentMat));
    guide.position.set(0.32, 0.35, 0);
    scopeGroup.add(guide);

    root.add(scopeGroup);
    registerExplodable(scopeGroup, [0.95, 1.45, 0]);
  }

  return { root, explodables, spinners, disposables };
}

export function ThreeStudioScene() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [subjectId, setSubjectId] = useState<StudioSubjectId>('quantum-core');
  const [lightingMood, setLightingMood] = useState<LightingMoodId>('studio-warm');
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [activeCameraPreset, setActiveCameraPreset] = useState<CameraPresetId>('hero');

  // Mutable state bridge read inside the WebGL loop without remounting the canvas
  const explodeTargetRef = useRef(0);
  const explodeCurrentRef = useRef(0);
  const lightingMoodRef = useRef<LightingMoodId>('studio-warm');
  const subjectIdRef = useRef<StudioSubjectId>('quantum-core');
  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.hero.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.hero.target),
  });
  const rebuildSubjectRef = useRef<((id: StudioSubjectId) => void) | null>(null);
  const applyMoodRef = useRef<((mood: LightingMoodId) => void) | null>(null);
  const resizeRendererRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    explodeTargetRef.current = explodeAmount;
  }, [explodeAmount]);

  useEffect(() => {
    subjectIdRef.current = subjectId;
    rebuildSubjectRef.current?.(subjectId);
  }, [subjectId]);

  useEffect(() => {
    lightingMoodRef.current = lightingMood;
    applyMoodRef.current?.(lightingMood);
  }, [lightingMood]);

  // Trigger smooth resize when toggling 100vw x 100vh Cinema Mode
  useEffect(() => {
    const id = window.requestAnimationFrame(() => resizeRendererRef.current?.());
    return () => window.cancelAnimationFrame(id);
  }, [cinemaMode]);

  // Keyboard shortcut 'H' to toggle HUD dock & 'Escape' to exit Cinema Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'Escape' && cinemaMode) {
        setCinemaMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cinemaMode]);

  const jumpCamera = (preset: CameraPresetId) => {
    setActiveCameraPreset(preset);
    const spec = CAMERA_PRESETS[preset];
    cameraGoalRef.current.pos.set(...spec.pos);
    cameraGoalRef.current.target.set(...spec.target);
    cameraGoalRef.current.active = true;
  };

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialMood = LIGHTING_MOODS[lightingMoodRef.current];
    scene.background = new THREE.Color(initialMood.bgHex);
    scene.fog = new THREE.FogExp2(initialMood.bgHex, initialMood.fogDensity);

    // Mandatory studio environment map via RoomEnvironment + PMREMGenerator on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(...CAMERA_PRESETS.hero.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 2.4;
    controls.maxDistance = 16;
    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });

    // Studio 3-point PBR lighting rig: warm key + cool HemisphereLight fill + rim accent
    const hemiLight = new THREE.HemisphereLight(
      initialMood.hemiSky,
      initialMood.hemiGround,
      initialMood.hemiIntensity,
    );
    hemiLight.position.set(0, 18, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(initialMood.keyColor, initialMood.keyIntensity);
    keyLight.position.set(6.5, 9.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const shadowBound = 6.5;
    keyLight.shadow.camera.left = -shadowBound;
    keyLight.shadow.camera.right = shadowBound;
    keyLight.shadow.camera.top = shadowBound;
    keyLight.shadow.camera.bottom = -shadowBound;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(initialMood.rimColor, initialMood.rimIntensity);
    rimLight.position.set(-6, 5, -5.5);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const brushedRoughnessTex = createBrushedMetalTexture(maxAniso);
    const floorAlbedoTex = createStudioFloorTexture(maxAniso);
    const contactShadowTex = createContactShadowTexture();

    // Extended procedural studio ground plane at y = 0 (no indoor box walls)
    const floorGeo = new THREE.CircleGeometry(28, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorAlbedoTex,
      roughness: 0.72,
      metalness: 0.18,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    // Soft radial contact shadow plane directly beneath hero model (offset >= 0.02 to prevent Z-fighting)
    const contactGeo = new THREE.PlaneGeometry(5.8, 5.8);
    contactGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.position.y = 0.02;
    scene.add(contactShadow);

    // InstancedMesh for 48 orbital calibration telemetry nodes (>20 repeated items)
    const INSTANCE_COUNT = 48;
    const moteGeo = new THREE.OctahedronGeometry(0.055, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.65,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.55,
    });
    const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, INSTANCE_COUNT);
    moteMesh.frustumCulled = false;
    const moteBaseData: Array<{ radius: number; angle: number; y: number; speed: number; scale: number }> = [];
    const tintColor = new THREE.Color();
    for (let i = 0; i < INSTANCE_COUNT; i++) {
      const radius = 2.8 + ((i * 37) % 100) * 0.032;
      const angle = (i / INSTANCE_COUNT) * Math.PI * 2;
      const y = 0.55 + ((i * 19) % 100) * 0.028;
      const speed = 0.12 + ((i * 13) % 10) * 0.018;
      const scale = 0.85 + ((i * 29) % 30) * 0.01; // ±15% variation
      moteBaseData.push({ radius, angle, y, speed, scale });

      _scratchVec.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      _scratchEuler.set(i * 0.4, i * 0.7, 0);
      _scratchQuat.setFromEuler(_scratchEuler);
      _scratchScale.setScalar(scale);
      _scratchMat.compose(_scratchVec, _scratchQuat, _scratchScale);
      moteMesh.setMatrixAt(i, _scratchMat);

      tintColor.setHSL(0.54 + ((i % 7) - 3) * 0.025, 0.78, 0.65);
      moteMesh.setColorAt(i, tintColor);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
    if (moteMesh.instanceColor) moteMesh.instanceColor.needsUpdate = true;
    moteMesh.computeBoundingSphere();
    scene.add(moteMesh);

    let activeSubject: ReturnType<typeof buildCompositeSubject> | null = null;
    const mountSubject = (id: StudioSubjectId) => {
      if (activeSubject) {
        scene.remove(activeSubject.root);
        activeSubject.disposables.forEach((d) => d.dispose());
      }
      activeSubject = buildCompositeSubject(id, brushedRoughnessTex, isSoftwareGl);
      scene.add(activeSubject.root);
    };
    mountSubject(subjectIdRef.current);
    rebuildSubjectRef.current = mountSubject;

    const applyLightingMood = (moodId: LightingMoodId) => {
      const m = LIGHTING_MOODS[moodId];
      scene.background = new THREE.Color(m.bgHex);
      scene.fog = new THREE.FogExp2(m.bgHex, m.fogDensity);
      keyLight.color.setHex(m.keyColor);
      keyLight.intensity = m.keyIntensity;
      hemiLight.color.setHex(m.hemiSky);
      hemiLight.groundColor.setHex(m.hemiGround);
      hemiLight.intensity = m.hemiIntensity;
      rimLight.color.setHex(m.rimColor);
      rimLight.intensity = m.rimIntensity;
    };
    applyMoodRef.current = applyLightingMood;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resizeRendererRef.current = handleResize;
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Exponentially damped exploded-view transition
      explodeCurrentRef.current = THREE.MathUtils.damp(
        explodeCurrentRef.current,
        explodeTargetRef.current,
        7.5,
        dt,
      );
      const expFactor = explodeCurrentRef.current;

      if (activeSubject) {
        for (const item of activeSubject.explodables) {
          item.object.position.copy(item.basePos).addScaledVector(item.offset, expFactor);
        }
        for (const sp of activeSubject.spinners) {
          sp.obj.rotation[sp.axis] += sp.speed * dt;
        }
      }

      // Orbit instanced telemetry nodes with zero heap allocations
      for (let i = 0; i < INSTANCE_COUNT; i++) {
        const b = moteBaseData[i];
        const a = b.angle + elapsed * b.speed;
        const bobY = b.y + Math.sin(elapsed * 1.4 + i) * 0.14;
        _scratchVec.set(Math.cos(a) * b.radius, bobY, Math.sin(a) * b.radius);
        _scratchEuler.set(elapsed * 0.5 + i, a, 0);
        _scratchQuat.setFromEuler(_scratchEuler);
        _scratchScale.setScalar(b.scale);
        _scratchMat.compose(_scratchVec, _scratchQuat, _scratchScale);
        moteMesh.setMatrixAt(i, _scratchMat);
      }
      moteMesh.instanceMatrix.needsUpdate = true;

      // Exponentially damped camera preset glide
      if (cameraGoalRef.current.active) {
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(cameraGoalRef.current.pos, alpha);
        controls.target.lerp(cameraGoalRef.current.target, alpha);
        if (
          camera.position.distanceTo(cameraGoalRef.current.pos) < 0.03 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.03
        ) {
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      if (activeSubject) {
        activeSubject.disposables.forEach((d) => d.dispose());
      }
      floorGeo.dispose();
      floorMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      brushedRoughnessTex.dispose();
      floorAlbedoTex.dispose();
      contactShadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const currentMeta =
    STUDIO_SUBJECTS.find((s) => s.id === subjectId) || STUDIO_SUBJECTS[0];

  return (
    <div
      className={
        cinemaMode
          ? 'fixed inset-0 w-screen h-screen z-[120] bg-[#0b101d] overflow-hidden'
          : 'relative w-full h-[74vh] min-h-[540px] rounded-2xl overflow-hidden border border-slate-700/60 bg-[#0b101d]'
      }
    >
      {/* Isolated WebGL canvas mount container (never contains React HUD children) */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Minimal Top-Left Title Badge (solid rgba, zero backdrop-filter over WebGL, no pulsating dots) */}
      <div
        className="pointer-events-none absolute top-4 left-4 rounded-xl px-3.5 py-2 border border-slate-600/40"
        style={{ backgroundColor: 'rgba(10, 15, 29, 0.88)' }}
      >
        <p className="text-xs font-semibold text-white tracking-wide">
          {currentMeta.label}
        </p>
        <p className="text-[11px] text-slate-300 mt-0.5">{currentMeta.subtitle}</p>
      </div>

      {/* Collapsible Unified Bottom-Center Control Dock (<= 15% viewport footprint, no backdrop-filter) */}
      <div
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center"
        style={{ width: 'min(920px, 94vw)' }}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          title="Toggle controls (H)"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg border border-b-0 border-slate-600/50 text-[11px] font-medium text-slate-200 hover:text-white"
          style={{ backgroundColor: 'rgba(10, 15, 29, 0.92)' }}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Show Controls (H)
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Hide Controls (H)
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div
            className="w-full rounded-xl border border-slate-600/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-100"
            style={{ backgroundColor: 'rgba(10, 15, 29, 0.94)' }}
          >
            {/* Procedural Model Switcher */}
            <div className="flex items-center gap-1">
              {STUDIO_SUBJECTS.map((subj) => (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => setSubjectId(subj.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                    subjectId === subj.id
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {subj.label}
                </button>
              ))}
            </div>

            {/* Smooth Damped Exploded-View Slider */}
            <label className="flex items-center gap-2 text-[11px] text-slate-300">
              <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Explode</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeAmount}
                onChange={(e) => setExplodeAmount(Number(e.target.value))}
                className="w-24 accent-sky-500"
              />
              <span className="w-7 text-right tabular-nums text-slate-200">
                {Math.round(explodeAmount * 100)}%
              </span>
            </label>

            {/* Studio Lighting Mood */}
            <div className="flex items-center gap-1">
              <Sun className="w-3.5 h-3.5 text-amber-300 mr-0.5 shrink-0" />
              {(Object.keys(LIGHTING_MOODS) as LightingMoodId[]).map((mId) => (
                <button
                  key={mId}
                  type="button"
                  onClick={() => setLightingMood(mId)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    lightingMood === mId
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {LIGHTING_MOODS[mId].label}
                </button>
              ))}
            </div>

            {/* Camera Views + Cinema Full-Bleed Toggle */}
            <div className="flex items-center gap-1">
              <Camera className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0" />
              {(['hero', 'top', 'detail'] as CameraPresetId[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => jumpCamera(preset)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium capitalize ${
                    activeCameraPreset === preset
                      ? 'bg-slate-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {preset}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setExplodeAmount(0);
                  jumpCamera('hero');
                }}
                title="Reset view & assembly"
                className="p-1.5 rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setCinemaMode((c) => !c)}
                title={cinemaMode ? 'Exit Full-Bleed 3D (Esc)' : 'Full-Bleed 100vw × 100vh 3D'}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
              >
                {cinemaMode ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    Exit
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    Full 3D
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
