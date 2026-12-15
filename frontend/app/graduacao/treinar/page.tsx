import type { Metadata } from "next";
import { connection } from "next/server";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import StudyApp from "@/components/graduation/study/StudyApp";
import { getPublicGraduationCurriculum } from "@/lib/graduation/db";
import { getRoute } from "@/lib/routes";

const route = getRoute("/graduacao/treinar");

export const metadata: Metadata = {
  title: route.title,
  description: route.description,
  alternates: { canonical: route.href },
};

type PageProps = {
  searchParams: Promise<{ faixa?: string; categoria?: string; modo?: string }>;
};

export default async function TreinarPage({ searchParams }: PageProps) {
  await connection();
  const [params, { curriculum }] = await Promise.all([
    searchParams,
    getPublicGraduationCurriculum(),
  ]);
  const initialBeltSlug = typeof params.faixa === "string" ? params.faixa : undefined;
  const initialCategoryId = typeof params.categoria === "string" ? params.categoria : undefined;
  const startWithTest = params.modo === "simulado";

  return (
    <>
      <Header />
      <StudyApp
        curriculum={curriculum}
        initialBeltSlug={initialBeltSlug}
        initialCategoryId={initialCategoryId}
        startWithTest={startWithTest}
      />
      <Footer />
    </>
  );
}
