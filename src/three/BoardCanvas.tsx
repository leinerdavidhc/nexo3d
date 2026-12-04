import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BoardState, GamePhase, PlayerSymbol, WinResult } from '../game/rules';
import {
  BOARD_SURFACE_Y,
  createBoardMaterials,
  createFloatingBoard,
  createPieceOGroup,
  createPieceXGroup,
  createVictoryBeam,
  getCellLocalPosition,
} from './proceduralModels';

interface BoardCanvasProps {
  board: BoardState;
  currentTurn: PlayerSymbol;
  winResult: WinResult;
  phase: GamePhase;
  interactive: boolean;
  cameraResetTrigger: number;
  onCellSelect: (index: number) => void;
  onCellHover?: (index: number | null) => void;
}

interface PieceAnimEntry {
  group: THREE.Group;
  dispose: () => void;
  progress: number;
  targetY: number;
  symbol: PlayerSymbol;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  color: THREE.Color;
}

const PARTICLE_POOL_SIZE = 120;
const _vec3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

export function BoardCanvas({
  board,
  currentTurn,
  winResult,
  phase,
  interactive,
  cameraResetTrigger,
  onCellSelect,
  onCellHover,
}: BoardCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Refs synced from React props without restarting WebGL loop
  const boardRef = useRef<BoardState>(board);
  const turnRef = useRef<PlayerSymbol>(currentTurn);
  const winRef = useRef<WinResult>(winResult);
  const phaseRef = useRef<GamePhase>(phase);
  const interactiveRef = useRef<boolean>(interactive);
  const onCellSelectRef = useRef(onCellSelect);
  const onCellHoverRef = useRef(onCellHover);
  const resetCamRequestedRef = useRef<boolean>(false);

  boardRef.current = board;
  turnRef.current = currentTurn;
  winRef.current = winResult;
  phaseRef.current = phase;
  interactiveRef.current = interactive;
  onCellSelectRef.current = onCellSelect;
  onCellHoverRef.current = onCellHover;

  useEffect(() => {
    if (cameraResetTrigger > 0) {
      resetCamRequestedRef.current = true;
    }
  }, [cameraResetTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL guard (CPU renderers: SwiftShader / llvmpipe / WARP)
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = 0x090d16;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.042);

    // Mandatory Studio PBR Environment Map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    const defaultCamPos = new THREE.Vector3(0, 6.4, 7.4);
    const defaultTarget = new THREE.Vector3(0, -0.22, 0);

    const updateResponsiveCameraDefaults = (w: number, h: number) => {
      const aspect = Math.max(0.35, w / Math.max(1, h));
      // Pull camera back on narrow portrait viewports so the full 3D board fits cleanly
      const portraitBoost = aspect < 0.95 ? Math.min(1.85, 0.96 / aspect) : 1;
      defaultCamPos.set(0, 6.4 * portraitBoost, 7.4 * portraitBoost);
      defaultTarget.set(0, aspect < 0.95 ? -0.1 : -0.25, 0);
    };
    updateResponsiveCameraDefaults(width, height);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 4.6;
    controls.maxDistance = 19.0;
    controls.minPolarAngle = 0.18;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.target.copy(defaultTarget);
    controls.update();

    // Warm/cool studio 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0x9ec5ff, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(5.5, 9.5, 6.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 25;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.05);
    rimLight.position.set(-6.0, 4.0, -5.5);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const materials = createBoardMaterials(maxAniso);
    const boardRig = createFloatingBoard(materials);
    scene.add(boardRig.group);

    // Grounded architectural studio plinth & soft radial contact shadow underneath the floating board
    const shadowPlaneGeo = new THREE.PlaneGeometry(7.2, 7.2);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: materials.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.position.y = -1.78;
    scene.add(shadowPlane);

    const studioFloorGeo = new THREE.CylinderGeometry(16, 16, 0.2, 48);
    const studioFloorMat = new THREE.MeshStandardMaterial({
      color: 0x0b101b,
      roughness: 0.88,
      metalness: 0.12,
    });
    const studioFloor = new THREE.Mesh(studioFloorGeo, studioFloorMat);
    studioFloor.position.y = -1.9;
    studioFloor.receiveShadow = true;
    scene.add(studioFloor);

    // Subtle background floating orbital shards (InstancedMesh)
    const shardCount = 28;
    const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.75,
    });
    const shardsMesh = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    shardsMesh.frustumCulled = false;
    const shardAngles: number[] = [];
    const shardRadii: number[] = [];
    const shardHeights: number[] = [];
    const shardSpeeds: number[] = [];
    for (let i = 0; i < shardCount; i++) {
      const angle = (i / shardCount) * Math.PI * 2;
      const radius = 5.4 + (i % 4) * 1.45;
      const y = -0.8 + ((i * 37) % 100) / 35;
      shardAngles.push(angle);
      shardRadii.push(radius);
      shardHeights.push(y);
      shardSpeeds.push(0.06 + (i % 5) * 0.018);
    }
    scene.add(shardsMesh);

    // Hover preview ring attached to boardRig
    const ghostGeo = new THREE.TorusGeometry(0.36, 0.045, 12, 32);
    ghostGeo.rotateX(Math.PI / 2);
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.0,
      transparent: true,
      opacity: 0.48,
      roughness: 0.2,
    });
    const ghostRing = new THREE.Mesh(ghostGeo, ghostMat);
    ghostRing.visible = false;
    boardRig.group.add(ghostRing);

    // Pre-allocated pooled particle burst system (InstancedMesh)
    const particleGeo = new THREE.OctahedronGeometry(0.065, 0);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    const particleInstanced = new THREE.InstancedMesh(
      particleGeo,
      particleMat,
      PARTICLE_POOL_SIZE,
    );
    particleInstanced.frustumCulled = false;
    const particles: ParticleSlot[] = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      life: 0,
      maxLife: 1,
      px: 0,
      py: 0,
      pz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 0,
      color: new THREE.Color(0x22d3ee),
    }));
    let particleCursor = 0;
    // Initialize zero-scale matrices
    _scale.set(0, 0, 0);
    _mat4.compose(_vec3.set(0, -50, 0), _quat, _scale);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      particleInstanced.setMatrixAt(i, _mat4);
      particleInstanced.setColorAt(i, _color.setHex(0x22d3ee));
    }
    particleInstanced.instanceMatrix.needsUpdate = true;
    if (particleInstanced.instanceColor) particleInstanced.instanceColor.needsUpdate = true;
    boardRig.group.add(particleInstanced);

    const spawnBurst = (localPos: THREE.Vector3, count: number, hexA: number, hexB: number, speedScale = 1) => {
      for (let i = 0; i < count; i++) {
        const slot = particles[particleCursor];
        particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
        const angle = Math.random() * Math.PI * 2;
        const speed = (1.1 + Math.random() * 2.4) * speedScale;
        slot.active = true;
        slot.life = 0;
        slot.maxLife = 0.55 + Math.random() * 0.45;
        slot.px = localPos.x + (Math.random() - 0.5) * 0.2;
        slot.py = localPos.y + 0.14;
        slot.pz = localPos.z + (Math.random() - 0.5) * 0.2;
        slot.vx = Math.cos(angle) * speed;
        slot.vy = (1.8 + Math.random() * 2.6) * speedScale;
        slot.vz = Math.sin(angle) * speed;
        slot.scale = 0.65 + Math.random() * 0.9;
        slot.color.setHex(i % 2 === 0 ? hexA : hexB);
      }
    };

    // Active pieces & victory beam tracking
    const activePieces = new Map<number, PieceAnimEntry>();
    let victoryBeam: { group: THREE.Group; dispose: () => void } | null = null;
    let lastWinKey = '';
    let cameraTrauma = 0;

    // Pre-warm shaders on GPU devices
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster strictly targeting layer 1 (hit proxies)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let hoveredCell: number | null = null;
    let lastHoverCheck = 0;
    let pointerDownPos = { x: 0, y: 0 };
    let pointerIsDown = false;
    let cursorParallax = { x: 0, y: 0 };

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickCellAt = (clientX: number, clientY: number): number | null => {
      updateNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(boardRig.hitMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.cellIndex;
        return typeof idx === 'number' ? idx : null;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerIsDown = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      updateNdc(e.clientX, e.clientY);
      cursorParallax = { x: pointerNdc.x, y: pointerNdc.y };
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNdc(e.clientX, e.clientY);
      cursorParallax = { x: pointerNdc.x, y: pointerNdc.y };

      if (!interactiveRef.current || phaseRef.current !== 'playing') {
        if (hoveredCell !== null) {
          hoveredCell = null;
          onCellHoverRef.current?.(null);
        }
        renderer.domElement.style.cursor = 'grab';
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 32) return;
      lastHoverCheck = now;

      const idx = pickCellAt(e.clientX, e.clientY);
      const valid =
        idx !== null &&
        boardRef.current[idx] === null &&
        winRef.current.winner === null;
      const nextHover = valid ? idx : null;
      if (nextHover !== hoveredCell) {
        hoveredCell = nextHover;
        onCellHoverRef.current?.(nextHover);
      }
      renderer.domElement.style.cursor = nextHover !== null ? 'pointer' : 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerIsDown) return;
      pointerIsDown = false;

      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      const dist = Math.hypot(dx, dy);

      // Tap / click threshold (8px): distinguish tap from camera orbit drag!
      if (dist <= 8 && interactiveRef.current && phaseRef.current === 'playing') {
        const idx = pickCellAt(e.clientX, e.clientY);
        if (
          idx !== null &&
          boardRef.current[idx] === null &&
          winRef.current.winner === null
        ) {
          onCellSelectRef.current(idx);
        }
      }
    };

    const onPointerCancel = () => {
      pointerIsDown = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerCancel);

    // ResizeObserver for crisp responsive viewport updates
    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      updateResponsiveCameraDefaults(w, h);
      resetCamRequestedRef.current = true;
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Cancel camera reset if user manually orbits
    const onControlStart = () => {
      resetCamRequestedRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    // Animation loop state
    let frameId = 0;
    let disposed = false;
    let lastFrameTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // Fallback if fenceSync unavailable
      }
      frameId = window.setTimeout(cb, 80);
    }

    const syncBoardMeshes = () => {
      const currentBoard = boardRef.current;
      const win = winRef.current;

      // Remove pieces no longer on board (e.g. reset/rematch)
      for (const [idx, entry] of activePieces.entries()) {
        if (currentBoard[idx] !== entry.symbol) {
          boardRig.group.remove(entry.group);
          entry.dispose();
          activePieces.delete(idx);
        }
      }

      // Add newly placed pieces with spring drop-in
      for (let i = 0; i < 9; i++) {
        const cell = currentBoard[i];
        if (cell && !activePieces.has(i)) {
          const created =
            cell === 'X' ? createPieceXGroup(materials) : createPieceOGroup(materials);
          const targetPos = getCellLocalPosition(i);
          created.group.position.set(targetPos.x, targetPos.y + 1.75, targetPos.z);
          created.group.scale.setScalar(0.35);
          boardRig.group.add(created.group);
          activePieces.set(i, {
            group: created.group,
            dispose: created.dispose,
            progress: 0,
            targetY: targetPos.y,
            symbol: cell,
          });
          cameraTrauma = Math.min(1, cameraTrauma + 0.25);
          spawnBurst(
            targetPos,
            18,
            cell === 'X' ? 0x22d3ee : 0xf59e0b,
            cell === 'X' ? 0x38bdf8 : 0xfbbf24,
            1.0,
          );
        }
      }

      // Update victory beam & winning pad highlights
      const winKey = win.line ? `${win.winner}:${win.line.join(',')}` : '';
      if (winKey !== lastWinKey) {
        lastWinKey = winKey;
        if (victoryBeam) {
          boardRig.group.remove(victoryBeam.group);
          victoryBeam.dispose();
          victoryBeam = null;
        }
        if (win.line && (win.winner === 'X' || win.winner === 'O')) {
          const start = getCellLocalPosition(win.line[0]);
          const end = getCellLocalPosition(win.line[2]);
          const colorHex = win.winner === 'X' ? 0x22d3ee : 0xf59e0b;
          victoryBeam = createVictoryBeam(start, end, colorHex);
          boardRig.group.add(victoryBeam.group);
          cameraTrauma = 0.65;
          for (const idx of win.line) {
            spawnBurst(getCellLocalPosition(idx), 24, colorHex, 0xffffff, 1.45);
          }
        }
      }

      // Update cell pad materials
      const winSet = win.line ? new Set(win.line) : null;
      for (let i = 0; i < 9; i++) {
        const pad = boardRig.cellPads[i];
        if (winSet && winSet.has(i)) {
          pad.material = materials.cellPadWin;
        } else if (
          hoveredCell === i &&
          interactiveRef.current &&
          phaseRef.current === 'playing' &&
          currentBoard[i] === null
        ) {
          pad.material =
            turnRef.current === 'X' ? materials.cellPadHoverX : materials.cellPadHoverO;
        } else {
          pad.material = materials.cellPadDefault;
        }
      }

      // Update ghost ring preview
      if (
        hoveredCell !== null &&
        interactiveRef.current &&
        phaseRef.current === 'playing' &&
        currentBoard[hoveredCell] === null &&
        win.winner === null
      ) {
        const pos = getCellLocalPosition(hoveredCell);
        ghostRing.position.set(pos.x, pos.y + 0.06, pos.z);
        ghostMat.color.setHex(turnRef.current === 'X' ? 0x22d3ee : 0xf59e0b);
        ghostMat.emissive.setHex(turnRef.current === 'X' ? 0x22d3ee : 0xf59e0b);
        ghostRing.visible = true;
      } else {
        ghostRing.visible = false;
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = (now - lastFrameTime) / 1000;
      lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      elapsed += dt;

      syncBoardMeshes();

      // Floating board levitation & gentle gyroscopic cursor tilt
      const isPaused = phaseRef.current === 'paused';
      if (!isPaused) {
        const floatY = Math.sin(elapsed * 1.45) * 0.14;
        boardRig.group.position.y = floatY;

        const targetTiltX =
          phaseRef.current === 'title'
            ? -cursorParallax.y * 0.09 + 0.04
            : -cursorParallax.y * 0.035;
        const targetTiltZ =
          phaseRef.current === 'title'
            ? -cursorParallax.x * 0.09
            : -cursorParallax.x * 0.035;

        const dampFactor = 1 - Math.exp(-5.5 * dt);
        boardRig.group.rotation.x = THREE.MathUtils.lerp(
          boardRig.group.rotation.x,
          targetTiltX,
          dampFactor,
        );
        boardRig.group.rotation.z = THREE.MathUtils.lerp(
          boardRig.group.rotation.z,
          targetTiltZ,
          dampFactor,
        );

        // Gentle turntable spin in Title Screen
        if (phaseRef.current === 'title') {
          boardRig.group.rotation.y += dt * 0.22;
        } else {
          boardRig.group.rotation.y = THREE.MathUtils.lerp(
            boardRig.group.rotation.y,
            0,
            1 - Math.exp(-6.0 * dt),
          );
        }

        // Contact shadow subtly breathes opposite to board height
        shadowPlaneMat.opacity = 0.68 - floatY * 0.6;
        shadowPlane.scale.setScalar(1 + floatY * 0.18);

        // Animate orbital shards
        for (let i = 0; i < shardCount; i++) {
          const a = shardAngles[i] + elapsed * shardSpeeds[i];
          const r = shardRadii[i];
          const y = shardHeights[i] + Math.sin(elapsed * 1.1 + i) * 0.25;
          _vec3.set(Math.cos(a) * r, y, Math.sin(a) * r);
          _quat.setFromEuler(
            new THREE.Euler(elapsed * 0.4 + i, elapsed * 0.6 + i, 0),
          );
          _scale.setScalar(0.8 + (i % 3) * 0.35);
          _mat4.compose(_vec3, _quat, _scale);
          shardsMesh.setMatrixAt(i, _mat4);
        }
        shardsMesh.instanceMatrix.needsUpdate = true;

        // Animate piece spring drop-ins & subtle squash-and-stretch
        for (const entry of activePieces.values()) {
          if (entry.progress < 1) {
            entry.progress = Math.min(1, entry.progress + dt * 3.1);
            const t = entry.progress;
            // Elastic ease-out curve
            const c4 = (2 * Math.PI) / 3;
            const eased =
              t === 1
                ? 1
                : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;

            entry.group.position.y = entry.targetY + (1 - eased) * 1.75;
            const scaleVal = THREE.MathUtils.lerp(0.35, 1.0, Math.min(1, t * 2.2));
            // Squash on impact around t ~ 0.45
            const impactWindow = Math.max(0, 1 - Math.abs(t - 0.42) * 5);
            const sx = scaleVal * (1 + impactWindow * 0.14);
            const sy = scaleVal * (1 - impactWindow * 0.14);
            entry.group.scale.set(sx, sy, sx);
            entry.group.rotation.y = (1 - Math.min(1, t * 1.8)) * Math.PI * 0.4;
          } else {
            entry.group.position.y = entry.targetY;
            entry.group.scale.set(1, 1, 1);
            entry.group.rotation.y = 0;
          }
        }

        // Update pooled particles
        let particlesDirty = false;
        for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
          const p = particles[i];
          if (!p.active) continue;
          particlesDirty = true;
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.active = false;
            _scale.set(0, 0, 0);
            _mat4.compose(_vec3.set(0, -50, 0), _quat, _scale);
            particleInstanced.setMatrixAt(i, _mat4);
            continue;
          }
          p.vy -= 5.8 * dt; // Gravity
          p.px += p.vx * dt;
          p.py += p.vy * dt;
          p.pz += p.vz * dt;
          if (p.py < BOARD_SURFACE_Y) {
            p.py = BOARD_SURFACE_Y;
            p.vy *= -0.35;
            p.vx *= 0.7;
            p.vz *= 0.7;
          }
          const lifeRatio = 1 - p.life / p.maxLife;
          _vec3.set(p.px, p.py, p.pz);
          _quat.setFromEuler(new THREE.Euler(p.life * 6, p.life * 4, 0));
          _scale.setScalar(p.scale * lifeRatio);
          _mat4.compose(_vec3, _quat, _scale);
          particleInstanced.setMatrixAt(i, _mat4);
          particleInstanced.setColorAt(i, p.color);
        }
        if (particlesDirty) {
          particleInstanced.instanceMatrix.needsUpdate = true;
          if (particleInstanced.instanceColor) {
            particleInstanced.instanceColor.needsUpdate = true;
          }
        }

        // Ghost ring subtle spin
        if (ghostRing.visible) {
          ghostRing.rotation.z = elapsed * 1.4;
        }
      }

      // Smooth camera reset damping
      if (resetCamRequestedRef.current) {
        const camDamp = 1 - Math.exp(-7 * dt);
        camera.position.lerp(defaultCamPos, camDamp);
        controls.target.lerp(defaultTarget, camDamp);
        if (camera.position.distanceTo(defaultCamPos) < 0.04) {
          camera.position.copy(defaultCamPos);
          controls.target.copy(defaultTarget);
          resetCamRequestedRef.current = false;
        }
      }

      controls.update();

      // Decaying trauma shake
      if (cameraTrauma > 0.001) {
        const shake = cameraTrauma * cameraTrauma * 0.07;
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y += (Math.random() - 0.5) * shake;
        cameraTrauma = Math.max(0, cameraTrauma - dt * 2.4);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerCancel);

      for (const entry of activePieces.values()) {
        entry.dispose();
      }
      activePieces.clear();
      if (victoryBeam) victoryBeam.dispose();

      boardRig.dispose();
      materials.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      studioFloorGeo.dispose();
      studioFloorMat.dispose();
      shardGeo.dispose();
      shardMat.dispose();
      ghostGeo.dispose();
      ghostMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 h-full w-full overflow-hidden bg-[#090d16]"
      aria-label="Tablero interactivo 3D de Tres en Raya"
    />
  );
}
