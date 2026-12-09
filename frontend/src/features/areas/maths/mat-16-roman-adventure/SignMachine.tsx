import { useEffect, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import {
	Art,
	LetterTile,
	NimoSays,
	RomanSign,
	TileTray,
	ValueWheel,
} from "./trainParts";
import {
	fromRoman,
	matchResponse,
	type RomanSymbol,
	shown,
	sumResponse,
	type TrainTask,
	toRoman,
} from "./trainRules";
import { trainSounds } from "./trainSounds";

type BoardProps = {
	task: TrainTask;
	demo?: boolean;
	hint?: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onResponse(response: ConstructedResponse | null): void;
};

const MAX_TILES = 6;

/** What a sum comes to (0 when it would leave 1–20). */
const sumOf = (task: TrainTask) => {
	const left = fromRoman(task.left) ?? 0;
	const right = fromRoman(task.right) ?? 0;
	return task.operation === "add" ? left + right : left - right;
};

/**
 * අංක පුවරු හදමු! The station's sign machine. Wooden I, V and X tiles go into the machine's
 * window to make a numeral, and the lever stamps it into a sign. Numbers: make the sign for each
 * station number in turn. Sums: say what each sign on the order is worth with the little wheels,
 * then make the answer's sign.
 */
export function SignMachine({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: BoardProps) {
	const sum = task.kind === "sum";
	const [built, setBuilt] = useState<RomanSymbol[]>(() =>
		demo && sum ? ([...toRoman(sumOf(task))] as RomanSymbol[]) : [],
	);
	const [stamped, setStamped] = useState<string[]>(() =>
		demo && !sum ? task.values.map(toRoman) : [],
	);
	const [sumDone, setSumDone] = useState(demo && sum);
	const [leftWork, setLeftWork] = useState<number | null>(
		demo && sum ? fromRoman(task.left) : null,
	);
	const [rightWork, setRightWork] = useState<number | null>(
		demo && sum ? fromRoman(task.right) : null,
	);
	const [revisions, setRevisions] = useState(0);
	const target = sum ? sumOf(task) : (task.values[stamped.length] ?? null);
	const finished = sum ? sumDone : stamped.length >= task.values.length;

	useEffect(() => {
		if (demo || !finished) return onResponse(null);
		onResponse(
			sum
				? sumResponse(task, leftWork, rightWork, built.join(""), revisions)
				: matchResponse(task, stamped, revisions),
		);
	}, [
		demo,
		finished,
		sum,
		task,
		leftWork,
		rightWork,
		built,
		stamped,
		revisions,
		onResponse,
	]);

	const change = () => {
		if (sumDone) setSumDone(false);
	};
	const add = (symbol: RomanSymbol) => {
		if (demo || (finished && !sum) || built.length >= MAX_TILES) return;
		evidence.note("move");
		trainSounds.play("tile");
		change();
		setBuilt([...built, symbol]);
	};
	const remove = (at: number) => {
		if (demo || built.length === 0) return;
		evidence.note("move");
		trainSounds.play("back");
		change();
		setRevisions((count) => count + 1);
		setBuilt(built.filter((_, index) => index !== at));
	};
	const stamp = () => {
		if (demo || built.length === 0) return;
		evidence.note("move");
		trainSounds.play("stamp");
		if (sum) {
			setSumDone(true);
			return;
		}
		setStamped([...stamped, built.join("")]);
		setBuilt([]);
	};
	const wheel = (side: "left" | "right", value: number) => {
		if (demo) return;
		evidence.note("move");
		trainSounds.play("wheel");
		change();
		(side === "left" ? setLeftWork : setRightWork)(value);
	};

	const goal = target !== null ? toRoman(target) : "";
	const ghost =
		hint &&
		goal !== "" &&
		goal.startsWith(built.join("")) &&
		built.length < goal.length
			? (goal[built.length] as RomanSymbol)
			: null;
	const said = demo
		? sum
			? `${shown(task.left)} ${task.operation === "add" ? "+" : "−"} ${shown(task.right)} = ${shown(goal)}`
			: "හැම පුවරුවක්ම හැදුවා!"
		: finished
			? sum
				? "පුවරුව ලෑස්තියි! දැන් බලමු."
				: "හැම පුවරුවක්ම හැදුවා! දැන් බලමු."
			: sum
				? leftWork === null || rightWork === null
					? "පුවරු දෙකේ අගය රෝදවලින් පෙන්වමු!"
					: "දැන් උත්තරේ පුවරුව I, V, X කෑලිවලින් හදමු!"
				: `${target} අංකේ පුවරුව හදමු!`;

	return (
		<div
			className="sign-machine train-board"
			data-kind={task.kind}
			data-demo={demo || undefined}
			data-done={finished || undefined}
		>
			<NimoSays mood={finished ? "cheer" : "idle"}>{said}</NimoSays>
			<div className="machine-order">
				{sum ? (
					<>
						<span className="order-part">
							<RomanSign text={shown(task.left)} />
							<ValueWheel
								label="වම් පුවරුව"
								value={leftWork}
								disabled={demo}
								onChange={(value) => wheel("left", value)}
							/>
						</span>
						<b className="order-op">{task.operation === "add" ? "+" : "−"}</b>
						<span className="order-part">
							<RomanSign text={shown(task.right)} />
							<ValueWheel
								label="දකුණු පුවරුව"
								value={rightWork}
								disabled={demo}
								onChange={(value) => wheel("right", value)}
							/>
						</span>
					</>
				) : (
					<b className="order-number">{target ?? "✓"}</b>
				)}
			</div>
			<div className="machine">
				<Art art="signMachine" className="machine-art" />
				<div className="machine-window" data-stamped={finished || undefined}>
					{built.map((symbol, at) => (
						<button
							// biome-ignore lint/suspicious/noArrayIndexKey: tiles are in placing order.
							key={at}
							type="button"
							className="window-tile"
							disabled={demo}
							aria-label={`${shown(symbol)} අයින් කරමු`}
							onClick={() => remove(at)}
						>
							<LetterTile symbol={symbol} />
						</button>
					))}
				</div>
			</div>
			{!sum && stamped.length > 0 && (
				<div className="stamped-signs">
					{stamped.map((roman, at) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: one sign per station number.
						<span key={at} className="stamped">
							<small>{task.values[at]}</small>
							<RomanSign text={shown(roman)} />
						</span>
					))}
				</div>
			)}
			{!demo && (
				<div className="machine-controls">
					<TileTray
						ghost={ghost}
						disabled={!sum && finished}
						onAdd={add}
						onRubOut={() => remove(built.length - 1)}
					/>
					<button
						type="button"
						className="stamp-button"
						disabled={built.length === 0 || (sum ? sumDone : finished)}
						onClick={stamp}
					>
						🔨 සකසමු!
					</button>
				</div>
			)}
		</div>
	);
}
