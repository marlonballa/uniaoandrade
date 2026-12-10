import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import GraduationAdminClient from "@/components/graduation-admin/GraduationAdminClient";
import { buildInitialGraduationCurriculum } from "@/lib/graduation/seed-server";
import {
  hasAdminConfiguration,
  hasValidAdminSession,
} from "@/lib/open-andrade/admin-session";

export const metadata: Metadata = {
  title: "Gestão de Graduação | União Andrade",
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

  const initialCurriculum = buildInitialGraduationCurriculum();
  return <GraduationAdminClient initialCurriculum={initialCurriculum} />;
}
