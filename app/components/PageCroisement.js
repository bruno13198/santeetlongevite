// Page croisement « fiche + problème de santé » (14 déc. 2026).
// Exemple : /nutriments/omega-3-epa-dha/depression. Une vraie page, avec sa propre adresse et son titre,
// pour les croisements bien fournis (vue Supabase croisements_indexables : seuil fixé dans la vue,
// 20 études en décembre 2026). En dessous du seuil, l'adresse redirige vers la fiche filtrée (?probleme=…),
// qui reste hors de Google. Contenu propre à chaque page : le bloc « État des preuves » (répartition par
// niveau de preuve et verdict des méta-analyses et essais pour ce croisement précis).
// Utilisée par app/aliments/[slug]/[probleme], app/habitudes/[slug]/[probleme] et app/nutriments/[slug]/[probleme].
// 23 déc. 2026 : phrase ajoutée à côté des verdicts : ils résument les études et ne sont pas un conseil de consommation.
import Link from 'next/link';
// 15 déc. 2026 : liens sans préchargement (prefetch={false}) : un onglet resté ouvert préchargeait
// les pages liées en boucle (des centaines de requêtes par quart d'heure, facturées en CPU Vercel).
import { notFound, permanentRedirect } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import Breadcrumbs from './Breadcrumbs';
import Disclaimer from './Disclaimer';
import SectionEtudes from './SectionEtudes';
import SuivreSujet from './SuivreSujet';
import { VERDICTS, calculerVerdict } from '../../lib/verdicts';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const SITE = 'https://sciencetruths.com';

const CONFIG = {
  aliment: { table: 'aliments', prefixe: 'aliments', ongletVeille: '' },
  habitude: { table: 'habitudes_alimentaires', prefixe: 'habitudes', ongletVeille: '?onglet=habitudes' },
  nutriment: { table: 'nutriments', prefixe: 'nutriments', ongletVeille: '?onglet=nutriments' },
};

// Mêmes couleurs que les barres des pages /sante et l'anneau des fiches.
const COULEURS_GRAPHIQUE = { 1: '#2E7D32', 2: '#8BC34A', 3: '#F2B33D', 4: '#E07A45', 5: '#90A4AE' };

// Problèmes sensibles : même message d'orientation que sur la page du problème.
const MESSAGES_SENSIBLES = {
  'troubles-comportement-alimentaire':
    "Si vous êtes concerné, vous n'êtes pas seul : parlez-en à votre médecin, qui pourra vous orienter vers une équipe spécialisée. Les études présentées ici s'adressent d'abord aux professionnels et ne remplacent pas un accompagnement.",
};

// « Dépression » → « dépression », sauf pour les sigles (« SOPK » reste « SOPK »).
function enMinuscule(nom) {
  if (!nom || nom.length < 2 || nom[1] !== nom[1].toLowerCase()) return nom || '';
  return nom[0].toLowerCase() + nom.slice(1);
}

// Fiche, problème et nombre d'études du croisement (null si le croisement n'est pas éligible).
async function chargerCroisement(type, slug, slugProbleme) {
  const config = CONFIG[type];
  const [{ data: fiche }, { data: probleme }] = await Promise.all([
    supabase.from(config.table).select('id, slug, nom, description, actif').eq('slug', slug).maybeSingle(),
    supabase.from('problemes_sante').select('id, slug, nom, famille, description, actif').eq('slug', slugProbleme).maybeSingle(),
  ]);
  if (!fiche || !fiche.actif || !probleme || !probleme.actif) return { fiche: null, probleme: null, nb: null };

  const { data: croisement, error } = await supabase
    .from('croisements_indexables')
    .select('nb')
    .eq('type', type)
    .eq('fiche_id', fiche.id)
    .eq('probleme_id', probleme.id)
    .maybeSingle();
  return { fiche, probleme, nb: !error && croisement ? Number(croisement.nb) : null, erreur: Boolean(error) };
}

export async function metadonneesCroisement(type, params, searchParams) {
  const { slug, probleme: slugProbleme } = await params;
  const sp = (await searchParams) || {};
  const { fiche, probleme, nb } = await chargerCroisement(type, slug, slugProbleme);
  if (!fiche || !probleme || !nb) return { title: 'Page introuvable | ScienceTruths', robots: { index: false, follow: true } };

  const sujet = `${fiche.nom} et ${enMinuscule(probleme.nom)}`;
  const adresse = `${SITE}/${CONFIG[type].prefixe}/${fiche.slug}/${probleme.slug}`;
  const metadonnees = {
    title: `${sujet} : ce que disent ${nb.toLocaleString('fr-FR')} études | ScienceTruths`,
    description: `${sujet} : ${nb.toLocaleString('fr-FR')} études scientifiques résumées en français, classées par niveau de preuve, avec le verdict des méta-analyses et des essais.`,
    alternates: { canonical: adresse },
  };
  // Versions filtrées (niveau, revues, tri, recherche, pages suivantes) : hors de Google, liens suivis.
  if (sp.niveau || sp.revues || sp.tri || sp.q || sp.probleme || (sp.page && sp.page !== '1')) {
    metadonnees.robots = { index: false, follow: true };
  }
  return metadonnees;
}

// Bloc « État des preuves » : répartition par niveau et verdict des niveaux 1 et 2 pour ce croisement.
async function EtatDesPreuves({ type, fiche, probleme }) {
  const [{ data: lignes }, { data: verdicts }, { data: sensLignes }] = await Promise.all([
    supabase.rpc('comptes_etudes', { p_type: type, p_sujet: fiche.id, p_recherche: null, p_probleme: probleme.slug }),
    supabase.rpc('verdicts_probleme', { p_probleme: probleme.id }),
    supabase
      .from('sens_effectif')
      .select('sens')
      .eq('fiche_type', type)
      .eq('fiche_id', fiche.id)
      .eq('probleme_id', probleme.id)
      .range(0, 4999),
  ]);
  const comptes = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const l of lignes || []) comptes[l.niveau] = Number(l.nb);
  const valeurs = [1, 2, 3, 4, 5].map((n) => comptes[n]);
  const totalClasse = valeurs.reduce((a, b) => a + b, 0);
  const solides = comptes[1] + comptes[2];

  const ligneVerdict = (verdicts || []).find((v) => v.fiche_type === type && v.slug === fiche.slug);
  const verdict = verdicts ? calculerVerdict(ligneVerdict) : null;
  const v = verdict ? VERDICTS[verdict.cle] : null;

  // Sens de l'effet de toutes les études du croisement, tous niveaux confondus (déjà évalué à l'import).
  const sens = { favorable: 0, nul: 0, defavorable: 0, mitige: 0 };
  for (const l of sensLignes || []) if (l.sens in sens) sens[l.sens] += 1;
  const libellesSens = [
    [sens.favorable, 'favorable', 'favorables'],
    [sens.nul, 'sans effet', 'sans effet'],
    [sens.defavorable, 'défavorable', 'défavorables'],
    [sens.mitige, 'partagée', 'partagées'],
  ]
    .filter(([n]) => n > 0)
    .map(([n, un, plusieurs]) => `${n.toLocaleString('fr-FR')} ${n > 1 ? plusieurs : un}`)
    .join(', ');

  const cadre = { margin: '20px 0 28px', padding: '16px 18px', backgroundColor: '#F7F9F4', border: '1px solid #DCE4D3', borderRadius: '10px' };
  return (
    <section style={cadre} aria-labelledby="etat-des-preuves">
      <h2 id="etat-des-preuves" style={{ fontSize: '18px', margin: '0 0 8px' }}>État des preuves</h2>
      <p style={{ margin: '0 0 10px', lineHeight: 1.6 }}>
        {totalClasse.toLocaleString('fr-FR')} étude{totalClasse > 1 ? 's' : ''} classée{totalClasse > 1 ? 's' : ''} par niveau de preuve, dont{' '}
        <strong>
          {solides} méta-analyse{solides > 1 ? 's' : ''}, revue{solides > 1 ? 's' : ''} systématique{solides > 1 ? 's' : ''} ou essai{solides > 1 ? 's' : ''}
        </strong>{' '}
        (niveaux 1 et 2).
      </p>
      {totalClasse > 0 && (
        <>
          <span
            role="img"
            aria-label={`Répartition par niveau de preuve : ${valeurs.map((n, i) => (n > 0 ? `niveau ${i + 1} : ${n}` : null)).filter(Boolean).join(', ')}`}
            style={{ display: 'flex', height: '10px', borderRadius: '5px', overflow: 'hidden', backgroundColor: '#f0f0f0' }}
          >
            {valeurs.map((n, i) => (n > 0 ? <span key={i} style={{ width: `${(n / totalClasse) * 100}%`, backgroundColor: COULEURS_GRAPHIQUE[i + 1] }} /> : null))}
          </span>
          <p style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: '13px', color: '#4A4D45', margin: '8px 0 0' }}>
            {valeurs.map((n, i) =>
              n > 0 ? (
                <span key={i}>
                  <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '2px', backgroundColor: COULEURS_GRAPHIQUE[i + 1], marginRight: '5px' }} />
                  Niveau {i + 1} : {n}
                </span>
              ) : null
            )}
          </p>
        </>
      )}
      {solides === 0 ? (
        // Aucune étude de niveau 1 ou 2 : pas de verdict, mais pas de « preuves insuffisantes » trompeur
        // (pour un risque comme une infection ou un contaminant, les essais sont souvent impossibles).
        <p style={{ margin: '14px 0 0', lineHeight: 1.6 }}>
          <strong>Aucune méta-analyse ni aucun essai sur ce sujet.</strong> Pour certains risques (infections,
          contaminants), les essais sont impossibles : les données viennent d'observations et de cas cliniques,
          à lire avec leur niveau de preuve.
        </p>
      ) : (
        <>
          <p style={{ margin: '14px 0 0' }}>
            <strong>Verdict des méta-analyses et des essais : </strong>
            {v ? (
              <span title={verdict.detail} style={{ color: v.couleur, fontWeight: 600 }}>
                {v.symbole} {v.libelle}
              </span>
            ) : (
              <span style={{ color: '#6B6E63' }}>pas encore assez de méta-analyses ou d'essais pour se prononcer.</span>
            )}
          </p>
          {v && verdict.detail && <p style={{ fontSize: '13px', color: '#4A4D45', margin: '4px 0 0' }}>{verdict.detail}</p>}
        </>
      )}
      {libellesSens && (
        <p style={{ fontSize: '13px', color: '#4A4D45', margin: '8px 0 0' }}>
          <strong>Sens de l'effet, toutes études confondues (tous niveaux de preuve) :</strong> {libellesSens}.
        </p>
      )}
      {(v || libellesSens) && (
        <p style={{ fontSize: '13px', color: '#333', margin: '8px 0 0' }}>
          <strong>C'est un résumé des études, pas un conseil : « favorable » ne veut pas dire « à consommer davantage ».</strong>
        </p>
      )}
      <p style={{ fontSize: '12px', color: '#8A8D85', margin: '10px 0 0' }}>
        Verdict et sens de l'effet établis automatiquement à partir des résumés. Les études qui trouvent un effet sont plus souvent publiées que
        les autres : un verdict favorable reste à confirmer.{' '}
        <a href="/niveaux-de-preuve" style={{ color: '#6B6E63' }}>Comprendre les niveaux</a>
      </p>
    </section>
  );
}

export default async function PageCroisement({ type, params, searchParams }) {
  const { slug, probleme: slugProbleme } = await params;
  const sp = await searchParams;
  const config = CONFIG[type];
  const { fiche, probleme, nb, erreur } = await chargerCroisement(type, slug, slugProbleme);
  if (!fiche || !probleme) notFound();
  // Croisement sous le seuil : la fiche filtrée prend le relais (pas de redirection en cas d'erreur de lecture).
  if (!nb && !erreur) permanentRedirect(`/${config.prefixe}/${fiche.slug}?probleme=${probleme.slug}`);
  if (!nb) notFound();

  const cheminFiche = `/${config.prefixe}/${fiche.slug}`;
  const chemin = `${cheminFiche}/${probleme.slug}`;

  return (
    <main style={{ padding: '40px', fontFamily: 'sans-serif', maxWidth: '700px', margin: '0 auto' }}>
      <Breadcrumbs
        items={[
          { nom: 'Accueil', url: SITE },
          { nom: 'Veille scientifique', url: `${SITE}/veille-scientifique` },
          { nom: fiche.nom, url: `${SITE}${cheminFiche}` },
          { nom: probleme.nom, url: `${SITE}${chemin}` },
        ]}
      />

      <Link prefetch={false} href={cheminFiche} style={{ color: '#555' }}>
        ← Toutes les études sur {enMinuscule(fiche.nom)}
      </Link>

      <h1 style={{ marginTop: '16px' }}>
        {fiche.nom} et {enMinuscule(probleme.nom)}
      </h1>
      <p style={{ color: '#6B6E63', marginTop: '-8px' }}>Ce que disent les études scientifiques</p>

      {MESSAGES_SENSIBLES[probleme.slug] && (
        <p style={{ padding: '12px 16px', backgroundColor: '#EEF2E8', borderRadius: '8px', fontSize: '14px' }}>
          {MESSAGES_SENSIBLES[probleme.slug]}
        </p>
      )}

      {fiche.description && <p style={{ lineHeight: 1.6 }}>{fiche.description}</p>}
      {probleme.description && (
        <p style={{ lineHeight: 1.6 }}>
          <strong>{probleme.nom} : </strong>
          {probleme.description}
        </p>
      )}

      <EtatDesPreuves type={type} fiche={fiche} probleme={probleme} />

      <p style={{ fontSize: '14px', margin: '0 0 20px' }}>
        <Link prefetch={false} href={cheminFiche} style={{ color: '#27500A' }}>Toutes les études sur {enMinuscule(fiche.nom)}</Link>
        {' · '}
        <Link prefetch={false} href={`/sante/${probleme.slug}`} style={{ color: '#27500A' }}>Toutes les études sur {enMinuscule(probleme.nom)}</Link>
        {' · '}
        <Link prefetch={false} href={`/veille-scientifique${config.ongletVeille}`} style={{ color: '#27500A' }}>Veille scientifique</Link>
      </p>

      <SuivreSujet type={type} sujetId={fiche.id} nom={fiche.nom} />

      <SectionEtudes
        type={type}
        sujetId={fiche.id}
        chemin={chemin}
        cheminFiche={cheminFiche}
        problemeFixe={probleme.slug}
        searchParams={sp}
      />

      <Disclaimer />
    </main>
  );
}
