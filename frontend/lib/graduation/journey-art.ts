import type { GraduationBeltColor } from "@/lib/graduation/types";

/**
 * Arte da jornada (pack Ninja Adventure, CC0; ver public/graduacao/jogo/CREDITOS.md).
 * Cada mundo usa um conjunto de ladrilhos escolhido pela cor da faixa cadastrada no Construtor.
 */
export const GAME_ART_BASE = "/graduacao/jogo";

export const GAME_ART_FILES = {
  floor: `${GAME_ART_BASE}/floor.png`,
  village: `${GAME_ART_BASE}/village.png`,
  interior: `${GAME_ART_BASE}/interior.png`,
  hero: `${GAME_ART_BASE}/heroi.png`,
  master: `${GAME_ART_BASE}/mestre.png`,
  cloud: `${GAME_ART_BASE}/cloud.png`,
  leaf: `${GAME_ART_BASE}/leaf.png`,
} as const;

export const GAME_MUSIC_FILE = `${GAME_ART_BASE}/musica.mp3`;

/** Ladrilho de 16 px no arquivo floor.png: [coluna, linha]. */
export type Tile = readonly [number, number];

export type Weather = "snow" | "leaf" | "ember" | "dust" | "firefly";

export type Biome = {
  name: string;
  ground: Tile;
  tufts: readonly Tile[];
  path: Tile;
  water: Tile;
  weather: Weather;
  /** Filtro de canvas aplicado às árvores (outono, vulcão). */
  trees?: string;
  lake?: boolean;
  night?: boolean;
};

const GRASS = { ground: [0, 12], tufts: [[1, 12], [2, 12], [3, 12]] } as const;
const DARK_GRASS = { ground: [11, 12], tufts: [[12, 12], [13, 12], [14, 12]] } as const;
const ICE: Tile = [1, 22];

export const BIOMES = {
  white: { name: "Templo na neve", ground: [0, 19], tufts: [[1, 19], [2, 19], [3, 19]], path: [16, 16], water: ICE, weather: "snow" },
  yellow: { name: "Campos dourados", ground: [0, 5], tufts: [[1, 5], [2, 5], [3, 5]], path: [8, 2], water: ICE, weather: "dust" },
  orange: { name: "Floresta de outono", ...DARK_GRASS, path: [16, 9], water: ICE, weather: "leaf", trees: "hue-rotate(-45deg) saturate(1.3)" },
  green: { name: "Bosque verde", ...GRASS, path: [7, 9], water: ICE, weather: "leaf" },
  blue: { name: "Ilhas do lago", ...GRASS, path: [8, 2], water: ICE, weather: "dust", lake: true },
  red: { name: "Vale vulcânico", ground: [11, 19], tufts: [[12, 19], [13, 19], [14, 19]], path: [16, 16], water: [12, 22], weather: "ember", trees: "brightness(.5) saturate(.5)" },
  black: { name: "Montanha à noite", ...DARK_GRASS, path: [16, 9], water: ICE, weather: "firefly", night: true },
} satisfies Record<string, Biome>;

export type BiomeKey = keyof typeof BIOMES;

/** Mundo da cor principal da faixa (a amarela ponta verde parte da amarela). */
export function biomeKeyForBelt(color: GraduationBeltColor | string): BiomeKey {
  const main = color.split("-")[0];
  return main in BIOMES ? (main as BiomeKey) : "green";
}

/** Nomes dos mundos de transição (faixas de duas cores). */
const MIXED_NAMES: Record<string, string> = {
  "yellow-green": "Campos com bosque",
  "green-blue": "Bosque do lago",
  "blue-red": "Lago de fogo",
  "red-black": "Vulcão à noite",
};

/**
 * Faixa de duas cores mistura os mundos: o chão e a trilha da cor principal,
 * o clima, as árvores, o lago e a noite da ponta. Assim nenhum mundo se repete.
 */
export function biomeForBelt(color: GraduationBeltColor | string): Biome {
  const [mainKey, tipKey] = color.split("-");
  const main: Biome = BIOMES[biomeKeyForBelt(mainKey)];
  if (!tipKey || !(tipKey in BIOMES)) return main;
  const tip: Biome = BIOMES[tipKey as BiomeKey];
  return {
    ...main,
    name: MIXED_NAMES[color] ?? `${main.name} e ${tip.name.toLowerCase()}`,
    weather: tip.weather,
    trees: tip.trees ?? main.trees,
    lake: Boolean(main.lake || tip.lake),
    night: tip.night,
  };
}

/** Recortes do village.png: [x, y, largura, altura]. A base do desenho fica no ponto do chão. */
export const DECO = {
  big: [0, 96, 64, 48],
  small: [64, 96, 32, 32],
  bush1: [64, 80, 16, 16],
  bush2: [80, 80, 16, 16],
  rock: [112, 64, 16, 16],
  dojang: [192, 96, 64, 80],
} as const;

export type DecoKind = keyof typeof DECO;

/** Folha de personagem 64x112: colunas = direção, linhas 0-3 = passos, 4 = golpe. */
export const SPRITE_DIRS = { down: 0, up: 1, left: 2, right: 3 } as const;
export type SpriteDir = keyof typeof SPRITE_DIRS;
export const SPRITE_ATTACK_ROW = 4;
