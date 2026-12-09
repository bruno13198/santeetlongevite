// Recommandations officielles (28 nov. 2026) : repères des autorités de santé (Santé publique France,
// HCSP, ANSES, HAS, OMS, EFSA…) en nutrition, activité physique, sommeil et écrans.
// Catalogue tenu à la main dans la table Supabase « recommandations » ; seules les lignes
// publiées (publie = true) sont affichées. Les filtres (public, domaine) sont dans RecommandationsListe.
// Chaque thème a une ancre (#viandes-et-charcuterie…) pour de futurs liens depuis les fiches.
// Chaque thème peut avoir un texte d’introduction (table recommandations_themes), et chaque carte
// des liens « Études de la veille » vers ses fiches (table recommandations_sujets, fiches actives seulement).
// 9 déc. 2026 : refonte (tuiles « L'essentiel » via la colonne essentiel, sommaire, tableaux vitamines et
// minéraux, date de vérification en haut) ; la HAS, absente des repères, est retirée de l'introduction.
import { createClient } from '@supabase/supabase-js';
import Breadcrumbs from '../components/Breadcrumbs';
import RecommandationsListe from '../components/RecommandationsListe';

export const revalidate = 3600;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const ADRESSE = 'https://sciencetruths.com/recommandations';
const FICHES = {
  aliment: { table: 'aliments', prefixe: '/aliments' },
  nutriment: { table: 'nutriments', prefixe: '/nutriments' },
  habitude: { table: 'habitudes_alimentaires', prefixe: '/habitudes' },
};

async function lireIntros() {
  const { data } = await supabase.from('recommandations_themes').select('theme, intro');
  return Object.fromEntries((data || []).map((t) => [t.theme, t.intro]));
}

// Renvoie { idRecommandation: [{ nom, href }] }, en ne gardant que les fiches actives.
async function lireLiens() {
  const { data: liens } = await supabase
    .from('recommandations_sujets')
    .select('recommandation_id, sujet_type, sujet_slug')
    .range(0, 4999);
  if (!liens || liens.length === 0) return {};
  const noms = {};
  await Promise.all(
    Object.entries(FICHES).map(async ([type, { table }]) => {
      const slugs = [...new Set(liens.filter((l) => l.sujet_type === type).map((l) => l.sujet_slug))];
      if (slugs.length === 0) return;
      const { data } = await supabase.from(table).select('slug, nom').eq('actif', true).in('slug', slugs);
      for (const f of data || []) noms[`${type}:${f.slug}`] = f.nom;
    })
  );
  const parReco = {};
  for (const l of liens) {
    const nom = noms[`${l.sujet_type}:${l.sujet_slug}`];
    if (!nom) continue;
    if (!parReco[l.recommandation_id]) parReco[l.recommandation_id] = [];
    parReco[l.recommandation_id].push({ nom, href: `${FICHES[l.sujet_type].prefixe}/${l.sujet_slug}` });
  }
  return parReco;
}

async function lireRecommandations() {
  const { data } = await supabase
    .from('recommandations')
    .select('id, theme, agence, zone, annee, population, type, repere, resume, titre_document, lien, date_verification, ordre, essentiel')
    .eq('publie', true)
    .order('theme', { ascending: true })
    .order('ordre', { ascending: true })
    .range(0, 1999);
  return data || [];
}

function dateLisible(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export async function generateMetadata() {
  const recommandations = await lireRecommandations();
  return {
    title: 'Recommandations officielles en nutrition, activité physique et sommeil | ScienceTruths',
    description:
      'Les repères des autorités de santé (Santé publique France, HCSP, ANSES, EFSA, OMS) sur l’alimentation, les vitamines et minéraux, l’activité physique, le sommeil et les écrans, sourcés et datés.',
    alternates: { canonical: ADRESSE },
    // Tant qu'aucune recommandation n'est publiée, la page n'est pas indexée.
    ...(recommandations.length === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function Recommandations() {
  const [recommandations, intros, liens] = await Promise.all([lireRecommandations(), lireIntros(), lireLiens()]);
  const derniereVerification = recommandations.reduce(
    (max, r) => (r.date_verification > max ? r.date_verification : max),
    ''
  );

  return (
    <main style={{ padding: '40px', fontFamily: 'sans-serif', maxWidth: '800px', margin: '0 auto', lineHeight: '1.6' }}>
      <Breadcrumbs
        items={[
          { nom: 'Accueil', url: 'https://sciencetruths.com' },
          { nom: 'Recommandations', url: ADRESSE },
        ]}
      />
      <h1 style={{ marginTop: '16px' }}>Ce que recommandent les autorités de santé</h1>
      <p style={{ color: '#444' }}>
        Les repères officiels de Santé publique France, du Haut Conseil de la santé publique, de l’ANSES, de l’EFSA,
        de l’OMS et d’autres organismes de référence sur l’alimentation, les vitamines et minéraux, l’activité
        physique, le sommeil et les écrans. Chaque repère renvoie au document officiel et indique son année.
      </p>
      <p style={{ color: '#444' }}>
        La veille scientifique montre les études au fur et à mesure de leur publication ; les recommandations sont la
        synthèse officielle de l’ensemble des connaissances, qui évolue plus lentement.
      </p>
      {derniereVerification && (
        <p style={{ fontSize: '13px', color: '#27500A', margin: '4px 0 0' }}>
                    Dernière vérification des sources : {dateLisible(derniereVerification)}
        </p>
      )}

      {recommandations.length === 0 ? (
        <p style={{ color: '#6B6E63', marginTop: '24px' }}>Les recommandations seront publiées très prochainement.</p>
      ) : (
        <RecommandationsListe recommandations={recommandations} intros={intros} liens={liens} />
      )}

      <p style={{ fontSize: '13px', color: '#6B6E63', borderTop: '1px solid #eee', paddingTop: '16px', marginTop: '32px' }}>
        {derniereVerification && <>Dernière vérification des sources : {dateLisible(derniereVerification)}. </>}
        Ces repères s’adressent aux personnes en bonne santé ; ils ne remplacent pas l’avis d’un médecin, d’une
        sage-femme ou d’un diététicien, notamment en cas de maladie, de grossesse ou de traitement.
      </p>
    </main>
  );
}
