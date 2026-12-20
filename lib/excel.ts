import ExcelJS from 'exceljs';
import type { Etat, Promesse } from './types';
import { LIB, MODES, regle, reste, statut, totaux } from './domaine';
import { telAffiche } from './format';

/* Classeur Excel de la levée : mis en page pour être lu, imprimé et transmis tel quel. */

const VERT = 'FF053C3F', OR = 'FFD7BB94', OR_FONCE = 'FF8A6534', CREME = 'FFF7F2EA', SABLE = 'FFE9DCC6', TEXTE = 'FF17292A', GRIS = 'FF8A9596';
const FOND: Record<string, [string, string]> = { ok: ['FFE3F0E8', 'FF1E6A44'], att: ['FFFBEFD9', 'FF865700'], info: ['FFE2EEF0', 'FF0F5E63'], neu: ['FFEBEFEF', 'FF435253'] };
const FCFA = '#,##0" FCFA"';
const DATE_H = 'dd/mm/yyyy hh:mm';
const DATE_J = 'dd/mm/yyyy';
const POLICE = 'Calibri';
const bord = { style: 'thin' as const, color: { argb: SABLE } };
const BORDS = { top: bord, left: bord, bottom: bord, right: bord };

type Col = { t: string; l: number; fmt?: string; centre?: boolean; v: (p: Promesse) => unknown };

const date = (s?: string | null) => (s ? new Date(s.length === 10 ? s + 'T00:00:00Z' : s) : null);
const qui = (p: Promesse) => p.rempli_par === 'hotesse' ? p.hotesse || 'Hôtesse' : p.rempli_par === 'suivi' ? 'Suivi' : p.rempli_par ? 'Donateur' : '';
const etatCheque = (p: Promesse) => p.cheque ? { a_encaisser: 'À déposer', encaisse: 'Encaissé', rejete: 'Rejeté' }[p.cheque.etat] : '';
const num = (n: string) => Number(n.replace(/\D/g, '')) || 0;

function entete(ws: ExcelJS.Worksheet, titre: string, sousTitre: string, largeur: number) {
  ws.mergeCells(1, 1, 1, largeur); ws.mergeCells(2, 1, 2, largeur);
  const a = ws.getCell(1, 1); a.value = titre; a.font = { name: POLICE, size: 16, bold: true, color: { argb: VERT } };
  const b = ws.getCell(2, 1); b.value = sousTitre; b.font = { name: POLICE, size: 10, color: { argb: GRIS } };
  ws.getRow(1).height = 26; ws.getRow(3).height = 8;
}

function tableau(ws: ExcelJS.Worksheet, ligne: number, cols: Col[], lignes: Promesse[], total?: Record<number, 'somme' | 'nb'>) {
  ws.columns = cols.map(c => ({ width: c.l }));
  const h = ws.getRow(ligne); h.height = 30;
  cols.forEach((c, i) => {
    const x = h.getCell(i + 1); x.value = c.t;
    x.font = { name: POLICE, bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERT } };
    x.alignment = { vertical: 'middle', horizontal: c.centre || c.fmt ? 'center' : 'left', wrapText: true };
    x.border = { ...BORDS, bottom: { style: 'medium', color: { argb: OR } } };
  });
  lignes.forEach((p, k) => {
    const r = ws.getRow(ligne + 1 + k); r.height = 20;
    const st = statut(p), annulee = st === 'annulee';
    cols.forEach((c, i) => {
      const x = r.getCell(i + 1); const v = c.v(p);
      x.value = (v === '' || v === undefined) ? null : v as ExcelJS.CellValue;
      x.font = { name: POLICE, size: 10, color: { argb: annulee ? GRIS : TEXTE }, italic: annulee, strike: annulee && c.fmt === FCFA };
      x.alignment = { vertical: 'middle', horizontal: c.centre ? 'center' : c.fmt === FCFA ? 'right' : 'left' };
      if (c.fmt) x.numFmt = c.fmt;
      x.border = BORDS;
      if (k % 2) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CREME } };
      if (c.t === 'Statut') {
        const [f, t] = FOND[LIB[st][1]];
        x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: f } };
        x.font = { name: POLICE, size: 10, bold: true, color: { argb: t } };
        x.alignment = { vertical: 'middle', horizontal: 'center' };
      }
    });
  });
  const fin = ligne + lignes.length;
  if (total && lignes.length) {
    const r = ws.getRow(fin + 1); r.height = 24;
    cols.forEach((c, i) => {
      const x = r.getCell(i + 1);
      x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SABLE } };
      x.font = { name: POLICE, bold: true, size: 10, color: { argb: VERT } };
      x.border = { ...BORDS, top: { style: 'medium', color: { argb: VERT } } };
      x.alignment = { vertical: 'middle', horizontal: c.fmt === FCFA ? 'right' : 'left' };
      const col = ws.getColumn(i + 1).letter, plage = `${col}${ligne + 1}:${col}${fin}`;
      if (i === 0) x.value = 'Total (lignes affichées)';
      else if (total[i] === 'somme') { x.value = { formula: `SUBTOTAL(109,${plage})` }; x.numFmt = FCFA; }
      else if (total[i] === 'nb') { x.value = { formula: `SUBTOTAL(103,${plage})` }; x.alignment = { horizontal: 'center', vertical: 'middle' }; }
    });
  }
  ws.views = [{ state: 'frozen', ySplit: ligne, xSplit: 1 }];
  ws.autoFilter = { from: { row: ligne, column: 1 }, to: { row: Math.max(ligne, fin), column: cols.length } };
  ws.pageSetup = { orientation: 'landscape', paperSize: (cols.length > 15 ? 8 : 9) as unknown as ExcelJS.PageSetup['paperSize'], fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .3, footer: .3 }, printTitlesRow: `${ligne}:${ligne}` };
  ws.headerFooter = { oddFooter: '&L&8Fondation Soutoura · 9e Gala&R&8Page &P / &N' };
}

export async function classeurLevee(e: Etat): Promise<Buffer> {
  const ev = e.evenement, t = totaux(e);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Fondation Soutoura'; wb.created = new Date();
  const exporte = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Dakar', dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  const jour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ev.date + 'T00:00:00Z'));
  const sous = `${ev.lieu} · ${jour} · export du ${exporte}`;
  const P = [...e.promesses].sort((a, b) => num(a.numero) - num(b.numero));
  const actives = P.filter(p => !p.annulee);

  /* ---------- Synthèse ---------- */
  const s = wb.addWorksheet('Synthèse', { properties: { tabColor: { argb: VERT } } });
  s.columns = [{ width: 38 }, { width: 24 }, { width: 4 }, { width: 30 }, { width: 14 }, { width: 22 }];
  entete(s, ev.nom + ' · Levée de fonds', sous, 6);
  const titreBloc = (r: number, c: number, txt: string) => {
    const x = s.getCell(r, c); x.value = txt.toUpperCase();
    x.font = { name: POLICE, size: 10, bold: true, color: { argb: OR_FONCE } };
    s.getCell(r, c).border = { bottom: { style: 'medium', color: { argb: OR } } };
    s.getCell(r, c + 1).border = { bottom: { style: 'medium', color: { argb: OR } } };
    if (c === 4) s.getCell(r, c + 2).border = { bottom: { style: 'medium', color: { argb: OR } } };
  };
  const kpi = (r: number, lib: string, v: number, fmt: string, fort = false) => {
    const a = s.getCell(r, 1), b = s.getCell(r, 2);
    a.value = lib; b.value = v; b.numFmt = fmt;
    a.font = { name: POLICE, size: 11, bold: fort, color: { argb: TEXTE } };
    b.font = { name: POLICE, size: fort ? 14 : 11, bold: true, color: { argb: VERT } };
    b.alignment = { horizontal: 'right', vertical: 'middle' }; a.alignment = { vertical: 'middle' };
    if (fort) [a, b].forEach(x => { x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CREME } }; });
    [a, b].forEach(x => { x.border = { bottom: bord }; });
  };
  titreBloc(4, 1, 'Les montants');
  kpi(5, 'Total des promesses annoncées', t.promis, FCFA, true);
  kpi(6, 'Déjà encaissé', t.encaisse, FCFA);
  kpi(7, 'Chèques reçus, à déposer', t.enAttenteCheques, FCFA);
  kpi(8, 'Reste à recouvrer', t.aRecouvrer, FCFA, true);
  titreBloc(10, 1, 'Les promesses');
  kpi(11, 'Promesses en argent', t.n, '0');
  kpi(12, 'Signées', t.signees, '0');
  kpi(13, 'Pas encore signées', t.aSigner, '0');
  kpi(14, 'Chèques reçus', t.cheques, '0');
  kpi(15, 'Dons en nature', t.natureN, '0');
  kpi(16, 'Promesses annulées', P.length - actives.length, '0');

  // Par palier
  titreBloc(4, 4, 'Par palier');
  ['Palier', 'Promesses', 'Montant'].forEach((h, i) => { const x = s.getCell(5, 4 + i); x.value = h; x.font = { name: POLICE, size: 9, bold: true, color: { argb: GRIS } }; x.alignment = { horizontal: i ? 'right' : 'left' }; });
  const paliers = [...new Set(actives.filter(p => p.type === 'argent').map(p => p.palier || 0))].sort((a, b) => b - a);
  let r = 6;
  paliers.forEach(pa => {
    const L = actives.filter(p => p.type === 'argent' && (p.palier || 0) === pa);
    const a = s.getCell(r, 4), b = s.getCell(r, 5), c = s.getCell(r, 6);
    a.value = pa ? pa : 'Montant libre'; if (pa) a.numFmt = FCFA; a.alignment = { horizontal: 'left' };
    b.value = L.length; c.value = L.reduce((x, p) => x + p.montant, 0); c.numFmt = FCFA;
    [a, b, c].forEach(x => { x.font = { name: POLICE, size: 10, color: { argb: TEXTE } }; x.border = { bottom: bord }; });
    b.alignment = { horizontal: 'right' }; c.alignment = { horizontal: 'right' };
    r++;
  });
  // Par règlement prévu
  r += 1; titreBloc(r, 4, 'Règlement prévu'); r++;
  const modes = new Map<string, Promesse[]>();
  actives.filter(p => p.type === 'argent').forEach(p => { const k = p.reglement ? MODES[p.reglement.mode] : 'Pas encore signé'; modes.set(k, [...(modes.get(k) || []), p]); });
  [...modes.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([k, L]) => {
    const a = s.getCell(r, 4), b = s.getCell(r, 5), c = s.getCell(r, 6);
    a.value = k; b.value = L.length; c.value = L.reduce((x, p) => x + p.montant, 0); c.numFmt = FCFA;
    [a, b, c].forEach(x => { x.font = { name: POLICE, size: 10, color: { argb: TEXTE } }; x.border = { bottom: bord }; });
    b.alignment = { horizontal: 'right' }; c.alignment = { horizontal: 'right' };
    r++;
  });
  // Dons en nature
  if (t.natureListe?.length) {
    r = Math.max(r + 1, 18); titreBloc(r, 1, 'Dons en nature'); r++;
    t.natureListe.forEach(n => {
      const x = s.getCell(r, 1); x.value = n.q + ' × ' + n.objet;
      x.font = { name: POLICE, size: 10, color: { argb: TEXTE } }; r++;
    });
  }
  const note = s.getCell(r + 1, 1);
  note.value = 'Les dons reçus par Wave et en espèces dans le Lekete ne passent pas par la plateforme : ils ne figurent pas dans ce classeur.';
  note.font = { name: POLICE, size: 9, italic: true, color: { argb: GRIS } }; s.mergeCells(r + 1, 1, r + 1, 6);
  s.pageSetup = { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1 };
  s.views = [{ showGridLines: false }];

  /* ---------- Toutes les promesses ---------- */
  const COLS: Col[] = [
    { t: 'N°', l: 11, v: p => p.numero },
    { t: 'Table', l: 8, centre: true, v: p => (/^\d+$/.test(p.table_num || '') ? Number(p.table_num) : p.table_num) },
    { t: 'Type', l: 9, v: p => p.type === 'nature' ? 'Nature' : 'Argent' },
    { t: 'Donateur', l: 26, v: p => p.donateur?.nom || '' },
    { t: 'Entreprise', l: 22, v: p => p.donateur?.entreprise || '' },
    { t: 'Téléphone', l: 18, v: p => p.donateur ? telAffiche(p.donateur.tel) : '' },
    { t: 'E-mail', l: 26, v: p => p.donateur?.email || '' },
    { t: 'Promesse', l: 16, fmt: FCFA, v: p => p.type === 'argent' ? p.montant : '' },
    { t: 'Réglé', l: 15, fmt: FCFA, v: p => p.type === 'argent' ? regle(p) : '' },
    { t: 'Reste', l: 15, fmt: FCFA, v: p => p.type === 'argent' && !p.annulee ? reste(p) : '' },
    { t: 'Statut', l: 18, centre: true, v: p => LIB[statut(p)][0] },
    { t: 'Règlement prévu', l: 22, v: p => p.reglement ? MODES[p.reglement.mode] : '' },
    { t: 'Date prévue', l: 12, fmt: DATE_J, centre: true, v: p => date(p.reglement?.date) },
    { t: 'Échéances', l: 10, centre: true, v: p => p.reglement?.fois || '' },
    { t: 'Don en nature', l: 26, v: p => p.type === 'nature' ? [p.objet, p.quantite ? '× ' + p.quantite : ''].filter(Boolean).join(' ') : '' },
    { t: 'Chèque N°', l: 13, v: p => p.cheque?.numero || '' },
    { t: 'Banque', l: 14, v: p => p.cheque?.banque || '' },
    { t: 'Chèque', l: 11, v: p => etatCheque(p) },
    { t: 'Comptée le', l: 16, fmt: DATE_H, centre: true, v: p => date(p.cree_a) },
    { t: 'Signée le', l: 16, fmt: DATE_H, centre: true, v: p => date(p.signe_a) },
    { t: 'Rempli par', l: 13, v: p => qui(p) },
    { t: 'Nom cité', l: 9, centre: true, v: p => p.signe_a ? (p.annoncer_nom ? 'Oui' : 'Non') : '' },
    { t: 'Relances', l: 9, centre: true, v: p => p.relances.length || '' },
  ];
  const w = wb.addWorksheet('Promesses', { properties: { tabColor: { argb: OR } } });
  entete(w, 'Toutes les promesses', sous + ' · les promesses annulées sont en gris', COLS.length);
  tableau(w, 4, COLS, P, { 7: 'somme', 8: 'somme', 9: 'somme' });

  /* ---------- À recouvrer : la liste de travail des relances ---------- */
  const aRec = actives.filter(p => p.type === 'argent' && reste(p) > 0).sort((a, b) => reste(b) - reste(a));
  const RC: Col[] = [
    COLS[0], COLS[1], COLS[3], COLS[4], COLS[5], COLS[6], COLS[7], COLS[8], COLS[9],
    { t: 'Chèque reçu', l: 16, fmt: FCFA, v: p => p.cheque && p.cheque.etat === 'a_encaisser' ? p.cheque.montant : '' },
    COLS[10], COLS[11], COLS[12], COLS[22],
  ];
  const rc = wb.addWorksheet('À recouvrer', { properties: { tabColor: { argb: 'FF865700' } } });
  entete(rc, 'Promesses à recouvrer', 'Du plus gros reste au plus petit · ' + sous, RC.length);
  tableau(rc, 4, RC, aRec, { 6: 'somme', 7: 'somme', 8: 'somme', 9: 'somme' });

  /* ---------- Chèques ---------- */
  const ch = actives.filter(p => p.cheque);
  if (ch.length) {
    const CC: Col[] = [COLS[0], COLS[1], COLS[3], COLS[4], COLS[5],
      { t: 'Montant du chèque', l: 18, fmt: FCFA, v: p => p.cheque?.montant ?? '' }, COLS[15], COLS[16], COLS[17],
      { t: 'Reçu par', l: 14, v: p => p.cheque?.recu_par || '' }, { t: 'Reçu le', l: 16, fmt: DATE_H, centre: true, v: p => date(p.cheque?.recu_a) }];
    const c = wb.addWorksheet('Chèques');
    entete(c, 'Chèques reçus', sous, CC.length);
    tableau(c, 4, CC, ch, { 5: 'somme' });
  }

  /* ---------- Dons en nature ---------- */
  const na = actives.filter(p => p.type === 'nature');
  if (na.length) {
    const NC: Col[] = [COLS[0], COLS[1], COLS[3], COLS[4], COLS[5],
      { t: 'Objet', l: 30, v: p => p.objet }, { t: 'Quantité', l: 10, centre: true, v: p => p.quantite || '' },
      { t: 'Valeur estimée', l: 16, fmt: FCFA, v: p => p.valeur || '' }, COLS[10], COLS[11], COLS[12]];
    const n = wb.addWorksheet('Dons en nature');
    entete(n, 'Dons en nature', sous, NC.length);
    tableau(n, 4, NC, na, { 7: 'somme' });
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
