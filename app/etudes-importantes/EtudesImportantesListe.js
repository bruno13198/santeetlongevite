'use client';
// Liste filtrable des études importantes de la semaine (8 déc. 2026).
// Filtre par famille de problèmes de santé (colonne famille de problemes_sante), sans recharger la page.
import { useMemo, useState } from 'react';
import Link from 'next/link';

const SECTIONS = [
  { cle: '1', titre: "Synthèses d'essais" },
  { cle: '2', titre: 'Essais randomisés' },
  { cle: '3', titre: 'Grandes cohortes' },
  { cle: '4', titre: "Synthèses d'études observationnelles" },
];

// Couleurs des niveaux de preuve, identiques à celles des fiches et de l'accueil.
const COULEURS_NIVEAUX = {
  1: { fond: '#C0DD97', texte: '#173404' },
  2: { fond: '#EAF3DE', texte: '#27500A' },
  3: { fond: '#FAEEDA', texte: '#633806' },
  4: { fond: '#FAECE7', texte: '#712B13' },
  5: { fond: '#E4E9EE', texte: '#34495E' },
};

function moisPublication(date) {
  if (!date || !/^\d{4}-\d{2}/.test(date)) return null;
  const [annee, mois] = date.split('-');
  return new Date(Date.UTC(Number(annee), Number(mois) - 1, 1)).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function Etude({ etude }) {
  const couleurs = COULEURS_NIVEAUX[etude.niveau_preuve];
  const infos = [
    etude.nb_participants ? `${Number(etude.nb_participants).toLocaleString('fr-FR')} participants` : null,
    moisPublication(etude.date_publication) ? `publiée en ${moisPublication(etude.date_publication)}` : null,
    etude.revue || null,
  ].filter(Boolean);

  return (
    <li style={{ borderTop: '1px solid #eee', padding: '16px 0' }}>
      {couleurs && (
        <span
          style={{
            display: 'inline-block',
            marginBottom: '6px',
            padding: '2px 8px',
            borderRadius: '10px',
            fontSize: '12px',
            fontWeight: 'bold',
            backgroundColor: couleurs.fond,
            color: couleurs.texte,
          }}
        >
          Niveau {etude.niveau_preuve}
          {etude.design_etude ? ` — ${etude.design_etude}` : ''}
        </span>
      )}
      <div style={{ fontSize: '16px', fontWeight: 600, color: '#1F2420' }}>{etude.titre_traduit}</div>
      {infos.length > 0 && <div style={{ fontSize: '13px', color: '#6B6E63', marginTop: '2px' }}>{infos.join(' · ')}</div>}
      {etude.fiches?.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
          {etude.fiches.map((f) => (
            // 8 déc. 2026 : pas de préchargement des fiches (plusieurs centaines de liens sur la page ;
            // le préchargement automatique de Next.js a généré des milliers de requêtes le soir de la mise en ligne).
            <Link
              key={f.url}
              href={f.url}
              prefetch={false}
              style={{
                fontSize: '12px',
                padding: '2px 8px',
                border: '1px solid #C9D6B8',
                borderRadius: '10px',
                color: '#27500A',
                textDecoration: 'none',
              }}
            >
              {f.nom}
            </Link>
          ))}
        </div>
      )}
      <div style={{ marginTop: '8px', fontSize: '14px' }}>
        {/* 8 déc. 2026 : les deux résumés, comme sur les fiches (il n'existe pas de page par étude) */}
        {etude.resume_simplifie && (
          <details>
            <summary style={{ cursor: 'pointer', color: '#27500A' }}>Résumé simplifié</summary>
            <p style={{ margin: '6px 0', color: '#333' }}>{etude.resume_simplifie}</p>
          </details>
        )}
        {etude.resume_reformule && (
          <details style={{ marginTop: '4px' }}>
            <summary style={{ cursor: 'pointer', color: '#27500A' }}>Résumé détaillé</summary>
            <p style={{ margin: '6px 0', color: '#333' }}>{etude.resume_reformule}</p>
          </details>
        )}
        {etude.url_originale && (
          <a href={etude.url_originale} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', color: '#27500A' }}>
            Publication d'origine ↗
          </a>
        )}
      </div>
    </li>
  );
}

export default function EtudesImportantesListe({ etudes }) {
  const [famille, setFamille] = useState(null);

  const familles = useMemo(() => {
    const comptes = {};
    for (const e of etudes) for (const f of e.familles || []) comptes[f] = (comptes[f] || 0) + 1;
    return Object.entries(comptes).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
  }, [etudes]);

  const visibles = famille ? etudes.filter((e) => (e.familles || []).includes(famille)) : etudes;

  const bouton = (actif) => ({
    fontSize: '13px',
    padding: '4px 10px',
    borderRadius: '14px',
    border: `1px solid ${actif ? '#27500A' : '#C9D6B8'}`,
    backgroundColor: actif ? '#27500A' : '#FFFFFF',
    color: actif ? '#FFFFFF' : '#27500A',
    cursor: 'pointer',
  });

  return (
    <div>
      <div role="group" aria-label="Filtrer par domaine de santé" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '24px 0' }}>
        <button type="button" onClick={() => setFamille(null)} style={bouton(famille === null)} aria-pressed={famille === null}>
          Toutes ({etudes.length})
        </button>
        {familles.map(([nom, nb]) => (
          <button key={nom} type="button" onClick={() => setFamille(nom)} style={bouton(famille === nom)} aria-pressed={famille === nom}>
            {nom} ({nb})
          </button>
        ))}
      </div>

      {SECTIONS.map((s) => {
        const liste = visibles.filter((e) => e.section === s.cle);
        if (liste.length === 0) return null;
        return (
          <section key={s.cle} style={{ marginTop: '28px' }}>
            <h2 style={{ fontSize: '20px', marginBottom: '4px' }}>
              {s.titre} <span style={{ color: '#6B6E63', fontWeight: 'normal' }}>({liste.length})</span>
            </h2>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {liste.map((e) => (
                <Etude key={e.id} etude={e} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
