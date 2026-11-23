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

interface Explodable3DTwinViewerProps {
  blueprint: DigitalTwinBlueprint;
  sourceContext?: string;
  onBlueprintChange?: (next: DigitalTwinBlueprint) => void;
  onExportToGoogleViewer?: (glbUrl: string, title: string, description: string) => void;
}

type CameraPreset = 'iso' | 'front' | 'top' | 'focus';

interface PartRuntimeEntry {
  part: DigitalTwinPart;
  group: THREE.Group;
  basePos: THREE.Vector3;
  explodedOffset: THREE.Vector3;
  shellMaterials: THREE.MeshStandardMaterial[];
  coreMaterials: THREE.MeshStandardMaterial[];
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

function buildCompositePartMesh(part: DigitalTwinPart): {
  group: THREE.Group;
  shellMaterials: THREE.MeshStandardMaterial[];
  coreMaterials: THREE.MeshStandardMaterial[];
  selectionRing: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = part.id;
  group.userData = { partId: part.id };

  const primaryColor = new THREE.Color(part.colorHex || '#0ea5e9');
  const accentColor = new THREE.Color(part.accentHex || '#eab308');

  const shellMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.34,
    metalness: 0.22,
    transparent: true,
    opacity: 0.96,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.24,
    metalness: 0.78,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: primaryColor.clone().lerp(new THREE.Color('#ffffff'), 0.35),
    emissive: primaryColor,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.3,
  });

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.45,
  });

  const shellMaterials: THREE.MeshStandardMaterial[] = [shellMat];
  const coreMaterials: THREE.MeshStandardMaterial[] = [coreMat];

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos?: [number, number, number],
    rot?: [number, number, number],
  ) => {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData = { partId: part.id };
    group.add(m);
    return m;
  };

  switch (part.shape) {
    case 'core_cube': {
      addMesh(new THREE.BoxGeometry(0.92, 0.78, 0.92), shellMat);
      addMesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), coreMat);
      addMesh(new THREE.BoxGeometry(0.98, 0.1, 0.98), trimMat, [0, 0.36, 0]);
      addMesh(new THREE.BoxGeometry(0.98, 0.1, 0.98), trimMat, [0, -0.36, 0]);
      addMesh(new THREE.CylinderGeometry(0.22, 0.26, 0.14, 16), darkMat, [0, 0.46, 0]);
      break;
    }
    case 'layered_slab': {
      addMesh(new THREE.BoxGeometry(1.38, 0.18, 0.96), shellMat, [0, -0.22, 0]);
      addMesh(new THREE.BoxGeometry(1.26, 0.16, 0.86), shellMat, [0, 0.02, 0]);
      addMesh(new THREE.BoxGeometry(1.12, 0.14, 0.74), coreMat, [0, 0.24, 0]);
      addMesh(new THREE.BoxGeometry(1.42, 0.05, 0.08), trimMat, [0, -0.22, 0.49]);
      addMesh(new THREE.BoxGeometry(1.42, 0.05, 0.08), trimMat, [0, -0.22, -0.49]);
      addMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.52, 12), darkMat, [-0.48, 0, 0.32]);
      addMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.52, 12), darkMat, [0.48, 0, -0.32]);
      break;
    }
    case 'cylinder_node': {
      addMesh(new THREE.CylinderGeometry(0.46, 0.52, 0.88, 24), shellMat);
      addMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.94, 18), coreMat);
      addMesh(new THREE.TorusGeometry(0.5, 0.055, 12, 28), trimMat, [0, 0.28, 0], [Math.PI / 2, 0, 0]);
      addMesh(new THREE.TorusGeometry(0.53, 0.055, 12, 28), trimMat, [0, -0.28, 0], [Math.PI / 2, 0, 0]);
      addMesh(new THREE.CylinderGeometry(0.32, 0.44, 0.14, 24), darkMat, [0, 0.5, 0]);
      break;
    }
    case 'sphere_hub': {
      addMesh(new THREE.IcosahedronGeometry(0.5, 2), shellMat);
      addMesh(new THREE.OctahedronGeometry(0.28, 0), coreMat);
      addMesh(new THREE.TorusGeometry(0.68, 0.045, 12, 36), trimMat, [0, 0, 0], [Math.PI / 3, 0.4, 0]);
      addMesh(new THREE.TorusGeometry(0.62, 0.035, 12, 36), darkMat, [0, 0, 0], [-Math.PI / 3, -0.3, 0]);
      break;
    }
    case 'torus_ring': {
      addMesh(new THREE.TorusGeometry(0.64, 0.16, 16, 36), shellMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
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
      addMesh(new THREE.CylinderGeometry(0.36, 0.48, 1.15, 6), shellMat);
      addMesh(new THREE.CylinderGeometry(0.54, 0.58, 0.14, 6), darkMat, [0, -0.58, 0]);
      addMesh(new THREE.CylinderGeometry(0.18, 0.22, 1.24, 6), coreMat);
      addMesh(new THREE.TorusGeometry(0.41, 0.045, 10, 24), trimMat, [0, 0.42, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'capsule_module': {
      addMesh(new THREE.CapsuleGeometry(0.34, 0.56, 10, 20), shellMat, [0, 0, 0], [0, 0, Math.PI / 2]);
      addMesh(new THREE.CylinderGeometry(0.39, 0.39, 0.14, 20), trimMat, [0, 0, 0], [0, 0, Math.PI / 2]);
      addMesh(new THREE.SphereGeometry(0.18, 16, 16), coreMat, [0.46, 0, 0]);
      addMesh(new THREE.SphereGeometry(0.18, 16, 16), darkMat, [-0.46, 0, 0]);
      break;
    }
    case 'hex_shield':
    default: {
      addMesh(new THREE.CylinderGeometry(0.64, 0.64, 0.22, 6), shellMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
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

  return { group, shellMaterials, coreMaterials, selectionRing };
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

  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const xrayModeRef = useRef<boolean>(false);

  const [showFlow, setShowFlow] = useState<boolean>(true);
  const showFlowRef = useRef<boolean>(true);

  const [autoOrbit, setAutoOrbit] = useState<boolean>(true);
  const autoOrbitRef = useRef<boolean>(true);

  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [exportingGlb, setExportingGlb] = useState<boolean>(false);
  const [speakingPartId, setSpeakingPartId] = useState<string | null>(null);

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
    xrayModeRef.current = xrayMode;
  }, [xrayMode]);

  useEffect(() => {
    showFlowRef.current = showFlow;
  }, [showFlow]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    selectedPartIdRef.current = selectedPartId;
  }, [selectedPartId]);

  // Keep selectedPartId valid whenever blueprint changes
  useEffect(() => {
    if (!blueprint.parts.some((p) => p.id === selectedPartId)) {
      const firstId = blueprint.parts[0]?.id || '';
      setSelectedPartId(firstId);
      selectedPartIdRef.current = firstId;
    }
    if (blueprint.iterationNote) {
      setLastChangeBanner(blueprint.iterationNote);
    }
  }, [blueprint, selectedPartId]);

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

    // Build all composite parts + explosion guide rails
    const partEntries = new Map<string, PartRuntimeEntry>();
    const clickableMeshes: THREE.Object3D[] = [];

    for (const part of blueprint.parts) {
      const { group, shellMaterials, coreMaterials, selectionRing } = buildCompositePartMesh(part);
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
        color: 0xf59e0b,
        dashSize: 0.14,
        gapSize: 0.09,
        transparent: true,
        opacity: 0.55,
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
      const isXray = xrayModeRef.current;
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

      // Update parts position, subtle float when exploded, X-Ray & selection highlight
      let idx = 0;
      partEntries.forEach((entry) => {
        const isSelected = entry.part.id === activeId;
        const bob = currentExplode > 0.08 ? Math.sin(elapsed * 1.6 + idx * 0.9) * 0.055 * currentExplode : 0;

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

        // Shell materials (X-Ray & selection glow)
        for (const mat of entry.shellMaterials) {
          mat.wireframe = isXray;
          mat.opacity = isXray ? (isSelected ? 0.62 : 0.28) : isSelected ? 1 : 0.92;
          mat.emissive.set(entry.part.colorHex || '#0ea5e9');
          mat.emissiveIntensity = isSelected ? 0.34 : 0.04;
        }
        for (const mat of entry.coreMaterials) {
          mat.emissiveIntensity = isSelected ? 0.95 : isXray ? 0.72 : 0.35;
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
      controls.dispose();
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
      const resp = await fetch('/api/visualize/iterate-3d', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentTwin: blueprint,
          instruction,
          selectedPartId: selectedPart?.id || '',
          sourceContext,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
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
    if (speakingPartId === part.id) {
      stopSpeaking();
      setSpeakingPartId(null);
      return;
    }
    setSpeakingPartId(part.id);
    const speech = `${part.name}. Role: ${part.role}. ${part.plainEnglishExplanation} Think of it like this: ${part.realWorldAnalogy}`;
    void speak(speech, { interrupt: true }).finally(() => {
      setSpeakingPartId((prev) => (prev === part.id ? null : prev));
    });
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
          {/* Top-Left Minimal Solid Title Badge (No backdrop-blur over WebGL, no pulsating dots) */}
          <div className="absolute top-3 left-3 z-10 max-w-[75%] pointer-events-none">
            <div className="inline-flex flex-col gap-0.5 rounded-lg bg-slate-950/95 border border-slate-700/90 px-3 py-2">
              <div className="flex items-center gap-2">
                <Box className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  {blueprint.domainTag} · 3D Digital Twin
                </span>
              </div>
              <p className="text-sm font-semibold text-white truncate">{blueprint.title}</p>
            </div>
          </div>

          {/* Top-Right Compact Part Counter & Explode Readout */}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
            <span className="rounded-md bg-slate-950/95 border border-slate-700/90 px-2.5 py-1.5 text-[11px] font-mono text-cyan-300">
              {blueprint.parts.length} parts · {explodePct}% exploded
            </span>
          </div>

          {/* Live WebGL Canvas Mount */}
          <div
            ref={mountRef}
            className="w-full flex-1 min-h-[460px] lg:min-h-[540px]"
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
                    <span className="font-mono text-amber-300 w-9 text-right">{explodePct}%</span>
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

                  {/* Visual Mode Toggles & Export */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setXrayMode((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                        xrayMode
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
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-sm shrink-0 border border-slate-300"
                    style={{ backgroundColor: selectedPart.colorHex }}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Part {selectedIndex + 1} of {blueprint.parts.length} · {selectedPart.layer}
                    </p>
                    <h4 className="text-base font-bold text-slate-900 leading-snug">
                      {selectedPart.name}
                    </h4>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepSelectedPart(-1)}
                    aria-label="Previous 3D part"
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepSelectedPart(1)}
                    aria-label="Next 3D part"
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSpeakPart(selectedPart)}
                    aria-label={speakingPartId === selectedPart.id ? 'Stop reading' : 'Read explanation aloud'}
                    className={`p-1.5 rounded-lg border ${
                      speakingPartId === selectedPart.id
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'border-slate-200 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    {speakingPartId === selectedPart.id ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <p className="text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5">
                Role: {selectedPart.role}
              </p>

              <div className="space-y-2 text-xs text-slate-700 leading-relaxed">
                <p className="font-semibold text-slate-900">Plain-English Explanation</p>
                <div className="text-slate-700">
                  <MathText text={selectedPart.plainEnglishExplanation} />
                </div>
              </div>

              <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                  Visual Analogy
                </p>
                <p className="text-xs text-amber-950 leading-relaxed">
                  {selectedPart.realWorldAnalogy}
                </p>
              </div>

              {selectedPart.formulaOrCode && (
                <div className="rounded-lg bg-slate-900 text-slate-100 p-2.5 text-xs font-mono overflow-x-auto">
                  <MathText text={selectedPart.formulaOrCode} />
                </div>
              )}

              {selectedPart.keyFacts.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                  {selectedPart.keyFacts.map((fact, i) => (
                    <li key={i}>
                      <MathText text={fact} />
                    </li>
                  ))}
                </ul>
              )}

              {relatedConnections.length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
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
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-blue-50 hover:text-blue-800 border border-slate-200 text-slate-700 transition-colors"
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

          {/* Clickable All-Parts Selector List */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Layers className="w-3.5 h-3.5 text-blue-700" />
                All {blueprint.parts.length} Parts (Click Any Part)
              </span>
              <button
                type="button"
                onClick={() => {
                  setExplodePct(100);
                  applyCameraPreset('iso');
                }}
                className="text-[11px] font-medium text-blue-700 hover:underline"
              >
                Explode &amp; Inspect
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
              {blueprint.parts.map((part, i) => {
                const active = part.id === selectedPart?.id;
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
                        ? 'bg-blue-50 border-blue-400 text-blue-950 font-semibold'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: part.colorHex }}
                    />
                    <span className="truncate flex-1">
                      {i + 1}. {part.name}
                    </span>
                    <span className="text-[10px] text-slate-500 shrink-0">{part.layer}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Grid 360-Style Live 3D Model Iterator Studio */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-blue-700" />
            <h4 className="text-sm font-semibold text-slate-900">
              Iterate on This 3D Digital Twin (Live AI Builder)
            </h4>
          </div>

          <div className="flex items-center gap-2">
            {historyStack.length > 0 && (
              <button
                type="button"
                onClick={handleUndoIteration}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo ({historyStack.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setExplodePct(35);
                setXrayMode(false);
                applyCameraPreset('iso');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs text-slate-600"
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
