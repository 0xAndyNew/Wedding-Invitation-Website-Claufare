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

export interface AdminGuestWish extends GuestWish {
  dbId: number;
  isVisible: boolean;
  createdIso: string;
}

export interface WeddingScheduleItem {
  time: string;
  title: string;
}

export interface WeddingStoryBlock {
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
}

export interface WeddingInfoSettings {
  monogram: string;
  groomName: string;
  groomFullName: string;
  groomParents: string;
  brideName: string;
  brideFullName: string;
  brideParents: string;
  weddingDateDisplay: string;
  lunarDateDisplay: string;
  weddingIsoDate: string;
  gateTitle: string;
  ceremonyTitle: string;
  stageDateBanner: string;
  stageLeftWingTitle: string;
  stageRightWingTitle: string;
  venueName: string;
  hallName: string;
  venueAddress: string;
  googleMapsUrl: string;
  welcomeBoardImageUrl: string;
  couplePortraitUrl: string;
  stageLeftWingUrl: string;
  stageRightWingUrl: string;
  feastOverviewImageUrl: string;
  feastMenucardImageUrl: string;
  googleSheetsWebhookUrl: string;
  musicAutoplay: boolean;
  musicVolume: number;
  schedule: WeddingScheduleItem[];
  cakeStory: WeddingStoryBlock;
  champagneStory: WeddingStoryBlock;
}

export interface GalleryPhotoItem {
  id: number;
  url: string;
  caption: string;
  sortOrder: number;
  isVisible: boolean;
}

export interface NewsPost {
  id: number;
  title: string;
  category: string;
  summary: string;
  content: string;
  imageUrl: string;
  isPinned: boolean;
  isPublished: boolean;
  publishedAt: string;
  sortOrder: number;
}

export interface MusicTrackItem {
  id: number;
  name: string;
  kind: "audio" | "synth";
  audioUrl: string;
  synthPreset: string;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
}

export interface WeddingSiteData {
  info: WeddingInfoSettings;
  bankQrAccounts: BankQrAccount[];
  galleryPhotos: GalleryPhotoItem[];
  newsPosts: NewsPost[];
  loveStoryMilestones: LoveStoryMilestone[];
  feastCourses: FeastCourse[];
  banquetTables: BanquetTableMeta[];
  musicTracks: MusicTrackItem[];
  wishes: GuestWish[];
}

export interface AdminDashboardPayload {
  username: string;
  info: WeddingInfoSettings;
  bankQrAccounts: BankQrAccount[];
  galleryPhotos: GalleryPhotoItem[];
  newsPosts: NewsPost[];
  loveStoryMilestones: LoveStoryMilestone[];
  feastCourses: FeastCourse[];
  banquetTables: BanquetTableMeta[];
  musicTracks: MusicTrackItem[];
  wishes: AdminGuestWish[];
}
