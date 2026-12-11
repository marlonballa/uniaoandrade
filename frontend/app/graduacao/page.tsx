import type { Metadata } from "next";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import GraduationHub, { type StudyMode } from "@/components/graduation/GraduationHub";
import { buildInitialGraduationCurriculum } from "@/lib/graduation/seed-server";
import { getRoute } from "@/lib/routes";

const route = getRoute("/graduacao");

export const metadata: Metadata = {
  title: route.title,
  description: route.description,
  alternates: { canonical: route.href },
};

type PageProps = {
  searchParams: Promise<{ faixa?: string; modo?: string; categoria?: string }>;
};

export default async function GraduacaoPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const initialCurriculum = buildInitialGraduationCurriculum();
  const initialMode: StudyMode = params.modo === "categoria" ? "category" : "belt";
  const initialBeltSlug = typeof params.faixa === "string" ? params.faixa : undefined;
  const initialCategorySlug =
    typeof params.categoria === "string" ? params.categoria : undefined;

  return (
    <>
      <Header />
      <GraduationHub
        key={`${initialMode}:${initialBeltSlug ?? ""}:${initialCategorySlug ?? ""}`}
        initialCurriculum={initialCurriculum}
        initialBeltSlug={initialBeltSlug}
        initialMode={initialMode}
        initialCategorySlug={initialCategorySlug}
      />
      <Footer />
    </>
  );
}
