import { useEffect, useState } from "react";
import type { ConstructedResponse } from "../../../mobile-learning-flow/api/generated";
import type { useMoveEvidence } from "../../../mobile-learning-flow/landscape/useMoveEvidence";
import { foldSteps } from "./geometry";
import { FoldingNet, KikiSays, SolidDrawing } from "./shapeParts";
import {
	netResponse,
	type SandTask,
	SOLID_NAMES,
	type SolidId,
} from "./shapeRules";
import { sandSounds } from "./shapeSounds";

type Evidence = ReturnType<typeof useMoveEvidence>;

/**
 * කඩදාසි නමලා හැඩ හදමු! Kiki's paper-folding table. Kiki's coloured papers come one at a time:
 * fold each along its dotted lines (one fold a tap) until it closes into a solid, then say which
 * solid it made. Every paper ends up matched to the solid it folds into.
 */
export function PaperFolding({
	task,
	demo = false,
	hint = false,
	evidence,
	onResponse,
}: {
	task: SandTask;
	demo?: boolean;
	hint?: boolean;
	evidence: Evidence;
	onResponse(response: ConstructedResponse | null): void;
}) {
	/** Which solid the child said each net makes, by net. */
	const [made, setMade] = useState<Partial<Record<SolidId, SolidId>>>(() =>
		demo ? Object.fromEntries(task.nets.map((net) => [net, net])) : {},
	);
	const [order, setOrder] = useState<SolidId[]>(() =>
		demo ? [...task.solids] : [],
	);
	const current = task.nets.find((net) => !made[net]) ?? null;
	const [folds, setFolds] = useState(0);
	const steps = current ? foldSteps(current) : [];
	const closed = current !== null && folds >= steps.length;
	const done = current === null;

	useEffect(() => {
		if (demo || !done) return onResponse(null);
		const placed: Partial<Record<SolidId, SolidId>> = {};
		for (const net of task.nets) {
			const solid = made[net];
			if (solid) placed[solid] = net;
		}
		onResponse(netResponse(task, placed, order));
	}, [demo, done, task, made, order, onResponse]);

	const fold = (step: 1 | -1) => {
		if (demo || !current) return;
		const next = Math.max(0, Math.min(steps.length, folds + step));
		if (next === folds) return;
		evidence.note("move");
		sandSounds.play(step > 0 ? "fold" : "back");
		if (next === steps.length) sandSounds.play("pop", { delay: 0.4 });
		setFolds(next);
	};
	const name = (solid: SolidId) => {
		if (demo || !current || !closed) return;
		evidence.note("move");
		sandSounds.play("ding");
		setMade({ ...made, [current]: solid });
		setOrder([...order, solid]);
		setFolds(0);
	};
	const undo = () => {
		if (demo) return;
		const last = [...task.nets].reverse().find((net) => made[net]);
		if (!last) return;
		sandSounds.play("back");
		const next = { ...made };
		delete next[last];
		setMade(next);
		setOrder(order.slice(0, -1));
		setFolds(0);
	};

	const said = demo
		? "හැම කඩදාසියක්ම නමලා හැඩයක් හැදුවා!"
		: done
			? "නියමයි! අපි හැඩ හැදුවා!"
			: closed
				? "දැන් මේ මොන හැඩේද?"
				: folds === 0
					? "කඩදාසිය ඉරි දිගේ නමමු!"
					: "තව නමමු! හැඩේ වහනකම්.";
	const shown = demo ? task.nets : current ? [current] : [];

	return (
		<div
			className="paper-folding"
			data-demo={demo || undefined}
			data-done={done || undefined}
		>
			<KikiSays mood={done ? "happy" : "idle"}>{said}</KikiSays>
			<div className="fold-table">
				{shown.map((net) => (
					<span key={net} className="fold-paper">
						<FoldingNet
							solid={net}
							unit={demo ? 46 : net === "cylinder" ? 70 : 92}
							folded={
								new Set(demo ? foldSteps(net) : foldSteps(net).slice(0, folds))
							}
						/>
						{demo && <small>{SOLID_NAMES[net]}</small>}
					</span>
				))}
				{!demo && (
					<div className="fold-made">
						{task.nets
							.filter((net) => made[net])
							.map((net) => (
								<span key={net} className="fold-made-chip">
									{SOLID_NAMES[made[net] as SolidId]} ✓
								</span>
							))}
					</div>
				)}
			</div>
			{!demo && !done && (
				<div className="fold-buttons">
					{!closed ? (
						<>
							<button
								type="button"
								className="fold-go"
								data-ghost={hint || undefined}
								onClick={() => fold(1)}
							>
								📐 ඉරි දිගේ නමමු ({folds}/{steps.length})
							</button>
							{folds > 0 && (
								<button
									type="button"
									className="fold-back"
									aria-label="දිගහරිමු"
									onClick={() => fold(-1)}
								>
									↩
								</button>
							)}
						</>
					) : (
						(["cube", "cuboid", "cylinder", "triangular_pyramid"] as const).map(
							(solid) => (
								<button
									key={solid}
									type="button"
									className="fold-solid"
									data-ghost={(hint && solid === current) || undefined}
									aria-label={SOLID_NAMES[solid]}
									onClick={() => name(solid)}
								>
									<SolidDrawing solid={solid} size={110} />
									<small>{SOLID_NAMES[solid]}</small>
								</button>
							),
						)
					)}
				</div>
			)}
			{!demo && Object.keys(made).length > 0 && (
				<button
					type="button"
					className="fold-undo"
					aria-label="අන්තිම එක ආපහු"
					onClick={undo}
				>
					↩ ආපහු
				</button>
			)}
		</div>
	);
}
