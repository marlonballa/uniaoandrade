import type { Metadata } from "next";
import CmsManager from "@/components/cms-admin/CmsManager";

export const metadata: Metadata = {
  title: "Publicações | Área administrativa | União Andrade",
  robots: { index: false, follow: false },
};

export default function AdminPublicationsPage() {
  return <CmsManager mode="publications" />;
}
