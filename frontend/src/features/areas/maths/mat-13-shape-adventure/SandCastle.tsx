import { useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { MissionOutcome } from "../../../mobile-learning-flow/landscape/useHardFirstEpisode";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import { foldSteps } from "./geometry";
import { SAND_SOLIDS } from "./shapeArt";
import {
	AmountCell,
	Art,
	FoldingNet,
	Keypad,
	NimoSays,
	SolidDrawing,
	typeDigit,
} from "./shapeParts";
import {
	CASTLE_PARTS,
	EXAMPLE_NAMES,
	FIELD_NAMES,
	FIELDS,
	type Field,
	netResponse,
	ORIENTATION_NAMES,
	type Orientation,
	orientationResponse,
	type SandTask,
	SOLID_NAMES,
	type SolidId,
	tableResponse,
} from "./shapeRules";
import { sandSounds } from "./shapeSounds";

/** What a straight-and-level example looks like at the castle. */
export function OrientationPicture({
	example,
	test,
}: {
	example: string;
	/** A help stage: the tool tried on it ("level" shows the bubble, "plumb" hangs the line). */
	test?: "level" | "plumb" | null;
}) {
	const flat = example === "spirit_level" || example === "shelf";
	return (
		<span
			className="orient-picture"
			data-example={example}
			data-flat={flat || undefined}
		>
			{example === "spirit_level" && (
				<Art art="spiritLevel" className="orient-level" />
			)}
			{example === "shelf" && <span className="orient-shelf" />}
			{example === "plumb_line" && (
				<>
					<span className="orient-arm" />
					<Art art="plumbLine" className="orient-plumb" />
				</>
			)}
			{example === "wall_edge" && (
				<span className="orient-wall">
					<i />
				</span>
			)}
			{test === "level" && (
				<span className="orient-test-level" data-centred={flat || undefined}>
					<Art art="spiritLevel" className="orient-test-art" />
					<b className="orient-bubble" />
				</span>
			)}
			{test === "plumb" && (
				<span className="orient-test-plumb" data-lined={!flat || undefined}>
					<Art art="plumbLine" className="orient-test-art" />
				</span>
			)}
		</span>
	);
}

/**
 * වැලි මාලිගාව හදමු! The sandcastle on the beach. Missing pieces: each empty spot needs a cube
 * block, a long bridge, a round tower or a pointed roof; the child puts the paper net that folds
 * into it on each spot. Straight and level: say whether each platform, ledge, plumb line and wall
 * is horizontal or vertical. Kiki's shape sign: count each solid's faces, corners and edges.
 * Nothing is checked until the flag goes up; then the nets fold into sand pieces and Kiki dances,
 * or the castle wobbles while Nimo thinks.
 */
export function SandCastle({
	task,
	prompt,
	returning,
	outcome,
	busy,
	evidence,
	onSubmit,
}: {
	task: SandTask;
	prompt: string;
	returning: boolean;
	outcome: MissionOutcome;
	busy: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onSubmit(response: ConstructedResponse): void;
}) {
	const playing = outcome === "playing";
	const [placed, setPlaced] = useState<Partial<Record<SolidId, SolidId>>>({});
	const [order, setOrder] = useState<SolidId[]>([]);
	const [spot, setSpot] = useState<SolidId | null>(null);
	const [chosen, setChosen] = useState<Record<string, Orientation>>({});
	const [cells, setCells] = useState<Record<string, string>>({});
	const [picked, setPicked] = useState<string | null>(null);
	const mood =
		outcome === "correct" ? "cheer" : outcome === "wrong" ? "think" : "idle";

	const ready =
		task.kind === "nets"
			? task.solids.every((solid) => placed[solid])
			: task.kind === "orientation"
				? task.examples.every((example) => chosen[example])
				: task.rows.every((solid) =>
						FIELDS.every((field) => (cells[`${solid}:${field}`] ?? "") !== ""),
					);
	const usedNets = new Set(Object.values(placed));
	const target = spot ?? task.solids.find((solid) => !placed[solid]) ?? null;

	const putNet = (net: SolidId) => {
		if (!playing || !target || usedNets.has(net)) return;
		evidence.note("move");
		sandSounds.play("place");
		setPlaced({ ...placed, [target]: net });
		setOrder([...order, target]);
		setSpot(null);
	};
	const takeBack = (solid: SolidId) => {
		if (!playing || !placed[solid]) return;
		sandSounds.play("back");
		const next = { ...placed };
		delete next[solid];
		setPlaced(next);
		setSpot(solid);
	};
	const choose = (example: string, orientation: Orientation) => {
		if (!playing) return;
		evidence.note("move");
		sandSounds.play("tap");
		setChosen({ ...chosen, [example]: orientation });
	};
	const cellIds = task.rows.flatMap((solid) =>
		FIELDS.map((field) => `${solid}:${field}`),
	);
	const selected =
		picked ??
		cellIds.find((id) => (cells[id] ?? "") === "") ??
		cellIds[0] ??
		null;
	const type = (digit: number) => {
		if (!selected) return;
		evidence.note("digit", cellIds.indexOf(selected));
		setCells({
			...cells,
			[selected]: typeDigit(cells[selected] ?? "", digit, 2),
		});
	};
	const submit = () => {
		sandSounds.play("pop");
		if (task.kind === "nets") onSubmit(netResponse(task, placed, order));
		else if (task.kind === "orientation")
			onSubmit(orientationResponse(task, chosen));
		else
			onSubmit(
				tableResponse(
					task,
					Object.fromEntries(
						task.rows.map((solid) => [
							solid,
							Object.fromEntries(
								FIELDS.map((field) => [
									field,
									Number(cells[`${solid}:${field}`] || "0"),
								]),
							) as Record<Field, number>,
						]),
					),
				),
			);
	};

	const said =
		outcome === "correct"
			? "හරියටම හරි! අපේ මාලිගාව ලෑස්තියි!"
			: outcome === "wrong"
				? "අපොයි! මාලිගාව පොඩ්ඩක් පැටලුණා."
				: `${returning ? "අලුත් මාලිගාවක්! " : ""}${prompt}`;

	return (
		<div
			className="sand-castle"
			data-kind={task.kind}
			data-outcome={outcome}
			data-ready={ready || undefined}
		>
			<NimoSays mood={mood} className="castle-nimo">
				{said}
			</NimoSays>
			<div
				className="castle-scene"
				data-wobble={outcome === "wrong" || undefined}
			>
				<Art art="castle" className="castle-art" />
				{task.kind === "nets" &&
					task.solids.map((solid) => {
						const net = placed[solid];
						return (
							<button
								key={solid}
								type="button"
								className="castle-spot"
								data-solid={solid}
								data-target={(playing && target === solid) || undefined}
								data-filled={Boolean(net) || undefined}
								disabled={!playing}
								aria-label={`${CASTLE_PARTS[solid]} තැන`}
								onClick={() => (net ? takeBack(solid) : setSpot(solid))}
							>
								{outcome === "correct" ? (
									<Art art={SAND_SOLIDS[solid]} className="castle-piece" />
								) : net ? (
									<FoldingNet
										solid={net}
										unit={net === "cylinder" ? 26 : 34}
										folded={new Set()}
										className="castle-net"
									/>
								) : (
									<span className="castle-spot-name">
										{CASTLE_PARTS[solid]}
									</span>
								)}
							</button>
						);
					})}
				{task.kind === "orientation" && (
					<div className="castle-checks">
						{task.examples.map((example) => (
							<div
								key={example}
								className="castle-check"
								data-chosen={chosen[example]}
							>
								<OrientationPicture example={example} />
								<small>{EXAMPLE_NAMES[example] ?? example}</small>
								<span className="castle-check-buttons">
									{(["horizontal", "vertical"] as const).map((orientation) => (
										<button
											key={orientation}
											type="button"
											className="orient-choice"
											data-chosen={chosen[example] === orientation || undefined}
											disabled={!playing}
											aria-label={`${EXAMPLE_NAMES[example] ?? example} ${ORIENTATION_NAMES[orientation]}`}
											onClick={() => choose(example, orientation)}
										>
											{ORIENTATION_NAMES[orientation]}
										</button>
									))}
								</span>
							</div>
						))}
					</div>
				)}
				{outcome === "correct" && (
					<span className="castle-flag" aria-hidden="true">
						<Art art="starBurst" className="castle-burst" />
						<i>🚩</i>
					</span>
				)}
				{outcome === "correct" && (
					<Art art="kikiHappy" className="castle-kiki" />
				)}
			</div>
			{task.kind === "nets" && (
				<div className="net-tray">
					<small>
						{target
							? `${CASTLE_PARTS[target]}ට ගැළපෙන කඩදාසිය තෝරමු`
							: "හැම තැනටම කඩදාසි දැම්මා!"}
					</small>
					<div className="net-tray-row">
						{task.nets.map((net) => (
							<button
								key={net}
								type="button"
								className="net-pick"
								disabled={!playing || usedNets.has(net)}
								aria-label={`කඩදාසි පතරොම ${task.nets.indexOf(net) + 1}`}
								onClick={() => putNet(net)}
							>
								<FoldingNet
									solid={net}
									unit={net === "cylinder" ? 30 : 40}
									folded={new Set()}
								/>
							</button>
						))}
					</div>
				</div>
			)}
			{task.kind === "table" && (
				<div className="castle-sign">
					<div className="sign-table">
						<span className="sign-head" />
						{FIELDS.map((field) => (
							<span key={field} className="sign-head">
								{FIELD_NAMES[field]}
							</span>
						))}
						{task.rows.map((solid) => (
							<div key={solid} className="sign-row">
								<span className="sign-solid">
									<SolidDrawing solid={solid} size={90} />
									<small>{SOLID_NAMES[solid]}</small>
								</span>
								{FIELDS.map((field) => (
									<AmountCell
										key={field}
										id={`${solid}:${field}`}
										value={cells[`${solid}:${field}`] ?? ""}
										selected={selected === `${solid}:${field}`}
										disabled={!playing}
										label={`${SOLID_NAMES[solid]} ${FIELD_NAMES[field]}`}
										onSelect={setPicked}
									/>
								))}
							</div>
						))}
					</div>
					<Keypad
						disabled={!playing}
						onDigit={type}
						onRubOut={() =>
							selected &&
							setCells({
								...cells,
								[selected]: (cells[selected] ?? "").slice(0, -1),
							})
						}
					/>
				</div>
			)}
			{ready && (
				<button
					type="button"
					className="game-action castle-send"
					disabled={busy || !playing}
					onClick={submit}
				>
					🚩 කොඩිය දාමු!
				</button>
			)}
		</div>
	);
}

/** Every fold of a net at once (a finished paper solid). */
export const allFolds = (solid: SolidId) => new Set(foldSteps(solid));
