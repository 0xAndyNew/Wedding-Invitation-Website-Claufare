"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS } from "@/data/weddingData";
import { liveTourState, useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";
import { getWeddingProceduralTextures } from "@/world/materials/proceduralWeddingTextures";

interface ZoneProps {
  wireframe: boolean;
}

const ARCH_ANGLES = Array.from({ length: 19 }, (_, i) => (Math.PI * i) / 18);
const tmpGiftScale = new THREE.Vector3(1, 1, 1);
const NOOP_RAYCAST = () => null;

export function EntranceZone({ wireframe }: ZoneProps) {
  const giftHoveredRef = useRef(false);
  const giftBoxGroupRef = useRef<THREE.Group>(null);
  const giftBoxMatRef = useRef<THREE.MeshPhysicalMaterial>(null);

  const archBlueInstRef = useRef<THREE.InstancedMesh>(null);
  const archWhiteInstRef = useRef<THREE.InstancedMesh>(null);

  const [welcomeTex, coupleTex] = useTexture([
    "/assets/01b-welcome-sign-board.png",
    "/assets/07-couple-portrait-sample.jpg",
  ]);

  const {
    hydrangeaBlueMap,
    whiteRoseBabyMap,
    floralBumpMap,
    carraraMarbleMap,
    pleatedSilkMap,
    pleatedSilkBumpMap,
  } = useMemo(() => getWeddingProceduralTextures(), []);

  const { bluePuffs, whitePuffs, puffGeo } = useMemo(() => {
    const blues: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
    const whites: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];

    // Multi-layered Hydrangea, White Rose & Baby's Breath Billows along the Grand Arch
    ARCH_ANGLES.forEach((ang, idx) => {
      const rx = Math.cos(ang) * 3.38;
      const ry = 2.85 + Math.sin(ang) * 2.98;
      const isBlue = idx % 2 === 0;
      const main = { x: rx, y: ry, z: 0.15, sx: 0.62, sy: 0.54, sz: 0.56 };
      const inner = { x: rx * 0.91, y: ry - 0.16, z: 0.36, sx: 0.44, sy: 0.4, sz: 0.42 };
      const back = { x: rx * 1.03, y: ry + 0.1, z: -0.14, sx: 0.5, sy: 0.46, sz: 0.46 };

      if (isBlue) {
        blues.push(main, back);
        whites.push(inner);
      } else {
        whites.push(main, back);
        blues.push(inner);
      }
    });

    // Lower Cascading Floral Pillar Sides & Base Mounds
    [-3.38, 3.38].forEach((xSide, sideIdx) => {
      [0.62, 1.18, 1.74, 2.32].forEach((yPos, yIdx) => {
        const main = { x: xSide, y: yPos, z: 0.16, sx: 0.58, sy: 0.5, sz: 0.54 };
        const sub = {
          x: xSide + (xSide < 0 ? 0.25 : -0.25),
          y: yPos + 0.12,
          z: 0.36,
          sx: 0.4,
          sy: 0.36,
          sz: 0.38,
        };
        if ((sideIdx + yIdx) % 2 === 0) {
          blues.push(main);
          whites.push(sub);
        } else {
          whites.push(main);
          blues.push(sub);
        }
      });
      // Lush Floral Cascade at Plinth Foot
      blues.push({ x: xSide + (xSide < 0 ? -0.45 : 0.45), y: 0.34, z: 0.42, sx: 0.52, sy: 0.38, sz: 0.48 });
      whites.push({ x: xSide, y: 0.38, z: 0.58, sx: 0.44, sy: 0.34, sz: 0.42 });
    });

    // Reception Table & Easel Accent Bouquets
    blues.push({ x: 3.25, y: 1.15, z: 1.54, sx: 0.32, sy: 0.26, sz: 0.3 });
    whites.push({ x: 3.48, y: 1.12, z: 1.62, sx: 0.26, sy: 0.22, sz: 0.26 });
    blues.push({ x: -3.75, y: 2.22, z: 1.28, sx: 0.26, sy: 0.2, sz: 0.22 });
    whites.push({ x: -5.6, y: 2.16, z: 1.78, sx: 0.28, sy: 0.2, sz: 0.22 });

    return {
      bluePuffs: blues,
      whitePuffs: whites,
      puffGeo: new THREE.SphereGeometry(1.0, 14, 12),
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    bluePuffs.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(idx * 0.4, idx * 0.85, idx * 0.2);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      archBlueInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    whitePuffs.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(idx * 0.5, idx * 0.7, idx * 0.25);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      archWhiteInstRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    [archBlueInstRef.current, archWhiteInstRef.current].forEach((inst) => {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    });
  }, [bluePuffs, whitePuffs]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (giftBoxGroupRef.current) {
      const targetScale = giftHoveredRef.current ? 1.08 : 1.0;
      tmpGiftScale.setScalar(targetScale);
      giftBoxGroupRef.current.scale.lerp(tmpGiftScale, 1 - Math.exp(-8 * delta));
      giftBoxGroupRef.current.rotation.y = Math.sin(t * 1.2) * 0.06 - 0.35;
    }
    if (giftBoxMatRef.current) {
      giftBoxMatRef.current.emissiveIntensity = THREE.MathUtils.damp(
        giftBoxMatRef.current.emissiveIntensity,
        giftHoveredRef.current ? 0.55 : 0.18,
        8,
        delta,
      );
    }
  });

  const welcomeHs = HOTSPOTS.find((h) => h.id === "hs-welcome-arch")!;
  const galleryHs = HOTSPOTS.find((h) => h.id === "hs-photo-easel")!;
  const giftHs = HOTSPOTS.find((h) => h.id === "hs-gift-qr-box")!;

  return (
    <group position={[0, 0, 36.0]}>
      {/* Sculpted Calacatta Marble Arch Plinths + Romantic Sheer White Silk Drapes */}
      {[-3.38, 3.38].map((x, idx) => (
        <group key={idx} position={[x, 0, 0.15]}>
          <mesh position={[0, 0.32, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.98, 0.64, 0.98]} />
            <meshStandardMaterial
              map={carraraMarbleMap}
              color="#ffffff"
              roughness={0.2}
              wireframe={wireframe}
            />
          </mesh>
          {/* Flowing Sheer Chiffon Silk Curtain tied back along the Floral Arch */}
          <mesh
            position={[x < 0 ? 0.32 : -0.32, 2.35, -0.06]}
            rotation-z={x < 0 ? -0.14 : 0.14}
            raycast={NOOP_RAYCAST}
          >
            <cylinderGeometry args={[0.16, 0.32, 3.8, 12]} />
            <meshStandardMaterial
              map={pleatedSilkMap}
              bumpMap={pleatedSilkBumpMap}
              bumpScale={0.02}
              color="#ffffff"
              transparent
              opacity={0.86}
              roughness={0.35}
              wireframe={wireframe}
            />
          </mesh>
        </group>
      ))}

      {/* Multi-Layered Textured Hydrangea & White Rose Floral Archway (2 Draw Calls!) */}
      <instancedMesh
        ref={archBlueInstRef}
        args={[puffGeo, undefined, bluePuffs.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={hydrangeaBlueMap}
          bumpMap={floralBumpMap}
          bumpScale={0.04}
          color="#e4f4ff"
          roughness={0.58}
          wireframe={wireframe}
        />
      </instancedMesh>
      <instancedMesh
        ref={archWhiteInstRef}
        args={[puffGeo, undefined, whitePuffs.length]}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          map={whiteRoseBabyMap}
          bumpMap={floralBumpMap}
          bumpScale={0.04}
          color="#ffffff"
          roughness={0.56}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Brushed-Silver Circular Monogram Crest "H & M" (Double-sided!) */}
      <group position={[0, 4.88, 0.3]}>
        <mesh
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            playClickChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "welcome_info" },
              { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel("Cổng Hoa H & M • Click xem Thông tin & Lịch trình");
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
          rotation-x={Math.PI / 2}
        >
          <cylinderGeometry args={[0.74, 0.74, 0.08, 28]} />
          <meshPhysicalMaterial color="#f5fbff" roughness={0.18} clearcoat={0.8} />
        </mesh>
        <mesh raycast={NOOP_RAYCAST}>
          <torusGeometry args={[0.76, 0.045, 14, 40]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.16} />
        </mesh>
        <Text fontSize={0.4} color="#1e3a5f" anchorX="center" anchorY="middle" position={[0, 0, 0.05]}>
          H & M
        </Text>
        <Text
          fontSize={0.4}
          color="#1e3a5f"
          anchorX="center"
          anchorY="middle"
          position={[0, 0, -0.05]}
          rotation-y={Math.PI}
        >
          H & M
        </Text>
      </group>

      {/* Left 1: Welcome Sign Easel */}
      <group position={[-3.75, 0, 1.25]} rotation-y={0.26}>
        <mesh position={[-0.36, 1.05, -0.1]} rotation-z={-0.08} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.028, 0.028, 2.15, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.18} />
        </mesh>
        <mesh position={[0.36, 1.05, -0.1]} rotation-z={0.08} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.028, 0.028, 2.15, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.18} />
        </mesh>
        <mesh position={[0, 1.02, -0.4]} rotation-x={0.26} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.028, 0.028, 2.15, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.18} />
        </mesh>
        <mesh
          position={[0, 1.42, 0]}
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            playClickChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "welcome_info" },
              { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel("Bảng Đón Khách • Xem lịch trình & Google Maps");
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <boxGeometry args={[1.06, 1.48, 0.055]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.65} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.42, 0.032]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.98, 1.38]} />
          <meshBasicMaterial map={welcomeTex} />
        </mesh>
      </group>

      {/* Left 2: Pre-Wedding Portrait Gallery Easel */}
      <group position={[-5.6, 0, 1.75]} rotation-y={0.34}>
        <mesh position={[0, 0.72, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.1, 0.28, 1.44, 16]} />
          <meshStandardMaterial
            map={carraraMarbleMap}
            color="#ffffff"
            roughness={0.22}
            wireframe={wireframe}
          />
        </mesh>
        <mesh
          position={[0, 1.58, 0]}
          onClick={(e) => {
            if (e.delta > 6 || liveTourState.isDraggingLook) return;
            e.stopPropagation();
            const s = useWeddingStore.getState();
            playClickChime(s.soundEnabled);
            s.openHotspotModal(
              { kind: "photo_gallery" },
              { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
            );
          }}
          onPointerOver={(e) => {
            if (liveTourState.isDraggingLook) return;
            e.stopPropagation();
            useWeddingStore.getState().setHoveredLabel("Khung Ảnh Cưới • Click mở Album ảnh HD");
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            useWeddingStore.getState().setHoveredLabel(null);
            document.body.style.cursor = "grab";
          }}
        >
          <boxGeometry args={[1.52, 1.02, 0.06]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.55} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.58, 0.035]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[1.4, 0.9]} />
          <meshBasicMaterial map={coupleTex} />
        </mesh>
      </group>

      {/* Right: Pleated Satin Silk Reception Table & 3D Pearl-Azure Wedding Gift Box (QR) */}
      <group position={[3.95, 0, 1.45]}>
        <mesh position={[0, 0.5, 0]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[1.88, 1.0, 0.96]} />
          <meshStandardMaterial
            map={pleatedSilkMap}
            bumpMap={pleatedSilkBumpMap}
            bumpScale={0.025}
            color="#ffffff"
            roughness={0.38}
            wireframe={wireframe}
          />
        </mesh>
        <mesh position={[0, 0.51, 0]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.58, 1.02, 0.99]} />
          <meshStandardMaterial
            map={pleatedSilkMap}
            color="#bae6fd"
            roughness={0.4}
            wireframe={wireframe}
          />
        </mesh>

        <group ref={giftBoxGroupRef} position={[0, 1.25, 0]}>
          <mesh
            onClick={(e) => {
              if (e.delta > 6 || liveTourState.isDraggingLook) return;
              e.stopPropagation();
              const s = useWeddingStore.getState();
              playClickChime(s.soundEnabled);
              s.openHotspotModal(
                { kind: "gift_qr", qrSide: "groom" },
                { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
              );
            }}
            onPointerOver={(e) => {
              if (liveTourState.isDraggingLook) return;
              e.stopPropagation();
              giftHoveredRef.current = true;
              useWeddingStore.getState().setHoveredLabel(
                "Hòm Phong Bì Mừng Cưới • Click hiện Mã QR Nhà Trai & Nhà Gái",
              );
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              giftHoveredRef.current = false;
              useWeddingStore.getState().setHoveredLabel(null);
              document.body.style.cursor = "grab";
            }}
          >
            <boxGeometry args={[0.54, 0.46, 0.48]} />
            <meshPhysicalMaterial
              ref={giftBoxMatRef}
              color="#ffffff"
              emissive="#7dd3fc"
              emissiveIntensity={0.18}
              roughness={0.15}
              clearcoat={1}
              wireframe={wireframe}
            />
          </mesh>
          <mesh raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.11, 0.47, 0.49]} />
            <meshStandardMaterial color="#7dd3fc" roughness={0.25} metalness={0.2} />
          </mesh>
          <mesh raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.55, 0.47, 0.11]} />
            <meshStandardMaterial color="#7dd3fc" roughness={0.25} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.235, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.26, 0.015, 0.04]} />
            <meshBasicMaterial color="#1e3a5f" />
          </mesh>
          <mesh position={[-0.09, 0.27, 0]} rotation-z={0.35} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.07, 0.022, 8, 20]} />
            <meshStandardMaterial color="#93c5fd" roughness={0.25} metalness={0.25} />
          </mesh>
          <mesh position={[0.09, 0.27, 0]} rotation-z={-0.35} raycast={NOOP_RAYCAST}>
            <torusGeometry args={[0.07, 0.022, 8, 20]} />
            <meshStandardMaterial color="#93c5fd" roughness={0.25} metalness={0.25} />
          </mesh>
          <Text position={[0, 0.02, 0.25]} fontSize={0.092} color="#1e3a5f" anchorX="center" anchorY="middle">
            QR MỪNG CƯỚI
          </Text>
        </group>
      </group>

      {/* Zone 1 Interactive 3D Hotspot Beacons */}
      <HotspotMarker3D
        position={[-3.75, 2.48, 1.25]}
        label="Thông Tin & Bản Đồ"
        badgeText="LỊCH TRÌNH • MAPS"
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "welcome_info" },
            { standPos: welcomeHs.cameraStandPos, lookAt: welcomeHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[-5.6, 2.4, 1.75]}
        label="Album Ảnh Cưới"
        badgeText="XEM BỘ ẢNH HD"
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "photo_gallery" },
            { standPos: galleryHs.cameraStandPos, lookAt: galleryHs.lookAtTarget },
          )
        }
      />
      <HotspotMarker3D
        position={[3.95, 2.1, 1.45]}
        label="Hòm Phong Bì Mã QR"
        badgeText="NHÀ TRAI • NHÀ GÁI"
        accentColor="#0284c7"
        scale={1.08}
        onActivate={() =>
          useWeddingStore.getState().openHotspotModal(
            { kind: "gift_qr", qrSide: "groom" },
            { standPos: giftHs.cameraStandPos, lookAt: giftHs.lookAtTarget },
          )
        }
      />
    </group>
  );
}
