import { useEffect, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import { DRAWINGS, FACE_STAMPS } from "./geometry";
import { OrientationPicture } from "./SandCastle";
import { MOULDS } from "./shapeArt";
import { Art, KikiSays, SolidDrawing, Stamp } from "./shapeParts";
import {
	type Counts,
	EXAMPLE_NAMES,
	FIELD_NAMES,
	type Field,
	ORIENTATION_NAMES,
	type Orientation,
	orientationResponse,
	type SandTask,
	SOLID_NAMES,
	type SolidId,
	tableResponse,
} from "./shapeRules";
import { sandSounds } from "./shapeSounds";

type Evidence = ReturnType<typeof useMoveEvidence>;
type BoardProps = {
	task: SandTask;
	demo?: boolean;
	hint?: boolean;
	evidence: Evidence;
	onResponse(response: ConstructedResponse | null): void;
};

/**
 * වැලි අච්චුවලින් හැඩ හදමු! Kiki's magic sand moulds. Counting: press each mould into the sand
 * face by face (a cylinder's round side only rolls, so it leaves no flat print), then tap every
 * corner and every edge. Straight and level: try the spirit level and the plumb line on each
 * thing before saying whether it is horizontal or vertical.
 */
export function SandMoulds(props: BoardProps) {
	return props.task.kind === "orientation" ? (
		<LevelCheck {...props} />
	) : (
		<CountShapes {...props} />
	);
}

const TRUE_COUNTS: Record<SolidId, Required<Counts>> = {
	cube: { faces: 6, vertices: 8, edges: 12 },
	cuboid: { faces: 6, vertices: 8, edges: 12 },
	cylinder: { faces: 2, vertices: 0, edges: 2 },
	triangular_pyramid: { faces: 4, vertices: 4, edges: 6 },
};

function CountShapes({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: BoardProps) {
	const [counts, setCounts] = useState<Partial<Record<SolidId, Counts>>>(() =>
		demo ? { ...TRUE_COUNTS } : {},
	);
	const [stage, setStage] = useState<Field>("faces");
	const [stamps, setStamps] = useState(0);
	const [marked, setMarked] = useState<Set<number>>(new Set());
	const [rolling, setRolling] = useState(0);
	const [nudge, setNudge] = useState<string | null>(null);
	const current =
		task.rows.find((solid) => counts[solid]?.edges === undefined) ?? null;
	const done = current === null;

	useEffect(() => {
		onResponse(demo || !done ? null : tableResponse(task, counts));
	}, [demo, done, task, counts, onResponse]);

	if (!current) {
		return (
			<div className="sand-moulds" data-demo={demo || undefined} data-done>
				<KikiSays mood="happy">
					{demo ? "හැම හැඩේකම මුහුණත්, කොන්, දාර ගණන් කළා!" : "හරියටම හරි! තව එකක් හදමු!"}
				</KikiSays>
				<div className="count-summary">
					{task.rows.map((solid) => (
						<span key={solid} className="count-summary-row">
							<SolidDrawing solid={solid} size={70} />
							<b>{SOLID_NAMES[solid]}</b>
							<span>
								{(["faces", "vertices", "edges"] as const)
									.map(
										(field) =>
											`${FIELD_NAMES[field]} ${counts[solid]?.[field] ?? 0}`,
									)
									.join(" · ")}
							</span>
						</span>
					))}
				</div>
			</div>
		);
	}

	const faces = FACE_STAMPS[current];
	const press = () => {
		if (demo) return;
		if (stamps >= faces.length) {
			sandSounds.play("wobble");
			setNudge(
				current === "cylinder"
					? "රවුම් පැත්ත පෙරළෙනවා විතරයි! තව පැතලි මුහුණතක් නෑ."
					: "ඔක්කොම මුහුණත් තද කළා!",
			);
			return;
		}
		evidence.note("move");
		sandSounds.play("stamp");
		setNudge(null);
		setStamps(stamps + 1);
	};
	const toggle = (index: number) => {
		if (demo) return;
		evidence.note("move");
		sandSounds.play(marked.has(index) ? "back" : "tap");
		const next = new Set(marked);
		if (next.has(index)) next.delete(index);
		else next.add(index);
		setMarked(next);
	};
	const next = () => {
		if (demo) return;
		sandSounds.play("ding");
		const value = stage === "faces" ? stamps : marked.size;
		setCounts({ ...counts, [current]: { ...counts[current], [stage]: value } });
		setMarked(new Set());
		setNudge(null);
		if (stage === "faces") setStage("vertices");
		else if (stage === "vertices") setStage("edges");
		else {
			setStage("faces");
			setStamps(0);
		}
	};
	const roll = () => {
		if (demo) return;
		sandSounds.play(current === "cylinder" ? "roll" : "wobble");
		setRolling(rolling + 1);
	};
	const drawing = DRAWINGS[current];
	const total =
		stage === "faces"
			? faces.length
			: stage === "vertices"
				? drawing.vertices.length
				: drawing.edges.length;
	const said =
		nudge ??
		(stage === "faces"
			? "අච්චුව වැල්ලට තද කරමු! පැතලි මුහුණත් කීයද?"
			: stage === "vertices"
				? drawing.vertices.length === 0
					? "කොන් හොයමු! මේකට කොන් තියෙනවද?"
					: "හැම කොනක්ම තට්ටු කරමු!"
				: "හැම දාරයක්ම තට්ටු කරමු! (ඉරි කෑලි)");

	return (
		<div className="sand-moulds" data-demo={demo || undefined}>
			<KikiSays mood={nudge ? "think" : "idle"}>{said}</KikiSays>
			<div className="mould-stage">
				<div
					className="mould-solid"
					data-rolling={rolling || undefined}
					key={rolling}
					data-solid={current}
				>
					{stage === "faces" ? (
						<Art art={MOULDS[current]} className="mould-art" />
					) : (
						<SolidDrawing
							solid={current}
							size={440}
							mode={stage}
							marked={marked}
							onTap={toggle}
						/>
					)}
					<small>{SOLID_NAMES[current]}</small>
				</div>
				<div className="mould-sand">
					{stage === "faces" ? (
						<span className="mould-prints">
							{faces.slice(0, stamps).map((shape, at) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: the prints are in pressing order.
								<Stamp key={at} shape={shape} />
							))}
						</span>
					) : null}
					<strong className="mould-count">
						{FIELD_NAMES[stage]}: {stage === "faces" ? stamps : marked.size}
					</strong>
				</div>
			</div>
			{!demo && (
				<div className="mould-buttons">
					{stage === "faces" && (
						<>
							<button
								type="button"
								className="mould-press"
								data-ghost={(hint && stamps < faces.length) || undefined}
								onClick={press}
							>
								👇 අච්චුව තද කරමු
							</button>
							<button type="button" className="mould-roll" onClick={roll}>
								🛞 පෙරළමු
							</button>
						</>
					)}
					<button
						type="button"
						className="mould-next"
						data-ghost={
							(hint &&
								(stage === "faces"
									? stamps === faces.length
									: marked.size === total)) ||
							undefined
						}
						onClick={next}
					>
						✓ {FIELD_NAMES[stage]} ගණන් කළා
					</button>
				</div>
			)}
		</div>
	);
}

const LEVEL_ANSWER: Record<string, Orientation> = {
	spirit_level: "horizontal",
	shelf: "horizontal",
	plumb_line: "vertical",
	wall_edge: "vertical",
};

function LevelCheck({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: BoardProps) {
	const [chosen, setChosen] = useState<Record<string, Orientation>>(() =>
		demo
			? Object.fromEntries(
					task.examples.map((example) => [
						example,
						LEVEL_ANSWER[example] ?? "horizontal",
					]),
				)
			: {},
	);
	const [tests, setTests] = useState<Record<string, "level" | "plumb">>({});
	const done = task.examples.every((example) => chosen[example]);

	useEffect(() => {
		onResponse(demo || !done ? null : orientationResponse(task, chosen));
	}, [demo, done, task, chosen, onResponse]);

	const test = (example: string, tool: "level" | "plumb") => {
		if (demo) return;
		evidence.note("move");
		sandSounds.play(tool === "level" ? "bubble" : "roll");
		setTests({ ...tests, [example]: tool });
	};
	const choose = (example: string, orientation: Orientation) => {
		if (demo) return;
		evidence.note("move");
		sandSounds.play("tap");
		setChosen({ ...chosen, [example]: orientation });
	};
	const said = demo
		? "මට්ටම් කෝදුවේ බුබුල මැදට ආවොත් තිරස්. ලඹ නූල එක්ක එක පෙළට තිබ්බොත් සිරස්."
		: done
			? "හරියටම හරි! දැන් තව එකක් බලමු!"
			: "මට්ටම් කෝදුව හරි ලඹ නූල හරි තියලා බලමු!";

	return (
		<div
			className="sand-moulds plumb-check"
			data-demo={demo || undefined}
			data-done={done || undefined}
		>
			<KikiSays mood={done ? "happy" : "idle"}>{said}</KikiSays>
			<div className="plumb-cards">
				{task.examples.map((example) => (
					<div
						key={example}
						className="plumb-card"
						data-chosen={chosen[example]}
					>
						<OrientationPicture
							example={example}
							test={
								demo
									? LEVEL_ANSWER[example] === "horizontal"
										? "level"
										: "plumb"
									: (tests[example] ?? null)
							}
						/>
						<small>{EXAMPLE_NAMES[example] ?? example}</small>
						{!demo && (
							<span className="plumb-tools">
								<button
									type="button"
									className="plumb-tool"
									aria-label={`${EXAMPLE_NAMES[example]} මට්ටම් කෝදුව`}
									data-ghost={
										(hint &&
											!tests[example] &&
											LEVEL_ANSWER[example] === "horizontal") ||
										undefined
									}
									onClick={() => test(example, "level")}
								>
									<Art art="spiritLevel" className="plumb-tool-art" />
								</button>
								<button
									type="button"
									className="plumb-tool"
									aria-label={`${EXAMPLE_NAMES[example]} ලඹ නූල`}
									data-ghost={
										(hint &&
											!tests[example] &&
											LEVEL_ANSWER[example] === "vertical") ||
										undefined
									}
									onClick={() => test(example, "plumb")}
								>
									<Art art="plumbLine" className="plumb-tool-art" />
								</button>
							</span>
						)}
						<span className="castle-check-buttons">
							{(["horizontal", "vertical"] as const).map((orientation) => (
								<button
									key={orientation}
									type="button"
									className="orient-choice"
									data-chosen={chosen[example] === orientation || undefined}
									data-ghost={
										(hint &&
											tests[example] &&
											LEVEL_ANSWER[example] === orientation &&
											!chosen[example]) ||
										undefined
									}
									disabled={demo}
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
		</div>
	);
}
