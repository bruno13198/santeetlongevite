// Page « Veille scientifique » (refonte du 4 oct. 2026).
// Composant serveur : la liste complète des aliments et des habitudes est chargée ici
// et rendue dans le HTML (liens vers les fiches visibles par les moteurs de recherche).
// L'interaction (onglets, recherche, cases d'alerte, bandeau d'inscription) est gérée
// par le composant client VeilleNavigateur.

import { Suspense } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { Fraunces, IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google';
import VeilleNavigateur from '../components/VeilleNavigateur';
import DemandeLienGestion from '../components/DemandeLienGestion';
import styles from './page.module.css';

// La liste est régénérée au plus toutes les heures.
export const revalidate = 3600;

export const metadata = {
  title: 'Veille scientifique : aliments, régimes, nutriments et additifs | ScienceTruths',
  description:
    "Tous les aliments, régimes, nutriments, compléments et additifs suivis par ScienceTruths, avec les études scientifiques associées. Recevez par e-mail les nouvelles études sur les sujets qui vous intéressent.",
};

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-display',
});

const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-body',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
});

async function chargerSujets() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  const [
    { data: aliments, error: erreurAliments },
    { data: habitudes, error: erreurHabitudes },
    { data: nutriments },
    { data: problemes },
  ] = await Promise.all([
    // 17 oct. 2026 : la catégorie est chargée pour séparer les additifs (onglet à part).
    supabase.from('aliments').select('id, slug, nom, categorie').eq('actif', true).range(0, 3999),
    supabase.from('habitudes_alimentaires').select('id, slug, nom').eq('actif', true),
    // Nutriments (10 oct. 2026) : en cas d'erreur, l'onglet reste simplement vide.
    supabase.from('nutriments').select('id, slug, nom, categorie').eq('actif', true).range(0, 1999),
    // 10 nov. 2026 : problèmes de santé, proposés dans les résultats de la recherche.
        supabase.from('problemes_sante').select('slug, nom, mots_cles').eq('actif', true).order('ordre'),
  ]);

  if (erreurAliments || erreurHabitudes) {
    return { erreur: (erreurAliments || erreurHabitudes).message, aliments: [], habitudes: [], nutriments: [], problemes: [] };
  }

  return {
    erreur: null,
    // 4 oct. 2026 : plus de filtre NOVA 4, la colonne actif est le seul interrupteur.
    aliments: (aliments || []).map((a) => ({ id: a.id, slug: a.slug, nom: a.nom, categorie: a.categorie })),
    habitudes: (habitudes || []).map((h) => ({ id: h.id, slug: h.slug, nom: h.nom })),
    nutriments: (nutriments || []).map((n) => ({ id: n.id, slug: n.slug, nom: n.nom, categorie: n.categorie })),
    problemes: problemes || [],
  };
}

export default async function VeilleScientifique() {
    const { erreur, aliments, habitudes, nutriments, problemes } = await chargerSujets();

  return (
    <main className={`${fraunces.variable} ${plexSans.variable} ${plexMono.variable} ${styles.page}`}>
      <div className={styles.wrap}>
        <p className={styles.eyebrow}>sciencetruths.com</p>
        <h1 className={styles.h1}>Veille scientifique</h1>
        <p className={styles.lede}>
          Tous les aliments, régimes, nutriments, additifs et contaminants que nous suivons. Cliquez sur
          un nom pour voir les études associées. Les nouvelles études sont ajoutées chaque lundi : cochez
          les sujets qui vous intéressent pour les recevoir par e-mail le jour même.
        </p>
        <p style={{ fontSize: '14px', marginTop: '-8px', marginBottom: '24px' }}>
          Déjà abonné ? <a href="#gerer-alertes">Gérer mes alertes ↓</a>
        </p>

        {/* 8 déc. 2026 : bandeau vers la sélection des études importantes de la semaine (texte fixe) */}
        <Link
          href="/etudes-importantes"
          style={{
            display: 'block',
            margin: '0 0 32px',
            padding: '16px 20px',
            borderRadius: '10px',
            borderLeft: '4px solid #1F6B52',
            background: '#EBF3EF',
            color: '#1A1D18',
            textDecoration: 'none',
            fontSize: '15px',
            lineHeight: 1.5,
          }}
        >
          <strong style={{ color: '#1F6B52' }}>Les études importantes de la semaine.</strong> Chaque lundi, une
          sélection des études les plus solides ajoutées à la veille : synthèses, essais randomisés et grandes
          cohortes.{' '}
          <span style={{ color: '#1F6B52', whiteSpace: 'nowrap' }}>Voir la sélection →</span>
        </Link>

        {erreur ? (
          <p className={styles.error}>La liste n'a pas pu être chargée. Rechargez la page dans quelques instants.</p>
        ) : (
                    <VeilleNavigateur aliments={aliments} habitudes={habitudes} nutriments={nutriments} problemes={problemes} />
        )}

        {/* 12 oct. 2026 : demande du lien de gestion, déplacée depuis l'ancienne page /mes-alertes */}
        <section
          id="gerer-alertes"
          style={{ marginTop: '56px', paddingTop: '32px', borderTop: '1px solid #e5e2da', paddingBottom: '120px' }}
        >
          <Suspense fallback={null}>
            <DemandeLienGestion />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
