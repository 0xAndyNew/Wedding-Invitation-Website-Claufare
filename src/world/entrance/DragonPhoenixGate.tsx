"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { applyOrganicTranslucency } from "@/world/materials/pbrMaterialHelpers";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";
import { MODEL_ASSETS } from "@/world/modelAssets";

const DRAGON_PHOENIX_GLB = MODEL_ASSETS.DRAGON_PHOENIX_GATE;
const NOOP_RAYCAST = () => null;
const tmpScale = new THREE.Vector3(1, 1, 1);

interface DragonPhoenixGateProps {
  position?: [number, number, number];
  wireframe: boolean;
}

interface ExtractedGateMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

function extractGateMesh(root: THREE.Object3D, meshName: string): ExtractedGateMesh {
  let found: THREE.Mesh | null = null;
  root.traverse((obj) => {
    if (
      !found &&
      (obj as THREE.Mesh).isMesh &&
      (obj.name === meshName || obj.parent?.name === meshName)
    ) {
      found = obj as THREE.Mesh;
    }
  });
  if (!found) {
    throw new Error(`[DragonPhoenixGate] Mesh "${meshName}" not found in GLB.`);
  }
  const mesh: THREE.Mesh = found;
  const geo = mesh.geometry;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  [mat.map, mat.normalMap, mat.roughnessMap, mat.aoMap].forEach((tex) => {
    if (tex) tex.anisotropy = 8;
  });
  return { geometry: geo, material: mat };
}

function createScallopedPlaqueShape(w: number, h: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const shape = new THREE.Shape();

  shape.moveTo(0, hh * 1.14);
  shape.bezierCurveTo(hw * 0.18, hh * 1.12, hw * 0.28, hh * 0.96, hw * 0.66, hh * 0.94);
  shape.bezierCurveTo(hw * 0.88, hh * 0.92, hw * 0.92, hh * 0.62, hw * 1.0, hh * 0.34);
  shape.bezierCurveTo(hw * 1.04, 0.08, hw * 1.04, -0.08, hw * 1.0, -hh * 0.34);
  shape.bezierCurveTo(hw * 0.92, -hh * 0.62, hw * 0.88, -hh * 0.92, hw * 0.66, -hh * 0.94);
  shape.bezierCurveTo(hw * 0.28, -hh * 0.96, hw * 0.18, -hh * 1.12, 0, -hh * 1.14);
  shape.bezierCurveTo(-hw * 0.18, -hh * 1.12, -hw * 0.28, -hh * 0.96, -hw * 0.66, -hh * 0.94);
  shape.bezierCurveTo(-hw * 0.88, -hh * 0.92, -hw * 0.92, -hh * 0.62, -hw * 1.0, -hh * 0.34);
  shape.bezierCurveTo(-hw * 1.04, -0.08, -hw * 1.04, 0.08, -hw * 1.0, hh * 0.34);
  shape.bezierCurveTo(-hw * 0.92, hh * 0.62, -hw * 0.88, hh * 0.92, -hw * 0.66, hh * 0.94);
  shape.bezierCurveTo(-hw * 0.28, hh * 0.96, -hw * 0.18, hh * 1.12, 0, hh * 1.14);

  return shape;
}

function createLeTanHonSignTexture(labelText: string): THREE.CanvasTexture {
  const cw = 1024;
  const ch = 512;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d")!;

  const bgGrad = ctx.createRadialGradient(cw * 0.5, ch * 0.44, 40, cw * 0.5, ch * 0.5, cw * 0.56);
  bgGrad.addColorStop(0, "#851629");
  bgGrad.addColorStop(0.55, "#6b0e1e");
  bgGrad.addColorStop(1, "#4a0814");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, cw, ch);

  const sheenGrad = ctx.createLinearGradient(0, 0, 0, ch);
  sheenGrad.addColorStop(0, "rgba(255, 232, 185, 0.12)");
  sheenGrad.addColorStop(0.35, "rgba(255, 232, 185, 0.0)");
  sheenGrad.addColorStop(1, "rgba(20, 2, 6, 0.22)");
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, cw, ch);

  const drawBorder = (insetX: number, insetY: number, lineW: number, strokeStyle: string) => {
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineW;
    const x0 = insetX;
    const y0 = insetY;
    const rw = cw - insetX * 2;
    const rh = ch - insetY * 2;
    const rad = 64;
    ctx.beginPath();
    ctx.moveTo(x0 + rad, y0);
    ctx.lineTo(x0 + rw - rad, y0);
    ctx.quadraticCurveTo(x0 + rw, y0, x0 + rw, y0 + rad);
    ctx.lineTo(x0 + rw, y0 + rh - rad);
    ctx.quadraticCurveTo(x0 + rw, y0 + rh, x0 + rw - rad, y0 + rh);
    ctx.lineTo(x0 + rad, y0 + rh);
    ctx.quadraticCurveTo(x0, y0 + rh, x0, y0 + rh - rad);
    ctx.lineTo(x0, y0 + rad);
    ctx.quadraticCurveTo(x0, y0, x0 + rad, y0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  drawBorder(88, 76, 4.5, "#edd28e");
  drawBorder(102, 90, 2.0, "rgba(246, 226, 174, 0.65)");

  const drawOrnament = (cy: number) => {
    ctx.save();
    ctx.strokeStyle = "#efd596";
    ctx.fillStyle = "#efd596";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cw * 0.5 - 110, cy);
    ctx.lineTo(cw * 0.5 - 18, cy);
    ctx.moveTo(cw * 0.5 + 18, cy);
    ctx.lineTo(cw * 0.5 + 110, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cw * 0.5, cy - 9);
    ctx.lineTo(cw * 0.5 + 10, cy);
    ctx.lineTo(cw * 0.5, cy + 9);
    ctx.lineTo(cw * 0.5 - 10, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawOrnament(142);
  drawOrnament(374);

  const displayText = labelText.trim() || "LỄ TÂN HÔN";
  let fontSize = 96;
  const maxWidth = cw - 240;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", "Noto Serif", serif`;
  while (fontSize > 34 && ctx.measureText(displayText).width > maxWidth) {
    fontSize -= 4;
    ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", "Noto Serif", serif`;
  }

  ctx.fillStyle = "rgba(32, 4, 10, 0.58)";
  ctx.fillText(displayText, cw * 0.5 + 3, ch * 0.51 + 4);

  const txtGrad = ctx.createLinearGradient(0, ch * 0.36, 0, ch * 0.66);
  txtGrad.addColorStop(0, "#fffaf0");
  txtGrad.addColorStop(0.55, "#f8e7be");
  txtGrad.addColorStop(1, "#e5c378");
  ctx.fillStyle = txtGrad;
  ctx.fillText(displayText, cw * 0.5, ch * 0.51);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Option B (v5 — Full 4-Legged Dragon & 2-Legged Phoenix, True-Edge Anti-Aliasing, Top Arch Florals Only):
 * - Zero black rim AND zero white rim via MSAA `alphaToCoverage` (`alphaTest = 0.04`) + distance-only local color dilation
 * - Spotless sculptures & marble floor (all body/base flowers & black floor light boxes removed; ONLY top arch garland kept)
 * - Grounded precisely at `y = 0.01m` on the marble floor
 */
export function DragonPhoenixGate({ position = [0, 0, -0.18], wireframe }: DragonPhoenixGateProps) {
  const gltf = useGLTF(DRAGON_PHOENIX_GLB);
  const nightMode = useWeddingStore((s) => s.nightMode);

  const plaqueGroupRef = useRef<THREE.Group>(null);
  const plaqueHoveredRef = useRef(false);

  const { metalRoughnessMap, metalNormalMap } = useMemo(
    () => getWeddingProceduralTextures(),
    [],
  );

  const gateMeshes = useMemo(() => {
    const dragon = extractGateMesh(gltf.scene, "DragonSculpt");
    const phoenix = extractGateMesh(gltf.scene, "PhoenixSculpt");
    const stems = extractGateMesh(gltf.scene, "RoyalStems");
    const roses = extractGateMesh(gltf.scene, "RoyalRoses");
    const leaves = extractGateMesh(gltf.scene, "RoyalLeaves");

    const dragonMat = dragon.material.clone();
    // Centered true-contour alphaTest (0.46) + MSAA alphaToCoverage prevents mipmap edge halo dilation while keeping edges anti-aliased
    dragonMat.alphaTest = 0.46;
    dragonMat.alphaToCoverage = true;
    dragonMat.envMapIntensity = 0.88;
    dragonMat.emissive = new THREE.Color("#ffdc8f");
    dragonMat.emissiveMap = dragonMat.map;
    dragonMat.emissiveIntensity = 0.0;

    const phoenixMat = phoenix.material.clone();
    phoenixMat.alphaTest = 0.46;
    phoenixMat.alphaToCoverage = true;
    phoenixMat.envMapIntensity = 0.88;
    phoenixMat.emissive = new THREE.Color("#ffdc8f");
    phoenixMat.emissiveMap = phoenixMat.map;
    phoenixMat.emissiveIntensity = 0.0;

    const stemsMat = stems.material.clone();
    stemsMat.envMapIntensity = 0.62;

    const rosesMat = roses.material.clone();
    rosesMat.side = THREE.DoubleSide;
    rosesMat.envMapIntensity = 0.78;
    applyOrganicTranslucency(rosesMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.64,
      translucencyStrength: 0.52,
      tintColor: "#fff7fa",
      innerOcclusionStrength: 0.12,
      cacheKeySuffix: "dp-gate-v5-solid-sculpted-roses",
    });

    const leavesMat = leaves.material.clone();
    leavesMat.side = THREE.DoubleSide;
    leavesMat.envMapIntensity = 0.72;
    applyOrganicTranslucency(leavesMat, {
      sunWorldDir: SUN_WORLD_DIRECTION,
      wrapAmount: 0.54,
      translucencyStrength: 0.44,
      tintColor: "#def5a8",
      innerOcclusionStrength: 0.14,
      cacheKeySuffix: "dp-gate-v5-solid-sculpted-leaves",
    });

    return {
      dragonMat,
      phoenixMat,
      items: [
        { key: "dragon-sculpt", geo: dragon.geometry, mat: dragonMat, cast: true, receive: false },
        { key: "phoenix-sculpt", geo: phoenix.geometry, mat: phoenixMat, cast: true, receive: false },
        { key: "royal-stems", geo: stems.geometry, mat: stemsMat, cast: true, receive: true },
        { key: "royal-roses", geo: roses.geometry, mat: rosesMat, cast: true, receive: true },
        { key: "royal-leaves", geo: leaves.geometry, mat: leavesMat, cast: true, receive: true },
      ],
    };
  }, [gltf.scene]);

  useEffect(() => {
    const targetEmissive = nightMode ? 0.52 : 0.0;
    gateMeshes.dragonMat.emissiveIntensity = targetEmissive;
    gateMeshes.phoenixMat.emissiveIntensity = targetEmissive;
  }, [gateMeshes, nightMode]);

  const gateTitle = useWeddingStore((s) => s.siteData.info.gateTitle);
  const monogram = useWeddingStore((s) => s.siteData.info.monogram);

  const { frameGeo, innerGeo, faceGeo, goldMat, burgundyMat } = useMemo(() => {
    const outerShape = createScallopedPlaqueShape(1.94, 0.88);
    const fGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.026,
      bevelSegments: 4,
      curveSegments: 24,
    });
    fGeo.center();

    const innerShape = createScallopedPlaqueShape(1.80, 0.76);
    const iGeo = new THREE.ExtrudeGeometry(innerShape, {
      depth: 0.088,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 24,
    });
    iGeo.center();

    const faceShape = createScallopedPlaqueShape(1.76, 0.72);
    const fcGeo = new THREE.ShapeGeometry(faceShape, 24);
    const posAttr = fcGeo.attributes.position;
    const uvAttr = fcGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      uvAttr.setXY(i, px / 1.94 + 0.5, py / 0.94 + 0.5);
    }
    uvAttr.needsUpdate = true;

    const gMat = new THREE.MeshStandardMaterial({
      color: "#e6c474",
      metalness: 0.95,
      roughness: 0.82,
      roughnessMap: metalRoughnessMap,
      normalMap: metalNormalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      envMapIntensity: 1.55,
    });

    const bMat = new THREE.MeshStandardMaterial({
      color: "#6b0f1e",
      roughness: 0.18,
      metalness: 0.1,
      envMapIntensity: 1.25,
    });

    return {
      frameGeo: fGeo,
      innerGeo: iGeo,
      faceGeo: fcGeo,
      goldMat: gMat,
      burgundyMat: bMat,
    };
  }, [metalRoughnessMap, metalNormalMap]);

  const signTex = useMemo(() => createLeTanHonSignTexture(gateTitle), [gateTitle]);

  useEffect(() => {
    return () => {
      signTex.dispose();
    };
  }, [signTex]);

  useEffect(() => {
    gateMeshes.items.forEach((it) => {
      it.mat.wireframe = wireframe;
    });
    goldMat.wireframe = wireframe;
    burgundyMat.wireframe = wireframe;
  }, [gateMeshes, goldMat, burgundyMat, wireframe]);

  useEffect(() => {
    return () => {
      gateMeshes.items.forEach((it) => it.mat.dispose());
      frameGeo.dispose();
      innerGeo.dispose();
      faceGeo.dispose();
      goldMat.dispose();
      burgundyMat.dispose();
    };
  }, [gateMeshes, frameGeo, innerGeo, faceGeo, goldMat, burgundyMat]);

  useFrame((state, delta) => {
    if (plaqueGroupRef.current) {
      const targetS = plaqueHoveredRef.current ? 1.045 : 1.0;
      tmpScale.setScalar(targetS);
      plaqueGroupRef.current.scale.lerp(tmpScale, 1 - Math.exp(-9 * delta));
      plaqueGroupRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.95) * 0.008;
    }
  });

  const welcomeHs = HOTSPOTS.find((h) => h.id === "hs-welcome-arch")!;

  const handleOpenWelcome = (e: { delta: number; stopPropagation: () => void }) => {
    if (e.delta > 6 || liveTourState.isDraggingLook) return;
    e.stopPropagation();
    const s = useWeddingStore.getState();
    playClickChime(s.soundEnabled);
    s.openHotspotModal(
      { kind: "welcome_info" },
      { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
    );
  };

  const handlePointerOver = (e: { stopPropagation: () => void }) => {
    if (liveTourState.isDraggingLook) return;
    e.stopPropagation();
    plaqueHoveredRef.current = true;
    useWeddingStore
      .getState()
      .setHoveredLabel(`Cổng Cưới Rồng Phượng • ${gateTitle} — Click xem Thông tin & Lịch trình`);
    document.body.style.cursor = "pointer";
  };

  const handlePointerOut = () => {
    plaqueHoveredRef.current = false;
    useWeddingStore.getState().setHoveredLabel(null);
    document.body.style.cursor = "grab";
  };

  return (
    <group position={position}>
      {/* 1. Grounded 4-Legged Dragon & 2-Legged Phoenix + Top Arch Garland Only */}
      {gateMeshes.items.map((item) => (
        <mesh
          key={item.key}
          geometry={item.geo}
          material={item.mat}
          castShadow={item.cast}
          receiveShadow={item.receive}
          raycast={NOOP_RAYCAST}
        />
      ))}

      {/* 2. Compact Gold-Rimmed Pearl "H & M" Monogram Crest nestled in Top Floral Crown */}
      <group position={[0, 5.42, 0.44]}>
        <mesh
          castShadow
          receiveShadow
          rotation-x={Math.PI / 2}
          onClick={handleOpenWelcome}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <cylinderGeometry args={[0.42, 0.42, 0.065, 32]} />
          <meshStandardMaterial
            color="#fdfaf3"
            emissive="#fff3d6"
            emissiveIntensity={nightMode ? 0.36 : 0.06}
            roughness={0.18}
            metalness={0.05}
            envMapIntensity={1.25}
            wireframe={wireframe}
          />
        </mesh>
        <mesh castShadow raycast={NOOP_RAYCAST} material={goldMat}>
          <torusGeometry args={[0.435, 0.032, 12, 40]} />
        </mesh>
        <Text
          fontSize={0.23}
          color="#8a6824"
          anchorX="center"
          anchorY="middle"
          position={[0, 0, 0.045]}
        >
          {monogram}
        </Text>
        <Text
          fontSize={0.23}
          color="#8a6824"
          anchorX="center"
          anchorY="middle"
          position={[0, 0, -0.045]}
          rotation-y={Math.PI}
        >
          {monogram}
        </Text>
      </group>

      {/* 3. Ornate 2-Sided Scalloped Burgundy & Champagne-Gold "LỄ TÂN HÔN" Hanging Plaque */}
      <group ref={plaqueGroupRef} position={[0, 4.38, 0.36]}>
        {[-0.58, 0.58].map((rx, idx) => (
          <mesh key={idx} position={[rx, 0.68, 0]} material={goldMat} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.014, 0.014, 0.56, 8]} />
          </mesh>
        ))}

        <mesh
          geometry={frameGeo}
          material={goldMat}
          castShadow
          receiveShadow
          onClick={handleOpenWelcome}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        />

        <mesh geometry={innerGeo} material={burgundyMat} raycast={NOOP_RAYCAST} />

        <mesh geometry={faceGeo} position={[0, 0, 0.062]} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            map={signTex}
            emissiveMap={signTex}
            emissive="#fff2dc"
            emissiveIntensity={nightMode ? 0.42 : 0.08}
            roughness={0.34}
            metalness={0.08}
            wireframe={wireframe}
          />
        </mesh>

        <mesh
          geometry={faceGeo}
          position={[0, 0, -0.062]}
          rotation-y={Math.PI}
          raycast={NOOP_RAYCAST}
        >
          <meshStandardMaterial
            map={signTex}
            emissiveMap={signTex}
            emissive="#fff2dc"
            emissiveIntensity={nightMode ? 0.42 : 0.08}
            roughness={0.34}
            metalness={0.08}
            wireframe={wireframe}
          />
        </mesh>
      </group>
    </group>
  );
}

useGLTF.preload(DRAGON_PHOENIX_GLB);
