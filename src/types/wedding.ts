export type StationId = "courtyard" | "garden" | "entrance" | "banquet" | "aisle" | "stage";

export type HotspotKind =
  | "welcome_info"
  | "photo_gallery"
  | "gift_qr"
  | "feast_menu"
  | "feast_dish"
  | "love_story"
  | "wedding_cake"
  | "champagne_tower"
  | "couple_stage";

export interface StationMeta {
  id: StationId;
  stepNumber: number;
  label: string;
  shortLabel: string;
  subtitle: string;
  progress: number;
  previewImage: string;
}

export interface BankQrAccount {
  side: "groom" | "bride";
  badge: string;
  roleLabel: string;
  bankName: string;
  bankShortName: string;
  accountNumber: string;
  accountHolder: string;
  qrImageUrl: string;
}

export interface BanquetTableMeta {
  id: string;
  name: string;
  guestGroup: string;
  side: "left" | "right";
  position: [number, number]; // [x, z]
}

export interface FeastCourse {
  id: number;
  code: string;
  name: string;
  category: string;
  subtitle: string;
  description: string;
  highlights: string[];
  imageUrl: string;
  angleRad: number;
}

export interface LoveStoryMilestone {
  id: string;
  year: string;
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  position: [number, number, number];
  side: "left" | "right";
}

export interface InteractiveHotspot {
  id: string;
  station: StationId;
  kind: HotspotKind;
  label: string;
  sublabel: string;
  position: [number, number, number];
  cameraStandPos: [number, number, number];
  lookAtTarget: [number, number, number];
  dishId?: number;
  milestoneId?: string;
}

export interface GuestWish {
  id: string;
  guestName: string;
  relation: string;
  attending: "yes" | "maybe" | "no";
  guestCount: number;
  message: string;
  createdAt: string;
}
