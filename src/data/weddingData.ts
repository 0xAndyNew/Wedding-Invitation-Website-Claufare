import type {
  BanquetTableMeta,
  BankQrAccount,
  FeastCourse,
  GuestWish,
  InteractiveHotspot,
  LoveStoryMilestone,
  StationMeta,
} from "@/types/wedding";

export const WEDDING_INFO = {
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
  venueName: "Trung Tâm Hội Nghị & Tiệc Cưới Crystal Sky",
  hallName: "Đại Sảnh Sapphire Pearl — Tầng 2",
  venueAddress: "88 Đại Lộ Ánh Sáng, Quận Nam Từ Liêm, Hà Nội",
  googleMapsUrl: "https://maps.google.com/?q=21.0168,105.7845",
  schedule: [
    { time: "10:15", title: "Đón khách & Chụp hình lưu niệm tại Cổng Vòm Hoa" },
    { time: "11:00", title: "Nghi thức Lễ Thành Hôn & Cắt Bánh Cưới trên Lễ Đường" },
    { time: "11:30", title: "Khai tiệc Mâm Cỗ Thượng Hạng & Giao lưu chúc phúc" },
  ],
  cakeStory: {
    title: "Tháp Bánh Cưới Ngọc Trai & Hoa Cẩm Tú Cầu 5 Tầng",
    subtitle: "Biểu tượng cho 5 cột mốc viên mãn: Gặp gỡ • Thấu hiểu • Đồng hành • Gắn kết • Trăm năm",
    description:
      "Tháp bánh cưới 5 tầng phủ kem trắng ngọc trai thủ công, điểm xuyết hoa đường cẩm tú cầu xanh dương phấn nhẹ và ruy-băng lụa mềm mại, đặt trang trọng bên phải lễ đường.",
    imageUrl: "/assets/06-wedding-cake-pastel-blue.jpg",
  },
  champagneStory: {
    title: "Tháp Rượu Champagne Pha Lê 5 Tầng",
    subtitle: "Nghi thức rót rượu suối nguồn hạnh phúc tràn đầy & gắn kết vĩnh cửu",
    description:
      "Tháp 55 ly pha lê coupe xếp kim tự tháp 5 tầng trên khay gương ánh sáng xanh băng, điểm hoa cẩm tú cầu xanh dương phấn & hồng trắng. Khoảnh khắc Cô Dâu & Chú Rể cùng rót dòng rượu Champagne sủi tăm tượng trưng cho tình yêu tuôn chảy viên mãn.",
    imageUrl: "/assets/04-feast-menu/08-celebration-champagne.jpg",
  },
  googleSheetsWebhookUrl: process.env.NEXT_PUBLIC_GOOGLE_SHEETS_WEBHOOK_URL ?? "",
};

export const STATIONS: StationMeta[] = [
  {
    id: "entrance",
    stepNumber: 1,
    label: "1. Cổng Chào & Hòm QR",
    shortLabel: "Cổng Chào",
    subtitle: "Cổng vòm hoa Cẩm tú cầu xanh trắng, Bảng Welcome & Hòm phong bì QR",
    progress: 0.03,
    previewImage: "/assets/01-arch-gate-pastel-blue.jpg",
  },
  {
    id: "banquet",
    stepNumber: 2,
    label: "2. Đại Sảnh & Mâm Cỗ",
    shortLabel: "Mâm Cỗ",
    subtitle: "Hai dãy bàn mâm cỗ sang trọng hai bên sảnh — Bàn nào cũng có thể Click xem thực đơn",
    progress: 0.36,
    previewImage: "/assets/04-feast-menu/00-feast-table-overview.jpg",
  },
  {
    id: "aisle",
    stepNumber: 3,
    label: "3. Hành Lang Lễ Đường",
    shortLabel: "Hành Lang",
    subtitle: "Lối đi thảm gương phản chiếu hoa xanh phấn & Hành trình tình yêu",
    progress: 0.67,
    previewImage: "/assets/05-mirror-aisle-and-stage.jpg",
  },
  {
    id: "stage",
    stepNumber: 4,
    label: "4. Lễ Đường & Bánh Cưới",
    shortLabel: "Lễ Đường",
    subtitle: "Sân khấu Cô Dâu Chú Rể, Tháp Bánh Cưới 5 tầng & Sổ lưu bút chúc phúc",
    progress: 0.94,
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

export const BANQUET_TABLES: BanquetTableMeta[] = [
  {
    id: "table-vip-1",
    name: "Bàn VIP 01",
    guestGroup: "Đại Diện Gia Đình Nhà Trai",
    side: "left",
    position: [-4.35, 13.8],
  },
  {
    id: "table-vip-2",
    name: "Bàn VIP 02",
    guestGroup: "Đại Diện Gia Đình Nhà Gái",
    side: "right",
    position: [4.35, 13.8],
  },
  {
    id: "table-03",
    name: "Bàn Tiệc 03",
    guestGroup: "Họ Hàng Thân Tộc Nhà Trai",
    side: "left",
    position: [-4.35, 8.8],
  },
  {
    id: "table-04",
    name: "Bàn Tiệc 04",
    guestGroup: "Họ Hàng Thân Tộc Nhà Gái",
    side: "right",
    position: [4.35, 8.8],
  },
  {
    id: "table-05",
    name: "Bàn Tiệc 05",
    guestGroup: "Bạn Thân Chú Rể",
    side: "left",
    position: [-4.35, 3.8],
  },
  {
    id: "table-06",
    name: "Bàn Tiệc 06",
    guestGroup: "Bạn Thân Cô Dâu",
    side: "right",
    position: [4.35, 3.8],
  },
  {
    id: "table-07",
    name: "Bàn Tiệc 07",
    guestGroup: "Đồng Nghiệp & Đối Tác Nhà Trai",
    side: "left",
    position: [-7.55, 11.3],
  },
  {
    id: "table-08",
    name: "Bàn Tiệc 08",
    guestGroup: "Đồng Nghiệp & Đối Tác Nhà Gái",
    side: "right",
    position: [7.55, 11.3],
  },
];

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
    angleRad: -1, // Center of round table!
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

export const LOVE_STORY_MILESTONES: LoveStoryMilestone[] = [
  {
    id: "story-1",
    year: "Mùa Thu 2022",
    title: "Lần Đầu Gặp Gỡ",
    subtitle: "Một buổi chiều trong veo dưới bầu trời xanh",
    description:
      "Từ một cuộc trò chuyện tình cờ tưởng chừng ngắn ngủi, hai tâm hồn đồng điệu đã tìm thấy nhau giữa nhịp sống vội vã.",
    imageUrl: "/assets/01-arch-gate-pastel-blue.jpg",
    position: [-2.85, 1.55, -2.0],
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
    position: [2.85, 1.55, -5.0],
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
    position: [-2.85, 1.55, -8.0],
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
    position: [2.85, 1.55, -11.0],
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
    label: "Thông Tin Tiệc Cưới & Bản Đồ",
    sublabel: "Click xem Giờ đón khách, Lịch trình & Google Maps",
    position: [-2.7, 1.65, 21.8],
    cameraStandPos: [-0.8, 1.9, 25.2],
    lookAtTarget: [-2.3, 1.5, 21.6],
  },
  {
    id: "hs-photo-easel",
    station: "entrance",
    kind: "photo_gallery",
    label: "Album Ảnh Cưới Cặp Đôi",
    sublabel: "Click ngắm trọn bộ ảnh cưới & không gian lễ tiệc",
    position: [-4.2, 1.75, 21.2],
    cameraStandPos: [-1.5, 1.9, 24.8],
    lookAtTarget: [-3.9, 1.6, 21.0],
  },
  {
    id: "hs-gift-qr-box",
    station: "entrance",
    kind: "gift_qr",
    label: "Hòm Phong Bì Mừng Cưới (Mã QR)",
    sublabel: "Click mở Mã QR Nhà Trai / Nhà Gái & Copy STK",
    position: [3.05, 1.55, 21.2],
    cameraStandPos: [1.3, 1.85, 24.5],
    lookAtTarget: [3.0, 1.25, 21.2],
  },
  {
    id: "hs-feast-overview",
    station: "banquet",
    kind: "feast_menu",
    label: "Thực Đơn Mâm Cỗ VIP (8 Món)",
    sublabel: "Click xem toàn bộ Menu hoặc bấm từng đĩa món trên bàn",
    position: [0, 1.65, 8.0],
    cameraStandPos: [0, 2.55, 11.8],
    lookAtTarget: [0, 0.95, 8.0],
  },
  {
    id: "hs-love-story-aisle",
    station: "aisle",
    kind: "love_story",
    label: "Chuyện Tình Yêu Dọc Hành Lang",
    sublabel: "Click xem 4 cột mốc kỷ niệm của Cô Dâu & Chú Rể",
    position: [-2.85, 2.25, -5.0],
    cameraStandPos: [0, 1.95, -0.5],
    lookAtTarget: [0, 1.5, -7.5],
    milestoneId: "story-1",
  },
  {
    id: "hs-couple-stage",
    station: "stage",
    kind: "couple_stage",
    label: "Cô Dâu & Chú Rể • Gửi Lời Chúc",
    sublabel: "Xem thông tin Hai Bên Gia Đình, Lưu bút & Xác nhận tham dự",
    position: [0, 2.85, -19.5],
    cameraStandPos: [0, 2.15, -13.2],
    lookAtTarget: [0, 2.1, -19.5],
  },
  {
    id: "hs-champagne-tower",
    station: "stage",
    kind: "champagne_tower",
    label: "Tháp Rượu Champagne",
    sublabel: "Click xem nghi thức rót rượu & Nâng ly chúc phúc",
    position: [-3.35, 2.35, -17.5],
    cameraStandPos: [-1.6, 2.05, -13.4],
    lookAtTarget: [-3.35, 1.65, -17.5],
  },
  {
    id: "hs-wedding-cake",
    station: "stage",
    kind: "wedding_cake",
    label: "Tháp Bánh Cưới 5 Tầng",
    sublabel: "Click xem ý nghĩa Bánh Cưới & Bắn pháo sáng chúc mừng",
    position: [3.4, 2.35, -17.5],
    cameraStandPos: [1.5, 2.05, -13.4],
    lookAtTarget: [3.3, 1.65, -17.5],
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
      "Thiệp cưới 3D đẹp và sống động quá! Chúc hai cháu răng long đầu bạc, sớm đón thiên thần nhỏ đáng yêu.",
    createdAt: "10 phút trước",
  },
];
