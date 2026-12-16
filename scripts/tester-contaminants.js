// Test ciblé (16 déc. 2026) : fiches de contaminants et d'additifs, avec la règle d'exposition
// validée par Bruno (lien avec l'alimentation, le régime alimentaire, un aliment ou l'eau).
// Modèle testé : Haiku 5.5, pour le tri ET l'analyse (prompts de production + règle d'exposition,
// qui ne s'ajoute qu'aux fiches des catégories « Contaminants alimentaires » et « Additifs alimentaires »).
// Deux groupes, tirés au hasard sur ces fiches :
//   A. études ACCEPTÉES en base (par Sonnet) ;
//   B. candidats REJETÉS par Sonnet (hors rejets [Haiku]), résumés relus sur Europe PMC (gratuit).
// Le niveau de preuve n'est pas retesté (déjà validé). RIEN n'est enregistré en base.

const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const MODELE = { id: 'claude-haiku-5-5', nom: 'Haiku 5.5', entree: 0.05, sortie: 0.25 };
const TAILLE_A = parseInt(process.env.TAILLE_A || '40', 10);
const TAILLE_B = parseInt(process.env.TAILLE_B || '20', 10);
const URL_BATCHES = 'https://api.anthropic.com/v1/messages/batches';

function pause(ms) { return new Promise((r) => setTimeout(r, ms)); }
function melanger(liste) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

// ----- Prompts de scripts/import-etudes.js, avec la règle d'exposition -----
function extraireJSON(texte) {
  const nettoye = texte.replace(/```json|```/g, '').trim();
  const match = nettoye.match(/\{[\s\S]*\}/);
  return { nettoye, objet: JSON.parse(match ? match[0] : nettoye) };
}
// 16 déc. 2026 : règle d'exposition propre aux fiches de contaminants et d'additifs
// (catégories ci-dessous). Les autres fiches gardent exactement les mêmes prompts.
const CATEGORIES_EXPOSITION = ['Contaminants alimentaires', 'Additifs alimentaires'];
const MENTION_ALIMENTATION = "l'alimentation, le régime alimentaire, un aliment ou l'eau de boisson";

function regleExpositionTri(categorie) {
  if (!CATEGORIES_EXPOSITION.includes(categorie)) return '';
  return `
Cette fiche porte sur un contaminant, un additif ou un agent infectieux. N'entre dans aucun des cas ci-dessus, et appelle donc la réponse "true" :
- si la fiche porte sur un agent infectieux (bactérie, virus, parasite) ou sur la maladie qu'il provoque : toute étude sur cette infection chez l'humain, même si le résumé ne mentionne aucun aliment ;
- si la fiche porte sur une substance chimique ou un additif : une étude qui mesure l'exposition de personnes à cette substance (y compris par un dosage dans le sang, l'urine, les cheveux ou le lait maternel) et dont le résumé mentionne ${MENTION_ALIMENTATION}.
`;
}

function regleExpositionAnalyse(categorie, nomAliment) {
  if (!CATEGORIES_EXPOSITION.includes(categorie)) return '';
  return `
- EXCEPTION propre à cette fiche, qui porte sur un contaminant, un additif ou un agent infectieux. Elle l'emporte sur toutes les autres règles de cette étape :
  • si « ${nomAliment} » est un agent infectieux (bactérie, virus, parasite) ou la maladie qu'il provoque : l'étude EST pertinente dès qu'elle porte sur cette infection chez l'humain (cas, épidémie, fréquence, diagnostic, traitement, sources de contamination), même si le résumé ne mentionne aucun aliment ;
  • si « ${nomAliment} » est une substance chimique ou un additif : l'étude EST pertinente si elle porte sur l'exposition de personnes à cette substance et si le résumé mentionne ${MENTION_ALIMENTATION}, même en passant. Une mesure de l'exposition dans le corps (sang, urine, cheveux, lait maternel…) suffit alors, même sans effet de santé mesuré. Elle n'est pas pertinente si le résumé ne mentionne jamais ${MENTION_ALIMENTATION}.`;
}

function promptTri(titreOriginal, abstractOriginal, nomAliment, categorie) {
  return `Tu fais un PREMIER TRI RAPIDE d'études scientifiques pour une fiche sur l'aliment : ${nomAliment}

Titre : ${titreOriginal}
Résumé : ${abstractOriginal}

Réponds "false" UNIQUEMENT si l'étude est CLAIREMENT dans l'un de ces cas :
- elle porte uniquement sur des animaux, des cellules ou des modèles in vitro/in silico, sans aucun sujet humain ;
- le terme de recherche est un homonyme ou une confusion (autre sens du mot, autre espèce, nom d'un appareil, d'une marque, d'une enzyme, d'une molécule sans rapport...) ;
- l'aliment n'a aucun rapport réel avec le sujet de l'étude (absent, ou mentionné seulement en passant) ;
- l'étude porte sur de l'agronomie, de la génétique végétale, de l'élevage, de l'alimentation animale, un procédé industriel ou un matériau, sans consommation humaine ;
- toutes les interventions étudiées sont explicitement appliquées sur la peau, les muqueuses ou en cosmétique (crème, gel, pansement, bain de bouche…), et le résumé ne mentionne aucune prise orale. Une maladie de peau ne suffit pas : si la voie d'administration n'est pas précisée, ou si une prise orale est mentionnée, réponds "true" ;
- il s'agit d'un protocole sans résultats ou d'une notice de rétractation ;
- elle mesure seulement une contamination de l'aliment (bactéries, résistance aux antibiotiques, virus, parasites, métaux, pesticides, mycotoxines, microplastiques), éventuellement avec un calcul de risque théorique, sans aucun effet de santé observé chez des personnes ;
- elle porte sur la formulation, la texture, la conservation, les propriétés physico-chimiques ou l'analyse sensorielle d'un produit, sans effet de santé mesuré chez des personnes ; ou c'est une revue consacrée surtout à la composition, la production, la transformation ou la valorisation de coproduits d'un aliment, qui ne cite des bienfaits pour la santé que de façon générale ;
- c'est une enquête sur les achats, les connaissances, les attitudes ou la fréquence de consommation, sans lien mesuré avec un effet de santé ;
- elle développe ou valide une méthode d'analyse, de dosage, de détection ou d'authentification.
${regleExpositionTri(categorie)}
Dans TOUS les autres cas, y compris en cas de doute, réponds "true" : une analyse plus fine sera faite ensuite.
Une étude chez l'humain qui ne trouve AUCUN effet ou AUCUNE association avec l'aliment est un résultat valable : réponds "true".

Réponds UNIQUEMENT avec un objet JSON, rien avant, rien après :
{"pertinent": true}
ou
{"pertinent": false, "raison": "une phrase courte en français"}`;
}

function interpreterTri(texte) {
  const { objet } = extraireJSON(texte);
  if (objet.pertinent === false) {
    return { pertinent: false, raison: objet.raison || 'hors sujet' };
  }
  return { pertinent: true };
}

function promptAnalyse(titreOriginal, abstractOriginal, nomAliment, categorie) {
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
- L'étude porte sur un micro-organisme, une toxine, un contaminant ou un procédé industriel lié à l'aliment, sans aucun cas de maladie ni effet de santé observé chez des personnes (ex : la biosynthèse d'un champignon d'affinage, la prévalence d'une bactérie dans l'aliment, un procédé de fabrication).${regleExpositionAnalyse(categorie, nomAliment)}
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

// ----- Fin des prompts -----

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

// Un lot, sans paramètre temperature (comme la production).
async function lot(requetes) {
  const res = await appel(URL_BATCHES, {
    method: 'POST', headers: entetes(),
    body: JSON.stringify({ requests: requetes.map((r) => ({ custom_id: r.id, params: { model: MODELE.id, max_tokens: r.maxTokens, messages: [{ role: 'user', content: r.prompt }] } })) }),
  });
  const l = await res.json();
  console.log(`  [${MODELE.nom}] lot ${l.id} envoyé (${requetes.length} requêtes).`);
  let url = null;
  const debut = Date.now();
  while (!url) {
    if (Date.now() - debut > 120 * 60000) throw new Error('lot trop long');
    await pause(30000);
    const etat = await (await appel(`${URL_BATCHES}/${l.id}`, { method: 'GET', headers: entetes() })).json();
    if (etat.processing_status === 'ended' && etat.results_url) {
      url = etat.results_url;
      const c = etat.request_counts || {};
      console.log(`  [${MODELE.nom}] lot terminé (réussies : ${c.succeeded}, erreurs : ${c.errored}).`);
    }
  }
  const resultats = new Map();
  const jetons = { entree: 0, sortie: 0 };
  for (const ligne of (await (await appel(url, { method: 'GET', headers: entetes() })).text()).split('\n')) {
    if (!ligne.trim()) continue;
    let o; try { o = JSON.parse(ligne); } catch (e) { continue; }
    const r = o.result || {};
    if (r.type === 'succeeded') {
      resultats.set(o.custom_id, { ok: true, texte: (r.message?.content || []).map((b) => b.text || '').join(''), coupe: r.message?.stop_reason === 'max_tokens' });
      jetons.entree += r.message?.usage?.input_tokens || 0;
      jetons.sortie += r.message?.usage?.output_tokens || 0;
    } else {
      resultats.set(o.custom_id, { ok: false });
    }
  }
  return { resultats, jetons };
}

function lire(r, interpreter) {
  if (!r || !r.ok) return { illisible: true, brut: '(erreur de l\'API)' };
  try { return { valeur: interpreter(r.texte) }; }
  catch (e) { return { illisible: true, brut: `${r.coupe ? '[COUPÉE] ' : ''}${r.texte.slice(0, 300)}` }; }
}

async function fichesCiblees() {
  const { data, error } = await supabase.from('aliments').select('id, nom, categorie').in('categorie', CATEGORIES_EXPOSITION).range(0, 999);
  if (error) throw new Error(error.message);
  return new Map(data.map((a) => [a.id, a]));
}

async function groupeA(fiches) {
  const liens = [];
  const ids = [...fiches.keys()];
  for (let debut = 0; ; debut += 1000) {
    const { data, error } = await supabase.from('aliments_etudes').select('aliment_id, etude_id').in('aliment_id', ids).range(debut, debut + 999);
    if (error) throw new Error(error.message);
    liens.push(...data);
    if (data.length < 1000) break;
  }
  const choisis = [];
  const vus = new Set();
  for (const l of melanger(liens)) {
    if (choisis.length >= TAILLE_A * 2) break;
    if (vus.has(l.etude_id)) continue;
    vus.add(l.etude_id);
    choisis.push(l);
  }
  const etudes = new Map();
  for (let i = 0; i < choisis.length; i += 200) {
    const { data, error } = await supabase.from('etudes').select('id, titre_original, resume_original').in('id', choisis.slice(i, i + 200).map((l) => l.etude_id));
    if (error) throw new Error(error.message);
    for (const e of data) etudes.set(e.id, e);
  }
  const cas = [];
  for (const l of choisis) {
    if (cas.length >= TAILLE_A) break;
    const e = etudes.get(l.etude_id);
    if (!e || !e.resume_original) continue;
    const f = fiches.get(l.aliment_id);
    cas.push({ id: `a${cas.length}`, fiche: f.nom, categorie: f.categorie, titre: e.titre_original, resume: e.resume_original });
  }
  return cas;
}

async function groupeB(fiches) {
  const { data: rejets, error } = await supabase
    .from('candidats_rejetes')
    .select('aliment_id, source_id, titre_original, raison')
    .in('aliment_id', [...fiches.keys()])
    .not('raison', 'is', null)
    .not('raison', 'ilike', '[Haiku]%')
    .range(0, 4999);
  if (error) throw new Error(error.message);
  const cas = [];
  for (const r of melanger(rejets).slice(0, TAILLE_B + 40)) {
    if (cas.length >= TAILLE_B) break;
    try {
      const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`EXT_ID:${r.source_id} AND SRC:MED`)}&resultType=core&format=json`;
      const d = await (await fetch(url, { signal: AbortSignal.timeout(30000) })).json();
      const art = d.resultList?.result?.[0];
      const f = fiches.get(r.aliment_id);
      if (art && art.abstractText) cas.push({ id: `b${cas.length}`, fiche: f.nom, categorie: f.categorie, titre: art.title || r.titre_original, resume: art.abstractText, raisonSonnet: r.raison });
    } catch (e) { /* résumé introuvable : cas ignoré */ }
    await pause(200);
  }
  return cas;
}

function decrire(tri, ana) {
  const t = tri.illisible ? `tri illisible (${tri.brut})` : tri.valeur.pertinent ? 'tri : gardée' : `tri : ÉCARTÉE (${tri.valeur.raison})`;
  const a = ana.illisible ? `analyse illisible (${ana.brut})` : ana.valeur.pertinent ? 'analyse : ACCEPTÉE' : `analyse : REJETÉE (${ana.valeur.raison})`;
  return `${t}\n${a}`;
}

async function main() {
  console.log('Test ciblé contaminants et additifs : Haiku 5.5, tri et analyse avec la règle d\'exposition. Rien ne sera enregistré.\n');
  const fiches = await fichesCiblees();
  const A = await groupeA(fiches);
  const B = await groupeB(fiches);
  console.log(`${fiches.size} fiches concernées. Groupe A (acceptées par Sonnet) : ${A.length} cas. Groupe B (rejetées par Sonnet) : ${B.length} cas.\n`);

  const tous = [...A, ...B];
  const { resultats, jetons } = await lot([
    ...tous.map((c) => ({ id: `tri-${c.id}`, maxTokens: 2000, prompt: promptTri(c.titre, c.resume, c.fiche, c.categorie) })),
    ...tous.map((c) => ({ id: `ana-${c.id}`, maxTokens: 8000, prompt: promptAnalyse(c.titre, c.resume, c.fiche, c.categorie) })),
  ]);
  for (const c of tous) {
    c.tri = lire(resultats.get(`tri-${c.id}`), interpreterTri);
    c.ana = lire(resultats.get(`ana-${c.id}`), interpreterAnalyse);
    // Décision finale comme en production : le tri écarte, sinon l'analyse tranche (tri illisible = l'étude passe).
    c.retenue = !(c.tri.valeur && c.tri.valeur.pertinent === false) && c.ana.valeur?.pertinent === true;
  }

  const rapport = ['RAPPORT DU TEST CIBLÉ CONTAMINANTS ET ADDITIFS (rien n\'a été enregistré en base)\n'];
  rapport.push('=================== GROUPE A : études ACCEPTÉES par Sonnet ===================');
  for (const c of A) {
    rapport.push(`\n------------------------------------------------------------\n[${c.id}] ${c.retenue ? 'GARDÉE' : '*** PERDUE ***'} — Fiche : ${c.fiche}\nTitre : ${c.titre}\n${decrire(c.tri, c.ana)}`);
    if (!c.retenue) rapport.push(`RÉSUMÉ ORIGINAL :\n${c.resume}`);
  }
  rapport.push('\n\n=================== GROUPE B : études REJETÉES par Sonnet ===================');
  for (const c of B) {
    rapport.push(`\n------------------------------------------------------------\n[${c.id}] ${c.retenue ? '*** ACCEPTÉE ***' : 'rejetée'} — Fiche : ${c.fiche}\nTitre : ${c.titre}\nRaison de Sonnet : ${c.raisonSonnet}\n${decrire(c.tri, c.ana)}`);
    if (c.retenue) rapport.push(`RÉSUMÉ ORIGINAL :\n${c.resume}`);
  }
  const cout = (jetons.entree * MODELE.entree + jetons.sortie * MODELE.sortie) / 1e6;
  const illisibles = tous.filter((c) => c.tri.illisible || c.ana.illisible).length;
  const bilan = `Haiku 5.5 : A gardées ${A.filter((c) => c.retenue).length}/${A.length} (dont écartées dès le tri : ${A.filter((c) => c.tri.valeur?.pertinent === false).length}) | B rejetées ${B.filter((c) => !c.retenue).length}/${B.length} | illisibles ${illisibles} | jetons ${jetons.entree} en entrée, ${jetons.sortie} en sortie | coût ${cout.toFixed(3)} $`;
  rapport.push(`\n\n=================== BILAN ===================\n${bilan}`);
  fs.writeFileSync('rapport-contaminants.txt', rapport.join('\n'));
  console.log(`##### Bilan #####\n${bilan}\n\nRapport complet : fichier « rapport-contaminants » à télécharger en bas de la page du run. Rien n'a été enregistré en base.`);
}

main().catch((e) => { console.error('Erreur fatale :', e.message); process.exit(1); });
