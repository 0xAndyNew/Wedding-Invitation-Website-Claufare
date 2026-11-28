"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import {
  cycleWeddingTrack,
  getCurrentTrackName,
  playCelebrationChime,
  playClickChime,
  playPianoFlourish,
  syncAmbientMusic,
} from "@/audio/weddingSound";
import { HOTSPOTS, safeTextureUrl } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import {
  HurricaneCandleBatch,
  type HurricaneCandlePlacement,
} from "@/world/materials/HurricaneCandleBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import { ConcertGrandPiano } from "@/world/stage/ConcertGrandPiano";
import { EuropeanCandelabraBatch } from "@/world/stage/EuropeanCandelabraBatch";
import { RoyalChampagneTower } from "@/world/stage/RoyalChampagneTower";
import { applyStageCeilingSpotlight } from "@/world/stage/StageCeilingSpotlights";
import { WeddingCake3D } from "@/world/stage/WeddingCake3D";
import { StageDecorAndStations } from "@/world/zones/StageDecorAndStations";

interface ZoneProps {
  wireframe: boolean;
}

const STAGE_DECK_Y = 1.36;
const NOOP_RAYCAST = () => null;

const PALACE_BAYS = [
  { x: -22.6, w: 3.8, h: 6.4, tone: "#f7f1e6" },
  { x: -17.6, w: 5.8, h: 7.5, tone: "#f4ecdf" },
  { x: -12.0, w: 4.4, h: 7.9, tone: "#f7f1e6" },
  { x: -6.8,  w: 4.8, h: 8.6, tone: "#f1e8d9" },
  { x: 0,     w: 8.2, h: 9.2, tone: "#faf5ec" },
  { x: 6.8,   w: 4.8, h: 8.6, tone: "#f1e8d9" },
  { x: 12.0,  w: 4.4, h: 7.9, tone: "#f7f1e6" },
  { x: 17.6,  w: 5.8, h: 7.5, tone: "#f4ecdf" },
  { x: 22.6,  w: 3.8, h: 6.4, tone: "#f7f1e6" },
];

const CHANDELIER_X_LIST = [-15.0, -6.8, 6.8, 15.0];
const CANDELABRA_X_LIST = [-20.5, -14.6, -9.5, -4.1, 4.1, 9.5, 14.6, 20.5];
const CANDELABRA_POSITIONS: [number, number, number][] = CANDELABRA_X_LIST.map((cx) => [
  cx,
  STAGE_DECK_Y,
  -0.65,
]);

export function StageZone({ wireframe }: ZoneProps) {
  const [pianoPulse, setPianoPulse] = useState(0);
  const [pianoTrackLabel, setPianoTrackLabel] = useState(() => getCurrentTrackName());

  const archColInstRef = useRef<THREE.InstancedMesh>(null);

  const info = useWeddingStore((s) => s.siteData.info);
  const [coupleStageTex, leftWingTex, rightWingTex] = useTexture([
    safeTextureUrl(info.couplePortraitUrl, "/assets/07-couple-portrait-sample.jpg"),
    safeTextureUrl(info.stageLeftWingUrl, "/assets/05-mirror-aisle-and-stage.jpg"),
    safeTextureUrl(info.stageRightWingUrl, "/assets/01-arch-gate-pastel-blue.jpg"),
  ]);

  useEffect(() => {
    [coupleStageTex, leftWingTex, rightWingTex].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [coupleStageTex, leftWingTex, rightWingTex]);

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    carraraAoMap,
    pleatedSilkMap,
    pleatedSilkNormalMap,
    metalRoughnessMap,
    metalNormalMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const coupleHs = HOTSPOTS.find((h) => h.id === "hs-couple-stage")!;
  const cakeHs = HOTSPOTS.find((h) => h.id === "hs-wedding-cake")!;
  const champagneHs = HOTSPOTS.find((h) => h.id === "hs-champagne-tower")!;
  const galleryHs = HOTSPOTS.find((h) => h.id === "hs-photo-easel")!;

  const { columnTransforms, stageFrontCandles, cakeCandles } = useMemo(() => {
    const cols: { x: number; y: number; z: number; sy: number }[] = [];
    const frontHurricanes: HurricaneCandlePlacement[] = [];

    PALACE_BAYS.forEach((bay) => {
      [-bay.w / 2, bay.w / 2].forEach((dx) => {
        cols.push({
          x: bay.x + dx,
          y: STAGE_DECK_Y + bay.h / 2,
          z: -2.1,
          sy: bay.h,
        });
      });
    });

    let edgeIdx = 0;
    for (let hx = -21.8; hx <= 21.8; hx += 0.82) {
      if (Math.abs(hx) < 4.5) continue;
      if (Math.round(hx) % 3 === 0) {
        const isTall = edgeIdx % 2 === 0;
        frontHurricanes.push({
          x: hx,
          y: STAGE_DECK_Y,
          z: 2.86,
          glassR: isTall ? 0.084 : 0.076,
          glassH: isTall ? 0.38 : 0.29,
          waxH: isTall ? 0.28 : 0.21,
        });
        edgeIdx++;
      }
    }

    // 7 Staggered-Height Crystal Hurricane Candles framing the 5-Tier Wedding Cake
    // Seated cleanly on the outer silver rim of the round cake table (r = 1.01..1.05m, clear of r = 0.86m cake drum)
    const cakeCenterX = 6.8;
    const cakeCenterZ = 1.15;
    const cakeTopY = STAGE_DECK_Y + 1.195;
    const cakeRingSpecs: { deg: number; r: number; glassR: number; glassH: number; waxH: number }[] = [
      { deg: -140, r: 1.03, glassR: 0.074, glassH: 0.38, waxH: 0.28 },
      { deg: -96, r: 1.02, glassR: 0.068, glassH: 0.29, waxH: 0.21 },
      { deg: -54, r: 1.04, glassR: 0.076, glassH: 0.4, waxH: 0.29 },
      { deg: -26, r: 1.01, glassR: 0.066, glassH: 0.26, waxH: 0.19 },
      { deg: 26, r: 1.02, glassR: 0.07, glassH: 0.31, waxH: 0.23 },
      { deg: 64, r: 1.04, glassR: 0.078, glassH: 0.42, waxH: 0.31 },
      { deg: 118, r: 1.03, glassR: 0.068, glassH: 0.28, waxH: 0.2 },
    ];
    const cakeHurricanes: HurricaneCandlePlacement[] = cakeRingSpecs.map((sp) => {
      const a = (sp.deg * Math.PI) / 180;
      return {
        x: cakeCenterX + Math.sin(a) * sp.r,
        y: cakeTopY,
        z: cakeCenterZ + Math.cos(a) * sp.r,
        glassR: sp.glassR,
        glassH: sp.glassH,
        waxH: sp.waxH,
      };
    });

    return {
      columnTransforms: cols,
      stageFrontCandles: frontHurricanes,
      cakeCandles: cakeHurricanes,
    };
  }, []);

  const geo = useMemo(
    () => ({
      archCol: new THREE.CylinderGeometry(0.24, 0.28, 1.0, 16),
    }),
    [],
  );

  const stepMaterials = useMemo(() => {
    const colors = ["#f8f3ea", "#faf6ee", "#f7f2e8", "#faf6ee"];
    return colors.map((col, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        map: carraraMarbleMap,
        normalMap: carraraNormalMap,
        normalScale: new THREE.Vector2(0.26, 0.26),
        roughnessMap: carraraRoughnessMap,
        aoMap: carraraAoMap,
        aoMapIntensity: 0.45,
        color: col,
        roughness: 0.44,
      });
      applyStageCeilingSpotlight(mat, {
        strength: 0.34,
        wrap: 0.26,
        cacheKeySuffix: `stage-step-${idx}`,
      });
      return mat;
    });
  }, [carraraMarbleMap, carraraNormalMap, carraraRoughnessMap, carraraAoMap]);

  useEffect(() => {
    stepMaterials.forEach((m) => {
      m.wireframe = wireframe;
    });
  }, [stepMaterials, wireframe]);

  useEffect(() => {
    return () => {
      stepMaterials.forEach((m) => m.dispose());
    };
  }, [stepMaterials]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    columnTransforms.forEach((c, idx) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, c.sy, 1);
      dummy.updateMatrix();
      archColInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });

    if (archColInstRef.current) {
      archColInstRef.current.instanceMatrix.needsUpdate = true;
      archColInstRef.current.computeBoundingSphere();
    }
  }, [columnTransforms]);

  const openPhotoGalleryFromWing = (sideX: number) => {
    const s = useWeddingStore.getState();
    playClickChime(s.soundEnabled);
    s.openHotspotModal(
      { kind: "photo_gallery" },
      {
        standPos: [sideX * 0.65, 3.1, -30.5],
        lookAt: [sideX, STAGE_DECK_Y + 3.2, -43.0],
      },
    );
  };

  const handlePianoClick = () => {
    const s = useWeddingStore.getState();
    if (!s.soundEnabled) {
      s.toggleSound();
      syncAmbientMusic(true);
    }
    const nextTrack = cycleWeddingTrack();
    setPianoTrackLabel(nextTrack);
    setPianoPulse((c) => c + 1);
    playPianoFlourish(true);
    s.triggerSparkleBurst();
    s.setHoveredLabel(`Đang phát: ${nextTrack} • Click để đổi bản nhạc cưới`);
  };

  return (
    <group position={[0, 0, -41.5]}>
      {/* Symmetric Corner Blossom Trees, Arch Fairy Lights, Step Candles & Wing Interactive Stations */}
      <StageDecorAndStations wireframe={wireframe} />
      {/* 1. ELEVATED 4-STEP WARM CREAM ITALIAN CALACATTA MARBLE STAGE (48m x 1.36m) */}
      {[
        { w: 48.0, d: 9.2, h: 0.34, y: 0.17, z: 1.9 },
        { w: 45.2, d: 8.1, h: 0.34, y: 0.51, z: 1.35 },
        { w: 42.4, d: 7.0, h: 0.34, y: 0.85, z: 0.8 },
        { w: 39.6, d: 5.9, h: 0.34, y: 1.19, z: 0.25 },
      ].map((step, sIdx) => (
        <group key={sIdx}>
          <mesh position={[0, step.y, step.z]} material={stepMaterials[sIdx]} receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[step.w, step.h, step.d]} />
          </mesh>
          {/* Brushed Champagne-Gold Architectural Step Trim */}
          <mesh position={[0, step.y + step.h * 0.42, step.z + step.d / 2 + 0.015]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[step.w - 0.4, 0.055]} />
            <meshStandardMaterial
              color="#e5c174"
              metalness={0.96}
              roughness={0.88}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.5}
            />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 0.68, 2.35]} receiveShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[4.6, 5.4, STAGE_DECK_Y, 32]} />
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.26, 0.26]}
          roughnessMap={carraraRoughnessMap}
          color="#faf6ee"
          roughness={0.42}
          wireframe={wireframe}
        />
      </mesh>
      <mesh position={[0, STAGE_DECK_Y + 0.014, 2.35]} rotation-x={-Math.PI / 2} raycast={NOOP_RAYCAST}>
        <ringGeometry args={[4.28, 4.48, 40]} />
        <meshStandardMaterial
          color="#e5c174"
          metalness={0.96}
          roughness={0.88}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          side={THREE.DoubleSide}
          envMapIntensity={1.5}
        />
      </mesh>

      {/* 2. 9-BAY NEOCLASSICAL WARM IVORY PLEATED SILK & GILDED ARCH BACKDROP */}
      {PALACE_BAYS.map((bay, idx) => {
        const archR = bay.w / 2;
        const archScaleY = idx === 4 ? 0.62 : 0.78;
        return (
          <group key={idx} position={[bay.x, STAGE_DECK_Y, -2.18]}>
            <mesh position={[0, bay.h / 2, 0]} receiveShadow raycast={NOOP_RAYCAST}>
              <planeGeometry args={[bay.w, bay.h]} />
              <meshStandardMaterial
                map={pleatedSilkMap}
                normalMap={pleatedSilkNormalMap}
                normalScale={[0.5, 0.5]}
                color={bay.tone}
                roughness={0.46}
                wireframe={wireframe}
              />
            </mesh>
            <mesh position={[0, bay.h, 0.02]} scale={[1, archScaleY, 1]} receiveShadow raycast={NOOP_RAYCAST}>
              <circleGeometry args={[archR, 28, 0, Math.PI]} />
              <meshStandardMaterial
                map={pleatedSilkMap}
                normalMap={pleatedSilkNormalMap}
                normalScale={[0.5, 0.5]}
                color={idx === 4 ? "#f7f1e5" : "#f2e9da"}
                roughness={0.46}
                wireframe={wireframe}
              />
            </mesh>
            {/* Continuous Sculpted Champagne-Gold Arch Moulding (no horizontal bar cutting the arch!) */}
            <mesh position={[0, bay.h, 0.09]} scale={[1, archScaleY, 1]} raycast={NOOP_RAYCAST}>
              <torusGeometry args={[archR, idx === 4 ? 0.16 : 0.12, 10, 36, Math.PI]} />
              <meshStandardMaterial
                color="#e2be70"
                metalness={0.95}
                roughness={0.84}
                roughnessMap={metalRoughnessMap}
                normalMap={metalNormalMap}
                envMapIntensity={1.55}
                wireframe={wireframe}
              />
            </mesh>
          </group>
        );
      })}

      <instancedMesh
        ref={archColInstRef}
        args={[geo.archCol, undefined, columnTransforms.length]}
        frustumCulled={false}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.32, 0.32]}
          roughnessMap={carraraRoughnessMap}
          color="#f4f1ea"
          roughness={1.0}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Photorealistic Crystal Hurricane Pillar Candles lining Stage Front Deck & Framing the Wedding Cake */}
      <HurricaneCandleBatch items={stageFrontCandles} wireframe={wireframe} />
      <HurricaneCandleBatch items={cakeCandles} wireframe={wireframe} />

      {/* 8 Museum-Grade European Baroque 5-Arm Champagne-Gold Floor Candelabras with Cut-Crystal Prisms & Animated Flames */}
      <EuropeanCandelabraBatch positions={CANDELABRA_POSITIONS} wireframe={wireframe} />

      {/* 4 Grand Hanging Warm Champagne-Crystal Stage Chandeliers */}
      {CHANDELIER_X_LIST.map((chX, chIdx) => (
        <group key={chIdx} position={[chX, 10.6, 0.4]}>
          <mesh position={[0, 1.62, 0]} raycast={NOOP_RAYCAST}>
            <cylinderGeometry args={[0.025, 0.025, 3.25, 8]} />
            <meshStandardMaterial
              color="#e5c278"
              metalness={0.96}
              roughness={0.86}
              roughnessMap={metalRoughnessMap}
              envMapIntensity={1.5}
            />
          </mesh>
          {[
            { r: 1.38, y: 0, h: 0.4 },
            { r: 0.96, y: -0.44, h: 0.36 },
            { r: 0.54, y: -0.84, h: 0.32 },
          ].map((tier, tIdx) => (
            <group key={tIdx}>
              <mesh position={[0, tier.y + tier.h / 2, 0]} rotation-x={Math.PI / 2} raycast={NOOP_RAYCAST}>
                <torusGeometry args={[tier.r, 0.03, 8, 32]} />
                <meshStandardMaterial
                  color="#e3be6d"
                  metalness={0.95}
                  roughness={0.35}
                  envMapIntensity={1.65}
                />
              </mesh>
              <mesh position={[0, tier.y, 0]} raycast={NOOP_RAYCAST}>
                <cylinderGeometry args={[tier.r, tier.r * 0.88, tier.h, 24, 1, true]} />
                <meshStandardMaterial
                  color={tIdx % 2 === 0 ? "#fffaf0" : "#fff5de"}
                  emissive="#ffdf94"
                  emissiveIntensity={0.52}
                  roughness={0.04}
                  metalness={0.0}
                  envMapIntensity={1.9}
                  transparent
                  opacity={0.72}
                  side={THREE.DoubleSide}
                  wireframe={wireframe}
                />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -1.16, 0]} raycast={NOOP_RAYCAST}>
            <octahedronGeometry args={[0.26, 0]} />
            <meshStandardMaterial
              color="#fffaf0"
              emissive="#ffe29c"
              emissiveIntensity={0.92}
              roughness={0.03}
              envMapIntensity={2.1}
            />
          </mesh>
        </group>
      ))}

      {/* 3. CENTER CATHEDRAL CROWN CREST + GIANT COUPLE LED SCREEN & ALTAR */}
      <group position={[0, STAGE_DECK_Y + 9.25, -1.42]}>
        <mesh raycast={NOOP_RAYCAST}>
          <torusGeometry args={[1.08, 0.065, 14, 40]} />
          <meshStandardMaterial
            color="#e2be70"
            metalness={0.96}
            roughness={0.84}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.55}
          />
        </mesh>
        <mesh rotation-x={Math.PI / 2} receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.02, 1.02, 0.05, 32]} />
          <meshStandardMaterial color="#faf6ee" roughness={0.22} />
        </mesh>
        <Text fontSize={0.58} color="#5c4318" anchorX="center" anchorY="middle" position={[0, 0, 0.04]}>
          {info.monogram}
        </Text>
      </group>

      <group position={[0, STAGE_DECK_Y + 3.55, -1.65]}>
        <mesh
          receiveShadow
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            playClickChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "couple_stage" },
              { standPos: coupleHs.cameraStandPos, lookAt: coupleHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel(
              "Đại Lễ Đường Chính • Click xem Gia đình hai bên & Gửi lời chúc RSVP",
            );
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <boxGeometry args={[6.95, 4.5, 0.14]} />
          <meshStandardMaterial
            color="#e2be70"
            metalness={0.95}
            roughness={0.84}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.5}
          />
        </mesh>
        <mesh position={[0, 0, 0.08]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[6.58, 4.14]} />
          <meshStandardMaterial
            map={coupleStageTex}
            emissiveMap={coupleStageTex}
            emissive="#fffbf0"
            emissiveIntensity={0.32}
            roughness={0.24}
            metalness={0.02}
          />
        </mesh>
        <Text position={[0, 2.94, 0.1]} fontSize={0.48} color="#5c4318" anchorX="center" anchorY="middle">
          {`${info.groomName}  &  ${info.brideName}`}
        </Text>
        <Text position={[0, 2.46, 0.1]} fontSize={0.2} color="#7c5618" anchorX="center" anchorY="middle">
          {info.stageDateBanner}
        </Text>
      </group>

      <mesh position={[0, STAGE_DECK_Y + 0.45, -1.15]} receiveShadow raycast={NOOP_RAYCAST}>
        <boxGeometry args={[5.5, 0.9, 0.96]} />
        <meshStandardMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          roughnessMap={carraraRoughnessMap}
          color="#f7f1e6"
          roughness={0.78}
          wireframe={wireframe}
        />
      </mesh>

      {/* 4. TWIN OUTER PANORAMA WEDDING LED SCREENS */}
      {[
        { x: -17.6, tex: leftWingTex, rotY: 0.12, title: "Màn Hình Panorama Cánh Trái • Click mở Album Ảnh HD" },
        { x: 17.6, tex: rightWingTex, rotY: -0.12, title: "Màn Hình Panorama Cánh Phải • Click mở Album Ảnh HD" },
      ].map((wing, wIdx) => (
        <group key={wIdx} position={[wing.x, STAGE_DECK_Y + 3.15, -1.45]} rotation-y={wing.rotY}>
          <mesh
            receiveShadow
            onClick={(e) => {
              if (e.delta > 6 || liveTourState.isDraggingLook) return;
              e.stopPropagation();
              openPhotoGalleryFromWing(wing.x);
            }}
            onPointerOver={(e) => {
              if (liveTourState.isDraggingLook) return;
              e.stopPropagation();
              useWeddingStore.getState().setHoveredLabel(wing.title);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              useWeddingStore.getState().setHoveredLabel(null);
              document.body.style.cursor = "grab";
            }}
          >
            <boxGeometry args={[4.88, 3.28, 0.12]} />
            <meshStandardMaterial
              color="#e2be70"
              metalness={0.95}
              roughness={0.84}
              roughnessMap={metalRoughnessMap}
              normalMap={metalNormalMap}
              envMapIntensity={1.5}
            />
          </mesh>
          <mesh position={[0, 0, 0.07]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[4.58, 2.98]} />
            <meshStandardMaterial
              map={wing.tex}
              emissiveMap={wing.tex}
              emissive="#fffbf0"
              emissiveIntensity={0.28}
              roughness={0.24}
              metalness={0.02}
            />
          </mesh>
          <Text position={[0, 1.92, 0.08]} fontSize={0.22} color="#5c4318" anchorX="center" anchorY="middle">
            {wIdx === 0 ? info.stageLeftWingTitle : info.stageRightWingTitle}
          </Text>
        </group>
      ))}

      {/* 5. LEFT SYMPHONY WING: SCULPTED GLOSSY-WHITE CONCERT GRAND PIANO ON 2-TIER PODIUM */}
      <ConcertGrandPiano
        position={[-12.0, STAGE_DECK_Y, 0.85]}
        wireframe={wireframe}
        pianoPulse={pianoPulse}
        trackLabel={pianoTrackLabel}
        onActivate={handlePianoClick}
      />

      {/* 6. RIGHT SYMPHONY WING: CLASSICAL ROYAL CONCERT HARP */}
      <group position={[12.0, STAGE_DECK_Y, 0.85]} rotation-y={-0.38}>
        <mesh position={[0, 0.16, 0]} receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.62, 0.72, 0.32, 18]} />
          <meshStandardMaterial
            map={carraraMarbleMap}
            normalMap={carraraNormalMap}
            roughnessMap={carraraRoughnessMap}
            color="#f4f1ea"
            roughness={1.0}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[-0.38, 1.32, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.055, 0.065, 2.15, 12]} />
          <meshStandardMaterial
            color="#e5c178"
            metalness={0.96}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.45}
          />
        </mesh>
        <mesh position={[0.24, 1.18, 0]} rotation-z={0.42} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.22, 2.05, 0.28]} />
          <meshStandardMaterial color="#f5f8fc" roughness={0.1} wireframe={wireframe} />
        </mesh>
        <mesh position={[0.02, 2.22, 0]} rotation-z={-0.25} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[1.05, 0.12, 0.1]} />
          <meshStandardMaterial
            color="#e5c178"
            metalness={0.96}
            roughness={0.88}
            roughnessMap={metalRoughnessMap}
            envMapIntensity={1.4}
          />
        </mesh>
        <mesh position={[-0.08, 1.35, 0]} rotation-z={0.2} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.55, 1.65]} />
          <meshBasicMaterial color="#e0f2fe" transparent opacity={0.55} side={THREE.DoubleSide} wireframe />
        </mesh>
      </group>

      {/* Interactive Piano Music Beacon */}
      <HotspotMarker3D
        position={[-12.0, STAGE_DECK_Y + 2.95, 0.85]}
        label="Đàn Dương Cầm Hoàng Gia"
        badgeText="BẬT / ĐỔI NHẠC CƯỚI"
        accentColor="#38bdf8"
        scale={0.96}
        onActivate={handlePianoClick}
      />

      {/* 7. LEFT CEREMONY WING: 55-GLASS LEAD-CRYSTAL CHAMPAGNE TOWER WITH VOLUMETRIC DRY-ICE SMOKE */}
      <RoyalChampagneTower
        position={[-6.8, STAGE_DECK_Y, 1.15]}
        wireframe={wireframe}
        onActivate={() => {
          const s = useWeddingStore.getState();
          s.triggerSparkleBurst();
          playCelebrationChime(s.soundEnabled);
          s.openHotspotModal(
            { kind: "champagne_tower" },
            { standPos: champagneHs.cameraStandPos, lookAt: champagneHs.lookAtTarget },
          );
        }}
      />

      {/* 8. RIGHT CEREMONY WING: 5-TIER COUTURE BUTTERCREAM & BLUSH ROSE WEDDING CAKE */}
      <group position={[6.8, STAGE_DECK_Y, 1.15]}>
        <mesh
          position={[0, 1.65, 0]}
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            s.triggerSparkleBurst();
            playCelebrationChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "wedding_cake" },
              { standPos: cakeHs.cameraStandPos, lookAt: cakeHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel(
              "Tháp Bánh Cưới 5 Tầng • Click xem ý nghĩa & Tung pháo sáng chúc mừng",
            );
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <cylinderGeometry args={[1.28, 1.28, 3.3, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <mesh position={[0, 0.58, 0]} receiveShadow raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.16, 1.26, 1.16, 26]} />
          <meshStandardMaterial
            map={pleatedSilkMap}
            normalMap={pleatedSilkNormalMap}
            normalScale={[0.45, 0.45]}
            color="#f5f8fc"
            roughness={0.44}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 1.17, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[1.18, 1.18, 0.05, 26]} />
          <meshStandardMaterial
            color="#e6ecf2"
            metalness={0.96}
            roughness={0.86}
            roughnessMap={metalRoughnessMap}
            envMapIntensity={1.4}
          />
        </mesh>

        <WeddingCake3D position={[0, 1.195, 0]} rotationY={-0.24} wireframe={wireframe} />
      </group>

      {/* 9. INTERACTIVE STAGE HOTSPOT BEACONS */}
      <HotspotMarker3D
        position={[-17.6, STAGE_DECK_Y + 5.35, -1.35]}
        label="Màn Hình Panorama Trái"
        badgeText="XEM ALBUM ẢNH HD"
        accentColor="#38bdf8"
        scale={1.06}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "photo_gallery" },
            { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[-6.8, STAGE_DECK_Y + 3.65, 1.15]}
        label="Tháp Rượu Champagne 55 Ly"
        badgeText="NGHI THỨC RÓT RƯỢU"
        accentColor="#f59e0b"
        scale={1.14}
        onActivate={() => {
          const s = useWeddingStore.getState();
          s.triggerSparkleBurst();
          playCelebrationChime(s.soundEnabled);
          s.openHotspotModal(
            { kind: "champagne_tower" },
            { standPos: champagneHs.cameraStandPos, lookAt: champagneHs.lookAtTarget },
          );
        }}
      />
      <HotspotMarker3D
        position={[0, STAGE_DECK_Y + 6.95, -1.45]}
        label="Đại Lễ Đường • Gửi Lời Chúc"
        badgeText="GIA ĐÌNH • SỔ LƯU BÚT RSVP"
        accentColor="#0284c7"
        scale={1.26}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "couple_stage" },
            { standPos: coupleHs.cameraStandPos, lookAt: coupleHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[6.8, STAGE_DECK_Y + 3.85, 1.15]}
        label="Tháp Bánh Cưới 5 Tầng"
        badgeText="CLICK CHÚC PHÚC"
        accentColor="#38bdf8"
        scale={1.14}
        onActivate={() => {
          const s = useWeddingStore.getState();
          s.triggerSparkleBurst();
          playCelebrationChime(s.soundEnabled);
          s.openHotspotModal(
            { kind: "wedding_cake" },
            { standPos: cakeHs.cameraStandPos, lookAt: cakeHs.lookAtTarget },
          );
        }}
      />
      <HotspotMarker3D
        position={[17.6, STAGE_DECK_Y + 5.35, -1.35]}
        label="Màn Hình Panorama Phải"
        badgeText="XEM ALBUM ẢNH HD"
        accentColor="#38bdf8"
        scale={1.06}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "photo_gallery" },
            { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
          )
        }
      />
    </group>
  );
}
