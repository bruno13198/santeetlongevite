// Page croisement « fiche + problème de santé » (14 déc. 2026) : tout est dans app/components/PageCroisement.js.
import PageCroisement, { metadonneesCroisement } from '../../../components/PageCroisement';

export const revalidate = 60;

export async function generateMetadata({ params, searchParams }) {
  return metadonneesCroisement('nutriment', params, searchParams);
}

export default function Page({ params, searchParams }) {
  return <PageCroisement type="nutriment" params={params} searchParams={searchParams} />;
}
