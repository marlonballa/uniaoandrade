import type { Metadata } from "next";
import { connection } from "next/server";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import GraduationJourney from "@/components/graduation/journey/GraduationJourney";
import { getPublicGraduationCurriculum } from "@/lib/graduation/db";
import { getRoute } from "@/lib/routes";

const route = getRoute("/graduacao");

export const metadata: Metadata = {
  title: route.title,
  description: route.description,
  alternates: { canonical: route.href },
};

type PageProps = {
  searchParams: Promise<{ faixa?: string }>;
};

export default async function GraduacaoPage({ searchParams }: PageProps) {
  await connection();
  const [params, { curriculum, persistenceMode }] = await Promise.all([
    searchParams,
    getPublicGraduationCurriculum(),
  ]);
  const initialBeltSlug = typeof params.faixa === "string" ? params.faixa : undefined;

  return (
    <>
      <Header />
      <GraduationJourney
        key={initialBeltSlug ?? ""}
        initialCurriculum={curriculum}
        persistenceMode={persistenceMode}
        initialBeltSlug={initialBeltSlug}
      />
      <Footer />
    </>
  );
}
