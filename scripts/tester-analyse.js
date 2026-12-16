// Test de l'analyse (16 déc. 2026) : Haiku 5.5 à la place de Sonnet, mêmes prompts.
// Version élargie : Haiku 5.5 seul (Haiku 4.5 écarté au premier test), avec plus de place
// pour répondre (le modèle réfléchit avant d'écrire : 8000 jetons pour l'analyse, 4000 pour le niveau).
// Les prompts promptAnalyse et promptClassement et leurs lectures sont copiés À L'IDENTIQUE
// de scripts/import-etudes.js. Deux groupes d'études liées à une fiche aliment :
//   A. études ACCEPTÉES (déjà en base, résumées et classées par Sonnet) : le modèle doit les accepter,
//      les résumer correctement et trouver le même niveau de preuve ;
//   B. candidats REJETÉS par Sonnet (hors rejets [Haiku]) : le modèle devrait les rejeter aussi.
// Les résumés du groupe B sont relus sur Europe PMC (gratuit). RIEN n'est enregistré en base.
// Le rapport complet (résumés côte à côte) est déposé en fichier téléchargeable du run.

const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

// Prix en dollars par million de jetons, API Batch (moitié prix).
const MODELES = [
  { id: 'claude-haiku-5-5', nom: 'Haiku 5.5', entree: 0.05, sortie: 0.25 },
];
const TAILLE_A = parseInt(process.env.TAILLE_A || '60', 10);
const TAILLE_B = parseInt(process.env.TAILLE_B || '20', 10);
const URL_BATCHES = 'https://api.anthropic.com/v1/messages/batches';

function pause(ms) { return new Promise((r) => setTimeout(r, ms)); }
function melanger(liste) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

// ----- Copie exacte de scripts/import-etudes.js -----
function extraireJSON(texte) {
  const nettoye = texte.replace(/```json|```/g, '').trim();
  const match = nettoye.match(/\{[\s\S]*\}/);
  return { nettoye, objet: JSON.parse(match ? match[0] : nettoye) };
}

function promptAnalyse(titreOriginal, abstractOriginal, nomAliment) {
  return `Tu es un rédacteur scientifique qui vulgarise des études de nutrition/santé pour un site grand public francophone.
 
Cette étude a été trouvée en recherchant des publications sur : ${nomAliment}
 
Titre original : ${titreOriginal}
Résumé original (anglais) : ${abstractOriginal}
Étape 1 — Vérifie le SUJET :
L'étude apporte-t-elle une information utile sur « ${nomAliment} » ? Réponds "true" dans tous ces cas :
- l'étude porte sur l'aliment lui-même, consommé tel quel
- l'étude porte sur un extrait, un composé isolé, une huile ou une préparation ISSUE de cet aliment et INGÉRÉE (ex : curcumine pour le curcuma, huile de foie de morue pour le foie de morue, peptides de chia pour la graine de chia)
- l'étude porte sur une variante voisine de l'aliment, ou sur la catégorie étroite à laquelle il appartient, lorsque c'est la littérature la plus proche disponible (ex : une étude sur « lait écrémé » pour une fiche « lait écrémé UHT » ; une étude sur les fromages à pâte molle pour un fromage à pâte molle précis)
- des détails de procédé secondaires (UHT, séché, moulu, cru vs cuit) ne suffisent PAS à rendre une étude non pertinente, sauf si l'étude porte précisément sur ce paramètre et conclut à une différence
Réponds "false" uniquement si : une simple co-occurrence de mots-clés ou une confusion terminologique (ex : un homonyme, une espèce réellement différente, un aliment qui n'apparaît que dans la bibliographie ou en comparaison lointaine), ou si l'étude porte en réalité sur un autre sujet mal indexé sous ce terme de recherche.
En cas d'hésitation entre pertinent et non pertinent à cette étape, réponds "true" : mieux vaut une étude un peu large sur une fiche qu'une fiche vide.
 
Étape 2 — Évalue la pertinence humaine :
Cette étude mesure-t-elle un EFFET ou un BÉNÉFICE (sur la santé, une maladie, un marqueur biologique...) directement chez des sujets HUMAINS, ou via une méta-analyse/revue qui synthétise de tels résultats humains ?
Réponds "false" dans les cas suivants :
- L'étude porte uniquement sur des animaux, des cellules en laboratoire (in vitro), ou des plantes (agronomie, botanique), SANS effet mesuré chez l'humain.
- L'étude décrit seulement l'absorption, le métabolisme ou la biodisponibilité d'un composé chez l'humain, mais SANS mesurer un effet ou bénéfice de santé concret chez l'humain. La simple présence de données pharmacocinétiques humaines ne suffit pas si l'effet biologique testé n'a été observé qu'en laboratoire ou chez l'animal.
- L'étude évalue un usage TOPIQUE, CUTANÉ ou COSMÉTIQUE de « ${nomAliment} » (crème, gel, lotion, gant enduit, application sur la peau...), plutôt qu'une CONSOMMATION ALIMENTAIRE (ingestion orale). Un bénéfice observé sur la peau ou via une application externe ne compte pas, même s'il est mesuré chez l'humain.
- L'étude porte sur un micro-organisme, une toxine, un contaminant ou un procédé industriel lié à l'aliment, sans aucun cas de maladie ni effet de santé observé chez des personnes (ex : la biosynthèse d'un champignon d'affinage, la prévalence d'une bactérie dans l'aliment, un procédé de fabrication).
- Il s'agit d'une épidémie ou d'une intoxication due à une défaillance ponctuelle de production ou d'hygiène (un lot, une usine, une cantine), qui n'apprend rien sur l'aliment lui-même.
- Il s'agit d'une revue portant surtout sur la composition, la production, la transformation, la conservation ou la valorisation de coproduits de l'aliment, ou sur un usage cosmétique, même si elle mentionne des « bienfaits pour la santé » sans synthétiser de résultats précis obtenus chez l'humain.
- L'aliment sert uniquement de repas témoin, de comparateur ou de véhicule pour tester autre chose (un médicament, un nutriment ajouté, un autre aliment), sans qu'un effet propre lui soit attribué.
- L'aliment n'est qu'un facteur parmi de nombreux autres (habitudes de vie, score combiné, questionnaire alimentaire global, liste d'allergènes) sans qu'un effet ou une association propre à cet aliment soit rapporté.
- L'étude porte sur un produit homonyme ou d'une autre origine que l'aliment de la fiche, même s'il partage le même mot : par exemple le lait maternel ou les préparations pour nourrissons pour une fiche de lait animal, le beurre de cacahuète pour une fiche de beurre.
- Il s'agit d'un article de méthode (mise au point d'instruments génétiques, de modèles statistiques, de questionnaires ou d'outils de mesure) dont l'objet n'est pas l'effet de l'aliment sur la santé.
- L'aliment n'est pas l'exposition principale de l'étude : étude portant sur l'alimentation ultra-transformée, l'alcool, la qualité ou un profil de l'alimentation, une catégorie plus large que cet aliment, ou recensant de nombreux facteurs de risque d'une maladie (y compris les analyses de fardeau de morbidité ou de fractions attribuables couvrant plusieurs risques alimentaires), même si un résultat chiffré pour cet aliment y figure parmi d'autres. Une telle étude n'est pertinente que si cet aliment est explicitement au centre de la question de recherche, par exemple nommé dans le titre ou dans l'objectif principal. Exception : une méta-analyse ou une revue systématique qui compare plusieurs aliments, compléments ou interventions et rapporte un résultat propre à « ${nomAliment} » est pertinente, même si cet aliment n'est pas nommé dans le titre.
- Pour les allergies : une étude sur la tolérance, la désensibilisation, l'introduction ou la réintroduction de cet aliment chez des personnes allergiques EST pertinente, de même qu'une étude qui décrit des réactions allergiques à cet aliment chez des personnes (cas clinique, série de cas, épidémiologie de cette allergie) ; une étude qui recense seulement une sensibilisation parmi de nombreux allergènes, ou qui porte uniquement sur les conséquences de l'éviction de l'aliment, ne l'est pas.
- Il s'agit d'un éditorial, d'un commentaire, d'une lettre ou d'un protocole d'étude sans résultats.
- Tout autre sujet hors nutrition/santé humaine.
Ne réponds "true" que si un effet ou bénéfice a été concrètement évalué chez des sujets humains suite à une consommation alimentaire (essai clinique, cohorte, méta-analyse de données humaines), OU si l'étude documente chez l'humain un effet néfaste lié à l'aliment : infection ou intoxication liée à la nature de l'aliment ou à son mode de consommation courant (cru, non pasteurisé, préparation traditionnelle, espèce ou population à risque), effet indésirable de l'aliment ou d'un produit qui en est issu (y compris un complément alimentaire), ou réaction allergique à cet aliment.
 
Étape 3 — Si et seulement si pertinente sur les deux points ci-dessus, rédige les résumés en français.
 
Réponds UNIQUEMENT avec un objet JSON valide (rien avant, rien après), au format EXACT suivant. N'utilise JAMAIS de guillemets doubles (") à l'intérieur des textes — utilise des guillemets français « » ou des apostrophes si besoin. N'utilise JAMAIS de retour à la ligne à l'intérieur des valeurs texte — rédige chaque champ comme un seul paragraphe continu, sans saut de ligne.
 
Si l'étude N'EST PAS pertinente :
{
  "pertinent": false,
  "raison": "courte explication en français (une phrase)"
}
 
Si l'étude EST pertinente :
{
  "pertinent": true,
  "titre_traduit": "traduction française naturelle du titre",
  "resume_simplifie": "un résumé très simple et accessible en français (80-120 mots), sans jargon, compréhensible par un lecteur non-scientifique",
  "resume_reformule": "une reformulation plus détaillée en français (100-150 mots), qui garde davantage de nuance scientifique et de précision, mais reste lisible"
}
 
Règles importantes :
- Ne jamais transformer une corrélation en causalité si l'étude ne le permet pas
- Rester factuel, ne pas exagérer les conclusions
- Reprendre les chiffres exactement tels qu’ils figurent dans le résumé original (effectifs, durées, doses, pourcentages, risques relatifs…), sans arrondir ni approximer (jamais « environ », « près de », « un tiers ») ; ne jamais inventer un chiffre absent du résumé.
- Dans le résumé simplifié, exprimer ces chiffres exacts en mots simples (par exemple « 18 % de risque en moins » pour un risque relatif de 0,82), sans intervalle de confiance ni valeur p.
- Dans le résumé reformulé, donner les chiffres complets (risque relatif ou différence, intervalle de confiance, valeur p) quand ils figurent dans le résumé original.
- Varier le style et la structure des phrases (éviter les formulations répétitives d'un résumé à l'autre)
- Rédiger uniquement en français`;
}

function interpreterAnalyse(texte) {
  const objet = extraireJSON(texte).objet;
  if (typeof objet.pertinent !== 'boolean') throw new Error('champ pertinent absent');
  return objet;
}

// Niveau de preuve selon l'échelle d'Oxford (CEBM 2011), étude par étude,
// pour la question « cet aliment a-t-il cet effet ? ». Évalué à partir du titre
// et du résumé uniquement.
const DESIGNS_AUTORISES = [
  "Méta-analyse d'essais randomisés",
  "Revue systématique d'essais randomisés",
  "Revue parapluie d'essais randomisés",
  'Essai randomisé contrôlé',
  'Essai croisé randomisé',
  'Essai non randomisé',
  'Étude pilote sans groupe témoin',
  "Méta-analyse d'études observationnelles",
  "Revue systématique d'études observationnelles",
  "Revue parapluie d'études observationnelles",
  'Étude de cohorte prospective',
  'Étude de cohorte rétrospective',
  'Randomisation mendélienne',
  'Étude cas-témoins',
  'Étude transversale',
  'Série de cas',
  'Cas clinique',
    'Revue narrative',
  'Revue mécanistique',
  // 23 nov. 2026 : deux types ajoutés (ces études étaient classées « Autre »).
  'Étude de modélisation',
  'Étude mécanistique',
  'Autre',
];

function promptClassement(titre, resumeOriginal) {
  return `Tu es un méthodologiste en médecine fondée sur les preuves. Classe l'étude ci-dessous selon l'échelle des niveaux de preuve d'Oxford (CEBM 2011), pour la question « cet aliment ou ce composé alimentaire a-t-il cet effet sur la santé ? ». Base-toi uniquement sur le titre et le résumé.

Titre : ${titre}
Résumé : ${resumeOriginal}

1. Identifie le type d'étude, en choisissant EXACTEMENT un libellé de cette liste :
${DESIGNS_AUTORISES.map((d) => `- ${d}`).join('\n')}
Pour une méta-analyse mêlant essais et études observationnelles, choisis selon le type d'études majoritaire ; si les essais randomisés sont analysés séparément, choisis la version « essais randomisés ».

2. Donne le niveau de BASE correspondant au type d'étude :
- Niveau 1 : revue systématique, méta-analyse ou revue parapluie d'ESSAIS RANDOMISÉS.
- Niveau 2 : essai randomisé contrôlé (y compris croisé).
- Niveau 3 : essai non randomisé contrôlé, étude de cohorte, randomisation mendélienne, revue systématique / méta-analyse / revue parapluie d'études observationnelles, ou étude de modélisation (fardeau de maladie, évaluation des risques, microsimulation) fondée sur de telles données.
- Niveau 4 : étude cas-témoins, étude transversale, étude pilote sans groupe témoin, série de cas, cas clinique.
- Niveau 5 : revue narrative (synthèse non systématique, centrée sur des résultats obtenus chez l'humain), revue mécanistique (centrée sur des mécanismes biologiques étudiés surtout sur des cellules ou chez l'animal) étude mécanistique (mécanismes biologiques mesurés en laboratoire, même à partir d'échantillons humains) ou raisonnement mécanistique. Choisis « Revue mécanistique » plutôt que « Revue narrative » quand l'essentiel de la revue porte sur ces mécanismes. N'utilise « Autre » que si aucun libellé de la liste ne convient.

3. Donne l'effectif TOTAL de personnes incluses dans l'étude (nombre entier), tel qu'indiqué dans le résumé.
- Pour une méta-analyse ou une revue systématique : le nombre total de participants des études incluses, s'il est indiqué ; sinon null.
- Pour une revue narrative ou une étude sans participants : null.
- Ne confonds pas avec une durée, un âge, un nombre d'études ou un pourcentage. Si l'effectif n'est pas clairement indiqué : null.

4. Signale un éventuel défaut majeur, visible dans le résumé, parmi :
- "sans_temoin" : un ESSAI qui n'a ni groupe témoin ni placebo alors qu'il en faudrait un ;
- "imprecision" : résultats explicitement très imprécis ou incohérents (par exemple une forte hétérogénéité non expliquée dans une méta-analyse) ;
- "aucun" : dans tous les autres cas, et en cas de doute.
Ne signale PAS la taille de l'effectif ici (elle est traitée à part), ni le fait que le produit soit un extrait, un complément ou un mélange, ni un résultat négatif ou non significatif : l'absence d'effet est un résultat valable, pas un défaut.

Réponds UNIQUEMENT avec un objet JSON, rien avant, rien après, au format exact :
{"design": "libellé exact de la liste", "niveau_base": 2, "participants": 120, "defaut": "aucun", "motif": "", "releve": false}
ou, en cas de défaut :
{"design": "Méta-analyse d'essais randomisés", "niveau_base": 1, "participants": 850, "defaut": "imprecision", "motif": "forte hétérogénéité entre les essais", "releve": false}`;
}

// Renvoie { niveau (1-5), design, ajustement, participants } ou lève une erreur.
function interpreterClassement(texte) {
  const ESSAIS = ['Essai randomisé contrôlé', 'Essai croisé randomisé', 'Essai non randomisé'];
  const { objet } = extraireJSON(texte);
  const base = parseInt(objet.niveau_base, 10);
  if (!(base >= 1 && base <= 5)) throw new Error('Niveau de base invalide');
  const design = DESIGNS_AUTORISES.includes(objet.design) ? objet.design : 'Autre';
  const n = parseInt(objet.participants, 10);
  const participants = Number.isInteger(n) && n > 0 && n < 50000000 ? n : null;
  const motifModele = typeof objet.motif === 'string' ? objet.motif.trim() : '';

  // Les règles d'ajustement sont appliquées ici, de façon mécanique, et non par le modèle.
  let sens = 0;
  let motif = '';
  if (ESSAIS.includes(design) && participants !== null && participants < 30) {
    sens = 1;
    motif = `essai de ${participants} participants`;
  } else if (objet.defaut === 'sans_temoin' && ESSAIS.includes(design)) {
    sens = 1;
    motif = motifModele || 'sans groupe témoin ni placebo';
  } else if (objet.defaut === 'imprecision') {
    sens = 1;
    motif = motifModele || 'résultats imprécis ou incohérents';
  }
  // 14 oct. 2026 : le relèvement de niveau est désactivé. Les 6 cas observés étaient
  // tous des erreurs du modèle (il cochait « relevé » pour des motifs d'abaissement).

  const niveau = Math.min(5, Math.max(1, base + sens));
  const ajustement = niveau === base ? null : `${sens === 1 ? 'Abaissé' : 'Relevé'} : ${motif}`;
  return { niveau, design, ajustement, participants };
}

// ----- Fin de la copie -----

function entetes() {
  return { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' };
}
async function appel(url, options, tentative = 1) {
  let res;
  try { res = await fetch(url, { ...options, signal: AbortSignal.timeout(120000) }); }
  catch (e) { if (tentative < 5) { await pause(5000 * tentative); return appel(url, options, tentative + 1); } throw e; }
  if (!res.ok) {
    if ([429, 500, 502, 503, 504, 529].includes(res.status) && tentative < 5) { await pause(5000 * tentative); return appel(url, options, tentative + 1); }
    throw new Error(`API erreur ${res.status} : ${(await res.text().catch(() => '')).slice(0, 300)}`);
  }
  return res;
}

// Un lot par modèle, sans paramètre temperature (comme la production).
// requetes : [{ id, prompt, maxTokens }]. Renvoie Map id -> { ok, texte, coupe } et les jetons cumulés.
async function lot(modele, requetes) {
  const res = await appel(URL_BATCHES, {
    method: 'POST', headers: entetes(),
    body: JSON.stringify({ requests: requetes.map((r) => ({ custom_id: r.id, params: { model: modele.id, max_tokens: r.maxTokens, messages: [{ role: 'user', content: r.prompt }] } })) }),
  });
  const l = await res.json();
  console.log(`  [${modele.nom}] lot ${l.id} envoyé (${requetes.length} requêtes).`);
  let url = null;
  const debut = Date.now();
  while (!url) {
    if (Date.now() - debut > 120 * 60000) throw new Error('lot trop long');
    await pause(30000);
    const etat = await (await appel(`${URL_BATCHES}/${l.id}`, { method: 'GET', headers: entetes() })).json();
    if (etat.processing_status === 'ended' && etat.results_url) {
      url = etat.results_url;
      const c = etat.request_counts || {};
      console.log(`  [${modele.nom}] lot terminé (réussies : ${c.succeeded}, erreurs : ${c.errored}).`);
    }
  }
  const resultats = new Map();
  const jetons = { entree: 0, sortie: 0 };
  const erreurs = new Set();
  for (const ligne of (await (await appel(url, { method: 'GET', headers: entetes() })).text()).split('\n')) {
    if (!ligne.trim()) continue;
    let o; try { o = JSON.parse(ligne); } catch (e) { continue; }
    const r = o.result || {};
    if (r.type === 'succeeded') {
      resultats.set(o.custom_id, {
        ok: true,
        texte: (r.message?.content || []).map((b) => b.text || '').join(''),
        coupe: r.message?.stop_reason === 'max_tokens',
      });
      jetons.entree += r.message?.usage?.input_tokens || 0;
      jetons.sortie += r.message?.usage?.output_tokens || 0;
    } else {
      resultats.set(o.custom_id, { ok: false });
      erreurs.add(r.error?.error?.message || r.type || 'inconnu');
    }
  }
  for (const m of [...erreurs].slice(0, 3)) console.log(`  [${modele.nom}] erreur de l'API : ${m}`);
  return { resultats, jetons };
}

// Lecture d'une réponse ; null si illisible (en production, elle serait renvoyée jusqu'à 3 fois).
function lire(r, interpreter) {
  if (!r || !r.ok) return { illisible: true, brut: '(erreur de l\'API)' };
  try { return { valeur: interpreter(r.texte) }; }
  catch (e) { return { illisible: true, brut: `${r.coupe ? '[COUPÉE] ' : ''}${r.texte.slice(0, 300)}` }; }
}

async function nomsAliments(ids) {
  const noms = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabase.from('aliments').select('id, nom').in('id', ids.slice(i, i + 200));
    for (const a of data || []) noms.set(a.id, a.nom);
  }
  return noms;
}

// Groupe A : études acceptées des 60 derniers jours, liées à une fiche aliment, classées par Sonnet.
async function groupeA() {
  const depuis = new Date(Date.now() - 60 * 86400000).toISOString();
  const { data: etudes, error } = await supabase
    .from('etudes')
    .select('id, titre_original, resume_original, resume_simplifie, resume_reformule, niveau_preuve, design_etude')
    .gte('created_at', depuis)
    .not('niveau_preuve', 'is', null)
    .range(0, 4999);
  if (error) throw new Error(error.message);
  const parId = new Map(etudes.filter((e) => e.resume_original && e.resume_simplifie).map((e) => [e.id, e]));
  const ids = melanger([...parId.keys()]).slice(0, TAILLE_A * 5);
  const liens = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error: e2 } = await supabase.from('aliments_etudes').select('aliment_id, etude_id').in('etude_id', ids.slice(i, i + 200));
    if (e2) throw new Error(e2.message);
    liens.push(...data);
  }
  const noms = await nomsAliments([...new Set(liens.map((l) => l.aliment_id))]);
  const dejaPrises = new Set();
  const cas = [];
  for (const l of melanger(liens)) {
    if (cas.length >= TAILLE_A) break;
    if (!noms.has(l.aliment_id) || dejaPrises.has(l.etude_id)) continue;
    dejaPrises.add(l.etude_id);
    const e = parId.get(l.etude_id);
    cas.push({
      id: `a${cas.length}`, aliment: noms.get(l.aliment_id), titre: e.titre_original, resume: e.resume_original,
      sonnet: { simplifie: e.resume_simplifie, reformule: e.resume_reformule, niveau: e.niveau_preuve, design: e.design_etude },
    });
  }
  return cas;
}

// Groupe B : candidats rejetés par Sonnet (pas par le tri Haiku), résumés relus sur Europe PMC.
async function groupeB() {
  const { data: rejets, error } = await supabase
    .from('candidats_rejetes')
    .select('aliment_id, source_id, titre_original, raison')
    .not('raison', 'is', null)
    .not('raison', 'ilike', '[Haiku]%')
    .range(0, 4999);
  if (error) throw new Error(error.message);
  const echantillon = melanger(rejets).slice(0, TAILLE_B + 40);
  const noms = await nomsAliments([...new Set(echantillon.map((r) => r.aliment_id))]);
  const cas = [];
  for (const r of echantillon) {
    if (cas.length >= TAILLE_B) break;
    if (!noms.has(r.aliment_id)) continue;
    try {
      const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`EXT_ID:${r.source_id} AND SRC:MED`)}&resultType=core&format=json`;
      const d = await (await fetch(url, { signal: AbortSignal.timeout(30000) })).json();
      const art = d.resultList?.result?.[0];
      if (art && art.abstractText) cas.push({ id: `b${cas.length}`, aliment: noms.get(r.aliment_id), titre: art.title || r.titre_original, resume: art.abstractText, raisonSonnet: r.raison });
    } catch (e) { /* résumé introuvable : cas ignoré */ }
    await pause(200);
  }
  return cas;
}

async function main() {
  console.log('Test de l\'analyse : Haiku 5.5 à la place de Sonnet, mêmes prompts que la production. Rien ne sera enregistré.\n');
  const A = await groupeA();
  const B = await groupeB();
  console.log(`Groupe A (acceptées par Sonnet) : ${A.length} cas. Groupe B (rejetées par Sonnet) : ${B.length} cas.\n`);

  const rapport = [];
  const bilan = [];
  const sorties = new Map(); // modèle -> { analyses, classements }

  for (const m of MODELES) {
    const requetes = [
      ...[...A, ...B].map((c) => ({ id: `ana-${c.id}`, maxTokens: 8000, prompt: promptAnalyse(c.titre, c.resume, c.aliment) })),
      ...A.map((c) => ({ id: `pre-${c.id}`, maxTokens: 4000, prompt: promptClassement(c.titre, c.resume) })),
    ];
    const { resultats, jetons } = await lot(m, requetes);
    const analyses = new Map();
    const classements = new Map();
    for (const c of [...A, ...B]) analyses.set(c.id, lire(resultats.get(`ana-${c.id}`), interpreterAnalyse));
    for (const c of A) classements.set(c.id, lire(resultats.get(`pre-${c.id}`), interpreterClassement));
    sorties.set(m.nom, { analyses, classements });

    const acceptA = A.filter((c) => analyses.get(c.id).valeur?.pertinent === true).length;
    const rejetB = B.filter((c) => analyses.get(c.id).valeur?.pertinent === false).length;
    const memeNiveau = A.filter((c) => classements.get(c.id).valeur?.niveau === c.sonnet.niveau).length;
    const memeDesign = A.filter((c) => classements.get(c.id).valeur?.design === c.sonnet.design).length;
    const illisibles = [...analyses.values(), ...classements.values()].filter((x) => x.illisible).length;
    const cout = (jetons.entree * m.entree + jetons.sortie * m.sortie) / 1e6;
    bilan.push({ m, acceptA, rejetB, memeNiveau, memeDesign, illisibles, cout, jetons });
  }

  // ----- Rapport détaillé -----
  rapport.push('RAPPORT DU TEST DE L\'ANALYSE (rien n\'a été enregistré en base)\n');
  rapport.push('=================== GROUPE A : études ACCEPTÉES par Sonnet ===================');
  for (const c of A) {
    rapport.push(`\n------------------------------------------------------------\n[${c.id}] Fiche : ${c.aliment}\nTitre : ${c.titre}\n\nRÉSUMÉ ORIGINAL :\n${c.resume}\n`);
    rapport.push(`SONNET (en base) : niveau ${c.sonnet.niveau} — ${c.sonnet.design}\n  Simplifié : ${c.sonnet.simplifie}\n  Reformulé : ${c.sonnet.reformule}\n`);
    for (const m of MODELES) {
      const s = sorties.get(m.nom);
      const a = s.analyses.get(c.id);
      const p = s.classements.get(c.id);
      const niveau = p.illisible ? `classement illisible : ${p.brut}` : `niveau ${p.valeur.niveau} — ${p.valeur.design}${p.valeur.ajustement ? ` (${p.valeur.ajustement})` : ''}`;
      if (a.illisible) { rapport.push(`${m.nom.toUpperCase()} : analyse illisible : ${a.brut}\n  ${niveau}\n`); continue; }
      if (!a.valeur.pertinent) { rapport.push(`${m.nom.toUpperCase()} : REJETÉE — ${a.valeur.raison}\n  ${niveau}\n`); continue; }
      rapport.push(`${m.nom.toUpperCase()} : ${niveau}\n  Titre traduit : ${a.valeur.titre_traduit}\n  Simplifié : ${a.valeur.resume_simplifie}\n  Reformulé : ${a.valeur.resume_reformule}\n`);
    }
  }
  rapport.push('\n\n=================== GROUPE B : études REJETÉES par Sonnet ===================');
  for (const c of B) {
    const decisions = MODELES.map((m) => {
      const a = sorties.get(m.nom).analyses.get(c.id);
      if (a.illisible) return `${m.nom} : illisible`;
      return a.valeur.pertinent ? `${m.nom} : ACCEPTÉE` : `${m.nom} : rejetée (${a.valeur.raison})`;
    });
    const accepteeParUn = MODELES.some((m) => sorties.get(m.nom).analyses.get(c.id).valeur?.pertinent === true);
    rapport.push(`\n------------------------------------------------------------\n[${c.id}] Fiche : ${c.aliment}\nTitre : ${c.titre}\nRaison de Sonnet : ${c.raisonSonnet}\n${decisions.join('\n')}`);
    if (accepteeParUn) rapport.push(`\nRÉSUMÉ ORIGINAL :\n${c.resume}`);
  }

  rapport.push('\n\n=================== BILAN ===================');
  for (const b of bilan) {
    rapport.push(`${b.m.nom} : A acceptées ${b.acceptA}/${A.length} | B rejetées ${b.rejetB}/${B.length} | même niveau que Sonnet ${b.memeNiveau}/${A.length} | même type d'étude ${b.memeDesign}/${A.length} | illisibles ${b.illisibles} | coût ${b.cout.toFixed(3)} $`);
  }
  fs.writeFileSync('rapport-analyse.txt', rapport.join('\n'));

  console.log('\n##### Bilan #####');
  for (const b of bilan) {
    console.log(`${b.m.nom} : A acceptées ${b.acceptA}/${A.length} | B rejetées ${b.rejetB}/${B.length} | même niveau que Sonnet ${b.memeNiveau}/${A.length} | même type d'étude ${b.memeDesign}/${A.length} | illisibles ${b.illisibles} | jetons ${b.jetons.entree} en entrée, ${b.jetons.sortie} en sortie | coût ${b.cout.toFixed(3)} $`);
  }
  console.log('\nRapport complet : fichier « rapport-analyse » à télécharger en bas de la page du run. Rien n\'a été enregistré en base.');
}

main().catch((e) => { console.error('Erreur fatale :', e.message); process.exit(1); });
