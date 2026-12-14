import { useState } from "react";

import {
  type Availability,
  createWeeklyPaper,
  friendlyMessage,
  getAvailability,
  type Paper,
} from "../api";
import { dayLabel } from "../format";
import { useAsync } from "../hooks";
import { getLanguage, t, useLanguage } from "../i18n";
import { go, hrefFor } from "../router";
import { ErrorBox, GrowthIcon, HistoryIcon, LinkCard, Loading, ScreenHeader, type Tone } from "../ui";

export function statusTone(status: string): Tone {
  switch (status) {
    case "needs_review":
      return "rose";
    case "graded":
    case "confirmed":
      return "mint";
    case "partially_uploaded":
      return "sky";
    case "cancelled":
      return "plain";
    default:
      return "sun";
  }
}

function Countdown({ availability }: { availability: Availability }) {
  return (
    <section className="mb-hero mb-hero--wait" aria-labelledby="wait-title">
      <span className="mb-hero__number">{availability.days_until_eligible}</span>
      <span>{t(availability.days_until_eligible === 1 ? "home.day.one" : "home.day.other")}</span>
      <h2 id="wait-title" className="mb-h2">
        {t("home.wait.title")}
      </h2>
      <p className="mb-muted">{dayLabel(availability.eligible_from)}</p>
    </section>
  );
}

function MakePaper({ learnerId }: { learnerId: string }) {
  const [making, setMaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function make() {
    setMaking(true);
    setError(null);
    try {
      // the language chosen with the gear also chooses the printed paper (English: the child's own language)
      const chosen = getLanguage();
      const paper = await createWeeklyPaper(learnerId, chosen === "si" || chosen === "ta" ? chosen : undefined);
      go({ name: "paper", id: paper.paper_id });
    } catch (problem) {
      setError(friendlyMessage(problem));
      setMaking(false);
    }
  }

  return (
    <section className="mb-hero" aria-label={t("home.title")}>
      <img className="mb-hero__mascot" src="/mascot/point.webp" alt="" />
      {error ? <ErrorBox message={error} /> : null}
      <button type="button" className="mb-btn" onClick={make} disabled={making}>
        {making ? t("home.make.busy") : t("home.make.button")}
      </button>
    </section>
  );
}

/** The paper is made: one button carries on with it, wherever it was left. */
function ThisWeek({ paper }: { paper: Paper }) {
  return (
    <section className="mb-hero" aria-label={t("home.title")}>
      <img className="mb-hero__mascot" src="/mascot/thumbs-up.webp" alt="" />
      <a className="mb-btn" href={hrefFor({ name: "paper", id: paper.paper_id })}>
        {t("home.open")}
      </a>
    </section>
  );
}

/** Where else the practice area goes: buttons, not another tab bar. */
function MoreLinks() {
  return (
    <div className="mb-link-cards">
      <LinkCard
        href={hrefFor({ name: "history" })}
        tone="sky"
        icon={<HistoryIcon />}
        title={t("home.pastPapers.title")}
        />
      <LinkCard
        href={hrefFor({ name: "mastery" })}
        tone="mint"
        icon={<GrowthIcon />}
        title={t("home.skills.title")}
      />
    </div>
  );
}

export function PapersHome({ learnerId }: { learnerId: string }) {
  useLanguage();
  const availability = useAsync(() => getAvailability(learnerId), `availability:${learnerId}`);

  const current = availability.state.status === "ready" ? availability.state.data : null;

  return (
    <>
      <ScreenHeader title={t("home.title")} />
      <div className="mb-body-pad">
        {availability.state.status === "loading" ? <Loading label={t("home.checking")} /> : null}
        {availability.state.status === "error" ? (
          <ErrorBox message={availability.state.message} onRetry={availability.reload} />
        ) : null}

        {current?.state === "not_yet_eligible" ? <Countdown availability={current} /> : null}
        {current?.state === "available" && current.can_generate ? <MakePaper learnerId={learnerId} /> : null}
        {current?.state === "generated" && current.paper ? <ThisWeek paper={current.paper} /> : null}
        <MoreLinks />
      </div>
    </>
  );
}
