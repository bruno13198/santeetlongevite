'use client';

// Liste filtrable des recommandations officielles (page /recommandations, 28 nov. 2026).
// Filtres sans rechargement : public (déduit du champ « population ») et domaine
// (déduit du thème et du type). Les thèmes suivent un ordre fixe ; un thème nouveau
// s'affiche à la fin, sans rien casser. Chaque thème peut avoir une introduction, et chaque
// carte des liens vers les fiches de la veille, sur la même ligne que le document officiel.
// 9 déc. 2026 : tuiles « L'essentiel » (repères cochés essentiel, texte officiel inchangé), sommaire par
// domaine, et vitamines et minéraux présentés en tableaux (un repère « Nom : valeur » par ligne).
import Link from 'next/link';
import { useMemo, useState } from 'react';

const ORDRE_THEMES = [
  'Fruits et légumes', 'Fruits à coque', 'Légumes secs', 'Féculents et céréales', 'Fibres', 'Poissons',
  'Produits laitiers', 'Viandes et charcuterie', 'Matières grasses', 'Sucres', 'Sel', 'Produits transformés',
  'Alcool', 'Façons de manger', 'Macronutriments et eau', 'Vitamines', 'Minéraux', 'Caféine',
  'Grossesse et allaitement', 'Petite enfance (0-3 ans)', 'Enfants et adolescents', 'Vitamines des enfants',
  'Minéraux des enfants', 'Personnes âgées', 'Activité physique', 'Sommeil', 'Écrans',
];
const THEMES_NUTRIMENTS = ['Macronutriments et eau', 'Vitamines', 'Minéraux', 'Caféine', 'Fibres', 'Vitamines des enfants', 'Minéraux des enfants'];
// Thèmes affichés en tableau plutôt qu'en cartes.
// 11 déc. 2026 : + valeurs des enfants et adolescents (ANSES 2021).
const THEMES_POPULATIONS = ['Grossesse et allaitement', 'Petite enfance (0-3 ans)', 'Enfants et adolescents', 'Personnes âgées'];
const THEMES_TABLEAU = ['Vitamines', 'Minéraux', 'Vitamines des enfants', 'Minéraux des enfants'];
// Regroupement des thèmes dans le sommaire ; un thème absent de cette liste va dans « Autres ».
const SOMMAIRE = [
  { titre: 'Alimentation', themes: ['Fruits et légumes', 'Fruits à coque', 'Légumes secs', 'Féculents et céréales', 'Poissons', 'Produits laitiers', 'Viandes et charcuterie', 'Matières grasses', 'Sucres', 'Sel', 'Produits transformés', 'Alcool', 'Façons de manger'] },
  { titre: 'Nutriments', themes: ['Macronutriments et eau', 'Fibres', 'Vitamines', 'Minéraux', 'Caféine'] },
  { titre: 'Selon les âges et les situations', themes: ['Grossesse et allaitement', 'Petite enfance (0-3 ans)', 'Enfants et adolescents', 'Vitamines des enfants', 'Minéraux des enfants', 'Personnes âgées'] },
  { titre: 'Activité physique, sommeil et écrans', themes: ['Activité physique', 'Sommeil', 'Écrans'] },
];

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

// 11 déc. 2026 : le résumé compte aussi (ex. tableau des vitamines adultes : « Grossesse : 700 µg »),
// pour que le filtre Grossesse retrouve ces valeurs.
function publicsDe(r) {
  const p = (r.population || '').toLowerCase();
  const res = new Set();
  if (/grossesse|enceinte|allait/.test((r.resume || '').toLowerCase())) res.add('grossesse');
  if (/adulte/.test(p)) res.add('adultes');
  if (/enceinte|allait|grossesse|accouchement/.test(p)) res.add('grossesse');
  // 11 déc. 2026 : « 1 à N ans » (ex. tableaux des enfants de 1 à 17 ans) couvre aussi la petite enfance.
  if (/nourrisson|mois|moins de 3 ans|moins de 5 ans|\b1 à \d+ ans|3 à 4 ans|3 à 6 ans|2 à 9 ans/.test(p)) res.add('petite');
  if (/enfant|adolescent/.test(p)) res.add('enfants');
  if (/65 ans|75 ans|âgée/.test(p)) res.add('agees');
  // 11 déc. 2026 : les références vitamines et minéraux des adultes s'appliquent aussi aux personnes âgées
  // (ANSES 2021 : données insuffisantes pour des valeurs propres).
  if ((r.theme === 'Vitamines' || r.theme === 'Minéraux') && /adulte/.test(p)) res.add('agees');
  return res;
}

function domaineDe(r) {
  if (r.theme === 'Écrans') return 'ecrans';
  if (r.type === 'Repère de sommeil' || r.theme === 'Sommeil') return 'sommeil';
  if (r.type === 'Repère d’activité physique' || r.theme === 'Activité physique') return 'activite';
  if (THEMES_NUTRIMENTS.includes(r.theme)) return 'nutriments';
  // 11 déc. 2026 : dans les thèmes par population (grossesse, enfants…), un repère sur un nutriment
  // (acide folique, vitamine D, iode, fer…) relève du domaine « Vitamines, minéraux et nutriments ».
  // Même logique pour l'activité physique (ex. « Au moins 30 minutes d'activité dynamique » chez les plus de 75 ans).
  if (THEMES_POPULATIONS.includes(r.theme) && /activité physique|activité dynamique|marche\b|\bsport/i.test(r.repere || '')) return 'activite';
  if (THEMES_POPULATIONS.includes(r.theme) && /vitamine|acide folique|folate|\biode\b|\bfer\b|calcium|zinc|magnésium|oméga|dha|caféine|supplément|protéine|\bboire\b|litre/i.test(r.repere || '')) return 'nutriments';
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

// Une ligne « Nom : valeur » → [nom, valeur] ; null si le repère ne suit pas ce modèle.
function decouper(repere) {
  const i = (repere || '').indexOf(' : ');
  return i > 0 ? [repere.slice(0, i), repere.slice(i + 3)] : null;
}

function LiensVeille({ fiches }) {
  if (!fiches) return null;
  return (
    <>
      Études de la veille :{' '}
      {fiches.map((f, i) => (
        <span key={f.href}>
          {i > 0 && ', '}
          <Link href={f.href} prefetch={false} style={{ color: '#27500A' }}>
            {f.nom}
          </Link>
        </span>
      ))}
    </>
  );
}

function Tableau({ lignes, liens }) {
  const populations = [...new Set(lignes.map((r) => r.population).filter(Boolean))];
  const sources = [];
  const vus = new Set();
  for (const r of lignes) {
    const cle = `${r.agence}|${r.zone}|${r.annee}|${r.lien}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    sources.push(r);
  }
  const cellule = { padding: '8px 10px', borderBottom: '1px solid #eef1ea', verticalAlign: 'top', textAlign: 'left' };
  return (
    <div style={{ margin: '12px 0' }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '15px' }}>
          <thead>
            <tr style={{ background: '#f4f8ef', color: '#27500A' }}>
              <th style={{ ...cellule, width: '38%' }}>Nutriment</th>
              <th style={cellule}>
                Apport de référence{populations.length === 1 ? ` (${populations[0].toLowerCase()})` : ''}
              </th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((r) => {
              const [nom, valeur] = decouper(r.repere);
              return (
                <tr key={r.id}>
                  <td style={{ ...cellule, fontWeight: 600, color: '#1f2a14' }}>{nom}</td>
                  <td style={cellule}>
                    {valeur}
                    {populations.length > 1 && r.population && (
                      <span style={{ display: 'block', fontSize: '12px', color: '#6B6E63' }}>{r.population}</span>
                    )}
                    {r.resume && <span style={{ display: 'block', fontSize: '13px', color: '#444', marginTop: '2px' }}>{r.resume}</span>}
                    {liens[r.id] && (
                      <span style={{ display: 'block', fontSize: '12px', color: '#6B6E63', marginTop: '2px' }}>
                        <LiensVeille fiches={liens[r.id]} />
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: '13px', color: '#6B6E63', margin: '8px 0 0' }}>
        Source :{' '}
        {sources.map((r, i) => (
          <span key={r.id}>
            {i > 0 && ' ; '}
            {[r.agence, r.zone, r.annee].filter(Boolean).join(' · ')}
            {r.lien && (
              <>
                {' — '}
                <a href={r.lien} target="_blank" rel="noopener noreferrer" style={{ color: '#27500A' }} title={r.titre_document || undefined}>
                  Document officiel →
                </a>
              </>
            )}
          </span>
        ))}
      </p>
    </div>
  );
}

function Essentiel({ recommandations, onChoisir }) {
  const tuiles = recommandations
    .filter((r) => r.essentiel)
    .sort((a, b) => rangTheme(a.theme) - rangTheme(b.theme) || (a.ordre || 0) - (b.ordre || 0));
  if (tuiles.length === 0) return null;
  return (
    <section aria-labelledby="essentiel" style={{ marginTop: '24px' }}>
      <h2 id="essentiel" style={{ fontSize: '20px', color: '#27500A', margin: '0 0 12px' }}>L’essentiel</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '12px' }}>
        {tuiles.map((r) => (
          <a
            key={r.id}
            href={`#${ancreTheme(r.theme)}`}
            onClick={onChoisir}
            style={{
              display: 'block',
              border: '1px solid #c9d8bf',
              background: '#f4f8ef',
              borderRadius: '10px',
              padding: '12px 14px',
              textDecoration: 'none',
              color: '#1f2a14',
            }}
          >
            <span style={{ display: 'block', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#27500A', fontWeight: 600 }}>
              {r.theme}
            </span>
            <span style={{ display: 'block', fontSize: '15px', fontWeight: 600, margin: '4px 0', lineHeight: 1.35 }}>{r.repere}</span>
            <span style={{ display: 'block', fontSize: '12px', color: '#6B6E63' }}>{r.agence}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

function Sommaire({ themes }) {
  if (themes.length === 0) return null;
  const restants = new Set(themes);
  const blocs = SOMMAIRE.map((b) => {
    const presents = b.themes.filter((t) => restants.has(t));
    presents.forEach((t) => restants.delete(t));
    return { titre: b.titre, themes: presents };
  });
  if (restants.size > 0) blocs.push({ titre: 'Autres', themes: [...restants] });
  return (
    <nav aria-label="Sommaire" style={{ marginTop: '28px', padding: '14px 16px', border: '1px solid #eee', borderRadius: '8px' }}>
      <strong style={{ display: 'block', fontSize: '15px', marginBottom: '6px' }}>Sommaire</strong>
      {blocs
        .filter((b) => b.themes.length > 0)
        .map((b) => (
          <p key={b.titre} style={{ margin: '4px 0', fontSize: '14px' }}>
            <span style={{ color: '#6B6E63' }}>{b.titre} : </span>
            {b.themes.map((t, i) => (
              <span key={t}>
                {i > 0 && ' · '}
                <a href={`#${ancreTheme(t)}`} style={{ color: '#27500A' }}>
                  {t}
                </a>
              </span>
            ))}
          </p>
        ))}
    </nav>
  );
}

export default function RecommandationsListe({ recommandations, intros = {}, liens = {} }) {
  const [publicChoisi, setPublicChoisi] = useState('tous');
  const [domaine, setDomaine] = useState('tous');

  const groupes = useMemo(() => {
    const filtrees = recommandations.filter(
      (r) =>
        (publicChoisi === 'tous' || publicsDe(r).has(publicChoisi)) &&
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
      {/* Un clic sur une tuile remet les filtres à zéro, pour que le thème visé soit bien affiché. */}
      <Essentiel
        recommandations={recommandations}
        onChoisir={() => {
          setPublicChoisi('tous');
          setDomaine('tous');
        }}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '28px' }}>
        <Pastilles options={PUBLICS} valeur={publicChoisi} onChange={setPublicChoisi} libelle="Public" />
        <Pastilles options={DOMAINES} valeur={domaine} onChange={setDomaine} libelle="Domaine" />
      </div>
      <p style={{ fontSize: '13px', color: '#6B6E63', marginTop: '12px' }} aria-live="polite">
        {total} recommandation{total > 1 ? 's' : ''}
      </p>

      <Sommaire themes={groupes.map(([theme]) => theme)} />

      {groupes.length === 0 && <p style={{ color: '#6B6E63' }}>Aucune recommandation pour cette combinaison de filtres.</p>}

      {groupes.map(([theme, lignes]) => (
        <section key={theme} id={ancreTheme(theme)} style={{ marginTop: '28px', scrollMarginTop: '80px' }}>
          <h2 style={{ fontSize: '20px', color: '#27500A', borderBottom: '1px solid #eee', paddingBottom: '6px' }}>{theme}</h2>
          {intros[theme] && <p style={{ fontSize: '15px', color: '#444', margin: '8px 0 4px' }}>{intros[theme]}</p>}
          {THEMES_TABLEAU.includes(theme) && lignes.every((r) => decouper(r.repere)) ? (
            <Tableau lignes={lignes} liens={liens} />
          ) : (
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
                    {liens[r.id] && <LiensVeille fiches={liens[r.id]} />}
                  </span>
                )}
              </li>
            ))}
          </ul>
          )}
        </section>
      ))}
    </div>
  );
}
