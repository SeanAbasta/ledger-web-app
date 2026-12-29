import { labelShort } from "../../data/dates";
import { formatMinor } from "../../data/money";
import type { Line } from "../../data/balances";

export interface StatementModel {
  name: string;
  asOf: string; // ISO date
  earlier: [string, number][]; // carried balance per currency
  lines: Line[];
  net: [string, number][];
}

// The app's own faces (self-hosted): Hanken Grotesk for rows, Spectral for the name and figures. Each falls
// back to the system font or Georgia if it has not loaded.
const FONT = '"Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
const FIG = '"Spectral", Georgia, "Times New Roman", serif';
// Narrow on purpose: it is read on a phone, so a narrower picture means bigger words.
const W = 600;
const PAD = 16;
const ROW = 48;
const HEAD = 36;
// Always the light theme's paper and ink: the image is made to be shown to someone else.
const PAPER = "#f9fafb";
const INK = "#0b0c0f";
const MUTE = "#5a6275";
const GREEN = "#12724c";
// Columns: date, item, then Total and Your share right aligned. The two money columns are as wide as their
// widest figure, and the item takes the rest; a longer name ends in "…".
const X_DATE = PAD + 8;
const X_ITEM = PAD + 100;
const X_SHARE = W - PAD - 8;
const GAP = 18;

const owes = (name: string, amt: number) => (amt > 0 ? `${name} owes you` : `You owe ${name}`);

/** Wait (briefly) for the faces the image uses, so a first snapshot is not drawn in the fallback font. */
async function fontsReady(): Promise<void> {
  const f = typeof document !== "undefined" ? document.fonts : undefined;
  if (!f) return;
  const wanted = ["300 40px Spectral", "300 23px Spectral", "400 21px \"Hanken Grotesk\"", "600 23px \"Hanken Grotesk\""].map((x) => f.load(x, "0123456789\u20b1Aa"));
  await Promise.race([Promise.all(wanted), new Promise((r) => setTimeout(r, 1500))]).catch(() => undefined);
}

/**
 * Draw the statement as a PNG: paper and ink, ruled like the app. Always light, in either theme,
 * since it is made to be shown to someone else. Each expense shows what it cost in full next to the person's
 * share, so a share is never mistaken for the whole bill.
 */
export async function renderStatement(m: StatementModel, scale = 2): Promise<Blob> {
  await fontsReady();
  const rows = m.lines.length + (m.earlier.length ? m.earlier.length : 0);
  const H = PAD + 118 + HEAD + Math.max(rows, 1) * ROW + 40 + m.net.length * 68 + 56;
  const c = document.createElement("canvas");
  c.width = W * scale;
  c.height = H * scale;
  const g = c.getContext("2d");
  if (!g) return Promise.reject(new Error("Canvas not supported"));
  g.scale(scale, scale);

  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);

  const text = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left", max?: number) => {
    g.font = font;
    g.fillStyle = color;
    g.textAlign = align;
    let t = s;
    if (max) while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + "…";
    g.fillText(t, x, y);
  };

  const widest = (font: string, words: string[]) => { g.font = font; return Math.max(...words.map((w) => g.measureText(w).width)); };
  const money = (l: Line) => (l.settlement ? "+" : "") + formatMinor(Math.abs(l.amount), l.currency);
  const head = `500 18px ${FONT}`;
  const shareW = Math.max(widest(head, ["Your share"]), widest(`300 23px ${FIG}`, ["", ...m.lines.map(money), ...m.earlier.map(([cur, amt]) => formatMinor(amt, cur))]));
  const X_TOTAL = X_SHARE - shareW - GAP;
  const totalW = Math.max(widest(head, ["Total"]), widest(`300 21px ${FIG}`, ["", ...m.lines.map((l) => (l.total === undefined ? "" : formatMinor(l.total, l.currency)))]));
  const itemMax = X_TOTAL - totalW - GAP - X_ITEM;

  let y = PAD + 36;
  text(m.name, PAD + 8, y, `300 40px ${FIG}`, INK);
  y += 34;
  text(`${labelShort(m.asOf)}, ${m.asOf.slice(0, 4)}`, PAD + 8, y, `400 21px ${FONT}`, MUTE);
  y += 28;

  const line = () => {
    g.strokeStyle = "rgba(11,12,15,0.14)";
    g.beginPath();
    g.moveTo(PAD + 8, y);
    g.lineTo(W - PAD - 8, y);
    g.stroke();
  };

  // Column labels.
  y += HEAD;
  text("Date", X_DATE, y - 12, head, MUTE);
  text("Item", X_ITEM, y - 12, head, MUTE);
  text("Total", X_TOTAL, y - 12, head, MUTE, "right");
  text("Your share", X_SHARE, y - 12, head, MUTE, "right");
  line();

  for (const [cur, amt] of m.earlier) {
    y += ROW;
    text("Earlier balance", X_DATE, y - 16, `400 21px ${FONT}`, MUTE);
    text(formatMinor(amt, cur), X_SHARE, y - 16, `300 23px ${FIG}`, MUTE, "right");
  }
  if (m.lines.length === 0 && m.earlier.length === 0) {
    y += ROW;
    text("Nothing owed", X_DATE, y - 16, `400 21px ${FONT}`, MUTE);
  }
  for (const l of m.lines) {
    y += ROW;
    text(labelShort(l.date), X_DATE, y - 16, `400 20px ${FONT}`, MUTE);
    text(l.label, X_ITEM, y - 16, `400 21px ${FONT}`, INK, "left", itemMax);
    if (l.total !== undefined) text(formatMinor(l.total, l.currency), X_TOTAL, y - 16, `300 21px ${FIG}`, MUTE, "right");
    // A part payment ("Paid") shows with its sign, quietly; it is not a share of anything.
    if (l.settlement) text(`${l.amount < 0 ? "\u2212" : "+"}${formatMinor(Math.abs(l.amount), l.currency)}`, X_SHARE, y - 16, `300 23px ${FIG}`, MUTE, "right");
    else text(formatMinor(l.amount, l.currency), X_SHARE, y - 16, `300 23px ${FIG}`, l.amount < 0 ? GREEN : INK, "right");
  }

  y += 16;
  line();
  for (const [cur, amt] of m.net) {
    y += 60;
    text(owes(m.name, amt), PAD + 8, y - 16, `600 23px ${FONT}`, INK);
    text(formatMinor(Math.abs(amt), cur), X_SHARE, y - 14, `300 38px ${FIG}`, INK, "right");
  }
  text("Ledger", W / 2, H - 30, `400 18px ${FIG}`, MUTE, "center");

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not render image"))), "image/png"));
}

/** Copy the PNG to the clipboard where supported. Returns false if not possible. */
export async function copyImage(blob: Blob): Promise<boolean> {
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") return false;
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}

export function downloadImage(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
