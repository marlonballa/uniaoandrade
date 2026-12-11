import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import GraduationAdminClient from "@/components/graduation-admin/GraduationAdminClient";
import { getPublicGraduationCurriculum } from "@/lib/graduation/db";
import {
  hasAdminConfiguration,
  hasValidAdminSession,
} from "@/lib/open-andrade/admin-session";

export const metadata: Metadata = {
  title: "Gestão de Graduação",
  robots: { index: false, follow: false },
};

export default async function AdminGraduationPage() {
  if (process.env.NODE_ENV === "production" || hasAdminConfiguration()) {
    const cookieStore = await cookies();
    const request = new Request("http://localhost/admin/graduacao", {
      headers: { cookie: cookieStore.toString() },
    });
    if (!hasValidAdminSession(request)) {
      redirect("/admin/login");
    }
  }

  await connection();
  const { curriculum, persistenceMode } = await getPublicGraduationCurriculum();
  const blobConfigured = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

  return (
    <GraduationAdminClient
      initialCurriculum={curriculum}
      persistenceMode={persistenceMode}
      blobConfigured={blobConfigured}
    />
  );
}
