import { getPaper, getReport, pictureUrl, type Report, type ReportItem } from "../api";
import { resultLabel, scoreText, shortDate, skillName } from "../format";
import { useAsync } from "../hooks";
import { t, tn, useLanguage } from "../i18n";
import { hrefFor } from "../router";
import { Chip, ErrorBox, Loading, ScreenHeader, Tick } from "../ui";

/** The score, as words and as one bar: right, not right, left blank. */
function Score({ report }: { report: Report }) {
  const { summary } = report;
  return (
    <section className="mb-hero" aria-label={t("report.title")}>
      <img className="mb-hero__mascot" src="/mascot/cheer.webp" alt="" />
      <h2 className="mb-h2">{scoreText(summary)}</h2>
      <span
        className="mb-split"
        role="img"
        aria-label={t("report.splitAria", { correct: summary.correct, wrong: summary.wrong, blank: summary.blank })}
      >
        <i className="mb-split__ok" style={{ flexGrow: summary.correct }} />
        <i className="mb-split__no" style={{ flexGrow: summary.wrong }} />
        <i className="mb-split__blank" style={{ flexGrow: summary.blank }} />
      </span>
      {summary.marked < summary.questions ? (
        <p>{t("report.summary", { marked: summary.marked, questions: summary.questions })}</p>
      ) : null}
    </section>
  );
}

const isRight = (item: ReportItem) => item.result === "correct";
const needsPractice = (item: ReportItem) => item.result === "wrong" || item.result === "blank";
const isMarked = (item: ReportItem) => isRight(item) || needsPractice(item);

/** One question: its number and result. The photo and what was written open on a tap. */
function QuestionRow({ item }: { item: ReportItem }) {
  const right = isRight(item);
  const tone = right ? "pink" : item.result === "blank" ? "plain" : "orange";
  return (
    <li>
      <details className="mb-fold mb-mistake">
        <summary>
          <strong>{t("review.question", { n: item.position })}</strong>
          <Chip tone={tone} icon={right ? <Tick className="mb-chip__tick" /> : undefined}>
            {resultLabel(item.result)}
          </Chip>
        </summary>
        <p className="mb-muted">
          {item.skill_name ? skillName({ en: item.skill_name, si: item.skill_name_si }) : item.skill_code}
        </p>
        {item.picture_url ? (
          <img
            className="mb-mistake__picture"
            src={pictureUrl(item.picture_url)}
            alt={t("report.photoAlt", { n: item.position })}
          />
        ) : null}
        <p>
          {t("report.written")}{" "}
          <strong>
            {item.written.map((part) => part.text ?? t("report.nothing")).join(" · ") || t("report.nothing")}
          </strong>
        </p>
      </details>
    </li>
  );
}

// Every question that has a final result, in printed order.
function Questions({ report }: { report: Report }) {
  const marked = report.items.filter(isMarked);
  if (marked.length === 0) return null;
  return (
    <ul className="mb-list">
      {marked.map((item) => (
        <QuestionRow key={item.question_id + item.position} item={item} />
      ))}
    </ul>
  );
}

// The correct answers are a separate list, by question number, as agreed: never next to the question.
function AnswerList({ report }: { report: Report }) {
  if (report.answer_list.length === 0) return null;
  return (
    <details className="mb-fold mb-answers">
      <summary>
        <strong>{t("report.answerList")}</strong>
      </summary>
      <p className="mb-fineprint">{t("report.answerListNote")}</p>
      <dl>
        {report.answer_list.map((entry) => (
          <div key={entry.position} className="mb-answers__row">
            <dt>{t("report.qShort", { n: entry.position })}</dt>
            <dd>{entry.answers.map((a) => (a.label ? `${a.label}: ${a.answer}` : a.answer)).join("  ·  ")}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function ReportScreen({ paperId }: { paperId: string }) {
  useLanguage();
  const report = useAsync(() => getReport(paperId), `report:${paperId}`);
  const paper = useAsync(() => getPaper(paperId), `report-paper:${paperId}`);
  const data = report.state.status === "ready" ? report.state.data : null;
  const waiting =
    paper.state.status === "ready"
      ? (paper.state.data.pages ?? []).filter((p) => p.submission_status === "needs_review")
      : [];

  return (
    <>
      <ScreenHeader
        title={t("report.title")}
        back={{
          href: hrefFor({ name: "paper", id: paperId }),
          label: t("report.back"),
        }}
      />
      <div className="mb-body-pad">
        {report.state.status === "loading" ? <Loading label={t("report.gathering")} /> : null}
        {report.state.status === "error" ? <ErrorBox message={report.state.message} onRetry={report.reload} /> : null}

        {data ? (
          <>
            {waiting.length > 0 ? (
              <div className="mb-note mb-tone--blush">
                <p>{tn("report.waiting", data.summary.waiting_for_parent)}</p>
                {waiting.map((page) =>
                  page.submission_id ? (
                    <a
                      key={page.page}
                      className="mb-btn mb-btn--small"
                      href={hrefFor({ name: "review", id: page.submission_id })}
                    >
                      {t("report.reviewPage", { n: page.page })}
                    </a>
                  ) : null,
                )}
              </div>
            ) : null}
            {data.summary.marked > 0 ? (
              <Score report={data} />
            ) : (
              <p className="mb-muted">{t("report.nothingMarked")}</p>
            )}
            <Questions report={data} />
            <AnswerList report={data} />

            {data.photos_kept_until ? (
              <p className="mb-fineprint">{t("report.photosKept", { date: shortDate(data.photos_kept_until) })}</p>
            ) : null}
          </>
        ) : null}
      </div>
    </>
  );
}
