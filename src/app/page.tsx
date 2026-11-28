import type { Metadata } from "next";
import { WeddingClientApp } from "@/components/WeddingClientApp";
import { getPublicWeddingSiteData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const siteData = getPublicWeddingSiteData();
  const { groomName, brideName, weddingDateDisplay, venueName } = siteData.info;
  return {
    title: `Thiệp Cưới 3D | ${groomName} & ${brideName}`,
    description: `Trân trọng kính mời tới dự Lễ Thành Hôn của ${groomName} & ${brideName} (${weddingDateDisplay}) tại ${venueName}.`,
  };
}

export default async function WeddingHomePage() {
  const siteData = getPublicWeddingSiteData();
  return <WeddingClientApp initialData={siteData} />;
}
