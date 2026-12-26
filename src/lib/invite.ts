import { DEFAULT_SETTINGS, type InviteCard, type Settings } from "./types";
import { fromIso, nextSunday, today } from "./dates";
import { type BilletContent, loadBilletFonts, templateById } from "./billetTemplates";

export interface BilletOpts { firstName?: string; templateId?: string; photo?: HTMLImageElement | null; }

export const card = (s: Settings): InviteCard => ({ ...DEFAULT_SETTINGS.inviteCard!, ...(s.inviteCard ?? {}) });

/** Remplace les mots entre accolades : {prenom}, {jour}… */
export const fill = (tpl: string, v: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);

/** Le dimanche qui vient (ou aujourd'hui si c'est dimanche), en toutes lettres. */
export function sundayLabel() {
  const d = new Date().getDay() === 0 ? today() : nextSunday();
  return fromIso(d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

export function inviteText(s: Settings, soulName: string, makerName: string) {
  const c = card(s);
  return fill(s.inviteMessage ?? DEFAULT_SETTINGS.inviteMessage!, {
    prenom: soulName.split(" ")[0], jour: sundayLabel(), heure: c.time, lieu: c.place, eglise: s.churchName, faiseur: makerName.split(" ")[0]
  });
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Rassemble le contenu du billet (texte + couleurs) à partir des réglages. */
function billetContent(s: Settings, firstName?: string): BilletContent {
  const c = card(s);
  return {
    name: firstName, title: c.title, subtitle: c.subtitle, dateLabel: cap(sundayLabel()),
    time: c.time, place: c.place, verse: c.verse, church: s.churchName,
    color1: c.color1, color2: c.color2, accent: c.accent,
  };
}

/** Normalise les options : accepte un simple prénom (ancien appel) ou un objet d'options. */
const toOpts = (o?: BilletOpts | string): BilletOpts => (typeof o === "string" ? { firstName: o } : (o ?? {}));

/** Dessine le billet sur un canevas (1080 × 1350), selon le modèle choisi. */
async function drawBillet(s: Settings, o?: BilletOpts | string): Promise<HTMLCanvasElement> {
  const opts = toOpts(o);
  const W = 1080, H = 1350;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  await loadBilletFonts();
  const tpl = templateById(opts.templateId);
  await tpl.draw(ctx, W, H, billetContent(s, opts.firstName), opts.photo);
  return cv;
}

/** Charge un fichier image (upload) en HTMLImageElement prêt à dessiner. */
export async function loadPhoto(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode(); return img;
  } finally {
    // L'objet image garde ses données décodées ; on peut révoquer l'URL.
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

/** Le billet d'invitation, en image PNG (1080 × 1350), selon le modèle choisi. */
export async function inviteImage(s: Settings, o?: BilletOpts | string): Promise<Blob> {
  const cv = await drawBillet(s, o);
  return await new Promise(r => cv.toBlob(b => r(b!), "image/png"));
}

/** Le même billet, en fichier PDF (une page, image intégrée). */
export async function invitePdf(s: Settings, o?: BilletOpts | string): Promise<Blob> {
  const cv = await drawBillet(s, o);
  const jpeg = dataUriToBytes(cv.toDataURL("image/jpeg", 0.92));
  return pdfFromJpeg(jpeg, cv.width, cv.height);
}

const dataUriToBytes = (uri: string) => {
  const bin = atob(uri.slice(uri.indexOf(",") + 1));
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
};

/** Construit un PDF minimal (une page) contenant une image JPEG plein cadre. */
function pdfFromJpeg(jpeg: Uint8Array, iw: number, ih: number): Blob {
  const W = 540, H = Math.round((ih / iw) * W); // points (~A4, orientation portrait)
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (data: Uint8Array | string) => {
    const u = typeof data === "string" ? enc.encode(data) : data;
    parts.push(u); pos += u.length;
  };
  const obj = (n: number, body: string) => { offsets[n] = pos; push(`${n} 0 obj\n${body}\nendobj\n`); };

  push("%PDF-1.3\n");
  push(new Uint8Array([0x25, 0xFF, 0xFF, 0xFF, 0xFF, 0x0A])); // commentaire binaire

  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  // Objet image (flux binaire)
  offsets[4] = pos;
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  push(jpeg); push("\nendstream\nendobj\n");
  const content = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);

  const xrefPos = pos;
  let xref = `xref\n0 6\n0000000000 65535 f \n`;
  for (let n = 1; n <= 5; n++) xref += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

/** Partage le PDF (WhatsApp sur téléphone) ou le télécharge sur ordinateur. */
export async function sharePdf(blob: Blob, text: string) {
  const file = new File([blob], "invitation-culte.pdf", { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return "shared"; } catch { return "cancelled"; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "invitation-culte.pdf"; a.click();
  return "downloaded";
}

/** Partage l'image (WhatsApp sur téléphone) ou la télécharge sur ordinateur. */
export async function shareImage(blob: Blob, text: string) {
  const file = new File([blob], "invitation-culte.png", { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return "shared"; } catch { return "cancelled"; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "invitation-culte.png"; a.click();
  return "downloaded";
}

export const waLink = (phone: string, text: string) => {
  let n = phone.replace(/[^\d+]/g, "").replace(/^\+/, ""); if (n.length <= 9) n = "237" + n;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
};
export const smsLink = (phone: string, text: string) => `sms:${phone.replace(/[^\d+]/g, "")}?body=${encodeURIComponent(text)}`;
