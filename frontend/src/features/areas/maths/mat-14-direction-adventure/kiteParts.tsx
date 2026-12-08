import {
	type CSSProperties,
	type PointerEvent,
	type ReactNode,
	useRef,
} from "react";
import {
	FLAG_COLOURS,
	flagUrl,
	type KiteArtKey,
	kiteArtReady,
	kiteArtUrl,
	PLACE_ART,
} from "./kiteArt";
import {
	type Direction,
	DIRECTION_NAMES,
	DIRECTIONS,
	directionOfDrag,
	type KiteTask,
	MAIN_DIRECTIONS,
	PLACE_NAMES,
	STEP,
	type Spot,
} from "./kiteRules";

/** A picture from the art manifest, or a placeholder shape until the art is ready. */
export function Art({
	art,
	className,
	style,
}: {
	art: KiteArtKey;
	className?: string;
	style?: CSSProperties;
}) {
	return kiteArtReady(art) ? (
		<img className={className} style={style} src={kiteArtUrl(art)} alt="" />
	) : (
		<span
			className={`${className ?? ""} kite-shape`}
			style={style}
			data-art={art}
		/>
	);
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

/** The direction word Nimo asks for, in colour. */
export const Say = ({ children }: { children: ReactNode }) => (
	<b className="kite-say">{children}</b>
);

/** The map compass: north at the top, the four main directions written round it. */
export function CompassCard({ className }: { className?: string }) {
	return (
		<div className={`compass-card ${className ?? ""}`} aria-hidden="true">
			<Art art="compassRose" className="compass-rose" />
			{MAIN_DIRECTIONS.map((direction) => (
				<span key={direction} className="compass-word" data-at={direction}>
					{DIRECTION_NAMES[direction]}
				</span>
			))}
		</div>
	);
}

/** Where a spot sits on a board: `reach` design px away, sideways spots `side` px. */
export function spotPoint(
	direction: Direction,
	centre: readonly [number, number],
	reach: number,
	side = reach,
): [number, number] {
	const [dx, dy] = STEP[direction];
	return [centre[0] + dx * (dy === 0 ? side : reach), centre[1] + dy * reach];
}

export const px = (value: number) => `calc(var(--px) * ${value})`;

/** A planted flag in the colour of the ask it answered, with that direction written on it. */
export function PlantedFlag({
	direction,
	colour,
	waving = false,
}: {
	direction: Direction;
	colour: string;
	waving?: boolean;
}) {
	return (
		<span className="planted-flag" data-waving={waving || undefined}>
			<img src={flagUrl(colour)} alt="" />
			<small>{DIRECTION_NAMES[direction]}</small>
		</span>
	);
}

/** The colour of a direction's flag: its place in Nimo's list of asks. */
export const colourOf = (task: KiteTask, direction: Direction) =>
	FLAG_COLOURS[task.asks.indexOf(direction) % FLAG_COLOURS.length] ?? "red";

/** A place in the playground (or an empty flag stand), with its name. */
export function SpotPicture({ spot }: { spot: Spot }) {
	const art = spot.place ? PLACE_ART[spot.place] : undefined;
	return (
		<>
			{art ? (
				<Art art={art} className="spot-art" />
			) : (
				<Art art="marker" className="spot-stand" />
			)}
			{spot.place && (
				<small className="spot-name">
					{PLACE_NAMES[spot.place] ?? spot.place}
				</small>
			)}
		</>
	);
}

/** A path drawn from the middle out to a spot (the kite's route). */
export function RouteLine({
	from,
	to,
	fresh = false,
}: {
	from: readonly [number, number];
	to: readonly [number, number];
	fresh?: boolean;
}) {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
	return (
		<span
			className="route-line"
			data-fresh={fresh || undefined}
			aria-hidden="true"
			style={{
				left: px(from[0]),
				top: px(from[1]),
				width: px(length),
				transform: `rotate(${angle}deg)`,
			}}
		/>
	);
}

/** The kite blown out from a point to another, once (it fades on arrival). */
export function FlyingKite({
	from,
	to,
}: {
	from: readonly [number, number];
	to: readonly [number, number];
}) {
	return (
		<span
			className="flying-kite"
			aria-hidden="true"
			style={
				{
					left: px(from[0]),
					top: px(from[1]),
					"--dx": px(to[0] - from[0]),
					"--dy": px(to[1] - from[1]),
				} as CSSProperties
			}
		>
			<Art art="kite" className="kite-art" />
		</span>
	);
}

const ARROWS: Record<Direction, string> = {
	north: "↑",
	north_east: "↗",
	east: "→",
	south_east: "↘",
	south: "↓",
	south_west: "↙",
	west: "←",
	north_west: "↖",
};

/** The pad's cells, top row first. */
const PAD: (Direction | null)[] = [
	"north_west",
	"north",
	"north_east",
	"west",
	null,
	"east",
	"south_west",
	"south",
	"south_east",
];

/** Yellow arrow buttons, one per direction the game allows (4 or 8), laid out like a map. */
export function ArrowPad({
	four = false,
	disabled = false,
	ghost,
	middle,
	onGo,
}: {
	four?: boolean;
	disabled?: boolean;
	/** The arrow a help stage shows faintly. */
	ghost?: Direction | null;
	middle?: ReactNode;
	onGo(direction: Direction): void;
}) {
	return (
		<div className="arrow-pad" data-four={four || undefined}>
			{PAD.map((direction, at) =>
				direction === null ? (
					<span key="middle" className="arrow-pad-middle">
						{middle}
					</span>
				) : four && !MAIN_DIRECTIONS.includes(direction) ? (
					<span key={direction} />
				) : (
					<button
						key={direction}
						type="button"
						className="arrow-key"
						data-ghost={ghost === direction || undefined}
						aria-label={ARROWS[direction]}
						disabled={disabled}
						onClick={() => onGo(direction)}
						style={
							{
								"--turn": `${DIRECTIONS.indexOf(direction) * 45}deg`,
								gridArea: `${Math.floor(at / 3) + 1} / ${(at % 3) + 1}`,
							} as CSSProperties
						}
					>
						<Art art="arrow" className="arrow-key-art" />
					</button>
				),
			)}
		</div>
	);
}

/** Drag (or swipe) anywhere on a board to pick a direction. */
export function useDragDirection(
	onGo: (direction: Direction) => void,
	{ four = false, enabled = true } = {},
) {
	const start = useRef<[number, number] | null>(null);
	return {
		onPointerDown: (event: PointerEvent) => {
			if (!enabled) return;
			if ((event.target as HTMLElement).closest("button")) return;
			start.current = [event.clientX, event.clientY];
		},
		onPointerUp: (event: PointerEvent) => {
			const from = start.current;
			start.current = null;
			if (!from || !enabled) return;
			const direction = directionOfDrag(
				event.clientX - from[0],
				event.clientY - from[1],
				four,
			);
			if (direction) onGo(direction);
		},
		onPointerCancel: () => {
			start.current = null;
		},
	};
}
