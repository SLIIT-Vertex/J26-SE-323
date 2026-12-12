import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import { LANGUAGE_CHOICES, setLanguage, t, useLanguage } from "./i18n";

// The shared pieces of the practice screens. Their look (thick outlines, flat colours) is in papers.css.

const GEAR_PATH =
  "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z";

/** A small panel that slides over the page for one short task. Escape or a tap outside closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    const first = panel.current?.querySelector<HTMLElement>("input:checked") ?? panel.current?.querySelector("button");
    first?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <div className="mb-sheet">
      <button
        type="button"
        className="mb-sheet__backdrop"
        tabIndex={-1}
        aria-label={t("settings.done")}
        onClick={onClose}
      />
      <div ref={panel} className="mb-sheet__panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId} className="mb-h2">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

/** The gear at the top right of every practice page. It opens a small sheet to pick the language. */
export function SettingsButton() {
  const language = useLanguage();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        className="mb-settings-btn"
        aria-label={t("settings.title")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="3" />
          <path d={GEAR_PATH} />
        </svg>
      </button>
      {open ? (
        <Sheet title={t("settings.language")} onClose={close}>
          <div className="mb-sheet__choices" role="radiogroup" aria-label={t("settings.language")}>
            {LANGUAGE_CHOICES.map((choice) => (
              <label
                key={choice.code}
                lang={choice.code}
                className={`mb-sheet__choice${language === choice.code ? " is-selected" : ""}`}
              >
                <input
                  type="radio"
                  name="practice-language"
                  className="mb-visually-hidden"
                  checked={language === choice.code}
                  onChange={() => setLanguage(choice.code)}
                />
                <span>{choice.native}</span>
                {language === choice.code ? <Tick /> : null}
              </label>
            ))}
          </div>
          <p className="mb-fineprint">{t("settings.note")}</p>
          <button type="button" className="mb-btn" onClick={close}>
            {t("settings.done")}
          </button>
        </Sheet>
      ) : null}
    </>
  );
}

export function ScreenHeader({
  title,
  kicker,
  back,
  children,
}: {
  title: string;
  kicker?: string;
  /** onClick: go back inside this page instead of following the link. */
  back?: { href: string; label: string; onClick?: () => void };
  children?: ReactNode;
}) {
  return (
    <header className="mb-head">
      <SettingsButton />
      {back ? (
        <a
          className="mb-back"
          href={back.href}
          onClick={
            back.onClick
              ? (event) => {
                  event.preventDefault();
                  back.onClick?.();
                }
              : undefined
          }
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <path d="M12.5 4 6.5 10l6 6" />
          </svg>
          {back.label}
        </a>
      ) : null}
      <div className="mb-head__text">
        {kicker ? <p className="mb-kicker">{kicker}</p> : null}
        <h1 className="mb-title">{title}</h1>
        {children}
      </div>
    </header>
  );
}

export type Tone = "sky" | "violet" | "rose" | "sun" | "mint" | "ink" | "plain";

/** A tile that opens another practice page. */
export function LinkCard({
  href,
  tone,
  icon,
  title,
}: {
  href: string;
  tone: Tone;
  icon: ReactNode;
  title: string;
}) {
  return (
    <a className={`mb-link-card mb-tone--${tone}`} href={href}>
      <span className="mb-link-card__badge" aria-hidden="true">
        {icon}
      </span>
      <strong>{title}</strong>
    </a>
  );
}

export function Chip({ tone = "plain", children, icon }: { tone?: Tone; children: ReactNode; icon?: ReactNode }) {
  return (
    <span className={`mb-chip mb-tone--${tone}`}>
      {icon}
      {children}
    </span>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <div className="mb-loading" role="status">
      <span className="mb-loading__dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>{label ?? t("common.loading")}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="mb-note mb-tone--rose" role="alert">
      <p>{message}</p>
      {onRetry ? (
        <button type="button" className="mb-btn mb-btn--ghost mb-btn--small" onClick={onRetry}>
          {t("common.tryAgain")}
        </button>
      ) : null}
    </div>
  );
}

export function Tick({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="m4.5 10.5 3.6 3.6 7.4-8" />
    </svg>
  );
}

/** A sheet of paper with the four black corner squares, as the parent should see it. */
export function PageGuide() {
  return (
    <svg className="mb-guide" viewBox="0 0 120 150" aria-hidden="true" focusable="false">
      <rect x="6" y="4" width="108" height="142" rx="6" className="mb-guide__sheet" />
      <rect x="12" y="10" width="11" height="11" className="mb-guide__mark" />
      <rect x="97" y="10" width="11" height="11" className="mb-guide__mark" />
      <rect x="12" y="129" width="11" height="11" className="mb-guide__mark" />
      <rect x="97" y="129" width="11" height="11" className="mb-guide__mark" />
      <g className="mb-guide__lines">
        <path d="M30 40h60M30 54h46M30 74h60M30 88h38M30 108h52" />
      </g>
    </svg>
  );
}

/** A bar filled up to the value. An unknown value is an empty dashed bar, never a made-up number. */
export function Meter({ value, label }: { value: number | null; label: string }) {
  return (
    <span className={`mb-meter${value === null ? " is-unknown" : ""}`} role="img" aria-label={label}>
      {value === null ? null : <i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />}
    </span>
  );
}

export function GrowthIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 19.5V13a8 8 0 0 1 16 0v6.5" />
      <path d="M9 19.5V14a3 3 0 0 1 6 0v5.5" />
    </svg>
  );
}

export function HistoryIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5 7.5h14M7 4h10M4.5 11h15v8.5h-15z" />
      <path d="M9.5 15h5" />
    </svg>
  );
}
