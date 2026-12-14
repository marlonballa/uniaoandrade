"use client";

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
};

export default function ExerciseRenderer({ exercise, feedbackMode, onAnswer }: ExerciseRendererProps) {
  // key={exercise.id} reinicia o estado interno a cada exercício novo.
  switch (exercise.format) {
    case "choice":
    case "media-to-name":
    case "name-to-media":
      return <ChoiceExercise key={exercise.id} exercise={exercise} feedbackMode={feedbackMode} onAnswer={onAnswer} />;
    case "match":
      return <MatchExercise key={exercise.id} exercise={exercise} feedbackMode={feedbackMode} onAnswer={onAnswer} />;
    case "memory":
      return <MemoryExercise key={exercise.id} exercise={exercise} feedbackMode={feedbackMode} onAnswer={onAnswer} />;
    case "order":
      return <OrderExercise key={exercise.id} exercise={exercise} feedbackMode={feedbackMode} onAnswer={onAnswer} />;
  }
}
