// Les études importantes de la semaine (8 déc. 2026), adresse /etudes-importantes.
// Une seule page, qui montre toujours la dernière veille (pas une page par semaine).
// Sélection faite en base par la fonction nouveautes_semaine() : synthèses d'essais, essais randomisés,
// cohortes prospectives d'au moins 1 000 participants et synthèses d'études observationnelles,
// liées à au moins un problème de santé. Le filtre par famille se fait dans EtudesImportantesListe.js.
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import Breadcrumbs from '../components/Breadcrumbs';
import EtudesImportantesListe from './EtudesImportantesListe';

export const revalidate = 3600;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const ADRESSE = 'https://sciencetruths.com/etudes-importantes';

// Comme sur l'accueil : pendant la construction du site, une erreur ne doit pas bloquer le déploiement.
const PENDANT_LA_CONSTRUCTION = process.env.NEXT_PHASE === 'phase-production-build';

export const metadata = {
  title: 'Les études importantes de la semaine en nutrition | ScienceTruths',
  description:
    "Chaque lundi, les études les plus solides ajoutées à notre veille scientifique en nutrition : synthèses, essais randomisés et grandes cohortes, classés par niveau de preuve et par domaine de santé.",
  alternates: { canonical: ADRESSE },
};

function dateLisible(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

async function chargerEtudes() {
  for (let essai = 1; essai <= 3; essai++) {
    const { data, error } = await supabase.rpc('nouveautes_semaine');
    if (!error && Array.isArray(data)) return data;
    if (essai < 3) await new Promise((r) => setTimeout(r, 1000 * essai));
  }
  if (PENDANT_LA_CONSTRUCTION) return [];
  // En dehors de la construction, l'erreur fait garder la dernière version correcte de la page.
  throw new Error('Chargement des études de la semaine impossible');
}

export default async function EtudesImportantes() {
  const etudes = await chargerEtudes();
  const debut = etudes[0]?.debut_semaine || null;
  const total = etudes[0]?.total_semaine || null;

  return (
    <main style={{ padding: '40px', fontFamily: 'sans-serif', maxWidth: '760px', margin: '0 auto', lineHeight: '1.6' }}>
      <Breadcrumbs
        items={[
          { nom: 'Accueil', url: 'https://sciencetruths.com' },
          { nom: 'Les études importantes de la semaine', url: ADRESSE },
        ]}
      />
      <h1 style={{ marginTop: '16px', marginBottom: '4px' }}>Les études importantes de la semaine</h1>
      {debut && (
        <p style={{ marginTop: 0, color: '#27500A', fontWeight: 'bold' }}>
          Ce qu'il faut retenir de la veille du {dateLisible(debut)}
          {total ? ` : ${etudes.length} études retenues sur ${total} ajoutées` : ''}
        </p>
      )}

      <p style={{ color: '#333' }}>
        Chaque lundi, notre veille ajoute plusieurs centaines de nouvelles études. Toutes n'ont pas le même poids.
        Cette page ne retient que les plus solides, pour que les professionnels puissent faire le point en quelques
        minutes.
      </p>
      <p style={{ color: '#444', fontSize: '14px' }}>
        Sont retenues les études liées à au moins un problème de santé et appartenant à l'une de ces quatre
        catégories : synthèses d'essais (méta-analyses et revues d'essais randomisés), essais randomisés, cohortes
        prospectives d'au moins 1 000 participants (seuil choisi par le site) et synthèses d'études
        observationnelles. Leur classement suit l'échelle décrite sur la page{' '}
        <Link href="/niveaux-de-preuve">Niveaux de preuve</Link>.
      </p>

      {etudes.length === 0 ? (
        <p style={{ color: '#6B6E63' }}>Aucune étude à afficher pour le moment.</p>
      ) : (
        <EtudesImportantesListe etudes={etudes} />
      )}

      <p style={{ marginTop: '40px', fontSize: '13px', color: '#6B6E63' }}>
        Résumés générés automatiquement à partir des abstracts. Chaque étude renvoie vers ses fiches et vers sa
        publication d'origine. Toutes les études de la semaine restent consultables dans la{' '}
        <Link href="/veille-scientifique">veille scientifique</Link>.
      </p>
    </main>
  );
}
