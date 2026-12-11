import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Editor do blog",
  robots: { index: false, follow: false },
};

export default function BlogAdminPage() {
  permanentRedirect("/admin/graduacao");
}
