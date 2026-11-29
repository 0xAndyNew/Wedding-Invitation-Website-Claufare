import type {
  BanquetTableMeta,
  BankQrAccount,
  FeastCourse,
  GalleryPhotoItem,
  GuestWish,
  InteractiveHotspot,
  LoveStoryMilestone,
  MusicTrackItem,
  NewsPost,
  StationMeta,
  WeddingInfoSettings,
  WeddingSiteData,
} from "@/types/wedding";

export const WEDDING_INFO: WeddingInfoSettings = {
  monogram: "H & M",
  groomName: "Xuân Hiếu",
  groomFullName: "Nguyễn Xuân Hiếu",
  groomParents: "Ông Nguyễn Văn Minh & Bà Lê Thị Thanh",
  brideName: "Minh Anh",
  brideFullName: "Trần Minh Anh",
  brideParents: "Ông Trần Quốc Tuấn & Bà Phạm Thu Hà",
  weddingDateDisplay: "Chủ Nhật • 11:00 • 20.12.2026",
  lunarDateDisplay: "Nhằm ngày 12 tháng 11 năm Bính Ngọ",
  weddingIsoDate: "2026-12-20T11:00:00+07:00",
  gateTitle: "LỄ TÂN HÔN",
  ceremonyTitle: "Lễ Thành Hôn",
  stageDateBanner: "LỄ THÀNH HÔN  •  20 . 12 . 2026",
  stageLeftWingTitle: "KHOẢNH KHẮC HẠNH PHÚC",
  stageRightWingTitle: "TRĂM NĂM VIÊN MÃN",
  venueName: "Trung Tâm Hội Nghị & Tiệc Cưới Crystal Sky",
  hallName: "Đại Sảnh Grand Sapphire — Quy Mô 36 Bàn Tiệc",
  venueAddress: "88 Đại Lộ Ánh Sáng, Quận Nam Từ Liêm, Hà Nội",
  googleMapsUrl: "https://maps.google.com/?q=21.0168,105.7845",
  welcomeBoardImageUrl: "/assets/01b-welcome-sign-board.png",
  couplePortraitUrl: "/assets/07-couple-portrait-sample.jpg",
  stageLeftWingUrl: "/assets/05-mirror-aisle-and-stage.jpg",
  stageRightWingUrl: "/assets/01-arch-gate-pastel-blue.jpg",
  feastOverviewImageUrl: "/assets/04-feast-menu/00-feast-table-overview.jpg",
  feastMenucardImageUrl: "/assets/04-feast-menu/00-wedding-menu-card.png",
  musicAutoplay: true,
  musicVolume: 0.65,
  schedule: [
    { time: "10:15", title: "Đón khách & Chụp hình lưu niệm tại Cổng Cưới Rồng Phượng — Lễ Tân Hôn" },
    { time: "11:00", title: "Nghi thức Lễ Thành Hôn, Rót Rượu & Cắt Bánh Cưới trên Đại Lễ Đường" },
    { time: "11:30", title: "Khai tiệc Mâm Cỗ Thượng Hạng tại 36 Bàn Tiệc & Giao lưu chúc phúc" },
  ],
  cakeStory: {
    title: "Tháp Bánh Cưới Ngọc Trai & Hoa Cẩm Tú Cầu 5 Tầng",
    subtitle: "Biểu tượng cho 5 cột mốc viên mãn: Gặp gỡ • Thấu hiểu • Đồng hành • Gắn kết • Trăm năm",
    description:
      "Tháp bánh cưới 5 tầng phủ kem trắng ngọc trai thủ công, điểm xuyết hoa đường cẩm tú cầu xanh dương phấn nhẹ và ruy-băng lụa mềm mại, đặt trang trọng bên cánh phải Đại Lễ Đường.",
    imageUrl: "/assets/06-wedding-cake-pastel-blue.jpg",
  },
  champagneStory: {
    title: "Tháp Rượu Champagne Pha Lê 5 Tầng (55 Ly Coupe)",
    subtitle: "Nghi thức rót rượu suối nguồn hạnh phúc tràn đầy & gắn kết vĩnh cửu",
    description:
      "Tháp 55 ly pha lê coupe xếp kim tự tháp 5 tầng trên khay gương ánh sáng xanh băng, điểm hoa cẩm tú cầu xanh dương phấn & hồng trắng bên cánh trái Đại Lễ Đường.",
    imageUrl: "/assets/04-feast-menu/08-celebration-champagne.jpg",
  },
  googleSheetsWebhookUrl: process.env.NEXT_PUBLIC_GOOGLE_SHEETS_WEBHOOK_URL ?? "",
};

export const STATIONS: StationMeta[] = [
  {
    id: "courtyard",
    stepNumber: 1,
    label: "1. Khu Vực Sân",
    shortLabel: "Khu Vực Sân",
    subtitle: "Sân quảng trường rộng lớn, toàn cảnh Đài phun nước 3 tầng & Mặt tiền Cung điện Hoàng gia",
    progress: 0.0,
    previewImage: "/assets/01-arch-gate-pastel-blue.jpg",
  },
  {
    id: "garden",
    stepNumber: 2,
    label: "2. Vườn & Đài Phun Nước",
    shortLabel: "Đài Phun",
    subtitle: "Quảng trường vườn hoa, Đài phun nước 3 tầng & Cầu thang Hoàng gia",
    progress: 0.02,
    previewImage: "/assets/01-arch-gate-pastel-blue.jpg",
  },
  {
    id: "entrance",
    stepNumber: 3,
    label: "3. Cổng Chào & Hòm QR",
    shortLabel: "Cổng Chào",
    subtitle: "Cổng Cưới Rồng Phượng Hoàng Gia — Lễ Tân Hôn, Bảng Welcome & Hòm phong bì QR",
    progress: 0.16,
    previewImage: "/assets/01-arch-gate-pastel-blue.jpg",
  },
  {
    id: "banquet",
    stepNumber: 4,
    label: "4. Đại Sảnh 36 Bàn",
    shortLabel: "36 Bàn Cỗ",
    subtitle: "Đại sảnh 36 bàn mâm cỗ rộng mênh mông — Lăn chuột tiến tới bất kỳ bàn nào để xem!",
    progress: 0.42,
    previewImage: "/assets/04-feast-menu/00-feast-table-overview.jpg",
  },
  {
    id: "aisle",
    stepNumber: 5,
    label: "5. Hành Lang Lễ Đường",
    shortLabel: "Hành Lang",
    subtitle: "Đại lộ thảm gương rộng 6.8m dài 36m & Hành trình 4 cột mốc tình yêu",
    progress: 0.71,
    previewImage: "/assets/05-mirror-aisle-and-stage.jpg",
  },
  {
    id: "stage",
    stepNumber: 6,
    label: "6. Đại Lễ Đường",
    shortLabel: "Lễ Đường",
    subtitle: "Đại Lễ Đường Hoàng Gia rộng 48m: Tháp Rượu 55 ly, Bánh 5 tầng, Dương Cầm, Đàn Hạc & 2 Màn Panorama",
    progress: 0.96,
    previewImage: "/assets/07-couple-portrait-sample.jpg",
  },
];

export const BANK_QR_ACCOUNTS: BankQrAccount[] = [
  {
    side: "groom",
    badge: "Mừng Cưới Nhà Trai",
    roleLabel: "Chú Rể • Nguyễn Xuân Hiếu",
    bankName: "Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)",
    bankShortName: "VIETCOMBANK",
    accountNumber: "1029384756",
    accountHolder: "NGUYEN XUAN HIEU",
    qrImageUrl: "/assets/02b-qr-nha-trai.png",
  },
  {
    side: "bride",
    badge: "Mừng Cưới Nhà Gái",
    roleLabel: "Cô Dâu • Trần Minh Anh",
    bankName: "Ngân hàng TMCP Kỹ thương Việt Nam (Techcombank)",
    bankShortName: "TECHCOMBANK",
    accountNumber: "190384756289",
    accountHolder: "TRAN MINH ANH",
    qrImageUrl: "/assets/02c-qr-nha-gai.png",
  },
];

// 36 GRAND BANQUET FEAST TABLES (18 Left + 18 Right across 3 spacious columns x 6 deep rows!)
// Columns: x = ±7.2m, ±13.6m, ±20.0m (6.4m apart!). Rows: z = +26, +16.5, +7, -2.5, -12, -21.5 (9.5m apart!)
const ROW_Z_COORDS = [26.0, 16.5, 7.0, -2.5, -12.0, -21.5];
const LEFT_GROUPS = [
  ["Đại Diện Gia Đình Nhà Trai", "Ông Bà & Trưởng Tộc Nhà Trai", "Khách Quý Gia Đình Nhà Trai"],
  ["Cô Dì Chú Bác Nội Nhà Trai", "Cô Dì Chú Bác Ngoại Nhà Trai", "Họ Hàng Thân Tộc Nhà Trai"],
  ["Bạn Đại Học Chú Rể (Bàn 1)", "Bạn Đại Học Chú Rể (Bàn 2)", "Bạn Phổ Thông Chú Rể"],
  ["Đồng Nghiệp Công Ty Chú Rể", "Đối Tác Thân Thiết Nhà Trai", "Anh Em Thân Hữu Chú Rể"],
  ["Khách Mời Gia Đình Ông Bà Nội", "Khách Mời Bố Mẹ Chú Rể (Bàn 1)", "Khách Mời Bố Mẹ Chú Rể (Bàn 2)"],
  ["Hội Bạn Thân Thiết Chú Rể", "Câu Lạc Bộ & Đàn Anh Chú Rể", "Hàng Xóm Thân Thiết Nhà Trai"],
];
const RIGHT_GROUPS = [
  ["Đại Diện Gia Đình Nhà Gái", "Ông Bà & Trưởng Tộc Nhà Gái", "Khách Quý Gia Đình Nhà Gái"],
  ["Cô Dì Chú Bác Nội Nhà Gái", "Cô Dì Chú Bác Ngoại Nhà Gái", "Họ Hàng Thân Tộc Nhà Gái"],
  ["Bạn Đại Học Cô Dâu (Bàn 1)", "Bạn Đại Học Cô Dâu (Bàn 2)", "Bạn Phổ Thông Cô Dâu"],
  ["Đồng Nghiệp Công Ty Cô Dâu", "Đối Tác Thân Thiết Nhà Gái", "Chị Em Thân Hữu Cô Dâu"],
  ["Khách Mời Gia Đình Ông Bà Ngoại", "Khách Mời Bố Mẹ Cô Dâu (Bàn 1)", "Khách Mời Bố Mẹ Cô Dâu (Bàn 2)"],
  ["Hội Bạn Thân Thiết Cô Dâu", "Đồng Nghiệp Thân Thiết Cô Dâu", "Hàng Xóm Thân Thiết Nhà Gái"],
];
const COL_X_OFFSETS = [7.2, 13.6, 20.0];

export const BANQUET_TABLES: BanquetTableMeta[] = (() => {
  const tables: BanquetTableMeta[] = [];
  let num = 1;
  for (let r = 0; r < ROW_Z_COORDS.length; r++) {
    const z = ROW_Z_COORDS[r];
    for (let c = 0; c < COL_X_OFFSETS.length; c++) {
      const xAbs = COL_X_OFFSETS[c];
      const leftCode = String(num).padStart(2, "0");
      tables.push({
        id: `t-${leftCode}`,
        name: r === 0 ? `Bàn VIP ${leftCode}` : `Bàn Tiệc ${leftCode}`,
        guestGroup: LEFT_GROUPS[r][c],
        side: "left",
        position: [-xAbs, z],
      });
      num++;

      const rightCode = String(num).padStart(2, "0");
      tables.push({
        id: `t-${rightCode}`,
        name: r === 0 ? `Bàn VIP ${rightCode}` : `Bàn Tiệc ${rightCode}`,
        guestGroup: RIGHT_GROUPS[r][c],
        side: "right",
        position: [xAbs, z],
      });
      num++;
    }
  }
  return tables;
})();

export const FEAST_COURSES: FeastCourse[] = [
  {
    id: 1,
    code: "MÓN 01",
    name: "Khai Vị Tam Hợp Tinh Hoa",
    category: "Khai vị mở màn",
    subtitle: "Gỏi ngó sen tôm thịt • Chả giò hải sản hoàng kim • Súp bào ngư",
    description:
      "Sự kết hợp hài hòa giữa vị giòn thanh mát của gỏi ngó sen tôm sú, chả giò hải sản chiên vàng giòn rụm và chén súp bào ngư hầm ấm nóng mở đầu bữa tiệc.",
    highlights: ["Ngó sen non & tôm sú tươi", "Chả giò hải sản vỏ giòn", "Súp bào ngư nấm đông cô"],
    imageUrl: "/assets/04-feast-menu/01-appetizer.jpg",
    angleRad: 0,
  },
  {
    id: 2,
    code: "MÓN 02",
    name: "Tôm Hùm Bỏ Lò Phô Mai Sốt Bơ Tỏi",
    category: "Hải sản thượng hạng",
    subtitle: "Tôm hùm tươi đút lò phô mai Pháp béo ngậy thơm dịu hương thảo",
    description:
      "Tôm hùm tươi chắc thịt được chẻ đôi, phủ lớp phô mai Mozzarella & Cheddar thượng hạng đút lò vàng óng quyện bơ tỏi thơm lừng.",
    highlights: ["Tôm hùm nguyên con chẻ đôi", "Phô mai Pháp kéo sợi", "Bơ tỏi & thảo mộc tươi"],
    imageUrl: "/assets/04-feast-menu/02-baked-lobster.jpg",
    angleRad: Math.PI * 0.28,
  },
  {
    id: 3,
    code: "MÓN 03",
    name: "Cá Tầm Hấp Hồng Kông Thượng Hạng",
    category: "Món chính hải vị",
    subtitle: "Cá tầm tươi hấp xì dầu thượng hạng, gừng non & hành hoa",
    description:
      "Cá tầm tươi thịt trắng ngần, sụn giòn sần sật được hấp cách thủy giữ trọn vị ngọt thanh tự nhiên cùng nước sốt xì dầu Hồng Kông truyền thống.",
    highlights: ["Cá tầm tươi nguyên con", "Nước sốt xì dầu Hồng Kông", "Hành hoa & gừng chỉ thơm dịu"],
    imageUrl: "/assets/04-feast-menu/03-steamed-sturgeon-fish.jpg",
    angleRad: Math.PI * 0.58,
  },
  {
    id: 4,
    code: "MÓN 04",
    name: "Bò Mỹ Áp Chảo Sốt Tiêu Xanh",
    category: "Món chính Âu - Á",
    subtitle: "Thăn nội bò Mỹ mềm mọng dùng kèm sốt tiêu xanh & bánh mì hoa cúc",
    description:
      "Thăn nội bò Mỹ áp chảo chín vừa giữ độ mềm mọng ngọt thịt, rưới sốt tiêu xanh Phú Quốc dậy mùi thơm nhẹ, thưởng thức cùng bánh mì bơ nướng giòn.",
    highlights: ["Thăn nội bò Mỹ thượng hạng", "Sốt kem tiêu xanh dịu cay", "Bánh mì brioche nướng bơ"],
    imageUrl: "/assets/04-feast-menu/04-beef-tenderloin.jpg",
    angleRad: Math.PI * 0.9,
  },
  {
    id: 5,
    code: "MÓN 05",
    name: "Gà Hấp Hoa Tuyết & Xôi Hạt Sen",
    category: "Mỹ vị truyền thống",
    subtitle: "Gà thả vườn hấp lá chanh non kèm xôi hạt sen Huế dẻo thơm",
    description:
      "Món ngon không thể thiếu trên mâm cỗ cưới Việt: gà ta da vàng óng giòn sật hấp lá chanh thơm ngát, dùng kèm xôi nếp cái hoa vàng đồ hạt sen bùi ngọt.",
    highlights: ["Gà ta thả vườn da giòn", "Xôi nếp hạt sen Huế", "Lá chanh non thái chỉ"],
    imageUrl: "/assets/04-feast-menu/05-steamed-chicken-rice.jpg",
    angleRad: Math.PI * 1.22,
  },
  {
    id: 6,
    code: "MÓN 06",
    name: "Lẩu Hải Sản Nấm Tuyết Thanh Ngọt",
    category: "Món lẩu trung tâm",
    subtitle: "Tôm sú, cồi điệp, mực hoa hầm nước dùng thanh ngọt & nấm tuyết nhĩ",
    description:
      "Nồi lẩu sứ trắng viền bạc đặt ấm áp giữa bàn tiệc với tôm sú đỏ au, cồi sò điệp Hokkaido và nấm tuyết nhĩ trắng ngần trong làn nước dùng ngọt thanh.",
    highlights: ["Tôm sú & cồi sò điệp tươi", "Nấm tuyết nhĩ trắng bổ dưỡng", "Nước dùng ninh xương & hải sản"],
    imageUrl: "/assets/04-feast-menu/06-seafood-hotpot.jpg",
    angleRad: -1,
  },
  {
    id: 7,
    code: "TRÁNG MIỆNG",
    name: "Bánh Mousse Việt Quất Xanh Pastel",
    category: "Tráng miệng ngọt ngào",
    subtitle: "Bánh mousse kem phô mai việt quất dịu ngọt & hoa ăn được",
    description:
      "Chiếc bánh mousse mang đúng sắc Xanh Dương Phấn của lễ cưới, hòa quyện vị chua thanh của quả việt quất tươi và lớp kem phô mai trắng mịn tan đầu lưỡi.",
    highlights: ["Sắc xanh pastel đồng bộ lễ cưới", "Việt quất tươi mọng nước", "Kem phô mai ít ngọt thanh nhẹ"],
    imageUrl: "/assets/04-feast-menu/07-pastel-blueberry-mousse.jpg",
    angleRad: Math.PI * 1.52,
  },
  {
    id: 8,
    code: "ĐỒ UỐNG",
    name: "Rượu Champagne & Đồ Uống Chúc Phúc",
    category: "Thức uống khai tiệc",
    subtitle: "Champagne / Vang trắng ướp lạnh, Bia & Nước suối tinh khiết",
    description:
      "Những ly pha lê thắt nơ lụa xanh dương phấn sủi tăm vàng óng ánh để quan khách cùng nâng ly chúc mừng hạnh phúc trăm năm của hai vợ chồng.",
    highlights: ["Champagne & Vang trắng ướp lạnh", "Bia & Nước trái cây", "Nước khoáng tinh khiết"],
    imageUrl: "/assets/04-feast-menu/08-celebration-champagne.jpg",
    angleRad: Math.PI * 1.76,
  },
];

// Spaced cleanly from z = +3.5 to z = -19.0 so the entire approach to the 48m Grand Stage is unobstructed!
export const LOVE_STORY_MILESTONES: LoveStoryMilestone[] = [
  {
    id: "story-1",
    year: "Mùa Thu 2022",
    title: "Lần Đầu Gặp Gỡ",
    subtitle: "Một buổi chiều trong veo dưới bầu trời xanh",
    description:
      "Từ một cuộc trò chuyện tình cờ tưởng chừng ngắn ngủi, hai tâm hồn đồng điệu đã tìm thấy nhau giữa nhịp sống vội vã.",
    imageUrl: "/assets/01-arch-gate-pastel-blue.jpg",
    position: [-4.35, 1.8, 3.5],
    side: "left",
  },
  {
    id: "story-2",
    year: "Mùa Hè 2024",
    title: "Những Chuyến Đi Thanh Xuân",
    subtitle: "Cùng nhau đi qua nắng gió và những miền nhớ",
    description:
      "Mỗi hành trình đi cùng nhau là thêm một lần thấu hiểu, sẻ chia và nhận ra người bên cạnh chính là bến đỗ bình yên nhất.",
    imageUrl: "/assets/03-banquet-sky-clouds.jpg",
    position: [4.35, 1.8, -4.0],
    side: "right",
  },
  {
    id: "story-3",
    year: "Mùa Xuân 2026",
    title: "Lời Cầu Hôn Ngọt Ngào",
    subtitle: "Khoảnh khắc nói lời 'Em đồng ý' giữa ngàn hoa trắng xanh",
    description:
      "Giữa ánh nến lung linh và bó hoa cẩm tú cầu xanh phấn, lời hứa trăm năm đã được trao đi bằng tất cả sự chân thành.",
    imageUrl: "/assets/05-mirror-aisle-and-stage.jpg",
    position: [-4.35, 1.8, -11.5],
    side: "left",
  },
  {
    id: "story-4",
    year: "20 • 12 • 2026",
    title: "Chung Một Mái Nhà",
    subtitle: "Ngày hai ta sánh bước trên lễ đường hạnh phúc",
    description:
      "Hôm nay, dưới sự chứng kiến và chúc phúc của gia đình cùng những người thân yêu nhất, chúng mình chính thức nên duyên vợ chồng.",
    imageUrl: "/assets/07-couple-portrait-sample.jpg",
    position: [4.35, 1.8, -19.0],
    side: "right",
  },
];

export const GALLERY_PHOTOS = [
  {
    url: "/assets/07-couple-portrait-sample.jpg",
    caption: "Khoảnh khắc hạnh phúc của Cô Dâu & Chú Rể trên bậc thềm Lễ Đường Xanh - Trắng",
  },
  {
    url: "/assets/01-arch-gate-pastel-blue.jpg",
    caption: "Không gian Cổng Vòm Cột Trắng phủ ngập hoa Cẩm tú cầu xanh phấn & Baby trắng",
  },
  {
    url: "/assets/02-reception-giftbox-photo.jpg",
    caption: "Khu vực Bàn Đón Khách lụa trắng - xanh baby cùng Bảng Welcome & Hòm Phong Bì 3D",
  },
  {
    url: "/assets/03-banquet-sky-clouds.jpg",
    caption: "Toàn cảnh Đại Sảnh Crystal Sky với trần mây hoa bồng bềnh và ghế thắt nơ xanh dịu",
  },
  {
    url: "/assets/05-mirror-aisle-and-stage.jpg",
    caption: "Hành lang gương trắng phản chiếu lung linh dẫn thẳng về Sân khấu chính",
  },
  {
    url: "/assets/06-wedding-cake-pastel-blue.jpg",
    caption: "Tháp Bánh Cưới 5 tầng ngọc trai đính hoa đường xanh phấn & Tháp rượu Champagne",
  },
];

export const HOTSPOTS: InteractiveHotspot[] = [
  {
    id: "hs-welcome-arch",
    station: "entrance",
    kind: "welcome_info",
    label: "Thông Tin Tiệc & Bản Đồ",
    sublabel: "Click xem Giờ đón khách, Lịch trình & Google Maps",
    position: [-3.4, 2.2, 37.0],
    cameraStandPos: [-1.2, 2.1, 41.8],
    lookAtTarget: [-3.2, 1.6, 36.8],
  },
  {
    id: "hs-photo-easel",
    station: "entrance",
    kind: "photo_gallery",
    label: "Album Ảnh Cưới Cặp Đôi",
    sublabel: "Click ngắm trọn bộ ảnh cưới & không gian lễ tiệc",
    position: [-5.75, 2.4, 37.82],
    cameraStandPos: [-2.6, 2.05, 42.6],
    lookAtTarget: [-5.65, 1.86, 37.82],
  },
  {
    id: "hs-gift-qr-box",
    station: "entrance",
    kind: "gift_qr",
    label: "Hòm Phong Bì Mã QR",
    sublabel: "Click mở Mã QR Nhà Trai / Nhà Gái & Copy STK",
    position: [3.95, 2.68, 37.45],
    cameraStandPos: [1.8, 2.05, 42.0],
    lookAtTarget: [3.95, 1.6, 37.45],
  },
  {
    id: "hs-feast-overview",
    station: "banquet",
    kind: "feast_menu",
    label: "Hệ Thống 36 Bàn Mâm Cỗ",
    sublabel: "Lăn chuột tiến lại gần hoặc Click bất kỳ bàn nào để xem",
    position: [-7.2, 1.8, 26.0],
    cameraStandPos: [-3.75, 1.88, 29.35],
    lookAtTarget: [-7.2, 0.84, 26.0],
  },
  {
    id: "hs-love-story-aisle",
    station: "aisle",
    kind: "love_story",
    label: "Đại Lộ Chuyện Tình Yêu",
    sublabel: "Click xem 4 cột mốc kỷ niệm dọc hành lang 36m",
    position: [-4.15, 2.65, -2.0],
    cameraStandPos: [0, 2.1, 3.2],
    lookAtTarget: [-3.5, 1.75, -2.0],
    milestoneId: "story-1",
  },
  {
    id: "hs-champagne-tower",
    station: "stage",
    kind: "champagne_tower",
    label: "Tháp Rượu Champagne 55 Ly",
    sublabel: "Click xem nghi thức rót rượu & Nâng ly chúc phúc",
    position: [-6.8, 4.8, -40.3],
    cameraStandPos: [-4.2, 3.05, -31.8],
    lookAtTarget: [-6.8, 2.85, -40.3],
  },
  {
    id: "hs-couple-stage",
    station: "stage",
    kind: "couple_stage",
    label: "Đại Lễ Đường • Gửi Lời Chúc",
    sublabel: "Xem thông tin Hai Bên Gia Đình, Lưu bút & Xác nhận tham dự",
    position: [0, 8.3, -42.8],
    cameraStandPos: [0, 3.35, -27.8],
    lookAtTarget: [0, 3.35, -42.8],
  },
  {
    id: "hs-wedding-cake",
    station: "stage",
    kind: "wedding_cake",
    label: "Tháp Bánh Cưới 5 Tầng",
    sublabel: "Click xem ý nghĩa Bánh Cưới & Bắn pháo sáng chúc mừng",
    position: [6.8, 4.9, -40.3],
    cameraStandPos: [4.2, 3.05, -31.8],
    lookAtTarget: [6.8, 2.95, -40.3],
  },
];

export const INITIAL_WISHES: GuestWish[] = [
  {
    id: "w-1",
    guestName: "Anh Tuấn & Chị Lan (Bạn Đại học)",
    relation: "Khách Nhà Trai",
    attending: "yes",
    guestCount: 2,
    message:
      "Chúc Hiếu và Minh Anh trăm năm hạnh phúc, luôn giữ mãi nụ cười rạng rỡ và tình yêu trong trẻo như sắc xanh trắng của buổi lễ hôm nay nhé!",
    createdAt: "Vừa xong",
  },
  {
    id: "w-2",
    guestName: "Gia đình Bác Hùng",
    relation: "Họ hàng Nhà Gái",
    attending: "yes",
    guestCount: 4,
    message:
      "Đại sảnh cưới 3D rộng lớn và sống động quá! Chúc hai cháu răng long đầu bạc, sớm đón thiên thần nhỏ đáng yêu.",
    createdAt: "10 phút trước",
  },
];

export const DEFAULT_NEWS_POSTS: NewsPost[] = [
  {
    id: 1,
    title: "Dresscode & Tone Màu Chủ Đạo Của Buổi Lễ",
    category: "Dresscode",
    summary:
      "Khuyến khích Quý khách diện trang phục tông Trắng Ngọc Trai, Xanh Dương Phấn hoặc Pastel thanh lịch.",
    content:
      "Để những khung hình kỷ niệm cùng Cô Dâu & Chú Rể tại Đại Sảnh Crystal Sky thêm đồng điệu và lung linh, gia đình khuyến khích Quý khách lựa chọn trang phục tông Trắng, Kem, Xanh Dương Phấn hoặc các gam màu Pastel nhẹ nhàng.",
    imageUrl: "/assets/01-arch-gate-pastel-blue.jpg",
    isPinned: true,
    isPublished: true,
    publishedAt: "20.12.2026",
    sortOrder: 1,
  },
  {
    id: 2,
    title: "Hướng Dẫn Đỗ Xe & Đón Khách Tại Đại Sảnh Grand Sapphire",
    category: "Thông báo đón khách",
    summary:
      "Hầm gửi xe miễn phí tại Cổng số 2 — Lễ tân đón khách và hướng dẫn bàn tiệc từ 10:15.",
    content:
      "Quý khách di chuyển bằng ô tô hoặc xe máy vui lòng vào Cổng số 2 của Trung Tâm Hội Nghị Crystal Sky. Đội ngũ lễ tân sẽ đón tiếp và dẫn Quý khách lên Đại Sảnh Grand Sapphire.",
    imageUrl: "/assets/03-banquet-sky-clouds.jpg",
    isPinned: false,
    isPublished: true,
    publishedAt: "20.12.2026",
    sortOrder: 2,
  },
];

export const DEFAULT_MUSIC_TRACKS: MusicTrackItem[] = [
  {
    id: 1,
    name: "Dạ Khúc Pha Lê (Romantic Arpeggio)",
    kind: "synth",
    audioUrl: "",
    synthPreset: "crystal",
    isActive: true,
    isDefault: true,
    sortOrder: 1,
  },
  {
    id: 2,
    name: "Khúc Hôn Lễ (Canon in D)",
    kind: "synth",
    audioUrl: "",
    synthPreset: "canon",
    isActive: true,
    isDefault: false,
    sortOrder: 2,
  },
  {
    id: 3,
    name: "Trăm Năm Viên Mãn (Pastel Waltz)",
    kind: "synth",
    audioUrl: "",
    synthPreset: "waltz",
    isActive: true,
    isDefault: false,
    sortOrder: 3,
  },
];

export const DEFAULT_WEDDING_SITE_DATA: WeddingSiteData = {
  info: WEDDING_INFO,
  bankQrAccounts: BANK_QR_ACCOUNTS,
  galleryPhotos: GALLERY_PHOTOS.map((p, idx) => ({
    id: idx + 1,
    url: p.url,
    caption: p.caption,
    sortOrder: idx + 1,
    isVisible: true,
  })),
  newsPosts: DEFAULT_NEWS_POSTS,
  loveStoryMilestones: LOVE_STORY_MILESTONES,
  feastCourses: FEAST_COURSES,
  banquetTables: BANQUET_TABLES,
  musicTracks: DEFAULT_MUSIC_TRACKS,
  wishes: INITIAL_WISHES,
};

export function safeTextureUrl(url: string | undefined, fallback: string): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return fallback;
  if ((trimmed.startsWith("/") && !trimmed.startsWith("//")) || trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" &&
      (parsed.hostname === "img.vietqr.io" || parsed.hostname === "api.vietqr.io")
    ) {
      return trimmed;
    }
  } catch {
    // Ignore invalid URL and use fallback
  }
  return fallback;
}
