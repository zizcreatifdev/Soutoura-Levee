import { NextResponse } from 'next/server';
import { depot } from '@/lib/depot';
import { LIB, MODES, regle, reste, statut } from '@/lib/domaine';
import { telAffiche } from '@/lib/format';
import { erreurJson, rolesCourants } from '@/lib/serveur';
import { classeurLevee } from '@/lib/excel';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!(await rolesCourants()).includes('suivi')) return erreurJson('Accès refusé', 401);
  const e = await depot().charger();
  if (new URL(req.url).searchParams.get('format') !== 'csv') {
    const buf = await classeurLevee(e);
    return new NextResponse(new Uint8Array(buf), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="levee-soutoura-' + new Date().toISOString().slice(0, 10) + '.xlsx"', 'Cache-Control': 'no-store' } });
  }
  const L: (string | number)[][] = [['N°', 'Type', 'Table', 'Donateur', 'Entreprise', 'Téléphone', 'E-mail', 'Promesse (FCFA)', 'Objet', 'Quantité', 'Valeur estimée (FCFA)', 'Réglé (FCFA)', 'Reste (FCFA)', 'Règlement prévu', 'Date prévue', 'Échéances', 'Chèque N°', 'Banque', 'État du chèque', 'Statut', 'Comptée le', 'Signée le', 'Rempli par', 'Nom cité', 'Relances']];
  e.promesses.forEach(p => {
    const d = p.donateur, r = p.reglement;
    L.push([p.numero, p.type === 'nature' ? 'Nature' : 'Argent', p.table_num, d?.nom || '', d?.entreprise || '', d ? telAffiche(d.tel) : '', d?.email || '', p.type === 'argent' ? p.montant : '', p.objet, p.quantite || '', p.valeur || '',
      p.type === 'argent' ? regle(p) : '', p.type === 'argent' ? reste(p) : '', r ? MODES[r.mode] : '', r?.date || '', r?.fois || '', p.cheque?.numero || '', p.cheque?.banque || '',
      p.cheque ? { a_encaisser: 'À encaisser', encaisse: 'Encaissé', rejete: 'Rejeté' }[p.cheque.etat] : '', LIB[statut(p)][0], p.cree_a, p.signe_a || '', p.rempli_par === 'hotesse' ? p.hotesse || 'Hôtesse' : p.rempli_par === 'suivi' ? 'Suivi' : p.rempli_par ? 'Donateur' : '', p.annoncer_nom ? 'Oui' : 'Non', p.relances.length]);
  });
  const csv = '﻿' + L.map(l => l.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
  return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="levee-soutoura-' + new Date().toISOString().slice(0, 10) + '.csv"', 'Cache-Control': 'no-store' } });
}
