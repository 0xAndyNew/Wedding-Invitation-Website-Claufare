"use client";

import { Text, useTexture } from "@react-three/drei";
import { playClickChime } from "@/audio/weddingSound";
import { HOTSPOTS, LOVE_STORY_MILESTONES } from "@/data/weddingData";
import { useWeddingStore } from "@/state/useWeddingStore";
import { HotspotMarker3D } from "@/world/HotspotMarker3D";

interface ZoneProps {
  wireframe: boolean;
}

const HEDGE_Z_LIST = [-0.5, -2.5, -4.5, -6.5, -8.5, -10.5, -12.5];

export function AisleZone({ wireframe }: ZoneProps) {
  const openHotspotModal = useWeddingStore((s) => s.openHotspotModal);
  const setHoveredLabel = useWeddingStore((s) => s.setHoveredLabel);
  const soundEnabled = useWeddingStore((s) => s.soundEnabled);

  const storyTextures = useTexture(LOVE_STORY_MILESTONES.map((m) => m.imageUrl));
  const aisleHs = HOTSPOTS.find((h) => h.id === "hs-love-story-aisle")!;

  return (
    <group>
      {/* Symmetrical Pastel Baby-Blue Hydrangea & White Rose Low Hedges + Glass Pillar Candles */}
      {HEDGE_Z_LIST.map((z, idx) => (
        <group key={idx} position={[0, 0, z]}>
          {[-2.25, 2.25].map((xSide, sIdx) => (
            <group key={sIdx} position={[xSide, 0, 0]}>
              <mesh position={[0, 0.28, 0]} castShadow>
                <dodecahedronGeometry args={[0.34, 1]} />
                <meshStandardMaterial
                  color={(idx + sIdx) % 2 === 0 ? "#bae6fd" : "#ffffff"}
                  roughness={0.55}
                  wireframe={wireframe}
                />
              </mesh>
              <mesh position={[0, 0.24, 0.48]} castShadow>
                <dodecahedronGeometry args={[0.28, 1]} />
                <meshStandardMaterial
                  color={(idx + sIdx) % 2 === 0 ? "#ffffff" : "#93c5fd"}
                  roughness={0.55}
                  wireframe={wireframe}
                />
              </mesh>
              {/* Glass Pillar Candle */}
              <mesh position={[xSide < 0 ? 0.34 : -0.34, 0.22, 0.25]}>
                <cylinderGeometry args={[0.065, 0.065, 0.44, 14]} />
                <meshStandardMaterial
                  color="#fffbeb"
                  emissive="#fde68a"
                  emissiveIntensity={0.65}
                  roughness={0.2}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* 4 Interactive Love Story Portrait Frames along the Ceremony Aisle */}
      {LOVE_STORY_MILESTONES.map((milestone, idx) => {
        const [mx, , mz] = milestone.position;
        const rotY = milestone.side === "left" ? 0.42 : -0.42;

        return (
          <group
            key={milestone.id}
            position={[mx, 0, mz]}
            rotation-y={rotY}
            onClick={(e) => {
              e.stopPropagation();
              playClickChime(soundEnabled);
              openHotspotModal(
                { kind: "love_story", milestoneId: milestone.id },
                { standPos: [0, 1.9, mz + 3.6], lookAt: [mx * 0.75, 1.5, mz] },
              );
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredLabel(`${milestone.year} • ${milestone.title} (Click xem câu chuyện)`);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              setHoveredLabel(null);
              document.body.style.cursor = "auto";
            }}
          >
            {/* White Fluted Pedestal */}
            <mesh position={[0, 0.58, 0]} castShadow>
              <cylinderGeometry args={[0.14, 0.2, 1.16, 16]} />
              <meshStandardMaterial color="#ffffff" roughness={0.3} wireframe={wireframe} />
            </mesh>
            {/* Pastel-Blue & Silver Portrait Frame */}
            <mesh position={[0, 1.52, 0]} castShadow>
              <boxGeometry args={[0.98, 0.68, 0.05]} />
              <meshStandardMaterial color="#e0f2fe" metalness={0.35} roughness={0.25} />
            </mesh>
            <mesh position={[0, 1.52, 0.028]}>
              <planeGeometry args={[0.88, 0.58]} />
              <meshBasicMaterial map={storyTextures[idx]} />
            </mesh>
            <Text
              position={[0, 1.96, 0]}
              fontSize={0.075}
              color="#1e3a5f"
              anchorX="center"
              anchorY="middle"
            >
              {`${milestone.year} • ${milestone.title}`}
            </Text>
          </group>
        );
      })}

      <HotspotMarker3D
        position={[-2.85, 2.32, -2.0]}
        label="Hành Trình Tình Yêu"
        badgeText="4 CỘT MỐC KỶ NIỆM"
        onActivate={() =>
          openHotspotModal(
            { kind: "love_story", milestoneId: "story-1" },
            { standPos: aisleHs.cameraStandPos, lookAt: aisleHs.lookAtTarget },
          )
        }
      />
    </group>
  );
}
