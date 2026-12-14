import { getHistory, type PaperHistory } from "../api";
import { dayLabel, paperStatusLabel, scoreText } from "../format";
import { useAsync } from "../hooks";
import { t, useLanguage } from "../i18n";
import { hrefFor } from "../router";
import { Chip, ErrorBox, Loading, ScreenHeader, Tick } from "../ui";
import { statusTone } from "./PapersHome";

// One row per paper. It opens the results when something is marked, and the paper itself when not.
function PastPaper({ paper }: { paper: PaperHistory }) {
  const totals = paper.results;
  return (
    <li>
      <a className="mb-paper-row" href={hrefFor({ name: totals ? "report" : "paper", id: paper.paper_id })}>
        <span className="mb-paper-row__text">
          <strong>{dayLabel(paper.week_start)}</strong>
          <small>{totals ? scoreText(totals) : t("history.noPagesMarked")}</small>
        </span>
        {paper.results_complete ? (
          <Chip tone="mint" icon={<Tick className="mb-chip__tick" />}>
            {t("history.complete")}
          </Chip>
        ) : (
          <Chip tone={statusTone(paper.status)}>{paperStatusLabel(paper.status)}</Chip>
        )}
      </a>
    </li>
  );
}

export function HistoryScreen({ learnerId }: { learnerId: string }) {
  useLanguage();
  const { state, reload } = useAsync(() => getHistory(learnerId), `history:${learnerId}`);
  // A cancelled paper with no results has nothing to open, so it is left out.
  const papers = state.status === "ready" ? state.data.filter((p) => p.results || p.status !== "cancelled") : [];

  return (
    <>
      <ScreenHeader
        title={t("history.title")}
        back={{
          href: hrefFor({ name: "papers" }),
          label: t("common.practice"),
        }}
      />
      <div className="mb-body-pad">
        {state.status === "loading" ? <Loading label={t("history.opening")} /> : null}
        {state.status === "error" ? <ErrorBox message={state.message} onRetry={reload} /> : null}
        {state.status === "ready" && papers.length === 0 ? <p className="mb-muted">{t("history.empty")}</p> : null}

        <ul className="mb-list">
          {papers.map((paper) => (
            <PastPaper key={paper.paper_id} paper={paper} />
          ))}
        </ul>
      </div>
    </>
  );
}
