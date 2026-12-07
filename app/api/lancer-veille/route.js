// Lancement de la veille du lundi (7 déc. 2026).
// Vercel appelle cette adresse chaque lundi à l'heure fixée dans vercel.json (Cron Jobs).
// Elle demande à GitHub de lancer le workflow « Import études scientifiques » : GitHub exécute
// tout de suite un lancement demandé ainsi, alors qu'il retarde souvent de plusieurs heures
// les tâches qu'il programme lui-même.
// Sécurité : Vercel signe ses appels avec la variable CRON_SECRET ; tout autre appel est refusé.
// Le jeton GitHub (GITHUB_TOKEN_VEILLE) n'a que le droit de lancer les workflows de ce dépôt,
// et il expire au bout d'un an : penser à le renouveler (GitHub prévient par e-mail).

export const dynamic = 'force-dynamic';

const DEPOT = 'bruno13198/santeetlongevite';
const WORKFLOW = 'import-etudes.yml';

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Non autorisé', { status: 401 });
  }

  const jeton = process.env.GITHUB_TOKEN_VEILLE;
  if (!jeton) {
    console.error('Lancement de la veille impossible : GITHUB_TOKEN_VEILLE absent.');
    return new Response('Jeton GitHub manquant', { status: 500 });
  }

  const reponse = await fetch(
    `https://api.github.com/repos/${DEPOT}/actions/workflows/${WORKFLOW}/dispatches`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jeton}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
        'User-Agent': 'sciencetruths-veille',
      },
      body: JSON.stringify({ ref: 'main' }),
    }
  );

  if (!reponse.ok) {
    const detail = await reponse.text();
    console.error(`Lancement de la veille refusé par GitHub (${reponse.status}) : ${detail}`);
    return new Response(`GitHub a refusé le lancement (${reponse.status})`, { status: 502 });
  }

  console.log('Veille du lundi lancée sur GitHub.');
  return new Response('Veille lancée', { status: 200 });
}
