"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { resolveStudyBelt } from "@/lib/graduation/study-catalog";
import type { GraduationCurriculum } from "@/lib/graduation/types";
import AssessmentPlayer from "./AssessmentPlayer";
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

  return (
    <AssessmentPlayer
      curriculum={curriculum}
      beltSlug={beltSlug}
      onExit={() => setScreen({ kind: "home" })}
      onTrainMissed={(itemIds) => setScreen({ kind: "block", categoryId: null, onlyItemIds: itemIds })}
    />
  );
}
