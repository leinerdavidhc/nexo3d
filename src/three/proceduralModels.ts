import * as THREE from 'three';

export interface BoardMaterials {
  slateBump: THREE.CanvasTexture;
  brushedRoughness: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  cellPadDefault: THREE.MeshStandardMaterial;
  cellPadHoverX: THREE.MeshStandardMaterial;
  cellPadHoverO: THREE.MeshStandardMaterial;
  cellPadWin: THREE.MeshStandardMaterial;
  pieceXPrimary: THREE.MeshStandardMaterial;
  pieceXAccent: THREE.MeshStandardMaterial;
  pieceXCore: THREE.MeshStandardMaterial;
  pieceOPrimary: THREE.MeshStandardMaterial;
  pieceOAccent: THREE.MeshStandardMaterial;
  pieceOCore: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export const CELL_SPACING = 1.55;
export const BOARD_SURFACE_Y = 0.26;

export function getCellLocalPosition(index: number): THREE.Vector3 {
  const row = Math.floor(index / 3);
  const col = index % 3;
  return new THREE.Vector3(
    (col - 1) * CELL_SPACING,
    BOARD_SURFACE_Y,
    (row - 1) * CELL_SPACING,
  );
}

function createMicroGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    // Deterministic pseudo-noise for matte architectural slate
    let seed = 1337;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = 110 + ((seed >>> 24) % 45);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    let seed = 4242;
    for (let y = 0; y < size; y++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const shade = 95 + ((seed >>> 24) % 70);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.5,
    );
    grad.addColorStop(0, 'rgba(3, 6, 14, 0.72)');
    grad.addColorStop(0.55, 'rgba(5, 10, 22, 0.36)');
    grad.addColorStop(1, 'rgba(5, 10, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChamferedSquareShape(halfSize: number, chamfer: number): THREE.Shape {
  const s = new THREE.Shape();
  const h = halfSize;
  const c = chamfer;
  s.moveTo(-h + c, -h);
  s.lineTo(h - c, -h);
  s.lineTo(h, -h + c);
  s.lineTo(h, h - c);
  s.lineTo(h - c, h);
  s.lineTo(-h + c, h);
  s.lineTo(-h, h - c);
  s.lineTo(-h, -h + c);
  s.closePath();
  return s;
}

export function createBoardMaterials(maxAnisotropy: number): BoardMaterials {
  const slateBump = createMicroGrainTexture();
  slateBump.anisotropy = maxAnisotropy;

  const brushedRoughness = createBrushedMetalTexture();
  brushedRoughness.anisotropy = maxAnisotropy;

  const contactShadowTex = createRadialShadowTexture();

  const cellPadDefault = new THREE.MeshStandardMaterial({
    color: 0x161f30,
    roughness: 0.65,
    metalness: 0.22,
    bumpMap: slateBump,
    bumpScale: 0.008,
  });

  const cellPadHoverX = new THREE.MeshStandardMaterial({
    color: 0x173147,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.45,
    roughness: 0.38,
    metalness: 0.35,
  });

  const cellPadHoverO = new THREE.MeshStandardMaterial({
    color: 0x3b2316,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.38,
    metalness: 0.35,
  });

  const cellPadWin = new THREE.MeshStandardMaterial({
    color: 0x1e3a4c,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.55,
  });

  const pieceXPrimary = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.32,
    roughness: 0.22,
    metalness: 0.78,
    roughnessMap: brushedRoughness,
  });

  const pieceXAccent = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.32,
    metalness: 0.92,
  });

  const pieceXCore = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.25,
    roughness: 0.15,
    metalness: 0.2,
  });

  const pieceOPrimary = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.3,
    roughness: 0.2,
    metalness: 0.82,
    roughnessMap: brushedRoughness,
  });

  const pieceOAccent = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.34,
    metalness: 0.92,
  });

  const pieceOCore = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
    roughness: 0.18,
    metalness: 0.25,
  });

  return {
    slateBump,
    brushedRoughness,
    contactShadowTex,
    cellPadDefault,
    cellPadHoverX,
    cellPadHoverO,
    cellPadWin,
    pieceXPrimary,
    pieceXAccent,
    pieceXCore,
    pieceOPrimary,
    pieceOAccent,
    pieceOCore,
    dispose: () => {
      slateBump.dispose();
      brushedRoughness.dispose();
      contactShadowTex.dispose();
      cellPadDefault.dispose();
      cellPadHoverX.dispose();
      cellPadHoverO.dispose();
      cellPadWin.dispose();
      pieceXPrimary.dispose();
      pieceXAccent.dispose();
      pieceXCore.dispose();
      pieceOPrimary.dispose();
      pieceOAccent.dispose();
      pieceOCore.dispose();
    },
  };
}

export interface FloatingBoardRig {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  cellPads: THREE.Mesh[];
  coreRing: THREE.Mesh;
  dispose: () => void;
}

export function createFloatingBoard(materials: BoardMaterials): FloatingBoardRig {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];

  // 1. Primary silhouette: Beveled dark basalt-slate plinth
  const baseShape = createChamferedSquareShape(2.68, 0.38);
  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  baseGeo.rotateX(Math.PI / 2);
  geometries.push(baseGeo);

  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x0f1624,
    roughness: 0.74,
    metalness: 0.16,
    bumpMap: materials.slateBump,
    bumpScale: 0.012,
  });
  localMaterials.push(slateMat);

  const basePlinth = new THREE.Mesh(baseGeo, slateMat);
  basePlinth.position.y = 0.04;
  basePlinth.castShadow = true;
  basePlinth.receiveShadow = true;
  group.add(basePlinth);

  // 2. Brushed titanium perimeter bezel ring (hollow chamfered frame)
  const frameOuter = createChamferedSquareShape(2.74, 0.4);
  const frameHole = createChamferedSquareShape(2.42, 0.28);
  frameOuter.holes.push(frameHole);
  const frameGeo = new THREE.ExtrudeGeometry(frameOuter, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  frameGeo.rotateX(Math.PI / 2);
  geometries.push(frameGeo);

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.28,
    metalness: 0.88,
    roughnessMap: materials.brushedRoughness,
  });
  localMaterials.push(titaniumMat);

  const perimeterFrame = new THREE.Mesh(frameGeo, titaniumMat);
  perimeterFrame.position.y = 0.16;
  perimeterFrame.castShadow = true;
  perimeterFrame.receiveShadow = true;
  group.add(perimeterFrame);

  // 3. Recessed obsidian play deck
  const deckGeo = new THREE.BoxGeometry(4.65, 0.08, 4.65);
  geometries.push(deckGeo);
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x0b101b,
    roughness: 0.48,
    metalness: 0.25,
  });
  localMaterials.push(deckMat);
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.y = 0.13;
  deck.receiveShadow = true;
  group.add(deck);

  // 4. Precision grid divider rails (4 beveled bars + subtle glowing inlay)
  const railGeo = new THREE.BoxGeometry(4.5, 0.07, 0.075);
  const railGlowGeo = new THREE.BoxGeometry(4.42, 0.02, 0.02);
  geometries.push(railGeo, railGlowGeo);

  const railMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.85,
  });
  const railGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.3,
  });
  localMaterials.push(railMat, railGlowMat);

  const offsets = [-CELL_SPACING / 2, CELL_SPACING / 2];
  offsets.forEach((offset) => {
    // Horizontal rail
    const hRail = new THREE.Mesh(railGeo, railMat);
    hRail.position.set(0, 0.185, offset);
    hRail.castShadow = true;
    hRail.receiveShadow = true;
    group.add(hRail);

    const hGlow = new THREE.Mesh(railGlowGeo, railGlowMat);
    hGlow.position.set(0, 0.222, offset);
    group.add(hGlow);

    // Vertical rail
    const vRail = new THREE.Mesh(railGeo, railMat);
    vRail.rotation.y = Math.PI / 2;
    vRail.position.set(offset, 0.185, 0);
    vRail.castShadow = true;
    vRail.receiveShadow = true;
    group.add(vRail);

    const vGlow = new THREE.Mesh(railGlowGeo, railGlowMat);
    vGlow.rotation.y = Math.PI / 2;
    vGlow.position.set(offset, 0.222, 0);
    group.add(vGlow);
  });

  // 5. Nine recessed interactive cell sockets + invisible hit proxies
  const padGeo = new THREE.CylinderGeometry(0.56, 0.6, 0.055, 24);
  const bezelGeo = new THREE.TorusGeometry(0.59, 0.022, 10, 32);
  bezelGeo.rotateX(Math.PI / 2);
  const hitGeo = new THREE.BoxGeometry(1.36, 0.42, 1.36);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  geometries.push(padGeo, bezelGeo, hitGeo);
  localMaterials.push(hitMat);

  const hitMeshes: THREE.Mesh[] = [];
  const cellPads: THREE.Mesh[] = [];

  for (let i = 0; i < 9; i++) {
    const pos = getCellLocalPosition(i);
    const cellGroup = new THREE.Group();
    cellGroup.position.set(pos.x, 0.18, pos.z);

    const pad = new THREE.Mesh(padGeo, materials.cellPadDefault);
    pad.receiveShadow = true;
    pad.userData.cellIndex = i;
    cellGroup.add(pad);
    cellPads.push(pad);

    const bezel = new THREE.Mesh(bezelGeo, titaniumMat);
    bezel.position.y = 0.025;
    cellGroup.add(bezel);

    const hitBox = new THREE.Mesh(hitGeo, hitMat);
    hitBox.position.y = 0.12;
    hitBox.layers.set(1);
    hitBox.userData.cellIndex = i;
    cellGroup.add(hitBox);
    hitMeshes.push(hitBox);

    group.add(cellGroup);
  }

  // 6. Underside levitation core assembly (Lathe profile + glowing torus emitter)
  const lathePoints = [
    new THREE.Vector2(0.0, -0.58),
    new THREE.Vector2(0.42, -0.56),
    new THREE.Vector2(0.75, -0.44),
    new THREE.Vector2(1.05, -0.26),
    new THREE.Vector2(1.22, -0.22),
    new THREE.Vector2(0.0, -0.22),
  ];
  const coreGeo = new THREE.LatheGeometry(lathePoints, 32);
  geometries.push(coreGeo);

  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.32,
    metalness: 0.9,
  });
  localMaterials.push(copperMat);

  const coreHousing = new THREE.Mesh(coreGeo, copperMat);
  coreHousing.position.y = -0.02;
  group.add(coreHousing);

  const ringGeo = new THREE.TorusGeometry(0.92, 0.045, 12, 48);
  ringGeo.rotateX(Math.PI / 2);
  geometries.push(ringGeo);

  const coreRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.3,
  });
  localMaterials.push(coreRingMat);

  const coreRing = new THREE.Mesh(ringGeo, coreRingMat);
  coreRing.position.y = -0.34;
  group.add(coreRing);

  return {
    group,
    hitMeshes,
    cellPads,
    coreRing,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}

export function createPieceXGroup(materials: BoardMaterials): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];

  // Two interlocking beveled bars
  const barShape = new THREE.Shape();
  const len = 0.44;
  const thick = 0.105;
  barShape.moveTo(-len, -thick);
  barShape.lineTo(len, -thick);
  barShape.lineTo(len, thick);
  barShape.lineTo(-len, thick);
  barShape.closePath();

  const barGeo = new THREE.ExtrudeGeometry(barShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.028,
    bevelSegments: 3,
  });
  barGeo.rotateX(Math.PI / 2);
  barGeo.center();
  geometries.push(barGeo);

  const armA = new THREE.Mesh(barGeo, materials.pieceXPrimary);
  armA.rotation.y = Math.PI / 4;
  armA.position.y = 0.14;
  armA.castShadow = true;
  armA.receiveShadow = true;
  group.add(armA);

  const armB = new THREE.Mesh(barGeo, materials.pieceXPrimary);
  armB.rotation.y = -Math.PI / 4;
  armB.position.y = 0.14;
  armB.castShadow = true;
  armB.receiveShadow = true;
  group.add(armB);

  // Central machined titanium hub collar
  const hubGeo = new THREE.CylinderGeometry(0.17, 0.2, 0.26, 20);
  geometries.push(hubGeo);
  const hub = new THREE.Mesh(hubGeo, materials.pieceXAccent);
  hub.position.y = 0.15;
  hub.castShadow = true;
  group.add(hub);

  // Glowing cyan energy inlay ring on top
  const coreGeo = new THREE.TorusGeometry(0.11, 0.024, 10, 24);
  coreGeo.rotateX(Math.PI / 2);
  geometries.push(coreGeo);
  const core = new THREE.Mesh(coreGeo, materials.pieceXCore);
  core.position.y = 0.285;
  group.add(core);

  return {
    group,
    dispose: () => geometries.forEach((g) => g.dispose()),
  };
}

export function createPieceOGroup(materials: BoardMaterials): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];

  // Primary outer anodized torus ring
  const outerGeo = new THREE.TorusGeometry(0.36, 0.115, 20, 40);
  outerGeo.rotateX(Math.PI / 2);
  geometries.push(outerGeo);
  const outer = new THREE.Mesh(outerGeo, materials.pieceOPrimary);
  outer.position.y = 0.15;
  outer.castShadow = true;
  outer.receiveShadow = true;
  group.add(outer);

  // Inner chamfered lathe sleeve
  const sleevePoints = [
    new THREE.Vector2(0.21, 0.02),
    new THREE.Vector2(0.28, 0.02),
    new THREE.Vector2(0.30, 0.15),
    new THREE.Vector2(0.26, 0.27),
    new THREE.Vector2(0.21, 0.27),
  ];
  const sleeveGeo = new THREE.LatheGeometry(sleevePoints, 32);
  geometries.push(sleeveGeo);
  const sleeve = new THREE.Mesh(sleeveGeo, materials.pieceOAccent);
  sleeve.castShadow = true;
  group.add(sleeve);

  // Glowing amber inner ring
  const coreGeo = new THREE.TorusGeometry(0.255, 0.02, 10, 32);
  coreGeo.rotateX(Math.PI / 2);
  geometries.push(coreGeo);
  const core = new THREE.Mesh(coreGeo, materials.pieceOCore);
  core.position.y = 0.26;
  group.add(core);

  // 4 precision alignment studs around perimeter
  const studGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.05, 10);
  geometries.push(studGeo);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const stud = new THREE.Mesh(studGeo, materials.pieceOAccent);
    stud.position.set(Math.cos(angle) * 0.36, 0.27, Math.sin(angle) * 0.36);
    group.add(stud);
  }

  return {
    group,
    dispose: () => geometries.forEach((g) => g.dispose()),
  };
}

export function createVictoryBeam(
  startLocal: THREE.Vector3,
  endLocal: THREE.Vector3,
  colorHex: number,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(endLocal, startLocal);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(startLocal, endLocal).multiplyScalar(0.5);

  const beamGeo = new THREE.CylinderGeometry(0.05, 0.05, len + 0.55, 16);
  const capGeo = new THREE.SphereGeometry(0.095, 16, 16);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.2,
  });

  const beam = new THREE.Mesh(beamGeo, mat);
  beam.position.copy(mid);
  beam.position.y += 0.22;

  const axis = new THREE.Vector3(0, 1, 0);
  beam.quaternion.setFromUnitVectors(axis, dir.clone().normalize());
  group.add(beam);

  const capA = new THREE.Mesh(capGeo, mat);
  capA.position.copy(startLocal);
  capA.position.y += 0.22;
  group.add(capA);

  const capB = new THREE.Mesh(capGeo, mat);
  capB.position.copy(endLocal);
  capB.position.y += 0.22;
  group.add(capB);

  return {
    group,
    dispose: () => {
      beamGeo.dispose();
      capGeo.dispose();
      mat.dispose();
    },
  };
}
