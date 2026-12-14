"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { resolveStudyBelt } from "@/lib/graduation/study-catalog";
import type { GraduationCurriculum } from "@/lib/graduation/types";
import BlockPlayer from "./BlockPlayer";
import StudyHome from "./StudyHome";

type StudyScreen =
  | { kind: "home" }
  | { kind: "block"; categoryId: string | null; onlyItemIds?: string[] }
  | { kind: "test" };

type StudyAppProps = {
  curriculum: GraduationCurriculum;
  initialBeltSlug: string | undefined;
};

export default function StudyApp({ curriculum, initialBeltSlug }: StudyAppProps) {
  const router = useRouter();
  const [beltSlug, setBeltSlug] = useState(
    () => resolveStudyBelt(curriculum, initialBeltSlug).slug,
  );
  const [screen, setScreen] = useState<StudyScreen>({ kind: "home" });

  const handleSelectBelt = useCallback(
    (slug: string) => {
      setBeltSlug(slug);
      router.replace(`/graduacao/treinar?faixa=${encodeURIComponent(slug)}`, { scroll: false });
    },
    [router],
  );

  if (screen.kind === "home") {
    return (
      <StudyHome
        curriculum={curriculum}
        beltSlug={beltSlug}
        onSelectBelt={handleSelectBelt}
        onStartBlock={(categoryId) => setScreen({ kind: "block", categoryId })}
        onStartTest={() => setScreen({ kind: "test" })}
      />
    );
  }

  if (screen.kind === "block") {
    return (
      <BlockPlayer
        curriculum={curriculum}
        beltSlug={beltSlug}
        categoryId={screen.categoryId}
        onlyItemIds={screen.onlyItemIds}
        onExit={() => setScreen({ kind: "home" })}
        onStartTest={() => setScreen({ kind: "test" })}
      />
    );
  }

  // Painel temporário: a Task 10 substitui esta tela pelo teste.
  return (
    <main className="bg-paper px-6 pb-16 pt-32 sm:px-10">
      <div className="mx-auto max-w-[640px]">
        <p className="font-sans text-base text-ink">
          O Teste de Assimilação estará disponível em breve.
        </p>
        <button
          type="button"
          onClick={() => setScreen({ kind: "home" })}
          className="mt-6 inline-flex min-h-[44px] items-center rounded-xl bg-navy px-5 py-3 font-sans text-sm font-semibold text-paper"
        >
          Voltar
        </button>
      </div>
    </main>
  );
}
