import { useRef, useState } from "react";

import {
  anyPageChecking,
  describeFailure,
  friendlyMessage,
  getPaper,
  getSubmission,
  type PagePhoto,
  type Paper,
  pageState,
  pdfUrl,
  uploadPagePhoto,
} from "../api";
import { paperTitle } from "../format";
import { useAsync, useInterval } from "../hooks";
import { type MessageKey, rich, t, useLanguage } from "../i18n";
import { hrefFor } from "../router";
import { ErrorBox, Loading, PageGuide, ScreenHeader, Sheet } from "../ui";

// One step at a time: print the paper, photograph its pages, see the results.
type Step = "print" | "photos";

function Steps({ step, onStep, reportHref }: { step: Step; onStep: (step: Step) => void; reportHref: string | null }) {
  return (
    <ol className="mb-steps">
      {(["print", "photos"] as const).map((name, index) => (
        <li key={name}>
          <button type="button" aria-current={step === name ? "step" : undefined} onClick={() => onStep(name)}>
            <b>{index + 1}</b>
            {t(`detail.step.${name}`)}
          </button>
        </li>
      ))}
      <li>
        {reportHref ? (
          <a href={reportHref}>
            <b>3</b>
            {t("report.title")}
          </a>
        ) : (
          <span>
            <b>3</b>
            {t("report.title")}
          </span>
        )}
      </li>
    </ol>
  );
}

function PrintStep({ paper, onDone }: { paper: Paper; onDone: () => void }) {
  return (
    <section className="mb-hero" aria-label={t("detail.step.print")}>
      <PageGuide />
      <p>{rich("print.note")}</p>
      <a className="mb-btn" href={pdfUrl(paper)} target="_blank" rel="noreferrer">
        {t("home.openPdf")}
      </a>
      <button type="button" className="mb-btn mb-btn--ghost" onClick={onDone}>
        {t("detail.printed")}
      </button>
    </section>
  );
}

/** Taking or choosing the photo of one page. */
function PhotoSheet({
  paper,
  page,
  onClose,
  onChanged,
}: {
  paper: Paper;
  page: PagePhoto;
  onClose: () => void;
  onChanged: () => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = pageState(page.submission_status);

  // Why the last photo could not be used (only asked for when a retake is needed)
  const why = useAsync(
    async () => (state === "retake" && page.submission_id ? await getSubmission(page.submission_id) : null),
    `why:${page.submission_id}:${state}`,
  );
  const reason =
    why.state.status === "ready" && why.state.data
      ? describeFailure(why.state.data.failure_reason, why.state.data.message)
      : null;

  async function send(file: File | undefined) {
    if (!file) return;
    setSending(true);
    setError(null);
    try {
      await uploadPagePhoto(paper.paper_id, page.page, file);
      onChanged();
      onClose();
    } catch (problem) {
      setError(friendlyMessage(problem));
      setSending(false);
    }
  }

  const picker = (ref: typeof camera, label: string, capture?: "environment") => (
    <input
      ref={ref}
      className="mb-hidden"
      type="file"
      accept="image/*"
      capture={capture}
      tabIndex={-1}
      aria-label={label}
      onChange={(event) => {
        void send(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  return (
    <Sheet title={t("page.pageOf", { page: page.page, total: paper.page_count })} onClose={onClose}>
      {state === "retake" ? <p className="mb-note mb-tone--blush">{reason ?? t("page.retakeDefault")}</p> : null}
      {state === "problem" ? <p className="mb-note mb-tone--blush">{t("page.problemText")}</p> : null}
      <div className="mb-guide-row">
        <PageGuide />
        <p>{t("detail.guide.2")}</p>
      </div>
      {error ? <ErrorBox message={error} /> : null}
      {sending ? (
        <Loading label={t("page.sending")} />
      ) : (
        <>
          <button type="button" className="mb-btn" onClick={() => camera.current?.click()}>
            {t("page.take")}
          </button>
          <button type="button" className="mb-btn mb-btn--ghost" onClick={() => gallery.current?.click()}>
            {t("page.choose")}
          </button>
        </>
      )}
      {picker(camera, t("page.takeAria", { n: page.page }), "environment")}
      {picker(gallery, t("page.chooseAria", { n: page.page }))}
    </Sheet>
  );
}

const PAGE_LOOK = {
  empty: { tone: "plain", sign: "+" },
  checking: { tone: "plain", sign: "…" },
  retake: { tone: "orange", sign: "!" },
  review: { tone: "orange", sign: "?" },
  done: { tone: "pink", sign: "✓" },
  problem: { tone: "orange", sign: "!" },
} as const;

/** One page of the paper. Tapping it does the one thing the page needs next. */
function PageTile({ page, onPhoto }: { page: PagePhoto; onPhoto: () => void }) {
  const state = pageState(page.submission_status);
  const { tone, sign } = PAGE_LOOK[state];
  const className = `mb-page mb-tone--${tone}`;
  const body = (
    <>
      <b aria-hidden="true">{sign}</b>
      <strong>{t("review.pageKicker", { n: page.page })}</strong>
      <small>{t(`page.state.${state}` as MessageKey)}</small>
    </>
  );
  if (state === "review" && page.submission_id) {
    return (
      <a className={className} href={hrefFor({ name: "review", id: page.submission_id })}>
        {body}
      </a>
    );
  }
  if (state === "done" || state === "checking") return <div className={className}>{body}</div>;
  return (
    <button type="button" className={className} onClick={onPhoto}>
      {body}
    </button>
  );
}

export function PaperDetail({ paperId }: { paperId: string }) {
  useLanguage();
  const { state, reload } = useAsync(() => getPaper(paperId), `paper:${paperId}`);
  const [chosenStep, setChosenStep] = useState<Step | null>(null);
  const [photoOf, setPhotoOf] = useState<number | null>(null);
  const paper = state.status === "ready" ? state.data : null;
  useInterval(reload, anyPageChecking(paper?.pages) ? 2000 : null);

  const pages = paper?.pages ?? [];
  const states = pages.map((page) => pageState(page.submission_status));
  const anyMarked = states.some((s) => s === "done" || s === "review");
  // A paper with a photo already is past the printing step.
  const step = chosenStep ?? (states.some((s) => s !== "empty") ? "photos" : "print");
  const reportHref = anyMarked ? hrefFor({ name: "report", id: paperId }) : null;
  const photoPage = pages.find((page) => page.page === photoOf);

  return (
    <>
      <ScreenHeader
        title={paper ? paperTitle(paper.mode) : t("detail.fallbackTitle")}
        back={{
          href: hrefFor({ name: "papers" }),
          label: t("common.practice"),
        }}
      />
      <div className="mb-body-pad">
        {state.status === "loading" ? <Loading label={t("detail.opening")} /> : null}
        {state.status === "error" ? <ErrorBox message={state.message} onRetry={reload} /> : null}

        {paper?.status === "cancelled" ? <div className="mb-note">{t("detail.cancelled")}</div> : null}
        {paper && (paper.status !== "cancelled" || anyMarked) ? (
          <Steps step={step} onStep={setChosenStep} reportHref={reportHref} />
        ) : null}
        {paper && paper.status !== "cancelled" ? (
          step === "print" ? (
            <PrintStep paper={paper} onDone={() => setChosenStep("photos")} />
          ) : (
            <>
              <div className="mb-pages">
                {pages.map((page) => (
                  <PageTile key={page.page} page={page} onPhoto={() => setPhotoOf(page.page)} />
                ))}
              </div>
              {reportHref ? (
                <a className="mb-btn" href={reportHref}>
                  {t("detail.seeResults")}
                </a>
              ) : null}
            </>
          )
        ) : null}
      </div>
      {paper && photoPage ? (
        <PhotoSheet paper={paper} page={photoPage} onClose={() => setPhotoOf(null)} onChanged={reload} />
      ) : null}
    </>
  );
}
