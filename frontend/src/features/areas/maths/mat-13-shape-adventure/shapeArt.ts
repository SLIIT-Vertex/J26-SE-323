/**
 * Art for Nimo's Sandcastle. A file is used only when `ready` is true; until then the games draw a
 * placeholder shape in its place. Paths starting with "/" are shared art (Nimo); `kit/` holds the
 * open-licence (CC0) pieces: wooden panels and keys, the paper pattern, a sparkle, a star burst and
 * confetti.
 */

import { NIMO } from "../../../mobile-learning-flow/landscape/nimo";
import type { SolidId } from "./shapeRules";

export const SAND_ART_ROOT = "/curriculum/game/G5-AREA-MAT-13";

export const SAND_ART = {
	nimoIdle: { file: NIMO.idle, ready: true },
	nimoCheer: { file: NIMO.cheer, ready: true },
	nimoThink: { file: NIMO.think, ready: true },
	/** The sunny beach behind all three games. */
	bgBeach: { file: "bg-beach.webp", ready: true },
	/** The sandcastle's base wall, with room on top and at the sides for the missing pieces. */
	castle: { file: "sandcastle.webp", ready: true },
	sandCube: { file: "sand-cube.webp", ready: true },
	sandCuboid: { file: "sand-cuboid.webp", ready: true },
	sandCylinder: { file: "sand-cylinder.webp", ready: true },
	sandPyramid: { file: "sand-pyramid.webp", ready: true },
	mouldCube: { file: "mould-cube.webp", ready: true },
	mouldCuboid: { file: "mould-cuboid.webp", ready: true },
	mouldCylinder: { file: "mould-cylinder.webp", ready: true },
	mouldPyramid: { file: "mould-pyramid.webp", ready: true },
	spiritLevel: { file: "spirit-level.webp", ready: true },
	plumbLine: { file: "plumb-line.webp", ready: true },
	/** Kiki the crab, who has the magic sand moulds. */
	kikiIdle: { file: "kiki-idle.webp", ready: true },
	kikiHappy: { file: "kiki-happy.webp", ready: true },
	kikiThink: { file: "kiki-think.webp", ready: true },
	sparkle: { file: "kit/sparkle.png", ready: true },
	starBurst: { file: "kit/star-burst.png", ready: true },
	confetti: { file: "kit/confetti.png", ready: true },
} as const satisfies Record<string, { file: string; ready: boolean }>;

export type SandArtKey = keyof typeof SAND_ART;

export function sandArtUrl(key: SandArtKey): string {
	const file: string = SAND_ART[key].file;
	return file.startsWith("/") ? file : `${SAND_ART_ROOT}/${file}`;
}

export function sandArtReady(key: SandArtKey): boolean {
	return SAND_ART[key].ready;
}

export const SAND_SOLIDS: Record<SolidId, SandArtKey> = {
	cube: "sandCube",
	cuboid: "sandCuboid",
	cylinder: "sandCylinder",
	triangular_pyramid: "sandPyramid",
};

export const MOULDS: Record<SolidId, SandArtKey> = {
	cube: "mouldCube",
	cuboid: "mouldCuboid",
	cylinder: "mouldCylinder",
	triangular_pyramid: "mouldPyramid",
};
