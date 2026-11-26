"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useWeddingStore } from "@/state/useWeddingStore";
import { getCarvedMarbleReliefTextures } from "@/world/fountain/carvedMarbleReliefTextures";
import { FountainFishSchool } from "@/world/fountain/FountainFishSchool";
import {
  FOUNTAIN_LAYOUT,
  createAcanthusLeafGeometry,
  createAllBowlBeadRingsGeometry,
  createAllWaterJetsGeometry,
  createBasinPilasterGeometry,
  createCentralSubmergedPlinthGeometry,
  createFinialUrnGeometry,
  createGadroonedBowlGeometry,
  createMarbleNozzlePlinthGeometry,
  createMarbleRosetteSpoutGeometry,
  createMoldedBasinCurbGeometry,
  createParabolicNappeGeometry,
  createSculptedTierPedestalGeometry,
  createSprayParticleGeometry,
  createStoneFestoonSwagGeometry,
  createVoluteCorbelGeometry,
} from "@/world/fountain/europeanFountainGeometry";
import {
  createFountainBasinWaterMaterial,
  createFountainBowlWaterMaterial,
  createFountainCascadeMaterial,
  createFountainJetStreamMaterial,
  createFountainSplashRingMaterial,
  createFountainSprayPointsMaterial,
} from "@/world/materials/fountainWaterShaders";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { SUN_WORLD_DIRECTION } from "@/world/SkyAndCloudsRig";

interface EuropeanRoyalFountainProps {
  position: [number, number, number];
  wireframe: boolean;
  qualityTier: "high" | "balanced";
}

const NOOP_RAYCAST = () => null;
const CENTER_LAMP_COUNT = 8;
const TOTAL_LAMP_COUNT = CENTER_LAMP_COUNT + FOUNTAIN_LAYOUT.outerJetCount; // 8 inner + 16 outer = 24
const VOLUTE_COUNT = 8 + 6; // 8 Tier-1 + 6 Tier-2 Baroque S-Scroll brackets
const ACANTHUS_COUNT = 12 + 10 + 8; // 12 Tier-1 + 10 Tier-2 + 8 Finial collar leaves

// Matches the 5-color Soft Crystal Pastel Palette in fountainWaterShaders.ts
const ROYAL_NIGHT_COLORS = [
  new THREE.Color("#6badff"), // Soft Ice Sapphire
  new THREE.Color("#6be6f0"), // Mist Crystal Aqua
  new THREE.Color("#bd99ff"), // Delicate Lavender
  new THREE.Color("#ffa8d6"), // Soft Sakura Blush
  new THREE.Color("#ffe0a3"), // Warm Champagne Pearl
];
const WARM_MARBLE_WHITE = new THREE.Color("#fffcf7");

function sampleNightPalette(phase: number, out: THREE.Color): THREE.Color {
  const f = (((phase % 1) + 1) % 1) * ROYAL_NIGHT_COLORS.length;
  const idx = Math.floor(f);
  const next = (idx + 1) % ROYAL_NIGHT_COLORS.length;
  const t = f - idx;
  const smoothT = t * t * (3 - 2 * t);
  return out.copy(ROYAL_NIGHT_COLORS[idx]).lerp(ROYAL_NIGHT_COLORS[next], smoothT);
}

export function EuropeanRoyalFountain({
  position,
  wireframe,
  qualityTier,
}: EuropeanRoyalFountainProps) {
  const highQuality = qualityTier === "high";
  const nightMode = useWeddingStore((s) => s.nightMode);
  const gl = useThree((s) => s.gl);

  const pilasterInstRef = useRef<THREE.InstancedMesh>(null);
  const swagInstRef = useRef<THREE.InstancedMesh>(null);
  const voluteInstRef = useRef<THREE.InstancedMesh>(null);
  const acanthusInstRef = useRef<THREE.InstancedMesh>(null);
  const outerNozzleInstRef = useRef<THREE.InstancedMesh>(null);
  const midSpoutInstRef = useRef<THREE.InstancedMesh>(null);
  const nightLampInstRef = useRef<THREE.InstancedMesh>(null);

  // 6 Soft Night-Mode PointLights (3 lower ring + 3 upper carved-bowl uplights — 0% active in Daytime!)
  const nightLight0Ref = useRef<THREE.PointLight>(null);
  const nightLight1Ref = useRef<THREE.PointLight>(null);
  const nightLight2Ref = useRef<THREE.PointLight>(null);
  const nightLight3Ref = useRef<THREE.PointLight>(null);
  const nightLight4Ref = useRef<THREE.PointLight>(null);
  const nightLight5Ref = useRef<THREE.PointLight>(null);

  const nightMixRef = useRef(0);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const {
    tierReliefMap,
    tierReliefNormalMap,
    tierReliefRoughnessMap,
    basinReliefMap,
    basinReliefNormalMap,
    basinReliefRoughnessMap,
  } = useMemo(() => getCarvedMarbleReliefTextures(), []);

  // Build all sculpted European pure-white marble geometries & multi-layer water geometries
  const geos = useMemo(() => {
    const segScale = highQuality ? 1 : 0.72;
    return {
      basinCurb: createMoldedBasinCurbGeometry(Math.round(72 * segScale)),
      centralPlinth: createCentralSubmergedPlinthGeometry(Math.round(64 * segScale)),
      pedestal1: createSculptedTierPedestalGeometry(1, Math.round(64 * segScale)),
      pedestal2: createSculptedTierPedestalGeometry(2, Math.round(56 * segScale)),
      pedestal3: createSculptedTierPedestalGeometry(3, Math.round(48 * segScale)),
      bowl1: createGadroonedBowlGeometry(1, Math.round(96 * segScale)),
      bowl2: createGadroonedBowlGeometry(2, Math.round(80 * segScale)),
      bowl3: createGadroonedBowlGeometry(3, Math.round(64 * segScale)),
      finialUrn: createFinialUrnGeometry(Math.round(56 * segScale)),
      bowlBeadRings: createAllBowlBeadRingsGeometry(),
      voluteCorbel: createVoluteCorbelGeometry(),
      acanthusLeaf: createAcanthusLeafGeometry(),
      festoonSwag: createStoneFestoonSwagGeometry(),
      pilaster: createBasinPilasterGeometry(),
      outerNozzle: createMarbleNozzlePlinthGeometry(),
      midSpout: createMarbleRosetteSpoutGeometry(),
      lampLens: new THREE.SphereGeometry(0.11, 10, 8),

      // 3 Smooth Parabolic Falling Water Sheets (Nappe Curtains)
      cascade1: createParabolicNappeGeometry(
        FOUNTAIN_LAYOUT.bowl1.lipR,
        FOUNTAIN_LAYOUT.bowl1.lipY - 0.02,
        FOUNTAIN_LAYOUT.cascade1ImpactRadius,
        FOUNTAIN_LAYOUT.basinWaterY - 0.01,
        Math.round(60 * segScale),
        18,
      ),
      cascade2: createParabolicNappeGeometry(
        FOUNTAIN_LAYOUT.bowl2.lipR,
        FOUNTAIN_LAYOUT.bowl2.lipY - 0.02,
        1.84,
        FOUNTAIN_LAYOUT.bowl1.waterY - 0.01,
        Math.round(48 * segScale),
        16,
      ),
      cascade3: createParabolicNappeGeometry(
        FOUNTAIN_LAYOUT.bowl3.lipR,
        FOUNTAIN_LAYOUT.bowl3.lipY - 0.02,
        1.06,
        FOUNTAIN_LAYOUT.bowl2.waterY - 0.01,
        Math.round(40 * segScale),
        14,
      ),

      allJets: createAllWaterJetsGeometry(highQuality),
      sprayParticles: createSprayParticleGeometry(highQuality),
    };
  }, [highQuality]);

  // Pure White Statuary Marble PBR Materials (Carved Relief + Sculpted Ornaments + Wet Clearcoat) & 6 Water Shaders
  const mats = useMemo(() => {
    // Coffered & laurel-carved pure white marble for the grand outer basin wall
    const basinCarvedMarble = new THREE.MeshStandardMaterial({
      map: basinReliefMap,
      normalMap: basinReliefNormalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: basinReliefRoughnessMap,
      aoMap: carraraAoMap,
      aoMapIntensity: 0.38,
      color: "#fdfeff",
      roughness: 0.84,
      metalness: 0.01,
      envMapIntensity: 0.94,
    });

    // Crisp pure white marble for 3D sculptural reliefs (pilasters, swags, volutes, acanthus, bead rings)
    const pureMarbleSculpt = new THREE.MeshPhysicalMaterial({
      map: carraraMarbleMap,
      normalMap: carraraNormalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: carraraRoughnessMap,
      color: "#fbfdff",
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.05,
    });

    // Wet polished pure-white marble with deep Acanthus / Scallop / Egg-and-Dart bas-relief for the 3-tier tower
    const tierCarvedWetMarble = new THREE.MeshPhysicalMaterial({
      map: tierReliefMap,
      normalMap: tierReliefNormalMap,
      normalScale: new THREE.Vector2(1.22, 1.22),
      roughnessMap: tierReliefRoughnessMap,
      color: "#f6faff",
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.88,
      clearcoatRoughness: 0.09,
      envMapIntensity: 1.16,
    });

    const submergedFloor = new THREE.MeshStandardMaterial({
      map: carraraMarbleMap,
      normalMap: carraraNormalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      color: "#9fd2e8",
      roughness: 0.34,
      metalness: 0.01,
    });

    const lampMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    const basinWater = createFountainBasinWaterMaterial(SUN_WORLD_DIRECTION);
    const bowl1Water = createFountainBowlWaterMaterial(FOUNTAIN_LAYOUT.bowl1.waterR, 1.84, 1);
    const bowl2Water = createFountainBowlWaterMaterial(FOUNTAIN_LAYOUT.bowl2.waterR, 1.06, 2);
    const bowl3Water = createFountainBowlWaterMaterial(FOUNTAIN_LAYOUT.bowl3.waterR, 0.62, 3);
    const cascade1 = createFountainCascadeMaterial(0.58, 1);
    const cascade2 = createFountainCascadeMaterial(0.55, 2);
    const cascade3 = createFountainCascadeMaterial(0.52, 3);
    const jetStream = createFountainJetStreamMaterial();
    const splashRing = createFountainSplashRingMaterial(0.62);
    const sprayPoints = createFountainSprayPointsMaterial(gl.getPixelRatio());

    return {
      basinCarvedMarble,
      pureMarbleSculpt,
      tierCarvedWetMarble,
      submergedFloor,
      lampMat,
      basinWater,
      bowl1Water,
      bowl2Water,
      bowl3Water,
      cascade1,
      cascade2,
      cascade3,
      jetStream,
      splashRing,
      sprayPoints,
    };
  }, [
    basinReliefMap,
    basinReliefNormalMap,
    basinReliefRoughnessMap,
    tierReliefMap,
    tierReliefNormalMap,
    tierReliefRoughnessMap,
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    gl,
  ]);

  useEffect(() => {
    mats.basinCarvedMarble.wireframe = wireframe;
    mats.pureMarbleSculpt.wireframe = wireframe;
    mats.tierCarvedWetMarble.wireframe = wireframe;
    mats.submergedFloor.wireframe = wireframe;
    mats.basinWater.wireframe = wireframe;
    mats.bowl1Water.wireframe = wireframe;
    mats.bowl2Water.wireframe = wireframe;
    mats.bowl3Water.wireframe = wireframe;
    mats.cascade1.wireframe = wireframe;
    mats.cascade2.wireframe = wireframe;
    mats.cascade3.wireframe = wireframe;
    mats.jetStream.wireframe = wireframe;
    mats.splashRing.wireframe = wireframe;
  }, [mats, wireframe]);

  // Populate static InstancedMesh transforms for all 3D carved marble reliefs & 24 night lamps
  useEffect(() => {
    const dummy = new THREE.Object3D();

    // 1. 16 Outer Basin Sculpted Pilasters & Rosette Medallions
    if (pilasterInstRef.current) {
      for (let i = 0; i < FOUNTAIN_LAYOUT.outerJetCount; i++) {
        const ang = (i * Math.PI * 2) / FOUNTAIN_LAYOUT.outerJetCount;
        const r = 6.26;
        dummy.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
        dummy.rotation.set(0, Math.atan2(Math.cos(ang), Math.sin(ang)), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pilasterInstRef.current.setMatrixAt(i, dummy.matrix);
      }
      pilasterInstRef.current.instanceMatrix.needsUpdate = true;
      pilasterInstRef.current.computeBoundingSphere();
    }

    // 2. 16 Draped Classical Stone Festoon Swags centered between each pair of pilasters
    if (swagInstRef.current) {
      for (let i = 0; i < FOUNTAIN_LAYOUT.outerJetCount; i++) {
        const ang = ((i + 0.5) * Math.PI * 2) / FOUNTAIN_LAYOUT.outerJetCount;
        dummy.position.set(0, 0, 0);
        dummy.rotation.set(0, ang, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        swagInstRef.current.setMatrixAt(i, dummy.matrix);
      }
      swagInstRef.current.instanceMatrix.needsUpdate = true;
      swagInstRef.current.computeBoundingSphere();
    }

    // 3. Baroque S-Scroll Volute Corbel Brackets supporting Bowl 1 (8) & Bowl 2 (6)
    if (voluteInstRef.current) {
      let vIdx = 0;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI * 2) / 8;
        const r = 1.02;
        dummy.position.set(Math.cos(ang) * r, 0.92, Math.sin(ang) * r);
        dummy.rotation.set(0, Math.atan2(Math.cos(ang), Math.sin(ang)), 0);
        dummy.scale.set(1.05, 1.02, 1.15);
        dummy.updateMatrix();
        voluteInstRef.current.setMatrixAt(vIdx++, dummy.matrix);
      }
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI * 2) / 6 + Math.PI / 6;
        const r = 0.60;
        dummy.position.set(Math.cos(ang) * r, 2.34, Math.sin(ang) * r);
        dummy.rotation.set(0, Math.atan2(Math.cos(ang), Math.sin(ang)), 0);
        dummy.scale.set(0.68, 0.74, 0.72);
        dummy.updateMatrix();
        voluteInstRef.current.setMatrixAt(vIdx++, dummy.matrix);
      }
      voluteInstRef.current.instanceMatrix.needsUpdate = true;
      voluteInstRef.current.computeBoundingSphere();
    }

    // 4. Sculpted 3D Classical Acanthus Leaves cupping Pedestal 1 (12), Pedestal 2 (10), & Finial Base (8)
    if (acanthusInstRef.current) {
      let aIdx = 0;
      // Tier-1 plinth collar (12 tall lush acanthus leaves)
      for (let i = 0; i < 12; i++) {
        const ang = (i * Math.PI * 2) / 12 + Math.PI / 12;
        const r = 1.32;
        dummy.position.set(Math.cos(ang) * r, 0.78, Math.sin(ang) * r);
        dummy.rotation.set(0, Math.atan2(Math.cos(ang), Math.sin(ang)), 0);
        dummy.scale.set(1.15, 0.96, 1.1);
        dummy.updateMatrix();
        acanthusInstRef.current.setMatrixAt(aIdx++, dummy.matrix);
      }
      // Tier-2 pedestal base collar (10 medium acanthus leaves)
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI * 2) / 10;
        const r = 0.80;
        dummy.position.set(Math.cos(ang) * r, 1.92, Math.sin(ang) * r);
        dummy.rotation.set(0, Math.atan2(Math.cos(ang), Math.sin(ang)), 0);
        dummy.scale.set(0.78, 0.76, 0.78);
        dummy.updateMatrix();
        acanthusInstRef.current.setMatrixAt(aIdx++, dummy.matrix);
      }
      // Tier-3 / Finial collar (8 refined acanthus leaves)
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI * 2) / 8 + Math.PI / 8;
        const r = 0.48;
        dummy.position.set(Math.cos(ang) * r, 3.16, Math.sin(ang) * r);
        dummy.rotation.set(0, Math.atan2(Math.cos(ang), Math.sin(ang)), 0);
        dummy.scale.set(0.55, 0.58, 0.56);
        dummy.updateMatrix();
        acanthusInstRef.current.setMatrixAt(aIdx++, dummy.matrix);
      }
      acanthusInstRef.current.instanceMatrix.needsUpdate = true;
      acanthusInstRef.current.computeBoundingSphere();
    }

    // 5. 16 Sculpted Pure-White Marble Scallop-Shell Outer Jet Nozzle Plinths
    if (outerNozzleInstRef.current) {
      for (let i = 0; i < FOUNTAIN_LAYOUT.outerJetCount; i++) {
        const ang = (i * Math.PI * 2) / FOUNTAIN_LAYOUT.outerJetCount;
        const r = FOUNTAIN_LAYOUT.outerJetNozzleRadius;
        dummy.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
        dummy.rotation.set(0, Math.atan2(-Math.cos(ang), -Math.sin(ang)), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        outerNozzleInstRef.current.setMatrixAt(i, dummy.matrix);
      }
      outerNozzleInstRef.current.instanceMatrix.needsUpdate = true;
      outerNozzleInstRef.current.computeBoundingSphere();
    }

    // 6. 8 Mid-Tier Sculpted Marble Rosette Spouts on Pedestal 2 Collar
    if (midSpoutInstRef.current) {
      for (let i = 0; i < FOUNTAIN_LAYOUT.midJetCount; i++) {
        const ang = ((i + 0.5) * Math.PI * 2) / FOUNTAIN_LAYOUT.midJetCount;
        const r = 0.64;
        dummy.position.set(Math.cos(ang) * r, 2.53, Math.sin(ang) * r);
        dummy.rotation.set(0, Math.atan2(Math.cos(ang), Math.sin(ang)), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        midSpoutInstRef.current.setMatrixAt(i, dummy.matrix);
      }
      midSpoutInstRef.current.instanceMatrix.needsUpdate = true;
      midSpoutInstRef.current.computeBoundingSphere();
    }

    // 7. 24 Submerged Soft Pastel Night-Mode Lamp Lenses (8 central plinth ring + 16 outer nozzle ring)
    if (nightLampInstRef.current) {
      for (let i = 0; i < CENTER_LAMP_COUNT; i++) {
        const ang = (i * Math.PI * 2) / CENTER_LAMP_COUNT;
        const r = 2.02;
        dummy.position.set(Math.cos(ang) * r, 0.36, Math.sin(ang) * r);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.4, 0.5, 1.4);
        dummy.updateMatrix();
        nightLampInstRef.current.setMatrixAt(i, dummy.matrix);
        sampleNightPalette(i / CENTER_LAMP_COUNT, tmpColor);
        nightLampInstRef.current.setColorAt(i, tmpColor);
      }
      for (let i = 0; i < FOUNTAIN_LAYOUT.outerJetCount; i++) {
        const ang = (i * Math.PI * 2) / FOUNTAIN_LAYOUT.outerJetCount;
        const r = FOUNTAIN_LAYOUT.outerJetNozzleRadius - 0.16;
        dummy.position.set(Math.cos(ang) * r, 0.44, Math.sin(ang) * r);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.95, 0.42, 0.95);
        dummy.updateMatrix();
        nightLampInstRef.current.setMatrixAt(CENTER_LAMP_COUNT + i, dummy.matrix);
        sampleNightPalette(i / FOUNTAIN_LAYOUT.outerJetCount + 0.14, tmpColor);
        nightLampInstRef.current.setColorAt(CENTER_LAMP_COUNT + i, tmpColor);
      }
      nightLampInstRef.current.instanceMatrix.needsUpdate = true;
      if (nightLampInstRef.current.instanceColor) {
        nightLampInstRef.current.instanceColor.needsUpdate = true;
      }
      nightLampInstRef.current.computeBoundingSphere();
    }
  }, [geos, tmpColor]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  // Unified useFrame: shader uniforms + smooth Day/Night transition + 24 lamps & 6 jewel-tone uplights
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const targetNight = nightMode ? 1 : 0;
    const step = Math.min(1, delta * 2.4);
    nightMixRef.current += (targetNight - nightMixRef.current) * step;
    if (Math.abs(targetNight - nightMixRef.current) < 0.001) {
      nightMixRef.current = targetNight;
    }
    const nm = nightMixRef.current;

    mats.basinWater.uniforms.uTime.value = t;
    mats.basinWater.uniforms.uNightMix.value = nm;
    mats.bowl1Water.uniforms.uTime.value = t;
    mats.bowl1Water.uniforms.uNightMix.value = nm;
    mats.bowl2Water.uniforms.uTime.value = t;
    mats.bowl2Water.uniforms.uNightMix.value = nm;
    mats.bowl3Water.uniforms.uTime.value = t;
    mats.bowl3Water.uniforms.uNightMix.value = nm;
    mats.cascade1.uniforms.uTime.value = t;
    mats.cascade1.uniforms.uNightMix.value = nm;
    mats.cascade2.uniforms.uTime.value = t;
    mats.cascade2.uniforms.uNightMix.value = nm;
    mats.cascade3.uniforms.uTime.value = t;
    mats.cascade3.uniforms.uNightMix.value = nm;
    mats.jetStream.uniforms.uTime.value = t;
    mats.jetStream.uniforms.uNightMix.value = nm;
    mats.splashRing.uniforms.uTime.value = t;
    mats.splashRing.uniforms.uNightMix.value = nm;
    mats.sprayPoints.uniforms.uTime.value = t;
    mats.sprayPoints.uniforms.uNightMix.value = nm;
    mats.sprayPoints.uniforms.uPixelRatio.value = state.gl.getPixelRatio();

    const nightActive = nm > 0.005;
    mats.lampMat.opacity = nm * 0.56;
    if (nightLampInstRef.current) {
      nightLampInstRef.current.visible = nightActive;
      if (nightActive) {
        const cycle = t * 0.038;
        for (let i = 0; i < CENTER_LAMP_COUNT; i++) {
          sampleNightPalette(i / CENTER_LAMP_COUNT + cycle, tmpColor);
          nightLampInstRef.current.setColorAt(i, tmpColor);
        }
        for (let i = 0; i < FOUNTAIN_LAYOUT.outerJetCount; i++) {
          sampleNightPalette(i / FOUNTAIN_LAYOUT.outerJetCount + cycle + 0.14, tmpColor);
          nightLampInstRef.current.setColorAt(CENTER_LAMP_COUNT + i, tmpColor);
        }
        if (nightLampInstRef.current.instanceColor) {
          nightLampInstRef.current.instanceColor.needsUpdate = true;
        }
      }
    }

    const lowerLights = [nightLight0Ref.current, nightLight1Ref.current, nightLight2Ref.current];
    const upperLights = [nightLight3Ref.current, nightLight4Ref.current, nightLight5Ref.current];
    for (let i = 0; i < 3; i++) {
      const lLow = lowerLights[i];
      if (lLow) {
        lLow.visible = nightActive;
        if (nightActive) {
          sampleNightPalette(i / 3 + t * 0.038, lLow.color);
          lLow.color.lerp(WARM_MARBLE_WHITE, 0.36);
          lLow.intensity = nm * 5.2;
        }
      }
      const lUp = upperLights[i];
      if (lUp) {
        lUp.visible = nightActive;
        if (nightActive) {
          sampleNightPalette(i / 3 + 0.18 + t * 0.038, lUp.color);
          lUp.color.lerp(WARM_MARBLE_WHITE, 0.42);
          lUp.intensity = nm * 3.4;
        }
      }
    }
  });

  return (
    <group position={position}>
      {/* =================================================================== */}
      {/* 1. ORNATE SCULPTED PURE-WHITE EUROPEAN MARBLE ARCHITECTURE          */}
      {/* =================================================================== */}

      {/* Grand Coffered & Molded Circular Basin Curb */}
      <mesh
        geometry={geos.basinCurb}
        material={mats.basinCarvedMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* Submerged Pure-White Marble Pool Floor */}
      <mesh
        position={[0, 0.17, 0]}
        rotation-x={-Math.PI / 2}
        material={mats.submergedFloor}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <circleGeometry args={[5.84, highQuality ? 64 : 44]} />
      </mesh>

      {/* Vibrant Multi-Species Ornamental Koi & Fantail Goldfish School Swimming inside the Basin */}
      <FountainFishSchool qualityTier={qualityTier} wireframe={wireframe} />

      {/* Submerged Central Fluted Stepped Marble Dais */}
      <mesh
        geometry={geos.centralPlinth}
        material={mats.tierCarvedWetMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* 3-Tier Deeply Fluted Baluster Pedestals & Scalloped Gadrooned Bowls with Carved Bas-Relief */}
      <mesh
        geometry={geos.pedestal1}
        material={mats.tierCarvedWetMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={geos.bowl1}
        material={mats.tierCarvedWetMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={geos.pedestal2}
        material={mats.tierCarvedWetMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={geos.bowl2}
        material={mats.tierCarvedWetMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={geos.pedestal3}
        material={mats.tierCarvedWetMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={geos.bowl3}
        material={mats.tierCarvedWetMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* Crowning Classical Sculpted Finial Urn with 4 Baroque Scroll Handles */}
      <mesh
        geometry={geos.finialUrn}
        material={mats.tierCarvedWetMarble}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* Carved Marble Bead-and-Pearl Molding Rings under all 3 Bowl Lips */}
      <mesh
        geometry={geos.bowlBeadRings}
        material={mats.pureMarbleSculpt}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* 14 Baroque S-Scroll Volute Corbel Brackets supporting Bowls 1 & 2 */}
      <instancedMesh
        ref={voluteInstRef}
        args={[geos.voluteCorbel, mats.pureMarbleSculpt, VOLUTE_COUNT]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* 30 Sculpted 3D Classical Acanthus Leaves cupping all 3 Tier Collars */}
      <instancedMesh
        ref={acanthusInstRef}
        args={[geos.acanthusLeaf, mats.pureMarbleSculpt, ACANTHUS_COUNT]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* 16 Sculpted Outer Basin Pilasters & Rosette Medallions */}
      <instancedMesh
        ref={pilasterInstRef}
        args={[geos.pilaster, mats.pureMarbleSculpt, FOUNTAIN_LAYOUT.outerJetCount]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* 16 Draped Classical Stone Festoon Swags around Outer Basin Wall */}
      <instancedMesh
        ref={swagInstRef}
        args={[geos.festoonSwag, mats.pureMarbleSculpt, FOUNTAIN_LAYOUT.outerJetCount]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* 16 Sculpted Pure-White Marble Scallop-Shell Outer Nozzle Pedestals */}
      <instancedMesh
        ref={outerNozzleInstRef}
        args={[geos.outerNozzle, mats.pureMarbleSculpt, FOUNTAIN_LAYOUT.outerJetCount]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* 8 Mid-Tier Sculpted Pure-White Marble Rosette Spouts */}
      <instancedMesh
        ref={midSpoutInstRef}
        args={[geos.midSpout, mats.pureMarbleSculpt, FOUNTAIN_LAYOUT.midJetCount]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      />

      {/* =================================================================== */}
      {/* 2. NIGHT-MODE 24-LAMP MULTICOLOR UNDERWATER UPLIGHTS (0% in Daytime)*/}
      {/* =================================================================== */}
      <instancedMesh
        ref={nightLampInstRef}
        args={[geos.lampLens, mats.lampMat, TOTAL_LAMP_COUNT]}
        visible={false}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      />
      {/* Lower Ring: 3 Jewel-Tone Uplights illuminating Tier-1 Volutes, Acanthus & Lower Bowl */}
      <pointLight
        ref={nightLight0Ref}
        position={[2.15, 1.38, 0]}
        intensity={0}
        distance={14}
        decay={2}
        visible={false}
      />
      <pointLight
        ref={nightLight1Ref}
        position={[-1.08, 1.38, 1.86]}
        intensity={0}
        distance={14}
        decay={2}
        visible={false}
      />
      <pointLight
        ref={nightLight2Ref}
        position={[-1.08, 1.38, -1.86]}
        intensity={0}
        distance={14}
        decay={2}
        visible={false}
      />
      {/* Upper Ring: 3 Phase-Offset Uplights grazing Tiers 2 & 3 Carved Reliefs & Finial */}
      <pointLight
        ref={nightLight3Ref}
        position={[-1.65, 2.95, 0]}
        intensity={0}
        distance={12}
        decay={2}
        visible={false}
      />
      <pointLight
        ref={nightLight4Ref}
        position={[0.82, 2.95, 1.43]}
        intensity={0}
        distance={12}
        decay={2}
        visible={false}
      />
      <pointLight
        ref={nightLight5Ref}
        position={[0.82, 2.95, -1.43]}
        intensity={0}
        distance={12}
        decay={2}
        visible={false}
      />

      {/* =================================================================== */}
      {/* 3. FIVE-LAYER REALISTIC WATER SYSTEM (Strictly Ordered Transparency)*/}
      {/* =================================================================== */}

      {/* Layer 1: Main Basin Animated Fresnel + 16-Jet Localized Ripples + Dual-Ring Night Glow */}
      <mesh
        position={[0, FOUNTAIN_LAYOUT.basinWaterY, 0]}
        rotation-x={-Math.PI / 2}
        material={mats.basinWater}
        raycast={NOOP_RAYCAST}
        renderOrder={2}
      >
        <circleGeometry args={[5.85, highQuality ? 64 : 44]} />
      </mesh>

      {/* Layer 2: Shimmering Water Pools inside all 3 Concave Marble Bowls */}
      <mesh
        position={[0, FOUNTAIN_LAYOUT.bowl1.waterY, 0]}
        rotation-x={-Math.PI / 2}
        material={mats.bowl1Water}
        raycast={NOOP_RAYCAST}
        renderOrder={3}
      >
        <circleGeometry args={[FOUNTAIN_LAYOUT.bowl1.waterR, 44]} />
      </mesh>
      <mesh
        position={[0, FOUNTAIN_LAYOUT.bowl2.waterY, 0]}
        rotation-x={-Math.PI / 2}
        material={mats.bowl2Water}
        raycast={NOOP_RAYCAST}
        renderOrder={3}
      >
        <circleGeometry args={[FOUNTAIN_LAYOUT.bowl2.waterR, 36]} />
      </mesh>
      <mesh
        position={[0, FOUNTAIN_LAYOUT.bowl3.waterY, 0]}
        rotation-x={-Math.PI / 2}
        material={mats.bowl3Water}
        raycast={NOOP_RAYCAST}
        renderOrder={3}
      >
        <circleGeometry args={[FOUNTAIN_LAYOUT.bowl3.waterR, 28]} />
      </mesh>

      {/* Layer 3: 3 Silky Curved Parabolic Overflow Water Curtains */}
      <mesh
        geometry={geos.cascade1}
        material={mats.cascade1}
        raycast={NOOP_RAYCAST}
        renderOrder={4}
      />
      <mesh
        geometry={geos.cascade2}
        material={mats.cascade2}
        raycast={NOOP_RAYCAST}
        renderOrder={4}
      />
      <mesh
        geometry={geos.cascade3}
        material={mats.cascade3}
        raycast={NOOP_RAYCAST}
        renderOrder={4}
      />

      {/* Layer 4: Aerated Splash Foam Crowns where Cascades Strike Water */}
      <mesh
        position={[0, FOUNTAIN_LAYOUT.basinWaterY + 0.018, 0]}
        rotation-x={-Math.PI / 2}
        material={mats.splashRing}
        raycast={NOOP_RAYCAST}
        renderOrder={5}
      >
        <ringGeometry args={[2.62, 3.24, 56]} />
      </mesh>
      <mesh
        position={[0, FOUNTAIN_LAYOUT.bowl1.waterY + 0.015, 0]}
        rotation-x={-Math.PI / 2}
        material={mats.splashRing}
        raycast={NOOP_RAYCAST}
        renderOrder={5}
      >
        <ringGeometry args={[1.60, 2.08, 44]} />
      </mesh>
      <mesh
        position={[0, FOUNTAIN_LAYOUT.bowl2.waterY + 0.014, 0]}
        rotation-x={-Math.PI / 2}
        material={mats.splashRing}
        raycast={NOOP_RAYCAST}
        renderOrder={5}
      >
        <ringGeometry args={[0.84, 1.24, 36]} />
      </mesh>

      {/* Layer 5A: 3-Layer Grand Continuous Parabolic Water Jets */}
      <mesh
        geometry={geos.allJets}
        material={mats.jetStream}
        raycast={NOOP_RAYCAST}
        renderOrder={6}
      />

      {/* Layer 5B: Fine GPU-Driven Glistening Sparkle Spray Droplets */}
      <points
        geometry={geos.sprayParticles}
        material={mats.sprayPoints}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
        renderOrder={7}
      />
    </group>
  );
}
