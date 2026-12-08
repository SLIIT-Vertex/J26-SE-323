import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import { Art, NimoSays, TenthsCard, useTenthsBoard } from "./lightParts";
import { decimalText, type LightTask } from "./lightRules";

type BoardProps = {
	task: LightTask;
	demo?: boolean;
	hint?: boolean;
	evidence: ReturnType<typeof useMoveEvidence>;
	onResponse(response: ConstructedResponse | null): void;
};

const PARTS = Array.from({ length: 10 }, (_, at) => at);
const R = 300;

/** One tenth of the wheel as an SVG path (part 0 starts at the top, going clockwise). */
function sector(at: number) {
	const point = (turn: number) => {
		const angle = (turn / 10) * 2 * Math.PI - Math.PI / 2;
		return `${(R * Math.cos(angle)).toFixed(2)} ${(R * Math.sin(angle)).toFixed(2)}`;
	};
	return `M0 0 L${point(at)} A${R} ${R} 0 0 1 ${point(at + 1)} Z`;
}

/** Where a part's tap button sits (towards the middle of its slice). */
function centre(at: number): [number, number] {
	const angle = ((at + 0.5) / 10) * 2 * Math.PI - Math.PI / 2;
	return [R * 0.62 * Math.cos(angle), R * 0.62 * Math.sin(angle)];
}

/**
 * පහන් රෝදේ එළිය කරමු! A big round lantern in the night garden, cut into ten equal parts. The
 * child taps parts to light them; the card shows what the lit parts make (7 of 10 is 7/10, and
 * 0.7). When the lit parts match Nimo's number the lantern spins.
 */
export function LanternWheel({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: BoardProps) {
	const board = useTenthsBoard(task, { demo, evidence, onResponse });
	const count = board.lit.length;
	const spinning = count > 0 && count === board.target;
	const said = demo
		? `දහයෙන් ${board.target}ක් කියන්නේ ${decimalText(board.target)}!`
		: spinning
			? `නියමයි! දහයෙන් ${count}ක් කියන්නේ ${decimalText(count)}!`
			: task.kind === "read"
				? board.reading
					? "මේ කියවීමට හරියන්න කොටස් පත්තු කරමු!"
					: "හැම කියවීමක්ම ගැළපුවා!"
				: task.kind === "toDecimal"
					? `පහන් රෝදේ කොටස් ${task.tenths}ක් පත්තු කරමු!`
					: `${decimalText(board.target)} හදන්න කොටස් පත්තු කරමු!`;
	const nextGhost =
		hint && count < board.target
			? (PARTS.find((part) => !board.lit.includes(part)) ?? null)
			: null;

	return (
		<div
			className="lantern-wheel light-board"
			data-demo={demo || undefined}
			data-done={board.done || undefined}
		>
			<NimoSays mood={spinning ? "cheer" : "idle"}>{said}</NimoSays>
			<Art art="lanternWheel" className="wheel-frame" />
			<div className="wheel-face" data-spinning={spinning || undefined}>
				<svg
					viewBox={`${-R - 6} ${-R - 6} ${2 * R + 12} ${2 * R + 12}`}
					aria-hidden="true"
				>
					{PARTS.map((part) => (
						<path
							key={part}
							d={sector(part)}
							className="wheel-part"
							data-lit={board.lit.includes(part) || undefined}
						/>
					))}
					<circle r={34} className="wheel-hub" />
				</svg>
				{PARTS.map((part) => {
					const [x, y] = centre(part);
					return (
						<button
							key={part}
							type="button"
							className="part-tap"
							data-lit={board.lit.includes(part) || undefined}
							data-ghost={nextGhost === part || undefined}
							disabled={demo}
							aria-label={`කොටස ${part + 1}`}
							style={{
								left: `calc(50% + var(--px) * ${x.toFixed(1)})`,
								top: `calc(50% + var(--px) * ${y.toFixed(1)})`,
							}}
							onClick={() => board.toggle(part)}
						/>
					);
				})}
			</div>
			<TenthsCard task={task} board={board} hint={hint} demo={demo} />
		</div>
	);
}
