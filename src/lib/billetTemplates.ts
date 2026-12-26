// Modèles (maquettes) du billet d'invitation au culte.
// Chaque modèle dessine le MÊME contenu (titre, date, heures, lieu, verset…) dans un style différent.
// Tout est rendu sur un canevas 1080 × 1350, sans dépendance ni service externe.

export interface BilletContent {
  name?: string;       // prénom de l'âme (facultatif)
  title: string;       // ex. « Tu es invité(e) ! »
  subtitle: string;    // ex. « Culte du dimanche »
  dateLabel: string;   // ex. « Dimanche 28 décembre »
  time: string;        // ex. « 8 h · 10 h 30 · 13 h »
  place: string;       // lieu
  verse: string;       // verset
  church: string;      // nom de l'église
  color1: string; color2: string; accent: string; // couleurs du campus (modèle « actuel »)
}

type Ctx = CanvasRenderingContext2D;
export interface BilletTemplate {
  id: string;
  label: string;
  draw: (ctx: Ctx, W: number, H: number, c: BilletContent, photo?: HTMLImageElement | null) => void | Promise<void>;
}

/* ---------- Chargement des polices (à la demande) ---------- */
const FONT_HREF = "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,700;0,900;1,500&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Montserrat:wght@300;400;500;600;700;800&family=Poppins:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;800&family=Space+Grotesk:wght@500;700&family=Bebas+Neue&family=Baloo+2:wght@500;700;800&family=DM+Serif+Display:ital@0;1&family=Caveat:wght@700&family=Oswald:wght@400;600;700&family=Fraunces:ital,wght@1,400&display=swap";
let fontsPromise: Promise<void> | null = null;
export function loadBilletFonts(): Promise<void> {
  if (fontsPromise) return fontsPromise;
  fontsPromise = (async () => {
    if (typeof document === "undefined") return;
    if (!document.getElementById("billet-fonts")) {
      const l = document.createElement("link");
      l.id = "billet-fonts"; l.rel = "stylesheet"; l.href = FONT_HREF;
      document.head.appendChild(l);
    }
    const faces = [
      '700 100px "Playfair Display"', '900 100px "Playfair Display"',
      '500 40px "Cormorant Garamond"', 'italic 500 34px "Cormorant Garamond"',
      '700 100px "Montserrat"', '800 100px "Montserrat"', '300 44px "Montserrat"',
      '600 50px "Poppins"', '700 100px "Poppins"',
      '700 110px "Space Grotesk"', '500 46px "Space Grotesk"',
      '400 120px "Bebas Neue"', '700 90px "Baloo 2"', '800 100px "Baloo 2"',
      '500 100px "DM Serif Display"', 'italic 500 100px "DM Serif Display"',
      '700 70px "Caveat"', '600 60px "Oswald"', '400 60px "Oswald"',
      '800 104px "Plus Jakarta Sans"', '600 44px "Plus Jakarta Sans"',
      'italic 400 38px "Fraunces"',
    ];
    try { await Promise.all(faces.map(f => (document as Document & { fonts: FontFaceSet }).fonts.load(f))); } catch { /* polices : on continue */ }
    try { await (document as Document & { fonts: FontFaceSet }).fonts.ready; } catch { /* idem */ }
  })();
  return fontsPromise;
}

/* ---------- Primitives de dessin ---------- */
const rr = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); (ctx as unknown as { roundRect: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect(x, y, w, h, r); };
const wr = (ctx: Ctx, t: string, x: number, y: number, max: number, lh: number, al: CanvasTextAlign = "left") => {
  ctx.textAlign = al; const ws = t.split(" "); let ln = "", yy = y; const L: string[] = [];
  for (const w of ws) { const tt = ln ? ln + " " + w : w; if (ctx.measureText(tt).width > max && ln) { L.push(ln); ln = w; } else ln = tt; }
  if (ln) L.push(ln);
  for (const l of L) { ctx.fillText(l, x, yy); yy += lh; }
  return yy;
};
const star = (ctx: Ctx, cx: number, cy: number, r: number) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2; const rr2 = i % 2 ? r * .45 : r; ctx.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); } ctx.closePath(); ctx.fill(); };
const spark = (ctx: Ctx, cx: number, cy: number, r: number) => { ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.quadraticCurveTo(cx, cy, cx + r, cy); ctx.quadraticCurveTo(cx, cy, cx, cy + r); ctx.quadraticCurveTo(cx, cy, cx - r, cy); ctx.quadraticCurveTo(cx, cy, cx, cy - r); ctx.closePath(); ctx.fill(); };
const heart = (ctx: Ctx, cx: number, cy: number, s: number) => { const t = s; ctx.beginPath(); ctx.moveTo(cx, cy + t * .3); ctx.bezierCurveTo(cx, cy, cx - t * .5, cy - t * .1, cx - t * .5, cy + t * .25); ctx.bezierCurveTo(cx - t * .5, cy + t * .55, cx, cy + t * .75, cx, cy + t); ctx.bezierCurveTo(cx, cy + t * .75, cx + t * .5, cy + t * .55, cx + t * .5, cy + t * .25); ctx.bezierCurveTo(cx + t * .5, cy - t * .1, cx, cy, cx, cy + t * .3); ctx.closePath(); ctx.fill(); };
const diamond = (ctx: Ctx, cx: number, cy: number, r: number) => { ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill(); };
const ornament = (ctx: Ctx, cx: number, cy: number, col: string) => { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - 130, cy); ctx.lineTo(cx - 20, cy); ctx.moveTo(cx + 20, cy); ctx.lineTo(cx + 130, cy); ctx.stroke(); ctx.fillStyle = col; diamond(ctx, cx, cy, 10); };
const cross = (ctx: Ctx, cx: number, cy: number, s: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(cx - s * .14, cy - s, s * .28, s * 2); ctx.fillRect(cx - s * .6, cy - s * .4, s * 1.2, s * .28); };
const leaf = (ctx: Ctx, x: number, y: number, len: number, ang: number, col: string) => { ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len); ctx.stroke(); for (let i = 1; i <= 5; i++) { const yy = -len * i / 6; ctx.beginPath(); ctx.ellipse(16, yy, 18, 8, -0.6, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(-16, yy, 18, 8, 0.6, 0, 7); ctx.fill(); } ctx.restore(); };
const lg = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, st: [number, string][]) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); st.forEach(s => g.addColorStop(s[0], s[1])); return g; };
const nameLine = (c: BilletContent) => c.name ? c.name + "," : c.church;

/* ---------- Modèles ---------- */
export const TEMPLATES: BilletTemplate[] = [
  // Modèle actuel (par défaut) — conserve le billet existant, avec logo.
  {
    id: "actuel", label: "Classique (actuel)",
    draw: async (ctx, W, H, c) => {
      const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, c.color1); g.addColorStop(1, c.color2);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = c.accent; ctx.globalAlpha = .18; ctx.lineWidth = 90; ctx.beginPath(); ctx.arc(W - 60, 140, 300, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      try { const img = new Image(); img.src = "/logo-white.png"; await img.decode(); const w = 380, h = (img.height / img.width) * w; ctx.drawImage(img, 90, 90, w, h); } catch { /* pas de logo */ }
      ctx.fillStyle = "#fff"; ctx.textAlign = "left";
      ctx.font = '600 44px "Plus Jakarta Sans", sans-serif'; ctx.globalAlpha = .85; ctx.fillText(nameLine(c), 90, 420); ctx.globalAlpha = 1;
      ctx.font = '800 104px "Plus Jakarta Sans", sans-serif'; let y = wr(ctx, c.title, 90, 540, W - 180, 116);
      const bar = ctx.createLinearGradient(90, 0, 450, 0); bar.addColorStop(0, "#FEC604"); bar.addColorStop(.5, "#FE9B02"); bar.addColorStop(1, "#FF7203");
      ctx.fillStyle = bar; ctx.fillRect(90, y - 50, 260, 14);
      ctx.fillStyle = "#fff"; ctx.font = '600 54px "Plus Jakarta Sans", sans-serif'; y = wr(ctx, c.subtitle, 90, y + 60, W - 180, 66);
      ctx.font = '500 46px Inter, sans-serif'; y = wr(ctx, c.dateLabel, 90, y + 20, W - 180, 60);
      ctx.fillStyle = c.accent; ctx.font = '700 46px Inter, sans-serif'; y = wr(ctx, c.time, 90, y + 4, W - 180, 58);
      ctx.fillStyle = "#fff"; ctx.font = '500 42px Inter, sans-serif'; wr(ctx, c.place, 90, y + 4, W - 180, 56);
      ctx.font = 'italic 400 38px Fraunces, Georgia, serif'; ctx.globalAlpha = .85; wr(ctx, c.verse, 90, H - 170, W - 180, 50); ctx.globalAlpha = 1;
    },
  },
  // 1 Élégant doré
  {
    id: "elegant-dore", label: "Élégant doré",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#10131C"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#C9A24B"; ctx.lineWidth = 3; ctx.strokeRect(60, 60, W - 120, H - 120); ctx.strokeRect(74, 74, W - 148, H - 148);
      ctx.fillStyle = "#C9A24B"; ctx.textAlign = "center"; ctx.font = '600 36px "Cormorant Garamond"'; ctx.fillText(c.church, W / 2, 180);
      ctx.fillStyle = "#EDE3CC"; ctx.font = '500 40px "Cormorant Garamond"'; ctx.fillText(nameLine(c), W / 2, 420);
      ctx.fillStyle = "#fff"; ctx.font = '700 108px "Playfair Display"'; let y = wr(ctx, c.title, W / 2, 560, W - 220, 116, "center");
      ornament(ctx, W / 2, y + 6, "#C9A24B");
      ctx.fillStyle = "#EDE3CC"; ctx.font = '500 52px "Cormorant Garamond"'; y = wr(ctx, c.subtitle, W / 2, y + 90, W - 240, 60, "center");
      ctx.fillStyle = "#fff"; ctx.font = '600 46px "Cormorant Garamond"'; ctx.fillText(c.dateLabel, W / 2, y + 40);
      ctx.fillStyle = "#C9A24B"; ctx.font = '600 46px "Cormorant Garamond"'; ctx.fillText(c.time, W / 2, y + 106);
      ctx.fillStyle = "#EDE3CC"; ctx.font = '500 40px "Cormorant Garamond"'; ctx.fillText(c.place, W / 2, y + 168);
      ctx.fillStyle = "rgba(237,227,204,.8)"; ctx.font = 'italic 500 34px "Cormorant Garamond"'; wr(ctx, c.verse, W / 2, H - 170, W - 260, 46, "center");
    },
  },
  // 2 Minimaliste
  {
    id: "minimaliste", label: "Minimaliste",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#F6F3EE"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#FE7B02"; ctx.fillRect(120, 150, 90, 8);
      ctx.fillStyle = "#1A1A1A"; ctx.textAlign = "left"; ctx.font = '600 30px "Montserrat"'; ctx.fillText(c.church, 120, 210);
      ctx.font = '300 44px "Montserrat"'; ctx.fillText(nameLine(c), 120, 470);
      ctx.font = '800 96px "Montserrat"'; let y = wr(ctx, c.title, 120, 580, W - 240, 104);
      ctx.fillStyle = "#FE7B02"; ctx.font = '600 46px "Montserrat"'; y = wr(ctx, c.subtitle, 120, y + 60, W - 240, 56);
      ctx.fillStyle = "#1A1A1A"; ctx.font = '500 40px "Montserrat"'; ctx.fillText(c.dateLabel, 120, y + 40);
      ctx.font = '700 40px "Montserrat"'; ctx.fillText(c.time, 120, y + 100);
      ctx.font = '400 36px "Montserrat"'; ctx.fillText(c.place, 120, y + 158);
      ctx.strokeStyle = "#D9D2C7"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(120, H - 230); ctx.lineTo(W - 120, H - 230); ctx.stroke();
      ctx.fillStyle = "#6B6B6B"; ctx.font = 'italic 400 32px "Fraunces"'; wr(ctx, c.verse, 120, H - 170, W - 240, 44);
    },
  },
  // 3 Vitrail
  {
    id: "vitrail", label: "Vitrail",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = lg(ctx, 0, 0, 0, H, [[0, "#2A0140"], [1, "#120A2E"]]); ctx.fillRect(0, 0, W, H);
      const cols = ["#8E2DE2", "#4A00E0", "#E52D73", "#F7971E", "#2193b0"];
      for (let i = 0; i < 5; i++) { ctx.fillStyle = cols[i]; ctx.globalAlpha = .85; ctx.beginPath(); ctx.moveTo(i * W / 5, 0); ctx.lineTo((i + 1) * W / 5, 0); ctx.lineTo((i + 1) * W / 5 - 30, 240); ctx.lineTo(i * W / 5 + 30, 240); ctx.closePath(); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = '500 40px "Cormorant Garamond"'; ctx.fillText(nameLine(c), W / 2, 400);
      ctx.font = '900 104px "Playfair Display"'; let y = wr(ctx, c.title, W / 2, 520, W - 200, 112, "center");
      ctx.fillStyle = "#F7971E"; ctx.font = '600 52px "Cormorant Garamond"'; y = wr(ctx, c.subtitle, W / 2, y + 70, W - 240, 60, "center");
      ctx.fillStyle = "#fff"; ctx.font = '500 46px "Cormorant Garamond"'; ctx.fillText(c.dateLabel, W / 2, y + 40);
      ctx.fillStyle = "#F7971E"; ctx.font = '700 48px "Cormorant Garamond"'; ctx.fillText(c.time, W / 2, y + 104);
      ctx.fillStyle = "#fff"; ctx.font = '500 40px "Cormorant Garamond"'; ctx.fillText(c.place, W / 2, y + 166);
      ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = 'italic 500 34px "Cormorant Garamond"'; wr(ctx, c.verse, W / 2, H - 150, W - 240, 46, "center");
    },
  },
  // 4 Pastel
  {
    id: "pastel", label: "Pastel",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = lg(ctx, 0, 0, W, H, [[0, "#FFE5D4"], [.5, "#F7D6E0"], [1, "#E7D9F7"]]); ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff"; rr(ctx, 80, 120, W - 160, H - 240, 40); ctx.globalAlpha = .65; ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = "#E78CA3"; heart(ctx, W / 2 - 26, 220, 46); ctx.fillStyle = "#C9A7EB"; heart(ctx, W / 2 + 26, 220, 46);
      ctx.textAlign = "center"; ctx.fillStyle = "#8A5A83"; ctx.font = '700 46px "Baloo 2"'; ctx.fillText(c.name || c.church, W / 2, 400);
      ctx.fillStyle = "#5B3A6B"; ctx.font = '800 96px "Baloo 2"'; let y = wr(ctx, c.title, W / 2, 510, W - 260, 104, "center");
      ctx.fillStyle = "#E07A5F"; ctx.font = '700 52px "Baloo 2"'; y = wr(ctx, c.subtitle, W / 2, y + 50, W - 280, 62, "center");
      ctx.fillStyle = "#5B3A6B"; ctx.font = '500 44px "Poppins"'; ctx.fillText(c.dateLabel, W / 2, y + 40);
      ctx.fillStyle = "#E07A5F"; ctx.font = '700 46px "Poppins"'; ctx.fillText(c.time, W / 2, y + 104);
      ctx.fillStyle = "#5B3A6B"; ctx.font = '400 38px "Poppins"'; ctx.fillText(c.place, W / 2, y + 164);
      ctx.fillStyle = "#8A5A83"; ctx.font = 'italic 400 32px "Fraunces"'; wr(ctx, c.verse, W / 2, H - 180, W - 300, 44, "center");
    },
  },
  // 5 Bloc couleur
  {
    id: "bloc-couleur", label: "Bloc couleur",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#3F025D"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = lg(ctx, 0, 900, W, H, [[0, "#FEC604"], [1, "#FF7203"]]); ctx.beginPath(); ctx.moveTo(0, 980); ctx.lineTo(W, 880); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = '600 34px "Space Grotesk"'; ctx.fillText(c.church, 110, 160);
      ctx.fillStyle = "#FEC604"; ctx.font = '700 44px "Space Grotesk"'; ctx.fillText(nameLine(c), 110, 400);
      ctx.fillStyle = "#fff"; ctx.font = '700 110px "Space Grotesk"'; let y = wr(ctx, c.title, 110, 520, W - 200, 114);
      ctx.font = '600 52px "Space Grotesk"'; wr(ctx, c.subtitle, 110, y + 50, W - 220, 62);
      ctx.fillStyle = "#2A0140"; ctx.font = '700 50px "Space Grotesk"'; ctx.fillText(c.dateLabel, 110, 1120);
      ctx.fillText(c.time, 110, 1190); ctx.font = '500 40px "Space Grotesk"'; ctx.fillText(c.place, 110, 1250);
    },
  },
  // 6 Ticket
  {
    id: "ticket", label: "Ticket",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#14121F"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff"; rr(ctx, 90, 150, W - 180, H - 300, 28); ctx.fill();
      ctx.fillStyle = lg(ctx, 90, 0, W - 90, 0, [[0, "#3F025D"], [1, "#FF7203"]]); rr(ctx, 90, 150, W - 180, 210, 28); ctx.fill(); ctx.fillRect(90, 300, W - 180, 60);
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = '700 40px "Oswald"'; ctx.fillText("BILLET D\u2019INVITATION", W / 2, 245); ctx.font = '400 30px "Oswald"'; ctx.fillText(c.church, W / 2, 300);
      ctx.fillStyle = "#14121F"; ctx.font = '600 40px "Oswald"'; ctx.fillText((c.name || c.church).toUpperCase(), W / 2, 470);
      ctx.font = '700 96px "Bebas Neue"'; let y = wr(ctx, c.title, W / 2, 600, W - 260, 96, "center");
      ctx.fillStyle = "#FF7203"; ctx.font = '400 46px "Oswald"'; y = wr(ctx, c.subtitle, W / 2, y + 30, W - 260, 54, "center");
      ctx.strokeStyle = "#C9C4D4"; ctx.setLineDash([14, 14]); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(130, y + 70); ctx.lineTo(W - 130, y + 70); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#14121F"; ctx.font = '600 44px "Oswald"'; ctx.fillText(c.dateLabel, W / 2, y + 150);
      ctx.fillStyle = "#3F025D"; ctx.font = '700 52px "Bebas Neue"'; ctx.fillText(c.time, W / 2, y + 215);
      ctx.fillStyle = "#14121F"; ctx.font = '400 38px "Oswald"'; ctx.fillText(c.place, W / 2, y + 275);
      ctx.fillStyle = "#8A8594"; ctx.font = 'italic 400 30px "Fraunces"'; wr(ctx, c.verse, W / 2, H - 230, W - 280, 42, "center");
    },
  },
  // 7 Botanique
  {
    id: "botanique", label: "Botanique",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#F3F1E7"; ctx.fillRect(0, 0, W, H);
      leaf(ctx, 150, 330, 230, -0.3, "#4C7A4A"); leaf(ctx, W - 150, 330, 230, 0.3, "#4C7A4A"); leaf(ctx, 160, H - 120, 210, 2.9, "#6B8E5A"); leaf(ctx, W - 160, H - 120, 210, -2.9, "#6B8E5A");
      ctx.textAlign = "center"; ctx.fillStyle = "#4C7A4A"; ctx.font = '600 34px "Cormorant Garamond"'; ctx.fillText(c.church, W / 2, 250);
      ctx.fillStyle = "#3A3A2E"; ctx.font = '500 42px "Cormorant Garamond"'; ctx.fillText(nameLine(c), W / 2, 470);
      ctx.font = '700 104px "Playfair Display"'; let y = wr(ctx, c.title, W / 2, 580, W - 320, 112, "center");
      ornament(ctx, W / 2, y + 6, "#4C7A4A");
      ctx.fillStyle = "#4C7A4A"; ctx.font = '600 50px "Cormorant Garamond"'; y = wr(ctx, c.subtitle, W / 2, y + 86, W - 320, 58, "center");
      ctx.fillStyle = "#3A3A2E"; ctx.font = '600 46px "Cormorant Garamond"'; ctx.fillText(c.dateLabel, W / 2, y + 40); ctx.fillText(c.time, W / 2, y + 102); ctx.font = '500 40px "Cormorant Garamond"'; ctx.fillText(c.place, W / 2, y + 162);
      ctx.fillStyle = "#6B6B55"; ctx.font = 'italic 500 32px "Cormorant Garamond"'; wr(ctx, c.verse, W / 2, H - 190, W - 360, 44, "center");
    },
  },
  // 8 Nuit étoilée
  {
    id: "nuit-etoilee", label: "Nuit étoilée",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = lg(ctx, 0, 0, 0, H, [[0, "#0B1E3F"], [1, "#071226"]]); ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 70; i++) { ctx.globalAlpha = Math.random() * .7 + .3; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(Math.random() * W, Math.random() * 640, Math.random() * 2.4 + 0.6, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#F5D77A"; spark(ctx, 200, 230, 26); spark(ctx, 860, 180, 20); star(ctx, W - 180, 320, 18);
      ctx.textAlign = "center"; ctx.fillStyle = "#9FB4D6"; ctx.font = '500 36px "Cormorant Garamond"'; ctx.fillText(nameLine(c), W / 2, 470);
      ctx.fillStyle = "#fff"; ctx.font = '700 100px "Playfair Display"'; let y = wr(ctx, c.title, W / 2, 580, W - 240, 108, "center");
      ctx.fillStyle = "#F5D77A"; ctx.font = '600 50px "Cormorant Garamond"'; y = wr(ctx, c.subtitle, W / 2, y + 76, W - 260, 58, "center");
      ctx.fillStyle = "#fff"; ctx.font = '500 46px "Cormorant Garamond"'; ctx.fillText(c.dateLabel, W / 2, y + 40);
      ctx.fillStyle = "#F5D77A"; ctx.font = '700 48px "Cormorant Garamond"'; ctx.fillText(c.time, W / 2, y + 104);
      ctx.fillStyle = "#fff"; ctx.font = '500 40px "Cormorant Garamond"'; ctx.fillText(c.place, W / 2, y + 166);
      ctx.fillStyle = "rgba(159,180,214,.9)"; ctx.font = 'italic 500 34px "Cormorant Garamond"'; wr(ctx, c.verse, W / 2, H - 160, W - 260, 46, "center");
    },
  },
  // 9 Sunrise
  {
    id: "sunrise", label: "Sunrise",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = lg(ctx, 0, 0, 0, H, [[0, "#FFD200"], [.5, "#FF7E5F"], [1, "#B5179E"]]); ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = .25; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(W / 2, 260, 150, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.font = '700 44px "Poppins"'; ctx.fillText(nameLine(c), W / 2, 470);
      ctx.font = '700 104px "Poppins"'; let y = wr(ctx, c.title, W / 2, 580, W - 220, 112, "center");
      ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.font = '600 52px "Poppins"'; y = wr(ctx, c.subtitle, W / 2, y + 54, W - 240, 62, "center");
      rr(ctx, 180, y + 30, W - 360, 230, 24); ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = '500 46px "Poppins"'; ctx.fillText(c.dateLabel, W / 2, y + 108); ctx.font = '700 50px "Poppins"'; ctx.fillText(c.time, W / 2, y + 176); ctx.font = '400 38px "Poppins"'; ctx.fillText(c.place, W / 2, y + 238);
      ctx.font = 'italic 400 32px "Fraunces"'; ctx.fillStyle = "rgba(255,255,255,.9)"; wr(ctx, c.verse, W / 2, H - 150, W - 280, 44, "center");
    },
  },
  // 10 Géométrique
  {
    id: "geometrique", label: "Géométrique",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#2A0140"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#FF7203"; ctx.beginPath(); ctx.arc(W, 0, 300, 0, 7); ctx.fill(); ctx.fillStyle = "#FEC604"; ctx.beginPath(); ctx.arc(0, H, 180, 0, 7); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.beginPath(); ctx.arc(170, H - 260, 110, 0, 7); ctx.fill();
      ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = '400 40px "Bebas Neue"'; ctx.fillText(c.church, 110, 170);
      ctx.fillStyle = "#FEC604"; ctx.font = '400 46px "Bebas Neue"'; ctx.fillText((c.name ? c.name + "," : c.church).toUpperCase(), 110, 400);
      ctx.fillStyle = "#fff"; ctx.font = '400 128px "Bebas Neue"'; let y = wr(ctx, c.title.toUpperCase(), 110, 520, W - 230, 118);
      ctx.fillStyle = "#FF7203"; ctx.fillRect(110, y - 6, 300, 12);
      ctx.font = '400 66px "Bebas Neue"'; ctx.fillStyle = "#fff"; y = wr(ctx, c.subtitle.toUpperCase(), 110, y + 90, W - 230, 72);
      ctx.font = '400 60px "Bebas Neue"'; ctx.fillStyle = "#fff"; ctx.fillText(c.dateLabel.toUpperCase(), 110, y + 60); ctx.fillStyle = "#FEC604"; ctx.fillText(c.time, 110, y + 128); ctx.fillStyle = "#fff"; ctx.font = '400 48px "Bebas Neue"'; ctx.fillText(c.place.toUpperCase(), 110, y + 190);
    },
  },
  // 11 Aquarelle
  {
    id: "aquarelle", label: "Aquarelle",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#FBF7F2"; ctx.fillRect(0, 0, W, H);
      const blob = (x: number, y: number, r: number, col: string) => { const g = ctx.createRadialGradient(x, y, 2, x, y, r); g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, "0)")); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
      blob(230, 220, 260, "rgba(233,140,163,.55)"); blob(880, 260, 240, "rgba(201,167,235,.55)"); blob(W / 2, H - 180, 340, "rgba(126,196,194,.45)");
      ctx.textAlign = "center"; ctx.fillStyle = "#C2567A"; ctx.font = '700 80px "Caveat"'; ctx.fillText((c.name || c.church) + " \u2661", W / 2, 360);
      ctx.fillStyle = "#3A3240"; ctx.font = '500 100px "DM Serif Display"'; let y = wr(ctx, c.title, W / 2, 500, W - 260, 108, "center");
      ctx.fillStyle = "#7EBFA0"; ctx.font = '500 52px "DM Serif Display"'; y = wr(ctx, c.subtitle, W / 2, y + 54, W - 280, 62, "center");
      ctx.fillStyle = "#3A3240"; ctx.font = '500 44px "Montserrat"'; ctx.fillText(c.dateLabel, W / 2, y + 46); ctx.font = '700 46px "Montserrat"'; ctx.fillStyle = "#C2567A"; ctx.fillText(c.time, W / 2, y + 110); ctx.fillStyle = "#3A3240"; ctx.font = '400 38px "Montserrat"'; ctx.fillText(c.place, W / 2, y + 170);
      ctx.fillStyle = "#6B6475"; ctx.font = 'italic 500 34px "Cormorant Garamond"'; wr(ctx, c.verse, W / 2, H - 170, W - 320, 44, "center");
    },
  },
  // 12 Classique (croix)
  {
    id: "classique-croix", label: "Classique (croix)",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#F7F4EF"; ctx.fillRect(0, 0, W, H); ctx.fillStyle = "#3F025D"; ctx.fillRect(0, 0, W, 20); ctx.fillRect(0, H - 20, W, 20);
      cross(ctx, W / 2, 200, 70, "#C9A24B");
      ctx.textAlign = "center"; ctx.fillStyle = "#3F025D"; ctx.font = '600 34px "Cormorant Garamond"'; ctx.fillText(c.church, W / 2, 360); ornament(ctx, W / 2, 410, "#C9A24B");
      ctx.fillStyle = "#1F1430"; ctx.font = '500 42px "Cormorant Garamond"'; ctx.fillText(nameLine(c), W / 2, 540);
      ctx.font = '700 100px "Playfair Display"'; let y = wr(ctx, c.title, W / 2, 650, W - 260, 108, "center");
      ctx.fillStyle = "#7A5BA0"; ctx.font = '600 50px "Cormorant Garamond"'; y = wr(ctx, c.subtitle, W / 2, y + 70, W - 280, 58, "center");
      ctx.fillStyle = "#1F1430"; ctx.font = '600 46px "Cormorant Garamond"'; ctx.fillText(c.dateLabel, W / 2, y + 42); ctx.fillStyle = "#C9A24B"; ctx.fillText(c.time, W / 2, y + 104); ctx.fillStyle = "#1F1430"; ctx.font = '500 40px "Cormorant Garamond"'; ctx.fillText(c.place, W / 2, y + 164);
      ctx.fillStyle = "#6B6475"; ctx.font = 'italic 500 32px "Cormorant Garamond"'; wr(ctx, c.verse, W / 2, H - 150, W - 300, 44, "center");
    },
  },
  // 13 Duotone
  {
    id: "duotone", label: "Duotone",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = lg(ctx, 0, 0, W, H, [[0, "#241468"], [.55, "#7B2FBE"], [1, "#C837AB"]]); ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = .12; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; for (let i = -H; i < W; i += 70) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.stroke(); } ctx.globalAlpha = 1;
      ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = '600 32px "Space Grotesk"'; ctx.fillText(c.church, 110, 160);
      ctx.fillStyle = "#FFD36E"; ctx.font = '700 44px "Space Grotesk"'; ctx.fillText(nameLine(c), 110, 420);
      ctx.fillStyle = "#fff"; ctx.font = '700 112px "Space Grotesk"'; let y = wr(ctx, c.title, 110, 540, W - 200, 116);
      ctx.fillStyle = "#FFD36E"; ctx.fillRect(110, y - 20, 300, 10);
      ctx.font = '600 54px "Space Grotesk"'; ctx.fillStyle = "#fff"; y = wr(ctx, c.subtitle, 110, y + 64, W - 220, 64);
      ctx.font = '500 46px "Space Grotesk"'; ctx.fillText(c.dateLabel, 110, y + 40); ctx.fillStyle = "#FFD36E"; ctx.font = '700 48px "Space Grotesk"'; ctx.fillText(c.time, 110, y + 104); ctx.fillStyle = "#fff"; ctx.font = '400 40px "Space Grotesk"'; ctx.fillText(c.place, 110, y + 164);
      ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = 'italic 400 32px "Fraunces"'; wr(ctx, c.verse, 110, H - 150, W - 200, 44);
    },
  },
  // 14 Rétro
  {
    id: "retro", label: "Rétro",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#B5451B"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#EDE0C8"; rr(ctx, 70, 70, W - 140, H - 140, 8); ctx.fill(); ctx.strokeStyle = "#B5451B"; ctx.lineWidth = 6; ctx.strokeRect(100, 100, W - 200, H - 200);
      ctx.textAlign = "center"; ctx.fillStyle = "#B5451B"; ctx.font = '400 44px "Oswald"'; ctx.fillText("\u2014 " + c.church + " \u2014", W / 2, 220);
      ctx.font = '400 44px "Oswald"'; ctx.fillText((c.name ? c.name + "," : "").toUpperCase(), W / 2, 290);
      ctx.fillStyle = "#1F1B16"; ctx.font = '400 150px "Bebas Neue"'; let y = wr(ctx, c.title.toUpperCase(), W / 2, 480, W - 280, 130, "center");
      ctx.fillStyle = "#B5451B"; ctx.font = '600 50px "Oswald"'; y = wr(ctx, c.subtitle.toUpperCase(), W / 2, y + 20, W - 300, 58, "center");
      ctx.strokeStyle = "#1F1B16"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(220, y + 50); ctx.lineTo(W - 220, y + 50); ctx.stroke();
      ctx.fillStyle = "#1F1B16"; ctx.font = '600 50px "Oswald"'; ctx.fillText(c.dateLabel.toUpperCase(), W / 2, y + 130); ctx.fillStyle = "#B5451B"; ctx.font = '700 56px "Bebas Neue"'; ctx.fillText(c.time, W / 2, y + 195); ctx.fillStyle = "#1F1B16"; ctx.font = '400 40px "Oswald"'; ctx.fillText(c.place.toUpperCase(), W / 2, y + 255);
    },
  },
  // 15 Corporate
  {
    id: "corporate", label: "Corporate",
    draw: (ctx, W, H, c) => {
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = lg(ctx, 0, 0, 0, H, [[0, "#3F025D"], [1, "#5B1480"]]); ctx.fillRect(0, 0, 150, H);
      ctx.fillStyle = "#FE7B02"; ctx.fillRect(150, 0, 16, H);
      ctx.save(); ctx.translate(90, H / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.font = '600 34px "Montserrat"'; ctx.fillText(c.church, 0, 0); ctx.restore();
      ctx.textAlign = "left"; ctx.fillStyle = "#FE7B02"; ctx.font = '700 40px "Montserrat"'; ctx.fillText(nameLine(c), 230, 400);
      ctx.fillStyle = "#1A1A1A"; ctx.font = '800 100px "Montserrat"'; let y = wr(ctx, c.title, 230, 520, W - 320, 108);
      ctx.fillStyle = "#3F025D"; ctx.font = '600 50px "Montserrat"'; y = wr(ctx, c.subtitle, 230, y + 54, W - 320, 60);
      ctx.fillStyle = "#1A1A1A"; ctx.font = '600 44px "Montserrat"'; ctx.fillText(c.dateLabel, 230, y + 50); ctx.fillStyle = "#FE7B02"; ctx.font = '700 46px "Montserrat"'; ctx.fillText(c.time, 230, y + 116); ctx.fillStyle = "#1A1A1A"; ctx.font = '400 38px "Montserrat"'; ctx.fillText(c.place, 230, y + 176);
      ctx.strokeStyle = "#E3DEE9"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(230, H - 220); ctx.lineTo(W - 90, H - 220); ctx.stroke();
      ctx.fillStyle = "#6B6B6B"; ctx.font = 'italic 400 32px "Fraunces"'; wr(ctx, c.verse, 230, H - 160, W - 330, 44);
    },
  },
  // À partir d'une photo (visuel importé : flou + voile + texte)
  {
    id: "photo", label: "À partir d'une photo",
    draw: (ctx, W, H, c, photo) => {
      if (photo) {
        ctx.filter = "blur(14px)";
        const s = Math.max(W / photo.width, H / photo.height);
        const pw = photo.width * s, ph = photo.height * s;
        ctx.drawImage(photo, (W - pw) / 2 - 20, (H - ph) / 2 - 20, pw + 40, ph + 40);
        ctx.filter = "none";
      } else {
        ctx.fillStyle = lg(ctx, 0, 0, W, H, [[0, "#3F025D"], [1, "#2A0140"]]); ctx.fillRect(0, 0, W, H);
      }
      const v = ctx.createLinearGradient(0, 0, 0, H); v.addColorStop(0, "rgba(20,6,40,.55)"); v.addColorStop(.5, "rgba(20,6,40,.72)"); v.addColorStop(1, "rgba(20,6,40,.85)");
      ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = '600 44px "Plus Jakarta Sans", sans-serif'; ctx.fillText(nameLine(c), 90, 430);
      ctx.fillStyle = "#fff"; ctx.font = '800 104px "Plus Jakarta Sans", sans-serif'; let y = wr(ctx, "Tu es mon invité !", 90, 550, W - 180, 116);
      const bar = ctx.createLinearGradient(90, 0, 350, 0); bar.addColorStop(0, "#FEC604"); bar.addColorStop(1, "#FF7203"); ctx.fillStyle = bar; ctx.fillRect(90, y - 48, 260, 12);
      ctx.fillStyle = "#fff"; ctx.font = '600 54px "Plus Jakarta Sans", sans-serif'; y = wr(ctx, c.subtitle, 90, y + 70, W - 180, 66);
      ctx.font = '500 46px "Plus Jakarta Sans", sans-serif'; y = wr(ctx, c.dateLabel, 90, y + 24, W - 180, 60);
      ctx.fillStyle = "#FEC604"; ctx.font = '700 46px "Plus Jakarta Sans", sans-serif'; y = wr(ctx, c.time, 90, y + 6, W - 180, 58);
      ctx.fillStyle = "#fff"; ctx.font = '500 42px "Plus Jakarta Sans", sans-serif'; wr(ctx, c.place, 90, y + 6, W - 180, 56);
    },
  },
];

export const templateById = (id?: string) => TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
