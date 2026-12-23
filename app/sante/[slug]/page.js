// Page d'un problème de santé (21 oct. 2026).
// Sous-onglets par domaine (Nutrition, puis Sport et Sommeil quand ces veilles existeront) :
// seuls les domaines actifs sont affichés. Dans l'onglet Nutrition : les sujets les plus étudiés
// pour ce problème, puis toutes les études (pagination côté serveur, comme les fiches).
// 23 déc. 2026 : la note sous les verdicts précise qu'ils résument ce que concluent les études, selon ce qu'elles ont testé.
import Link from 'next/link';
// 15 déc. 2026 : liens sans préchargement (prefetch={false}) : un onglet resté ouvert préchargeait
// les pages liées en boucle (des centaines de requêtes par quart d'heure, facturées en CPU Vercel).
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import Breadcrumbs from '../../components/Breadcrumbs';
import Disclaimer from '../../components/Disclaimer';
import SectionEtudes from '../../components/SectionEtudes';
import SuivreSujet from '../../components/SuivreSujet';
import { VERDICTS, calculerVerdict } from '../../../lib/verdicts'

// 15 déc. 2026 : régénération au plus une fois par heure (au lieu d'une minute) : les données ne changent
// qu'au run du lundi ou lors d'une correction, et cela réduit fortement la consommation Vercel (offre gratuite).
export const revalidate = 3600;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

// Domaines de la veille. Passer actif à true quand la veille sport ou sommeil existera.
const DOMAINES = [
  { cle: 'nutrition', libelle: 'Nutrition', actif: true },
  { cle: 'sport', libelle: 'Sport', actif: false },
  { cle: 'sommeil', libelle: 'Sommeil', actif: false },
];

const PREFIXES = { aliment: '/aliments', habitude: '/habitudes', nutriment: '/nutriments' };

// 27 oct. 2026 : barre de répartition des niveaux de preuve pour chaque sujet (mêmes couleurs que l'anneau des fiches).
const COULEURS_GRAPHIQUE = { 1: '#2E7D32', 2: '#8BC34A', 3: '#F2B33D', 4: '#E07A45', 5: '#90A4AE' };

function BarreNiveaux({ sujet }) {
  const valeurs = [1, 2, 3, 4, 5].map((n) => Number(sujet[`n${n}`]) || 0);
  const total = valeurs.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  const description = valeurs
    .map((v, i) => (v > 0 ? `niveau ${i + 1} : ${v}` : null))
    .filter(Boolean)
    .join(', ');
  return (
    <span
      role="img"
      aria-label={`Répartition par niveau de preuve : ${description}`}
      title={description}
      style={{ display: 'flex', height: '8px', borderRadius: '4px', overflow: 'hidden', marginTop: '4px', maxWidth: '320px', backgroundColor: '#f0f0f0' }}
    >
      {valeurs.map((v, i) =>
        v > 0 ? <span key={i} style={{ width: `${(v / total) * 100}%`, backgroundColor: COULEURS_GRAPHIQUE[i + 1] }} /> : null
      )}
    </span>
  );
}
const LIBELLES_TYPES = {
  aliment: 'Aliment',
  habitude: 'Régime ou habitude',
  nutriment: 'Nutriment ou complément',
};

// Problèmes sensibles : message d'orientation affiché en haut de la page.
const MESSAGES_SENSIBLES = {
  'troubles-comportement-alimentaire':
    "Si vous êtes concerné, vous n'êtes pas seul : parlez-en à votre médecin, qui pourra vous orienter vers une équipe spécialisée. Les études présentées ici s'adressent d'abord aux professionnels et ne remplacent pas un accompagnement.",
};

async function chargerProbleme(slug) {
  const { data } = await supabase
    .from('problemes_sante')
    .select('id, slug, nom, famille, actif, description')
    .eq('slug', slug)
    .maybeSingle();
  return data && data.actif ? data : null;
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const probleme = await chargerProbleme(slug);
  if (!probleme) return { title: 'Problème de santé introuvable | ScienceTruths' };

  // 8 nov. 2026 : nombre d'études dans le titre et la description (comme sur les fiches).
  // En cas d'erreur de comptage, on garde les formulations sans nombre.
  const { count, error } = await supabase
    .from('etudes_problemes')
    .select('etude_id', { count: 'exact', head: true })
    .eq('probleme_id', probleme.id);
  const nb = !error && count > 0 ? count : null;

  const metadonnees = {
    title: nb
      ? `${probleme.nom} et alimentation : ce que disent ${nb} études | ScienceTruths`
      : `${probleme.nom} et alimentation : ce que disent les études | ScienceTruths`,
    description: nb
      ? `Aliments, régimes et compléments : ${nb} études scientifiques sur ${probleme.nom.toLowerCase()}, résumées en français et classées par niveau de preuve.`
      : `Aliments, régimes et compléments : toutes les études scientifiques sur ${probleme.nom.toLowerCase()}, résumées en français et classées par niveau de preuve.`,
    alternates: { canonical: `https://sciencetruths.com/sante/${slug}` },
  };

  // 12 nov. 2026 : page de moins de 3 études : pas d'indexation tant qu'elle reste trop pauvre
  // (elle redevient indexable d'elle-même dès 3 études, comme les fiches).
    // 23 nov. 2026 : seules les pages sans aucune étude restent hors de Google.
  if (!error && (count || 0) === 0) {
    metadonnees.robots = { index: false, follow: true };
  }
  return metadonnees;
}

export default async function PageProbleme({ params, searchParams }) {
  const { slug } = await params;
  const sp = await searchParams;
  const probleme = await chargerProbleme(slug);
  if (!probleme) notFound();

    // 13 nov. 2026 : verdict des méta-analyses et essais pour chaque sujet (vide en cas d'erreur).
  // 14 déc. 2026 : croisements « fiche + problème » qui ont leur propre page (vue croisements_indexables).
  const [{ data: sujets }, { data: verdicts }, { data: croisements }] = await Promise.all([
    supabase.rpc('sujets_par_probleme_niveaux', { p_probleme: probleme.id, p_limite: 15 }),
    supabase.rpc('verdicts_probleme', { p_probleme: probleme.id }),
    supabase.from('croisements_indexables').select('type, fiche_slug').eq('probleme_id', probleme.id),
  ]);
  const aSaPage = new Set((croisements || []).map((c) => `${c.type}:${c.fiche_slug}`));
  const verdictParSujet = new Map((verdicts || []).map((v) => [`${v.fiche_type}:${v.slug}`, v]))
  const domainesActifs = DOMAINES.filter((d) => d.actif);

  return (
    <main style={{ padding: '40px', fontFamily: 'sans-serif', maxWidth: '700px', margin: '0 auto' }}>
      <Breadcrumbs
        items={[
          { nom: 'Accueil', url: 'https://sciencetruths.com' },
          { nom: 'Problèmes de santé', url: 'https://sciencetruths.com/sante' },
          { nom: probleme.nom, url: `https://sciencetruths.com/sante/${slug}` },
        ]}
      />

      <Link prefetch={false} href="/sante" style={{ color: '#555' }}>← Tous les problèmes de santé</Link>

      <h1 style={{ marginTop: '16px' }}>{probleme.nom}</h1>
            <p style={{ color: '#6B6E63', marginTop: '-8px' }}>{probleme.famille}</p>
      {/* 8 nov. 2026 : description du problème de santé, comme sur les fiches */}
      {probleme.description && (
        <p style={{ lineHeight: 1.6 }}>{probleme.description}</p>
      )}
      {/* 22 oct. 2026 : alertes par problème de santé */}
      <SuivreSujet type="probleme" sujetId={probleme.id} nom={probleme.nom} />

      {MESSAGES_SENSIBLES[slug] && (
        <p style={{ padding: '12px 16px', backgroundColor: '#EEF2E8', borderRadius: '8px', fontSize: '14px' }}>
          {MESSAGES_SENSIBLES[slug]}
        </p>
      )}

      {/* Sous-onglets par domaine (un seul tant que la veille ne couvre que la nutrition) */}
      <div role="tablist" aria-label="Domaine" style={{ display: 'flex', gap: '8px', borderBottom: '1px solid #ddd', margin: '20px 0' }}>
        {domainesActifs.map((d) => (
          <span
            key={d.cle}
            role="tab"
            aria-selected={d.cle === 'nutrition'}
            style={{
              padding: '8px 14px',
              fontWeight: 600,
              borderBottom: d.cle === 'nutrition' ? '3px solid #27500A' : '3px solid transparent',
              color: d.cle === 'nutrition' ? '#27500A' : '#555',
            }}
          >
            {d.libelle}
          </span>
        ))}
      </div>

            {sujets && sujets.length > 0 && (
        <section style={{ marginBottom: '28px' }}>
          <h2 style={{ fontSize: '18px' }}>Les sujets les plus étudiés</h2>
          <p style={{ color: '#6B6E63', fontSize: '14px', marginTop: '-6px' }}>
            Aliments, régimes et compléments qui comptent le plus d'études sur ce problème de santé. La barre
            montre la part de chaque niveau de preuve, du plus solide (vert foncé) au plus faible (gris).
            L'étiquette donne le verdict des méta-analyses et des essais (niveaux 1 et 2).
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {sujets.map((s) => {
              const verdict = verdicts ? calculerVerdict(verdictParSujet.get(`${s.type}:${s.slug}`)) : null;
              const v = verdict ? VERDICTS[verdict.cle] : null;
              return (
                <li key={`${s.type}-${s.slug}`} style={{ padding: '6px 0', borderBottom: '1px solid #f0f0f0' }}>
                  <Link prefetch={false}
                    href={
                      aSaPage.has(`${s.type}:${s.slug}`)
                        ? `${PREFIXES[s.type]}/${s.slug}/${slug}`
                        : `${PREFIXES[s.type]}/${s.slug}?probleme=${slug}#etudes`
                    }
                    title={`Les ${s.nb} études sur ${s.nom.toLowerCase()} et ${probleme.nom.toLowerCase()}`}
                    style={{ color: '#27500A' }}
                  >
                    {s.nom}
                  </Link>
                  <span style={{ color: '#6B6E63', fontSize: '13px' }}>
                    {' '}· {LIBELLES_TYPES[s.type]} · {s.nb} étude{Number(s.nb) > 1 ? 's' : ''}
                  </span>
                  {v && (
                    <span
                      title={verdict.detail}
                      style={{
                        display: 'inline-block',
                        marginLeft: '8px',
                        fontSize: '12px',
                        padding: '1px 7px',
                        border: '1px solid #DCDDD5',
                        borderRadius: '6px',
                        color: v.couleur,
                      }}
                    >
                      {v.symbole} {v.libelle}
                    </span>
                  )}
                  <BarreNiveaux sujet={s} />
                </li>
              );
            })}
          </ul>
          <p style={{ fontSize: '12px', color: '#8A8D85', margin: '8px 0 0' }}>
            {/* 23 déc. 2026 : précision sur ce que résume un verdict */}
            Verdicts établis automatiquement à partir des résumés. Ils résument ce que concluent les études, selon ce qu'elles ont testé (apport, réduction, comparaison de régimes…) : consultez-les pour le savoir. Les études qui
            trouvent un effet sont plus souvent publiées que les autres : un verdict favorable reste à confirmer.
          </p>
        </section>
      )}

      <SectionEtudes type="probleme" sujetId={probleme.id} chemin={`/sante/${slug}`} searchParams={sp} />

      <Disclaimer />
    </main>
  );
}
