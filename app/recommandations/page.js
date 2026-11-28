// Recommandations officielles (28 nov. 2026) : repères des autorités de santé (Santé publique France,
// HCSP, ANSES, HAS, OMS, EFSA…) en nutrition, activité physique, sommeil et écrans.
// Catalogue tenu à la main dans la table Supabase « recommandations » ; seules les lignes
// publiées (publie = true) sont affichées. Les filtres (public, domaine) sont dans RecommandationsListe.
// Chaque thème a une ancre (#viandes-et-charcuterie…) pour de futurs liens depuis les fiches.
import { createClient } from '@supabase/supabase-js';
import Breadcrumbs from '../components/Breadcrumbs';
import RecommandationsListe from '../components/RecommandationsListe';

export const revalidate = 3600;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const ADRESSE = 'https://sciencetruths.com/recommandations';

async function lireRecommandations() {
  const { data } = await supabase
    .from('recommandations')
    .select('id, theme, agence, zone, annee, population, type, repere, resume, titre_document, lien, date_verification, ordre')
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
      'Les repères des autorités de santé (Santé publique France, HCSP, ANSES, HAS, OMS, EFSA) sur l’alimentation, les vitamines et minéraux, l’activité physique, le sommeil et les écrans, sourcés et datés.',
    alternates: { canonical: ADRESSE },
    // Tant qu'aucune recommandation n'est publiée, la page n'est pas indexée.
    ...(recommandations.length === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function Recommandations() {
  const recommandations = await lireRecommandations();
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
        Les repères officiels de Santé publique France, du Haut Conseil de la santé publique, de l’ANSES, de la HAS,
        de l’OMS et de l’EFSA sur l’alimentation, les vitamines et minéraux, l’activité physique, le sommeil et les
        écrans. Chaque repère renvoie au document officiel et indique son année.
      </p>
      <p style={{ color: '#444' }}>
        La veille scientifique montre les études au fur et à mesure de leur publication ; les recommandations sont la
        synthèse officielle de l’ensemble des connaissances, qui évolue plus lentement.
      </p>

      {recommandations.length === 0 ? (
        <p style={{ color: '#6B6E63', marginTop: '24px' }}>Les recommandations seront publiées très prochainement.</p>
      ) : (
        <RecommandationsListe recommandations={recommandations} />
      )}

      <p style={{ fontSize: '13px', color: '#6B6E63', borderTop: '1px solid #eee', paddingTop: '16px', marginTop: '32px' }}>
        {derniereVerification && <>Dernière vérification des sources : {dateLisible(derniereVerification)}. </>}
        Ces repères s’adressent aux personnes en bonne santé ; ils ne remplacent pas l’avis d’un médecin, d’une
        sage-femme ou d’un diététicien, notamment en cas de maladie, de grossesse ou de traitement.
      </p>
    </main>
  );
}
