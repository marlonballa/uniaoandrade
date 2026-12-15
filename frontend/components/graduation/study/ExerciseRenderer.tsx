"use client";

import type { StudyCardInfo } from "@/lib/graduation/study-cards";
import type { StudyExercise } from "@/lib/graduation/study-types";
import ChoiceExercise from "./ChoiceExercise";
import type { ExerciseResult } from "./ExerciseShared";
import MatchExercise from "./MatchExercise";
import MemoryExercise from "./MemoryExercise";
import OrderExercise from "./OrderExercise";

type ExerciseRendererProps = {
  exercise: StudyExercise;
  feedbackMode: "immediate" | "deferred";
  onAnswer: (result: ExerciseResult) => void;
  cards: Map<string, StudyCardInfo>;
  onCorrect?: (anchor: HTMLElement) => void;
  counter: string;
};

export default function ExerciseRenderer({ exercise, ...rest }: ExerciseRendererProps) {
  // key={exercise.id} reinicia o estado interno (e a faixa de erro) a cada exercício novo.
  switch (exercise.format) {
    case "choice":
    case "media-to-name":
    case "name-to-media":
      return <ChoiceExercise key={exercise.id} exercise={exercise} {...rest} />;
    case "match":
      return <MatchExercise key={exercise.id} exercise={exercise} {...rest} />;
    case "memory":
      return <MemoryExercise key={exercise.id} exercise={exercise} {...rest} />;
    case "order":
      return <OrderExercise key={exercise.id} exercise={exercise} {...rest} />;
  }
}
