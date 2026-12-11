import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Logo from "@/components/Logo";
import GraduationAdminClient from "@/components/graduation-admin/GraduationAdminClient";
import {
  type GraduationPersistenceMode,
  isGraduationDatabaseConfigured,
  readGraduationCurriculumFromDb,
} from "@/lib/graduation/db";
import { buildInitialGraduationCurriculum } from "@/lib/graduation/seed-server";
import type { GraduationCurriculum } from "@/lib/graduation/types";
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

  let curriculum: GraduationCurriculum | null = null;
  let persistenceMode: GraduationPersistenceMode = "local";

  if (isGraduationDatabaseConfigured()) {
    persistenceMode = "database";
    try {
      curriculum = await readGraduationCurriculumFromDb();
    } catch (error) {
      console.error(
        "[admin-graduacao] Falha ao carregar currículo do banco Neon:",
        error,
      );
      curriculum = null;
    }

    if (!curriculum) {
      return (
        <main className="min-h-screen bg-[#f3f4f8] px-5 py-8 sm:px-8 sm:py-12">
          <div className="mx-auto max-w-[1000px]">
            <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
              <Link
                href="/"
                className="flex items-center gap-3"
                aria-label="União Andrade, início"
              >
                <Logo className="h-10 w-10" />
                <span>
                  <span className="block font-brand text-base tracking-wide text-ink">
                    UNIÃO ANDRADE
                  </span>
                  <span className="block font-sans text-[10px] tracking-[0.2em] text-red">
                    ÁREA DA EQUIPE
                  </span>
                </span>
              </Link>
              <Link
                href="/admin"
                className="font-sans text-sm font-medium text-muted underline decoration-line underline-offset-4 hover:text-ink"
              >
                Voltar ao painel
              </Link>
            </header>

            <section className="py-10 sm:py-14">
              <div className="rounded-2xl border border-red/30 bg-white p-6 shadow-sm sm:p-8">
                <p className="font-sans text-xs font-semibold uppercase tracking-[0.17em] text-red">
                  Central de Graduação
                </p>
                <h1 className="mt-2 font-display text-2xl text-ink sm:text-3xl">
                  Não foi possível conectar ao banco de dados
                </h1>
                <p className="mt-3 max-w-[620px] font-sans text-base leading-relaxed text-muted">
                  O banco Neon está temporariamente indisponível. Nenhuma alteração
                  local será gravada para evitar perda de dados.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/admin/graduacao"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-navy-deep px-5 py-2.5 font-sans text-sm font-semibold text-paper transition-colors hover:bg-navy-light"
                  >
                    Tentar novamente
                  </Link>
                  <Link
                    href="/admin"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-5 py-2.5 font-sans text-sm font-semibold text-ink transition-colors hover:border-navy-light hover:bg-surface"
                  >
                    Voltar ao painel
                  </Link>
                </div>
              </div>
            </section>
          </div>
        </main>
      );
    }
  } else {
    curriculum = buildInitialGraduationCurriculum();
    persistenceMode = "local";
  }

  const blobConfigured = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

  return (
    <GraduationAdminClient
      initialCurriculum={curriculum}
      persistenceMode={persistenceMode}
      blobConfigured={blobConfigured}
    />
  );
}
