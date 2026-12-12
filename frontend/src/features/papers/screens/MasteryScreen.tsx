import { useState } from "react";

import { getMastery, type SkillMastery } from "../api";
import { AREAS, type Area, percent, skillName } from "../format";
import { useAsync } from "../hooks";
import { t, useLanguage } from "../i18n";
import { hrefFor } from "../router";
import { ErrorBox, Loading, Meter, ScreenHeader, type Tone } from "../ui";

// Each area's colour and picture. The colours are the ones the games list uses for its subjects.
const AREA_LOOK: Record<Area, { tone: Tone; picture: string }> = {
  APT: { tone: "sun", picture: "aptitude" },
  MAT: { tone: "sky", picture: "maths" },
  LAN: { tone: "violet", picture: "language" },
  ENV: { tone: "mint", picture: "environment" },
};

export function skillLine(skill: SkillMastery): string {
  if (skill.mastery === null) {
    return skill.attempts === 0 ? t("skills.notEnough") : t("skills.notEnoughAnswered", { n: skill.attempts });
  }
  return `${percent(skill.mastery)}%`;
}

function SkillRow({ skill }: { skill: SkillMastery }) {
  return (
    <li className="mb-skill">
      <span className="mb-skill__name">{skillName({ en: skill.name_en, si: skill.name_si })}</span>
      <strong>{skill.mastery === null ? "–" : `${percent(skill.mastery)}%`}</strong>
      <Meter value={skill.mastery} label={skillLine(skill)} />
    </li>
  );
}

/** One area (Maths, Language ...) as a picture tile. Tapping it shows the area's skills. */
function AreaTile({
  area,
  skills,
  onOpen,
}: {
  area: (typeof AREAS)[number];
  skills: SkillMastery[];
  onOpen: () => void;
}) {
  const { tone, picture } = AREA_LOOK[area.code];
  const measured = skills.filter((s) => s.mastery !== null).length;
  return (
    <button type="button" className={`mb-area mb-tone--${tone}`} onClick={onOpen}>
      <img className={`mb-area__picture mb-area__picture--${picture}`} src={`/practice/area-${picture}.webp`} alt="" />
      <strong className="mb-area__name">{area.name}</strong>
      <small>{t("skills.measured", { measured, total: skills.length })}</small>
    </button>
  );
}

export function MasteryScreen({ learnerId }: { learnerId: string }) {
  useLanguage();
  const { state, reload } = useAsync(() => getMastery(learnerId), `mastery:${learnerId}`);
  const data = state.status === "ready" ? state.data : null;
  const [openArea, setOpenArea] = useState<Area | null>(null);
  const area = data ? AREAS.find((a) => a.code === openArea) : undefined;
  const skillsOf = (code: Area) => data?.skills.filter((s) => s.area === code) ?? [];

  return (
    <>
      <ScreenHeader
        title={area ? area.name : t("home.skills.title")}
        back={
          area
            ? { href: hrefFor({ name: "mastery" }), label: t("home.skills.title"), onClick: () => setOpenArea(null) }
            : { href: hrefFor({ name: "papers" }), label: t("common.practice") }
        }
      />
      <div className="mb-body-pad">
        {state.status === "loading" ? <Loading label={t("skills.working")} /> : null}
        {state.status === "error" ? <ErrorBox message={state.message} onRetry={reload} /> : null}
        {data && area ? (
          <>
            <ul className={`mb-card mb-skills mb-tone--${AREA_LOOK[area.code].tone}`}>
              {skillsOf(area.code).map((skill) => (
                <SkillRow key={skill.code} skill={skill} />
              ))}
            </ul>
            <p className="mb-fineprint">{t("skills.barNote")}</p>
          </>
        ) : null}
        {data && !area ? (
          <div className="mb-areas">
            {AREAS.map((a) => (
              <AreaTile key={a.code} area={a} skills={skillsOf(a.code)} onOpen={() => setOpenArea(a.code)} />
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}
