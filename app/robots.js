// 27 oct. 2026 : Google n'explore plus les adresses de filtres et de pagination des fiches
// (niveau, page, tri, recherche, revues) ni les routes techniques. Ces adresses renvoient toutes
// vers l'adresse principale de la fiche (balise canonique) : les explorer gaspillait le temps
// que Google consacre au site, au détriment des fiches pas encore indexées.
// 4 nov. 2026 : les fiches filtrées par problème de santé seul (?probleme=…) sont de nouveau
// explorables : elles ont leur propre titre et peuvent apparaître dans Google.
// 26 nov. 2026 : Google n'explore plus les fichiers techniques de navigation de Next.js (?_rsc=…),
// qui représentaient 77 % de ses visites sans rien apporter au référencement (la page HTML contient
// déjà tout). Les visiteurs ne sont pas concernés.
// 20 déc. 2026 : les robots qui collectent des pages pour entraîner des IA (ClaudeBot, GPTBot,
// CCBot, Bytespider) n'explorent plus le site : ils n'apportent aucun visiteur et consommaient
// du temps serveur par rafales. Les robots de recherche (Google, Bing, Claude-SearchBot,
// OAI-SearchBot, Perplexity) restent autorisés.
const ADRESSE_SITE = 'https:' + '//sciencetruths.com';

const ROBOTS_ENTRAINEMENT_IA = ['ClaudeBot', 'GPTBot', 'CCBot', 'Bytespider'];

export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/*?*niveau=',
          '/*?*page=',
          '/*?*tri=',
          '/*?*q=',
          '/*?*revues=',
          '/*?*_rsc=',
        ],
      },
      {
        userAgent: ROBOTS_ENTRAINEMENT_IA,
        disallow: '/',
      },
    ],
    sitemap: `${ADRESSE_SITE}/sitemap.xml`,
  };
}
