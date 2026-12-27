// Version en cache des pages croisement « fiche + problème de santé » sans filtre (21 déc. 2026).
// Exemple : /nutriments/xxx/yyy. Les visites SANS paramètre (niveau, tri, recherche, page…) sont aiguillées
// ici par next.config.mjs, sans que l'adresse change pour le visiteur. Cette page réutilise exactement
// la page croisement normale (PageCroisement), mais sans lire l'adresse : Vercel peut donc la garder
// en mémoire au lieu de la recalculer, avec ses requêtes à la base, à chaque visite d'un humain ou d'un robot.
// Elle est recalculée au plus une fois par jour, et vidée à la demande par /api/rafraichir
// (appelé chaque lundi par la veille, ou à la main après une correction).
import PageCroisement, { metadonneesCroisement } from '../../../../components/PageCroisement';

export const revalidate = 604800; // 7 jours (27 déc. 2026)
export const dynamic = 'force-static';

// Aucune page préparée à l'avance : chacune est calculée à sa première visite, puis gardée.
export function generateStaticParams() {
  return [];
}

const sansFiltre = Promise.resolve({});

export async function generateMetadata({ params }) {
  return metadonneesCroisement('nutriment', params, sansFiltre);
}

export default function CroisementEnCache({ params }) {
  return <PageCroisement type="nutriment" params={params} searchParams={sansFiltre} />;
}
