import type { GraduationBelt } from "./types";

export const DEFAULT_GRADUATION_BELTS: readonly GraduationBelt[] = [
  {
    slug: "branca",
    name: "Branca",
    grade: "10º e 9º gub",
    beltColor: "white",
    order: 0,
    isCustomDan: false,
  },
  {
    slug: "amarela",
    name: "Amarela",
    grade: "8º gub",
    beltColor: "yellow",
    order: 1,
    isCustomDan: false,
  },
  {
    slug: "amarela-ponta-verde",
    name: "Amarela ponta verde",
    grade: "7º gub",
    beltColor: "yellow-green",
    order: 2,
    isCustomDan: false,
  },
  {
    slug: "verde",
    name: "Verde",
    grade: "6º gub",
    beltColor: "green",
    order: 3,
    isCustomDan: false,
  },
  {
    slug: "verde-ponta-azul",
    name: "Verde ponta azul",
    grade: "5º gub",
    beltColor: "green-blue",
    order: 4,
    isCustomDan: false,
  },
  {
    slug: "azul",
    name: "Azul",
    grade: "4º gub",
    beltColor: "blue",
    order: 5,
    isCustomDan: false,
  },
  {
    slug: "azul-ponta-vermelha",
    name: "Azul ponta vermelha",
    grade: "3º gub",
    beltColor: "blue-red",
    order: 6,
    isCustomDan: false,
  },
  {
    slug: "vermelha",
    name: "Vermelha",
    grade: "2º gub",
    beltColor: "red",
    order: 7,
    isCustomDan: false,
  },
  {
    slug: "vermelha-ponta-preta",
    name: "Vermelha ponta preta",
    grade: "1º gub",
    beltColor: "red-black",
    order: 8,
    isCustomDan: false,
  },
] as const;

export const INITIAL_CATEGORY_NAMES: readonly string[] = [
  "Físico",
  "Bal Ki Sul",
  "Timeo Bal Ki Sul",
  "Son Ki Sul",
  "Ho Shin Sul",
  "Kibon Jase",
  "Kibon Donjak",
  "Ia Sok Derion",
  "Sam Bo Derion",
  "Poomsae",
  "Kyukpa",
  "Jaiu Kibon",
  "Kyorugi",
  "Partes do Corpo",
  "Contagem (em Coreano)",
  "Pontos Vitais",
  "Filosofia do Taekwondo",
] as const;

export const GRADUATION_MIGRATED_BLOG_SLUGS: Readonly<Record<string, string>> = {
  "kibon-donjak-faixas-coloridas": "kibon-donjak",
  "bal-ki-sul-tecnicas-de-chutes": "bal-ki-sul",
};

export const GRADUATION_STORAGE_KEY = "uniao-andrade:graduation-curriculum:v1";

export const STUDY_CHECKLIST_STORAGE_KEY = "uniao-andrade:graduation-study-checklist:v1";

export const MAX_LOCAL_IMAGE_BYTES = 500 * 1024;
