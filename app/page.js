import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { Fraunces, IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google';
import styles from './page.module.css';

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

// 5 nov. 2026 : page recalculée au plus une fois par heure (les études arrivent le lundi).
export const revalidate = 3600;

// 22 oct. 2026 : adresse canonique de la page d'accueil (le titre reste celui du layout).
const ADRESSE_SITE = 'https:' + '//sciencetruths.com';
export const metadata = {
  alternates: { canonical: ADRESSE_SITE },
};

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

// Couleurs des niveaux de preuve Oxford, identiques à celles des fiches aliments.
const COULEURS_NIVEAUX = {
  1: { fond: '#C0DD97', texte: '#173404' },
  2: { fond: '#EAF3DE', texte: '#27500A' },
  3: { fond: '#FAEEDA', texte: '#633806' },
  4: { fond: '#FAECE7', texte: '#712B13' },
  5: { fond: '#E4E9EE', texte: '#34495E' },
};

// Pour chaque étude, cherche une fiche à laquelle elle est reliée et renvoie son lien.
// 18 oct. 2026 : aliments, puis régimes et habitudes, puis nutriments (avant : aliments seulement).
async function chercherLiens(etudeIds) {
  const sources = [
    { liaison: 'aliments_etudes', cle: 'aliment_id', table: 'aliments', prefixe: '/aliments' },
    { liaison: 'habitudes_etudes', cle: 'habitude_id', table: 'habitudes_alimentaires', prefixe: '/habitudes' },
    { liaison: 'nutriments_etudes', cle: 'nutriment_id', table: 'nutriments', prefixe: '/nutriments' },
  ];
  const liens = {};

  for (const source of sources) {
    const restantes = etudeIds.filter((id) => !liens[id]);
    if (restantes.length === 0) break;

    const { data: liaisons } = await supabase
      .from(source.liaison)
      .select(`etude_id, ${source.cle}`)
      .in('etude_id', restantes);
    if (!liaisons || liaisons.length === 0) continue;

    const sujetIds = [...new Set(liaisons.map((l) => l[source.cle]))];
    const { data: sujets } = await supabase
      .from(source.table)
      .select('id, slug, actif')
      .in('id', sujetIds);

    for (const l of liaisons) {
      if (liens[l.etude_id]) continue;
      const sujet = sujets?.find((s) => s.id === l[source.cle] && s.actif);
      if (sujet) liens[l.etude_id] = `${source.prefixe}/${sujet.slug}`;
    }
  }
  return liens;
}

// 25 oct. 2026 : chiffres clés affichés sous le titre, calculés à partir de la base et arrondis
// vers le bas (« plus de 7 800 » plutôt que « 7 853 »), pour être lisibles et toujours vrais.
function arrondirVersLeBas(nombre, pas) {
  return Math.floor((nombre || 0) / pas) * pas;
}

// 30 nov. 2026 : en cas d'échec de la requête (base chargée pendant le run du lundi), on réessaie
// jusqu'à 3 fois ; si elle échoue encore, on lève une erreur au lieu d'afficher 0 : Next.js garde
// alors la dernière version correcte de la page jusqu'au calcul suivant.
// 8 déc. 2026 : pendant la construction du site (déploiement), il n'existe pas encore de version
// précédente à garder ; une erreur ferait échouer tout le déploiement. Dans ce cas seulement, on
// renvoie null : la page est construite sans les chiffres, qui réapparaissent au calcul suivant
// (au plus une heure plus tard).
const PENDANT_LA_CONSTRUCTION = process.env.NEXT_PHASE === 'phase-production-build';

async function compter(table, filtreActif = true) {
  for (let essai = 1; essai <= 3; essai++) {
    let requete = supabase.from(table).select('id', { count: 'exact', head: true });
    if (filtreActif) requete = requete.eq('actif', true);
    const { count, error } = await requete;
    if (!error && typeof count === 'number' && count > 0) return count;
    if (essai < 3) await new Promise((r) => setTimeout(r, 1000 * essai));
  }
  if (PENDANT_LA_CONSTRUCTION) return null;
  throw new Error(`Comptage impossible pour la table ${table}`);
}

// 8 déc. 2026 : encadré « Les études importantes de la semaine » (fonction Supabase nouveautes_semaine).
// En cas d'échec, l'encadré s'affiche sans date ni nombre plutôt que de bloquer la page.
async function chargerSelectionSemaine() {
  try {
    const { data, error } = await supabase.rpc('nouveautes_semaine');
    if (error || !Array.isArray(data) || data.length === 0) return null;
    return { debut: data[0].debut_semaine, nombre: data.length };
  } catch {
    return null;
  }
}

function dateLundi(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

export default async function Home() {
  const [nbEtudes, nbAliments, nbHabitudes, nbNutriments, nbProblemes] = await Promise.all([
    compter('etudes', false),
    compter('aliments'),
    compter('habitudes_alimentaires'),
    compter('nutriments'),
    compter('problemes_sante'),
  ]);
  // 8 déc. 2026 : chiffres affichés seulement si tous les comptages ont réussi.
  const chiffresDisponibles = [nbEtudes, nbAliments, nbHabitudes, nbNutriments, nbProblemes]
    .every((n) => typeof n === 'number');
  const nbSujets = chiffresDisponibles ? nbAliments + nbHabitudes + nbNutriments : 0;
  const formater = (n) => n.toLocaleString('fr-FR');

  // 8 déc. 2026 : la colonne « Derniers articles » devient « L'étude de la semaine » (derniers numéros).
  const { data: numeros } = await supabase
    .from('etudes_semaine')
    .select('titre, slug, date_parution')
    .eq('publie', true)
    .order('date_parution', { ascending: false })
    .limit(5);

  const selection = await chargerSelectionSemaine();

  const { data: etudes } = await supabase
    .from('etudes')
    .select('id, titre_traduit, created_at, niveau_preuve, design_etude')
    .order('created_at', { ascending: false, nullsFirst: false })
    .limit(5);

  let etudesAvecLien = [];
  if (etudes && etudes.length > 0) {
    const liens = await chercherLiens(etudes.map((e) => e.id));
    etudesAvecLien = etudes.map((etude) => ({ ...etude, lien: liens[etude.id] || null }));
  }

  return (
    <main className={`${fraunces.variable} ${plexSans.variable} ${plexMono.variable} ${styles.page}`}>
      <div className={styles.wrap}>

        <p className={styles.eyebrow}>sciencetruths.com</p>
        <h1 className={styles.h1}>Comment fonctionne ce site</h1>

        <p style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', color: '#27500A', margin: '-4px 0 20px', lineHeight: 1.6 }}>
          {chiffresDisponibles ? (
            <>
              Plus de {formater(arrondirVersLeBas(nbEtudes, 100))} études
              {' · '}plus de {formater(arrondirVersLeBas(nbSujets, 50))} sujets suivis
              {' · '}{nbProblemes} problèmes de santé
              {' · '}mise à jour chaque lundi
            </>
          ) : (
            'Mise à jour chaque lundi'
          )}
        </p>

        <p className={styles.lede}>
          ScienceTruths vous tient informé des recherches les plus récentes sur la santé. Le volet
          nutrition est aujourd'hui presque complet ; le sport et le sommeil viendront ensuite. Vous
          y trouverez :
        </p>

        <div className={styles.intro}>
          {/* 8 déc. 2026 : « Les articles » remplacés par les deux rendez-vous du lundi */}
          <p className={styles.introItem}>
            <strong>L'étude de la semaine</strong> — Chaque lundi, une étude marquante de la veille,
            décryptée pour les professionnels : ce qui a été testé, les résultats chiffrés, les limites.
          </p>
          <p className={styles.introItem}>
            <strong>Les études importantes de la semaine</strong> — Chaque lundi, une sélection des
            études les plus solides ajoutées à la veille : synthèses, essais randomisés et grandes
            cohortes, classées par domaine de santé.
          </p>
          <p className={styles.introItem}>
            <strong>La veille scientifique</strong> — Elle couvre les aliments, les régimes et
            habitudes alimentaires (régime méditerranéen, jeûne intermittent, régime cétogène…),
            les nutriments, compléments alimentaires et plantes (vitamine D, magnésium, créatine,
            curcuma, ashwagandha…), ainsi que les additifs et contaminants alimentaires
            (édulcorants, nitrites, émulsifiants, mercure, acrylamide…). Chaque lundi, nous
            ajoutons les nouvelles études menées chez l'homme. Chacune reçoit un{' '}
            <Link href="/niveaux-de-preuve">niveau de preuve</Link>, de 1 (le plus solide) à 5,
            selon l'échelle internationale du Centre for Evidence-Based Medicine de l'université
            d'Oxford, pour que vous sachiez d'un coup d'œil ce qu'elle vaut vraiment.
          </p>
          <p className={styles.introItem}>
            <strong>Les problèmes de santé</strong> — Diabète, hypertension, dépression,
            grossesse… Pour chacun, retrouvez{' '}
            <Link href="/sante">toutes les études qui le concernent</Link>, et les aliments,
            régimes et compléments les plus étudiés.
          </p>
          <p className={styles.introItem}>
            <strong>Des alertes personnalisées</strong> — Recevez chaque lundi par e-mail les
            nouvelles études sur les sujets que vous avez choisis. Sans compte ni mot de passe :
            votre adresse ne sert qu'à vous envoyer ces alertes, elle n'est jamais revendue ni
            utilisée à d'autres fins, et chaque e-mail contient un lien pour vous désabonner en un
            clic.
          </p>
        </div>

        <p className={styles.lede}>Prochainement :</p>

        <div className={styles.intro}>
          <p className={styles.introItem}>
            <strong>Le sport, puis le sommeil</strong> — La veille scientifique s'étendra à ces
            deux domaines, avec la même méthode.
          </p>
          <p className={styles.introItem}>
            <strong>Une base scientifique toujours plus complète</strong> — Retrouver et
            explorer facilement toutes les études utilisées par la veille et les articles.
            L'objectif : comprendre l'état actuel des connaissances, suivre leur évolution et
            pouvoir s'en servir au quotidien.
          </p>
        </div>

        <div className={styles.spectrum} role="img" aria-label="Spectre allant des promesses non prouvées aux preuves scientifiques solides">
          <div className={styles.spectrumTrack}>
            <span className={styles.spectrumFillHype} />
            <span className={styles.spectrumFillEvidence} />
          </div>
          <div className={styles.spectrumLabels}>
            <span className={styles.labelHype}>Promesses</span>
            <span className={styles.labelEvidence}>Preuves</span>
          </div>
        </div>

        {/* 8 déc. 2026 : encadré vers la page des études importantes de la semaine */}
        <Link
          href="/etudes-importantes"
          style={{
            display: 'block',
            margin: '0 0 40px',
            padding: '18px 22px',
            borderRadius: '10px',
            borderLeft: '4px solid var(--evidence)',
            background: 'var(--evidence-soft)',
            color: 'var(--ink)',
            textDecoration: 'none',
          }}
        >
          <span style={{ display: 'block', fontWeight: 600, color: 'var(--evidence)', fontSize: '17px' }}>
            Les études importantes de la semaine
          </span>
          <span style={{ display: 'block', fontSize: '15px', marginTop: '4px' }}>
            {selection
              ? `Veille du ${dateLundi(selection.debut)} : les ${selection.nombre} études les plus solides, classées par domaine de santé.`
              : 'Chaque lundi, une sélection des études les plus solides ajoutées à la veille.'}
          </span>
          <span style={{ display: 'block', fontFamily: 'var(--font-mono), monospace', fontSize: '13px', marginTop: '8px', color: 'var(--evidence)' }}>
            Voir la sélection →
          </span>
        </Link>

        <div className={styles.twoCol}>
          <section className={styles.col}>
            <p className={styles.tag} data-tone="evidence">L'étude de la semaine</p>
            {(!numeros || numeros.length === 0) && (
              <p className={styles.empty}>Aucun numéro pour le moment.</p>
            )}
            <ul className={styles.itemList}>
              {numeros?.map((numero) => (
                <li key={numero.slug}>
                  <Link href={`/etude-de-la-semaine/${numero.slug}`} className={styles.itemLink}>
                    {numero.titre}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.col}>
            <p className={styles.tag} data-tone="mono">Dernières études ajoutées</p>
            {etudesAvecLien.length === 0 && (
              <p className={styles.empty}>Aucune étude pour le moment.</p>
            )}
            <ul className={styles.itemList}>
              {etudesAvecLien.map((etude) => {
                const couleurs = COULEURS_NIVEAUX[etude.niveau_preuve];
                return (
                  <li key={etude.id}>
                    {couleurs && (
                      <span
                        style={{
                          display: 'inline-block',
                          marginBottom: '4px',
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
                    {etude.lien ? (
                      <Link href={etude.lien} className={styles.itemLink}>
                        {etude.titre_traduit}
                      </Link>
                    ) : (
                      <span className={styles.itemLink}>{etude.titre_traduit}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <Link href="/veille-scientifique" className={styles.cta}>
          Explorer la veille scientifique →
        </Link>

      </div>
    </main>
  );
}
