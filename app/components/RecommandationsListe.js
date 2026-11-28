'use client';

// Liste filtrable des recommandations officielles (page /recommandations, 28 nov. 2026).
// Filtres sans rechargement : public (déduit du champ « population ») et domaine
// (déduit du thème et du type). Les thèmes suivent un ordre fixe ; un thème nouveau
// s'affiche à la fin, sans rien casser. Chaque thème peut avoir une introduction, et chaque
// carte des liens vers les fiches de la veille, sur la même ligne que le document officiel.
import Link from 'next/link';
import { useMemo, useState } from 'react';

const ORDRE_THEMES = [
  'Fruits et légumes', 'Fruits à coque', 'Légumes secs', 'Féculents et céréales', 'Fibres', 'Poissons',
  'Produits laitiers', 'Viandes et charcuterie', 'Matières grasses', 'Sucres', 'Sel', 'Produits transformés',
  'Alcool', 'Façons de manger', 'Macronutriments et eau', 'Vitamines', 'Minéraux', 'Caféine',
  'Grossesse et allaitement', 'Petite enfance (0-3 ans)', 'Enfants et adolescents', 'Personnes âgées',
  'Activité physique', 'Sommeil', 'Écrans',
];
const THEMES_NUTRIMENTS = ['Macronutriments et eau', 'Vitamines', 'Minéraux', 'Caféine', 'Fibres'];

const PUBLICS = [
  { cle: 'tous', libelle: 'Tous' },
  { cle: 'adultes', libelle: 'Adultes' },
  { cle: 'grossesse', libelle: 'Grossesse et allaitement' },
  { cle: 'petite', libelle: 'Petite enfance' },
  { cle: 'enfants', libelle: 'Enfants et adolescents' },
  { cle: 'agees', libelle: 'Personnes âgées' },
];
const DOMAINES = [
  { cle: 'tous', libelle: 'Tout' },
  { cle: 'alimentation', libelle: 'Alimentation' },
  { cle: 'nutriments', libelle: 'Vitamines, minéraux et nutriments' },
  { cle: 'activite', libelle: 'Activité physique' },
  { cle: 'sommeil', libelle: 'Sommeil' },
  { cle: 'ecrans', libelle: 'Écrans' },
];

function publicsDe(population) {
  const p = (population || '').toLowerCase();
  const res = new Set();
  if (/adulte/.test(p)) res.add('adultes');
  if (/enceinte|allait|grossesse|accouchement/.test(p)) res.add('grossesse');
  if (/nourrisson|mois|moins de 3 ans|moins de 5 ans|1 à 2 ans|3 à 4 ans|3 à 6 ans|2 à 9 ans/.test(p)) res.add('petite');
  if (/enfant|adolescent/.test(p)) res.add('enfants');
  if (/65 ans|75 ans|âgée/.test(p)) res.add('agees');
  return res;
}

function domaineDe(r) {
  if (r.theme === 'Écrans') return 'ecrans';
  if (r.type === 'Repère de sommeil' || r.theme === 'Sommeil') return 'sommeil';
  if (r.type === 'Repère d’activité physique' || r.theme === 'Activité physique') return 'activite';
  if (THEMES_NUTRIMENTS.includes(r.theme)) return 'nutriments';
  return 'alimentation';
}

export function ancreTheme(theme) {
  return theme
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function rangTheme(theme) {
  const i = ORDRE_THEMES.indexOf(theme);
  return i === -1 ? ORDRE_THEMES.length : i;
}

function Pastilles({ options, valeur, onChange, libelle }) {
  return (
    <div role="group" aria-label={libelle} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
      <span style={{ fontSize: '13px', color: '#6B6E63', marginRight: '4px' }}>{libelle} :</span>
      {options.map((o) => {
        const actif = o.cle === valeur;
        return (
          <button
            key={o.cle}
            type="button"
            aria-pressed={actif}
            onClick={() => onChange(o.cle)}
            style={{
              border: `1px solid ${actif ? '#27500A' : '#c9d8bf'}`,
              background: actif ? '#27500A' : '#f4f8ef',
              color: actif ? '#fff' : '#27500A',
              borderRadius: '999px',
              padding: '4px 12px',
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            {o.libelle}
          </button>
        );
      })}
    </div>
  );
}

export default function RecommandationsListe({ recommandations, intros = {}, liens = {} }) {
  const [publicChoisi, setPublicChoisi] = useState('tous');
  const [domaine, setDomaine] = useState('tous');

  const groupes = useMemo(() => {
    const filtrees = recommandations.filter(
      (r) =>
        (publicChoisi === 'tous' || publicsDe(r.population).has(publicChoisi)) &&
        (domaine === 'tous' || domaineDe(r) === domaine)
    );
    const parTheme = new Map();
    for (const r of filtrees) {
      if (!parTheme.has(r.theme)) parTheme.set(r.theme, []);
      parTheme.get(r.theme).push(r);
    }
    return [...parTheme.entries()]
      .sort(([a], [b]) => rangTheme(a) - rangTheme(b) || a.localeCompare(b, 'fr'))
      .map(([theme, lignes]) => [theme, lignes.sort((x, y) => (x.ordre || 0) - (y.ordre || 0))]);
  }, [recommandations, publicChoisi, domaine]);

  const total = groupes.reduce((n, [, lignes]) => n + lignes.length, 0);

  return (
    <div style={{ marginTop: '24px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <Pastilles options={PUBLICS} valeur={publicChoisi} onChange={setPublicChoisi} libelle="Public" />
        <Pastilles options={DOMAINES} valeur={domaine} onChange={setDomaine} libelle="Domaine" />
      </div>
      <p style={{ fontSize: '13px', color: '#6B6E63', marginTop: '12px' }} aria-live="polite">
        {total} recommandation{total > 1 ? 's' : ''}
      </p>

      {groupes.length === 0 && <p style={{ color: '#6B6E63' }}>Aucune recommandation pour cette combinaison de filtres.</p>}

      {groupes.map(([theme, lignes]) => (
        <section key={theme} id={ancreTheme(theme)} style={{ marginTop: '28px', scrollMarginTop: '80px' }}>
          <h2 style={{ fontSize: '20px', color: '#27500A', borderBottom: '1px solid #eee', paddingBottom: '6px' }}>{theme}</h2>
          {intros[theme] && <p style={{ fontSize: '15px', color: '#444', margin: '8px 0 4px' }}>{intros[theme]}</p>}
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {lignes.map((r) => (
              <li key={r.id} style={{ border: '1px solid #e6ece0', borderRadius: '8px', padding: '14px 16px', margin: '12px 0' }}>
                <strong style={{ display: 'block', fontSize: '16px', color: '#1f2a14' }}>{r.repere}</strong>
                <span style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '6px 0' }}>
                  <span style={{ fontSize: '12px', background: '#f4f8ef', border: '1px solid #c9d8bf', borderRadius: '4px', padding: '1px 8px', color: '#27500A' }}>
                    {[r.agence, r.zone, r.annee].filter(Boolean).join(' · ')}
                  </span>
                  <span style={{ fontSize: '12px', background: '#f5f5f2', border: '1px solid #e2e2dc', borderRadius: '4px', padding: '1px 8px', color: '#555' }}>
                    {r.population}
                  </span>
                </span>
                {r.resume && <span style={{ display: 'block', fontSize: '14px', color: '#333' }}>{r.resume}</span>}
                {(r.lien || liens[r.id]) && (
                  <span style={{ display: 'block', fontSize: '13px', marginTop: '6px', color: '#6B6E63' }}>
                    {r.lien && (
                      <a
                        href={r.lien}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#27500A' }}
                        title={r.titre_document || undefined}
                      >
                        Document officiel →
                      </a>
                    )}
                    {r.lien && liens[r.id] && ' · '}
                    {liens[r.id] && (
                      <>
                        Études de la veille :{' '}
                        {liens[r.id].map((f, i) => (
                          <span key={f.href}>
                            {i > 0 && ', '}
                            <Link href={f.href} style={{ color: '#27500A' }}>
                              {f.nom}
                            </Link>
                          </span>
                        ))}
                      </>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
