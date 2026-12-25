import type { Metadata } from "next";
import { WeddingClientApp } from "@/components/WeddingClientApp";
import { getPublicWeddingSiteData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const siteData = await getPublicWeddingSiteData();
  const { ceremonyTitle, groomName, brideName, weddingDateDisplay, venueName } = siteData.info;
  return {
    title: `Thiệp Cưới 3D | ${groomName} & ${brideName}`,
    description: `Trân trọng kính mời tới dự ${ceremonyTitle} của ${groomName} & ${brideName} (${weddingDateDisplay}) tại ${venueName}.`,
  };
}

export default async function WeddingHomePage() {
  const siteData = await getPublicWeddingSiteData();
  return <WeddingClientApp initialData={siteData} />;
}
