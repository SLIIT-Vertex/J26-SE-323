import type { CSSProperties, ReactNode } from "react";
import {
	DRAWINGS,
	foldRotation,
	NETS,
	type NetFace,
	netBox,
	type Point,
} from "./geometry";
import { type SandArtKey, sandArtReady, sandArtUrl } from "./shapeArt";
import type { SolidId } from "./shapeRules";
import { sandSounds } from "./shapeSounds";

/** A picture from the art manifest, or a placeholder shape until the art is ready. */
export function Art({
	art,
	className,
}: {
	art: SandArtKey;
	className?: string;
}) {
	return sandArtReady(art) ? (
		<img className={className} src={sandArtUrl(art)} alt="" />
	) : (
		<span className={`${className ?? ""} sand-shape`} data-art={art} />
	);
}

/** Kiki the crab with a speech bubble (the help games are Kiki's). */
export function KikiSays({
	mood = "idle",
	children,
}: {
	mood?: "idle" | "happy" | "think";
	children: ReactNode;
}) {
	return (
		<div className="kiki-says" data-mood={mood}>
			<Art
				art={
					mood === "happy"
						? "kikiHappy"
						: mood === "think"
							? "kikiThink"
							: "kikiIdle"
				}
				className="kiki-art"
			/>
			<p className="kiki-bubble" role="status">
				{children}
			</p>
		</div>
	);
}

const PAPER: Record<SolidId, string> = {
	cube: "#ffd23f",
	cuboid: "#ff9f43",
	triangular_pyramid: "#b388ff",
	cylinder: "#4fc3f7",
};

/**
 * A paper net that really folds: each face turns about the edge it shares with its parent face.
 * `folded` faces are turned; the rest lie flat. Turned up, the model tips back so the solid shows.
 */
export function FoldingNet({
	solid,
	folded,
	unit,
	className,
}: {
	solid: SolidId;
	folded: ReadonlySet<string>;
	/** Design px per net unit. */
	unit: number;
	className?: string;
}) {
	const faces = NETS[solid];
	const area = netBox(solid);
	const children = (parent: string | undefined): NetFace[] =>
		faces.filter((face) => face.parent === parent);
	const px = (value: number) =>
		`calc(var(--px) * ${(value * unit).toFixed(2)})`;
	const shape = (face: NetFace) =>
		face.circle ? (
			<circle cx={face.circle.cx} cy={face.circle.cy} r={face.circle.r} />
		) : (
			<polygon points={face.points.map(([x, y]) => `${x},${y}`).join(" ")} />
		);
	const hingeLine = (face: NetFace) =>
		face.hinge ? (
			<line
				className="net-hinge"
				x1={face.hinge[0][0]}
				y1={face.hinge[0][1]}
				x2={face.hinge[1][0]}
				y2={face.hinge[1][1]}
			/>
		) : null;
	const render = (face: NetFace): ReactNode => {
		const turn = foldRotation(face);
		const origin = turn ? turn.origin : ([0, 0] as Point);
		const style = {
			transformOrigin: `${px(origin[0] - area.x)} ${px(origin[1] - area.y)}`,
			transform:
				turn && folded.has(face.id)
					? `rotate3d(${turn.axis[0].toFixed(4)}, ${turn.axis[1].toFixed(4)}, 0, ${turn.angle.toFixed(2)}deg)`
					: "none",
		} as CSSProperties;
		return (
			<div key={face.id} className="net-face" data-face={face.id} style={style}>
				<svg
					className="net-paper"
					viewBox={`${area.x} ${area.y} ${area.w} ${area.h}`}
					aria-hidden="true"
				>
					<g fill={PAPER[solid]}>{shape(face)}</g>
					{hingeLine(face)}
				</svg>
				{children(face.id).map(render)}
			</div>
		);
	};
	const rising = folded.size > 0;
	return (
		<div
			className={`net-stage ${className ?? ""}`}
			style={{ width: px(area.w), height: px(area.h) } as CSSProperties}
			data-solid={solid}
		>
			<div className="net-model" data-rising={rising || undefined}>
				{children(undefined).map(render)}
			</div>
		</div>
	);
}

/**
 * A solid drawn from its real corners and edges (hidden edges dashed). In "vertices" or "edges"
 * mode each corner or edge can be tapped to mark it while counting.
 */
export function SolidDrawing({
	solid,
	mode = "none",
	marked,
	onTap,
	size,
}: {
	solid: SolidId;
	mode?: "none" | "vertices" | "edges";
	marked?: ReadonlySet<number>;
	onTap?(index: number): void;
	size: number;
}) {
	const drawing = DRAWINGS[solid];
	const xs = [
		...drawing.vertices.map(([x]) => x),
		...drawing.edges.flatMap((edge) =>
			edge.ellipse
				? [edge.ellipse.cx - edge.ellipse.rx, edge.ellipse.cx + edge.ellipse.rx]
				: [],
		),
	];
	const ys = [
		...drawing.vertices.map(([, y]) => y),
		...drawing.edges.flatMap((edge) =>
			edge.ellipse
				? [edge.ellipse.cy - edge.ellipse.ry, edge.ellipse.cy + edge.ellipse.ry]
				: [],
		),
	];
	const pad = 0.2;
	const minX = Math.min(...xs) - pad;
	const minY = Math.min(...ys) - pad;
	const w = Math.max(...xs) - Math.min(...xs) + pad * 2;
	const h = Math.max(...ys) - Math.min(...ys) + pad * 2;
	const edgePath = (index: number) => {
		const edge = drawing.edges[index];
		if (!edge) return "";
		if (edge.ellipse) {
			const { cx, cy, rx, ry } = edge.ellipse;
			return `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
		}
		const a = drawing.vertices[edge.from ?? 0] ?? [0, 0];
		const b = drawing.vertices[edge.to ?? 0] ?? [0, 0];
		return `M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}`;
	};
	const at = ([x, y]: Point) =>
		({
			left: `${((x - minX) / w) * 100}%`,
			top: `${((y - minY) / h) * 100}%`,
		}) as CSSProperties;
	const middle = (index: number): Point => {
		const edge = drawing.edges[index];
		if (edge?.ellipse)
			return [edge.ellipse.cx, edge.ellipse.cy + edge.ellipse.ry];
		const a = drawing.vertices[edge?.from ?? 0] ?? [0, 0];
		const b = drawing.vertices[edge?.to ?? 0] ?? [0, 0];
		const t = edge?.at ?? 0.5;
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
	};
	return (
		<span
			className="solid-drawing-box"
			data-mode={mode}
			style={{
				width: `calc(var(--px) * ${size})`,
				height: `calc(var(--px) * ${(size * h) / w})`,
			}}
		>
			<svg
				className="solid-drawing"
				viewBox={`${minX} ${minY} ${w} ${h}`}
				aria-hidden="true"
			>
				{drawing.outline.map(([a, b]) => (
					<line
						key={`${a[0]}-${a[1]}`}
						className="solid-outline"
						x1={a[0]}
						y1={a[1]}
						x2={b[0]}
						y2={b[1]}
					/>
				))}
				{drawing.edges.map((edge, index) => (
					<path
						// biome-ignore lint/suspicious/noArrayIndexKey: the edge order is the identity.
						key={index}
						className="solid-edge"
						data-hidden={edge.hidden || undefined}
						data-marked={(mode === "edges" && marked?.has(index)) || undefined}
						d={edgePath(index)}
					/>
				))}
				{mode !== "vertices" &&
					drawing.vertices.map(([x, y], index) => (
						<circle
							// biome-ignore lint/suspicious/noArrayIndexKey: the corner order is the identity.
							key={index}
							className="solid-vertex"
							cx={x}
							cy={y}
							r={0.04}
						/>
					))}
			</svg>
			{mode === "vertices" &&
				drawing.vertices.map((point, index) => (
					<button
						// biome-ignore lint/suspicious/noArrayIndexKey: the corner order is the identity.
						key={index}
						type="button"
						className="solid-tap"
						data-marked={marked?.has(index) || undefined}
						style={at(point)}
						aria-label={`කොන ${index + 1}`}
						onClick={() => onTap?.(index)}
					/>
				))}
			{mode === "edges" &&
				drawing.edges.map((_, index) => (
					<button
						// biome-ignore lint/suspicious/noArrayIndexKey: the edge order is the identity.
						key={index}
						type="button"
						className="solid-tap solid-tap-edge"
						data-marked={marked?.has(index) || undefined}
						style={at(middle(index))}
						aria-label={`දාරය ${index + 1}`}
						onClick={() => onTap?.(index)}
					/>
				))}
		</span>
	);
}

/** A face's print pressed into the sand. */
export function Stamp({
	shape,
}: {
	shape: "square" | "rectangle" | "triangle" | "circle";
}) {
	return <span className="stamp" data-shape={shape} aria-hidden="true" />;
}

/** Nimo with a speech bubble: every instruction and every reaction is said by him. */
export function NimoSays({
	mood = "idle",
	children,
	className,
}: {
	mood?: "idle" | "cheer" | "think";
	children: ReactNode;
	className?: string;
}) {
	return (
		<div className={`nimo-says ${className ?? ""}`} data-mood={mood}>
			<Art
				art={
					mood === "cheer"
						? "nimoCheer"
						: mood === "think"
							? "nimoThink"
							: "nimoIdle"
				}
				className="nimo-says-art"
			/>
			<p className="nimo-says-bubble" role="status">
				{children}
			</p>
		</div>
	);
}

/** A cash-register keypad: digits, and ⌫ to rub one out. */
export function Keypad({
	disabled = false,
	onDigit,
	onRubOut,
}: {
	disabled?: boolean;
	onDigit(digit: number): void;
	onRubOut(): void;
}) {
	return (
		<div className="keypad" data-locked={disabled || undefined}>
			{[7, 8, 9, 4, 5, 6, 1, 2, 3, 0].map((digit) => (
				<button
					key={digit}
					type="button"
					className="keypad-key"
					disabled={disabled}
					onClick={() => {
						sandSounds.play("key");
						onDigit(digit);
					}}
				>
					{digit}
				</button>
			))}
			<button
				type="button"
				className="keypad-key keypad-rub"
				disabled={disabled}
				aria-label="මකන්න"
				onClick={() => {
					sandSounds.play("back");
					onRubOut();
				}}
			>
				⌫
			</button>
		</div>
	);
}

/** A cell of the bill the keypad types into. */
export function AmountCell({
	id,
	value,
	selected,
	disabled = false,
	label,
	unit,
	onSelect,
}: {
	id: string;
	value: string;
	selected: boolean;
	disabled?: boolean;
	label: string;
	unit?: string;
	onSelect(id: string): void;
}) {
	return (
		<button
			type="button"
			className="amount-cell"
			data-selected={selected || undefined}
			disabled={disabled}
			aria-label={label}
			onClick={() => {
				sandSounds.play("tap");
				onSelect(id);
			}}
		>
			{unit && <small>{unit}</small>}
			<strong>{value === "" ? "?" : value}</strong>
		</button>
	);
}

/** Types a digit into a cell's text (at most `width` digits, no leading zeros). */
export const typeDigit = (text: string, digit: number, width: number) =>
	text.length >= width
		? text
		: text === "0"
			? String(digit)
			: `${text}${digit}`;
