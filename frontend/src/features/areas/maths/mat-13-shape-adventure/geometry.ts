/**
 * Shape geometry for Nimo's Sandcastle: each solid's net as a tree of faces hinged on their parent's
 * edges (so it really folds), and each solid's corners and edges drawn in an oblique view (so they
 * can be counted). Units are abstract; the drawing scales them.
 */

import type { SolidId } from "./shapeRules";

export type Point = readonly [number, number];

export type NetFace = {
	id: string;
	points: Point[];
	/** The face this one folds against, and the shared edge it turns about. */
	parent?: string;
	hinge?: [Point, Point];
	/** How far it turns when folded (degrees). */
	angle?: number;
	/** A round face (the cylinder's ends): centre and radius instead of points. */
	circle?: { cx: number; cy: number; r: number };
};

const rect = (x: number, y: number, w: number, h: number): Point[] => [
	[x, y],
	[x + w, y],
	[x + w, y + h],
	[x, y + h],
];

const H = Math.sqrt(3);
/** A regular tetrahedron folds each side face 180° − 70.53° about its base edge. */
const TETRA = 180 - (Math.acos(1 / 3) * 180) / Math.PI;
const STRIPS = 12;
const ROUND = Math.PI;
const TALL = 1.6;
const STRIP = ROUND / STRIPS;

function cylinderNet(): NetFace[] {
	const faces: NetFace[] = [];
	for (let at = 0; at < STRIPS; at++)
		faces.push({
			id: `side-${at}`,
			points: rect(at * STRIP, 0, STRIP, TALL),
			...(at > 0
				? {
						parent: `side-${at - 1}`,
						hinge: [
							[at * STRIP, 0],
							[at * STRIP, TALL],
						] as [Point, Point],
						angle: 360 / STRIPS,
					}
				: {}),
		});
	const cx = STRIP / 2;
	faces.push(
		{
			id: "top",
			points: [],
			circle: { cx, cy: -0.5, r: 0.5 },
			parent: "side-0",
			hinge: [
				[0, 0],
				[STRIP, 0],
			],
			angle: 90,
		},
		{
			id: "bottom",
			points: [],
			circle: { cx, cy: TALL + 0.5, r: 0.5 },
			parent: "side-0",
			hinge: [
				[0, TALL],
				[STRIP, TALL],
			],
			angle: 90,
		},
	);
	return faces;
}

export const NETS: Record<SolidId, NetFace[]> = {
	cube: [
		{ id: "base", points: rect(1, 1, 1, 1) },
		{
			id: "up",
			points: rect(1, 0, 1, 1),
			parent: "base",
			hinge: [
				[1, 1],
				[2, 1],
			],
			angle: 90,
		},
		{
			id: "left",
			points: rect(0, 1, 1, 1),
			parent: "base",
			hinge: [
				[1, 1],
				[1, 2],
			],
			angle: 90,
		},
		{
			id: "right",
			points: rect(2, 1, 1, 1),
			parent: "base",
			hinge: [
				[2, 1],
				[2, 2],
			],
			angle: 90,
		},
		{
			id: "down",
			points: rect(1, 2, 1, 1),
			parent: "base",
			hinge: [
				[1, 2],
				[2, 2],
			],
			angle: 90,
		},
		{
			id: "lid",
			points: rect(1, 3, 1, 1),
			parent: "down",
			hinge: [
				[1, 3],
				[2, 3],
			],
			angle: 90,
		},
	],
	cuboid: [
		{ id: "base", points: rect(1, 1, 2, 1) },
		{
			id: "up",
			points: rect(1, 0, 2, 1),
			parent: "base",
			hinge: [
				[1, 1],
				[3, 1],
			],
			angle: 90,
		},
		{
			id: "left",
			points: rect(0, 1, 1, 1),
			parent: "base",
			hinge: [
				[1, 1],
				[1, 2],
			],
			angle: 90,
		},
		{
			id: "right",
			points: rect(3, 1, 1, 1),
			parent: "base",
			hinge: [
				[3, 1],
				[3, 2],
			],
			angle: 90,
		},
		{
			id: "down",
			points: rect(1, 2, 2, 1),
			parent: "base",
			hinge: [
				[1, 2],
				[3, 2],
			],
			angle: 90,
		},
		{
			id: "lid",
			points: rect(1, 3, 2, 1),
			parent: "down",
			hinge: [
				[1, 3],
				[3, 3],
			],
			angle: 90,
		},
	],
	triangular_pyramid: [
		{
			id: "base",
			points: [
				[0.5, H / 2],
				[1.5, H / 2],
				[1, H],
			],
		},
		{
			id: "top",
			points: [
				[1, 0],
				[1.5, H / 2],
				[0.5, H / 2],
			],
			parent: "base",
			hinge: [
				[0.5, H / 2],
				[1.5, H / 2],
			],
			angle: TETRA,
		},
		{
			id: "left",
			points: [
				[0, H],
				[0.5, H / 2],
				[1, H],
			],
			parent: "base",
			hinge: [
				[0.5, H / 2],
				[1, H],
			],
			angle: TETRA,
		},
		{
			id: "right",
			points: [
				[2, H],
				[1, H],
				[1.5, H / 2],
			],
			parent: "base",
			hinge: [
				[1.5, H / 2],
				[1, H],
			],
			angle: TETRA,
		},
	],
	cylinder: cylinderNet(),
};

/** The fold steps of a net: every face but the first, in order. */
export const foldSteps = (solid: SolidId) =>
	NETS[solid].filter((face) => face.parent).map((face) => face.id);

/** The net's bounding box (circles included). */
export function netBox(solid: SolidId) {
	const xs: number[] = [];
	const ys: number[] = [];
	for (const face of NETS[solid]) {
		if (face.circle) {
			xs.push(face.circle.cx - face.circle.r, face.circle.cx + face.circle.r);
			ys.push(face.circle.cy - face.circle.r, face.circle.cy + face.circle.r);
		}
		for (const [x, y] of face.points) {
			xs.push(x);
			ys.push(y);
		}
	}
	return {
		x: Math.min(...xs),
		y: Math.min(...ys),
		w: Math.max(...xs) - Math.min(...xs),
		h: Math.max(...ys) - Math.min(...ys),
	};
}

/**
 * The rotation that folds a face up towards the viewer about its hinge: the axis runs along the
 * hinge, and its sign is chosen so the face's far side rises out of the paper.
 */
export function foldRotation(face: NetFace) {
	if (!face.hinge || face.angle === undefined) return null;
	const [[px, py], [qx, qy]] = face.hinge;
	const length = Math.hypot(qx - px, qy - py);
	const dx = (qx - px) / length;
	const dy = (qy - py) / length;
	const [cx, cy] = face.circle
		? [face.circle.cx, face.circle.cy]
		: face.points.reduce<[number, number]>(
				([sx, sy], [x, y]) => [
					sx + x / face.points.length,
					sy + y / face.points.length,
				],
				[0, 0],
			);
	const side = Math.sign(dx * (cy - py) - dy * (cx - px)) || 1;
	return {
		origin: [px, py] as Point,
		axis: [dx, dy] as Point,
		angle: side * face.angle,
	};
}

/** ---- Corners and edges, drawn in an oblique view ---- */

type V3 = readonly [number, number, number];

export type Drawing = {
	vertices: Point[];
	/** Each edge: its two ends (corner indices), or an ellipse for the cylinder's round edges. */
	edges: {
		from?: number;
		to?: number;
		ellipse?: { cx: number; cy: number; rx: number; ry: number };
		hidden?: boolean;
		/** Where along the edge its tap handle sits (0 = `from`, 1 = `to`); the middle by default. */
		at?: number;
	}[];
	/** Outline lines that are not edges (the cylinder's sides). */
	outline: [Point, Point][];
};

/** An oblique view: depth runs up and to the right, so no two corners land on the same spot. */
const iso = ([x, y, z]: V3): Point => [x + z * 0.5, -y - z * 0.4];

function box(w: number, h: number, d: number): Drawing {
	const corners: V3[] = [
		[0, 0, 0],
		[w, 0, 0],
		[w, 0, d],
		[0, 0, d],
		[0, h, 0],
		[w, h, 0],
		[w, h, d],
		[0, h, d],
	];
	const pairs = [
		[0, 1],
		[1, 2],
		[2, 3],
		[3, 0],
		[4, 5],
		[5, 6],
		[6, 7],
		[7, 4],
		[0, 4],
		[1, 5],
		[2, 6],
		[3, 7],
	] as const;
	return {
		vertices: corners.map(iso),
		edges: pairs.map(([from, to]) => ({
			from,
			to,
			hidden: from === 3 || to === 3,
			// A hidden edge's handle sits near the hidden corner, clear of the front edges.
			at: to === 3 ? 0.75 : from === 3 ? 0.3 : 0.5,
		})),
		outline: [],
	};
}

function pyramid(): Drawing {
	const corners: V3[] = [
		[0, 0, 0],
		[1.2, 0, 0],
		[0.6, 0, 1.04],
		[0.6, 1.1, 0.35],
	];
	const pairs = [
		[0, 1],
		[1, 2],
		[2, 0],
		[0, 3],
		[1, 3],
		[2, 3],
	] as const;
	return {
		vertices: corners.map(iso),
		edges: pairs.map(([from, to]) => ({
			from,
			to,
			hidden: from === 2 || to === 2,
			at:
				to === 2 ? 0.7 : from === 2 && to === 3 ? 0.6 : from === 2 ? 0.3 : 0.5,
		})),
		outline: [],
	};
}

function cylinder(): Drawing {
	const rx = 0.6;
	const ry = 0.25;
	return {
		vertices: [],
		edges: [
			{ ellipse: { cx: 0, cy: -1.2, rx, ry } },
			{ ellipse: { cx: 0, cy: 0, rx, ry } },
		],
		outline: [
			[
				[-rx, -1.2],
				[-rx, 0],
			],
			[
				[rx, -1.2],
				[rx, 0],
			],
		],
	};
}

export const DRAWINGS: Record<SolidId, Drawing> = {
	cube: box(1, 1, 1),
	cuboid: box(1.8, 0.9, 0.9),
	triangular_pyramid: pyramid(),
	cylinder: cylinder(),
};

/** The flat faces of a solid, as the shapes they stamp into the sand. */
export const FACE_STAMPS: Record<
	SolidId,
	("square" | "rectangle" | "triangle" | "circle")[]
> = {
	cube: ["square", "square", "square", "square", "square", "square"],
	cuboid: [
		"square",
		"rectangle",
		"rectangle",
		"rectangle",
		"rectangle",
		"square",
	],
	triangular_pyramid: ["triangle", "triangle", "triangle", "triangle"],
	cylinder: ["circle", "circle"],
};
