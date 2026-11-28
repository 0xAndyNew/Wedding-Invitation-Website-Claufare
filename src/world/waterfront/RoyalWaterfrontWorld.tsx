"use client";

import { CoastalVistaLandscape } from "@/world/waterfront/CoastalVistaLandscape";
import { WaterfrontPromenade } from "@/world/waterfront/WaterfrontPromenade";

interface RoyalWaterfrontWorldProps {
  wireframe: boolean;
}

/**
 * Complete 360° Royal Waterfront Peninsula Environment surrounding Palais Royal:
 * - Architectural seawall quay, palace corner-tower podium foundations, esplanade & balustrade lamps
 * - Sparkling Mediterranean / Lake Como ocean bay, lush islands, coastal lighthouse, misty mountain
 *   ranges with open-sea horizon windows, gliding luxury white sailboats & circling seagulls.
 */
export function RoyalWaterfrontWorld({ wireframe }: RoyalWaterfrontWorldProps) {
  return (
    <group>
      <WaterfrontPromenade wireframe={wireframe} />
      <CoastalVistaLandscape wireframe={wireframe} />
    </group>
  );
}
