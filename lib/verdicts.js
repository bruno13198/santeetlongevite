// Verdicts du sens de l'effet (13 nov. 2026), calculés à partir des seules méta-analyses et
// des essais (niveaux 1 et 2), les « sans objet » étant ignorés.
// Moins de 2 études : preuves insuffisantes. Au moins 60 % dans un sens : verdict dans ce sens.
// Étiquettes sans fond coloré, pour ne pas se confondre avec les couleurs des niveaux de preuve.
// 22 déc. 2026 : verdicts intermédiaires « tendance favorable » et « tendance défavorable », pour ne plus
// afficher « résultats partagés » quand la majorité va nettement dans un sens sans atteindre 60 %
// (ex. 36 favorables, 10 sans effet, 2 défavorables, 19 partagées). Conditions : au moins 5 études,
// au moins 50 % dans ce sens, au plus 10 % dans le sens contraire, et au moins deux fois plus d'études
// dans ce sens que d'études sans effet. Ce fichier est la seule source du calcul : CartePreuves,
// PageCroisement et les pages santé l'importent (avant, CartePreuves en avait sa propre copie).
// Approche inspirée du décompte par sens de l'effet du manuel Cochrane (chap. 12), voir /niveaux-de-preuve.

export const VERDICTS = {
  favorable: { symbole: '↑', libelle: 'plutôt favorable', couleur: '#27500A' },
  tendance_favorable: { symbole: '↗', libelle: 'tendance favorable', couleur: '#4F7A28' },
  nul: { symbole: '=', libelle: 'pas d\u2019effet démontré', couleur: '#4A4D45' },
  tendance_defavorable: { symbole: '↘', libelle: 'tendance défavorable', couleur: '#B5543A' },
  defavorable: { symbole: '↓', libelle: 'plutôt défavorable', couleur: '#A32D2D' },
  partage: { symbole: '±', libelle: 'résultats partagés', couleur: '#854F0B' },
  insuffisant: { symbole: '?', libelle: 'preuves insuffisantes', couleur: '#8A8D85' },
};

const MIN_TENDANCE = 5; // études de niveau 1 ou 2, au minimum, pour parler de tendance

function pluriel(n, mot) {
  return `${n} ${mot}${n > 1 ? 's' : ''}`;
}

export function calculerVerdict(c) {
  const fav = c?.favorable || 0;
  const nul = c?.nul || 0;
  const def = c?.defavorable || 0;
  const mit = c?.mitige || 0;
  const n = fav + nul + def + mit;
  if (n < 2) {
    return {
      cle: 'insuffisant',
      detail:
        n === 1
          ? 'Une seule méta-analyse ou un seul essai : trop peu pour conclure.'
          : 'Aucune méta-analyse ni aucun essai : trop peu pour conclure.',
    };
  }
  let cle = 'partage';
  if (fav / n >= 0.6) cle = 'favorable';
  else if (def / n >= 0.6) cle = 'defavorable';
  else if (nul / n >= 0.6) cle = 'nul';
  else if (n >= MIN_TENDANCE && fav / n >= 0.5 && def / n <= 0.1 && fav >= 2 * nul) cle = 'tendance_favorable';
  else if (n >= MIN_TENDANCE && def / n >= 0.5 && fav / n <= 0.1 && def >= 2 * nul) cle = 'tendance_defavorable';
  const morceaux = [];
  if (fav) morceaux.push(pluriel(fav, 'favorable'));
  if (nul) morceaux.push(`${nul} sans effet`);
  if (def) morceaux.push(pluriel(def, 'défavorable'));
  if (mit) morceaux.push(pluriel(mit, 'partagée'));
  return { cle, detail: `Méta-analyses et essais : ${morceaux.join(', ')}.` };
}
