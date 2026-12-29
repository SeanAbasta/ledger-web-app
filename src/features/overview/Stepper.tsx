import { NextIcon, PrevIcon } from "../../ui/icons";

/** "‹ Dec ›" with the word between opening a choice when it has one. */
export function Stepper({ text, unit, onPrev, onNext, onPick }: { text: string; unit: string; onPrev?: () => void; onNext?: () => void; onPick?: () => void }) {
  return (
    <div className="nav ov-step">
      <button type="button" className="ov-arrow" aria-label={`Previous ${unit}`} disabled={!onPrev} onClick={onPrev}><PrevIcon /></button>
      {onPick
        ? <button type="button" className="ov-word" aria-haspopup="dialog" aria-label={`${text}. Choose month, year or account`} onClick={onPick}>{text}<Down /></button>
        : <b className="ov-word">{text}</b>}
      <button type="button" className="ov-arrow" aria-label={`Next ${unit}`} disabled={!onNext} onClick={onNext}><NextIcon /></button>
    </div>
  );
}

const Down = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 10l5 5 5-5" /></svg>
);
