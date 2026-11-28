"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { type FloralPlacement, LushFloralBatch } from "@/world/materials/LushFloralBatch";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";
import {
  createConcertGrandPianoGeometries,
  getConcertPianoTextures,
  PIANO_LID_HINGE_X,
  PIANO_LID_HINGE_Y,
  PIANO_LID_OPEN_ANGLE,
  PIANO_PODIUM_HEIGHT,
} from "@/world/stage/grandPianoGeometry";

interface ConcertGrandPianoProps {
  position: [number, number, number];
  wireframe: boolean;
  pianoPulse: number;
  trackLabel: string;
  onActivate: () => void;
}

const NOOP_RAYCAST = () => null;
const dummyMist = new THREE.Object3D();

/**
 * Glossy White Concert Grand Piano on a 2-tier circular white podium with matching tufted bench,
 * sculpted 3D pastel hydrangea/rose floral arrangements & subtle low-lying stage mist.
 * Oriented in authentic 3/4 showcase perspective (bench/keys front-left, sweeping S-curve &
 * open lid revealing the gilded cast-iron harp & strings toward front-right).
 */
export function ConcertGrandPiano({
  position,
  wireframe,
  pianoPulse,
  trackLabel,
  onActivate,
}: ConcertGrandPianoProps) {
  const lidGroupRef = useRef<THREE.Group>(null);
  const mistInstRef = useRef<THREE.InstancedMesh>(null);
  const pulseTimerRef = useRef(0);

  const {
    carraraMarbleMap,
    carraraNormalMap,
    carraraRoughnessMap,
    metalRoughnessMap,
    metalNormalMap,
    mistCloudMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const { spruceMap, sheetMusicMap } = useMemo(() => getConcertPianoTextures(), []);
  const geos = useMemo(() => createConcertGrandPianoGeometries(), []);

  const mistGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      mistGeo.dispose();
    };
  }, [geos, mistGeo]);

  useEffect(() => {
    if (pianoPulse > 0) {
      pulseTimerRef.current = 1.0;
    }
  }, [pianoPulse]);

  // Organic PIANO HOUSE inspired 3D hydrangea & rose clusters hugging the 2-tier podium rim & behind bench
  const pianoFlorals = useMemo<FloralPlacement[]>(
    () => [
      // Front-right lush hydrangea & rose foreground cluster (facing audience)
      { x: 0.72, y: 0.17, z: 1.78, s: 0.48, ry: 0.5, variant: "hydrangea" },
      { x: 1.24, y: 0.15, z: 1.48, s: 0.42, ry: 1.4, variant: "rose" },
      { x: 0.16, y: 0.16, z: 1.94, s: 0.38, ry: 2.2, variant: "rose" },
      // Front-left lush cluster flanking the bench steps
      { x: -1.38, y: 0.18, z: 1.44, s: 0.5, ry: 0.9, variant: "hydrangea" },
      { x: -1.78, y: 0.15, z: 0.92, s: 0.4, ry: 2.5, variant: "rose" },
      // Elevated accent bouquet on the upper tier behind the bench (matches PIANO HOUSE left floral stack)
      { x: -1.42, y: PIANO_PODIUM_HEIGHT + 0.18, z: 0.18, s: 0.44, ry: 1.8, variant: "hydrangea" },
      { x: -1.52, y: PIANO_PODIUM_HEIGHT + 0.14, z: -0.32, s: 0.34, ry: 0.4, variant: "rose" },
      // Subtle right-tail floral accent on podium step
      { x: 1.74, y: 0.15, z: 0.58, s: 0.38, ry: 3.1, variant: "hydrangea" },
    ],
    [],
  );

  // Soft swirling low dry-ice floor mist ring hugging the podium steps
  const mistSeeds = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const ang = (i / 10) * Math.PI * 2 + 0.3;
        const rad = 1.65 + (i % 3) * 0.34;
        return {
          bx: Math.cos(ang) * rad,
          by: 0.045 + (i % 2) * 0.035,
          bz: Math.sin(ang) * rad,
          scale: 1.65 + (i % 3) * 0.45,
          speed: 0.25 + (i % 4) * 0.06,
          phase: i * 1.15,
        };
      }),
    [],
  );

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (pulseTimerRef.current > 0) {
      pulseTimerRef.current = Math.max(0, pulseTimerRef.current - delta * 1.6);
      if (lidGroupRef.current) {
        // Gentle celebratory resonance shimmer on click without breaking the prop stick contact
        lidGroupRef.current.rotation.z =
          PIANO_LID_OPEN_ANGLE + Math.sin(pulseTimerRef.current * Math.PI) * 0.018;
      }
    }

    const inst = mistInstRef.current;
    if (inst && !wireframe) {
      for (let i = 0; i < mistSeeds.length; i++) {
        const m = mistSeeds[i];
        dummyMist.position.set(
          m.bx + Math.sin(t * m.speed + m.phase) * 0.24,
          m.by,
          m.bz + Math.cos(t * m.speed * 0.8 + m.phase) * 0.24,
        );
        dummyMist.rotation.set(0, t * 0.08 * (i % 2 === 0 ? 1 : -1) + m.phase, 0);
        dummyMist.scale.setScalar(m.scale);
        dummyMist.updateMatrix();
        inst.setMatrixAt(i, dummyMist.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group position={position}>
      {/* Interactive Click & Hover Hitbox */}
      <mesh
        position={[0, 1.15, 0.15]}
        onClick={(e) => {
          if (e.delta > 6 || liveTourState.isDraggingLook) return;
          e.stopPropagation();
          onActivate();
        }}
        onPointerOver={(e) => {
          if (liveTourState.isDraggingLook) return;
          e.stopPropagation();
          useWeddingStore
            .getState()
            .setHoveredLabel(`Đàn Dương Cầm Hoàng Gia (${trackLabel}) • Click bật / đổi nhạc cưới`);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          useWeddingStore.getState().setHoveredLabel(null);
          document.body.style.cursor = "grab";
        }}
      >
        <cylinderGeometry args={[2.0, 2.1, 2.3, 14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* 1. 2-Tier Circular White Podium (PIANO HOUSE signature stage) */}
      <mesh geometry={geos.podiumGeo} receiveShadow castShadow raycast={NOOP_RAYCAST}>
        <meshPhysicalMaterial
          map={carraraMarbleMap}
          normalMap={carraraNormalMap}
          normalScale={[0.16, 0.16]}
          roughnessMap={carraraRoughnessMap}
          color="#fbfcfe"
          roughness={0.28}
          metalness={0.02}
          clearcoat={0.78}
          clearcoatRoughness={0.08}
          envMapIntensity={1.25}
          vertexColors
          wireframe={wireframe}
        />
      </mesh>
      <mesh geometry={geos.podiumTrimGeo} raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          color="#e4c274"
          metalness={0.95}
          roughness={0.28}
          roughnessMap={metalRoughnessMap}
          normalMap={metalNormalMap}
          envMapIntensity={1.55}
        />
      </mesh>

      {/* 2. Authentic 3/4 Concert Grand Piano Assembly seated flush on Upper Podium Tier */}
      {/* rotation-y = -0.44 matches PIANO HOUSE 3/4 view: bench/88-key keyboard front-left, S-curve & open lid front-right */}
      <group position={[0.02, PIANO_PODIUM_HEIGHT, -0.06]} rotation-y={-0.44}>
        {/* Main Glossy White Lacquered Piano Body, Legs, Cheek Blocks, Fallboard, Music Desk & Bench Frame */}
        <mesh geometry={geos.whiteLacquerGeo} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#fafcff"
            emissive="#eef3fb"
            emissiveIntensity={0.07}
            roughness={0.065}
            metalness={0.02}
            clearcoat={1.0}
            clearcoatRoughness={0.022}
            reflectivity={0.98}
            envMapIntensity={1.75}
            vertexColors
            wireframe={wireframe}
          />
        </mesh>

        {/* Curved S-Shape Grand Piano Lid hinged along Bass Spine (-X) opening toward Audience (+X) */}
        <group
          ref={lidGroupRef}
          position={[PIANO_LID_HINGE_X, PIANO_LID_HINGE_Y, 0]}
          rotation-z={PIANO_LID_OPEN_ANGLE}
        >
          <mesh geometry={geos.lidWhiteGeo} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <meshPhysicalMaterial
              color="#fbfdff"
              emissive="#f1f5fc"
              emissiveIntensity={0.11}
              roughness={0.055}
              metalness={0.02}
              clearcoat={1.0}
              clearcoatRoughness={0.02}
              reflectivity={0.99}
              envMapIntensity={1.9}
              wireframe={wireframe}
            />
          </mesh>
        </group>

        {/* Sitka Spruce Warm Acoustic Soundboard inside Open Cavity */}
        <mesh geometry={geos.soundboardGeo} receiveShadow raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            map={spruceMap}
            color="#e7c288"
            roughness={0.34}
            metalness={0.04}
            envMapIntensity={0.9}
            wireframe={wireframe}
          />
        </mesh>

        {/* Gilded Cast-Iron Harp Plate, Soundhole Rim & Tension Struts */}
        <mesh geometry={geos.harpGoldGeo} receiveShadow raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            color="#d8b25a"
            metalness={0.92}
            roughness={0.26}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.65}
            vertexColors
            wireframe={wireframe}
          />
        </mesh>

        {/* Steel Treble Strings & Tuning Pins */}
        <mesh geometry={geos.stringMetalGeo} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            color="#e2e8f0"
            metalness={0.96}
            roughness={0.18}
            envMapIntensity={1.8}
          />
        </mesh>

        {/* Overstrung Warm Copper-Bronze Bass Strings */}
        <mesh geometry={geos.bassCopperStringGeo} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            color="#c9844b"
            metalness={0.94}
            roughness={0.24}
            envMapIntensity={1.6}
          />
        </mesh>

        {/* Solid Brass Hardware: 3 Pedals, Casters, Hinges, Prop Tip, Bench Ferrules & Knobs */}
        <mesh geometry={geos.brassHardwareGeo} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            color="#e5c068"
            metalness={0.96}
            roughness={0.2}
            roughnessMap={metalRoughnessMap}
            normalMap={metalNormalMap}
            envMapIntensity={1.75}
          />
        </mesh>

        {/* 52 Ivory-White Piano Keys with Crisp Inter-Key Shadow Grooves */}
        <mesh geometry={geos.whiteKeysGeo} receiveShadow raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#fffdf8"
            roughness={0.16}
            metalness={0.0}
            clearcoat={0.75}
            clearcoatRoughness={0.08}
            vertexColors
            wireframe={wireframe}
          />
        </mesh>

        {/* 36 Raised Ebony-Black Sharp/Flat Keys */}
        <mesh geometry={geos.blackKeysGeo} castShadow raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#15171c"
            roughness={0.24}
            metalness={0.04}
            clearcoat={0.45}
            clearcoatRoughness={0.18}
            vertexColors
            wireframe={wireframe}
          />
        </mesh>

        {/* Classic Crimson Velvet Nameboard Felt Strip */}
        <mesh geometry={geos.redFeltGeo} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial color="#8f182c" roughness={0.92} metalness={0.0} />
        </mesh>

        {/* Open Double-Page Classical Wedding Sheet Music */}
        <mesh geometry={geos.sheetMusicGeo} raycast={NOOP_RAYCAST}>
          <meshStandardMaterial
            map={sheetMusicMap}
            color="#fffdf8"
            roughness={0.76}
            metalness={0.0}
          />
        </mesh>

        {/* Matching Tufted Quilted Ivory Leather Piano Bench Cushion */}
        <mesh geometry={geos.cushionGeo} castShadow receiveShadow raycast={NOOP_RAYCAST}>
          <meshPhysicalMaterial
            color="#f8f6f2"
            roughness={0.42}
            metalness={0.0}
            sheen={0.55}
            sheenRoughness={0.5}
            sheenColor="#ffffff"
            vertexColors
            wireframe={wireframe}
          />
        </mesh>
      </group>

      {/* 3. Sculpted 3D Pastel Blue, Pink & White Hydrangea / Rose Floral Arrangements */}
      <LushFloralBatch items={pianoFlorals} wireframe={wireframe} withFairyLights={false} castShadows={false} />

      {/* 4. Subtle Dreamy Dry-Ice Mist Curling Softly around the White Podium Steps */}
      {!wireframe && (
        <instancedMesh
          ref={mistInstRef}
          args={[mistGeo, undefined, mistSeeds.length]}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
          renderOrder={2}
        >
          <meshBasicMaterial
            map={mistCloudMap}
            color="#eef6ff"
            transparent
            opacity={0.26}
            depthWrite={false}
          />
        </instancedMesh>
      )}
    </group>
  );
}
