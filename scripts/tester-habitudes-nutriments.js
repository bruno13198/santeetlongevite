// Test (16 déc. 2026) : Haiku 5.5 à la place de Haiku 4.5 (tri) et de Sonnet (analyse, niveau
// de preuve) pour les veilles HABITUDES et NUTRIMENTS, réunies dans un seul test.
// Les prompts sont copiés À L'IDENTIQUE de scripts/import-habitudes.js et scripts/import-nutriments.js.
// Pour chaque veille, deux groupes tirés au hasard :
//   A. études ACCEPTÉES en base (résumées et classées par Sonnet) ;
//   B. candidats REJETÉS par Sonnet (hors rejets [Haiku]), résumés relus sur Europe PMC (gratuit).
// RIEN n'est enregistré en base. Rapport complet déposé en fichier téléchargeable du run.

const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const MODELE = { id: 'claude-haiku-5-5', nom: 'Haiku 5.5', entree: 0.05, sortie: 0.25 };
const TAILLE_A = parseInt(process.env.TAILLE_A || '25', 10); // par veille
const TAILLE_B = parseInt(process.env.TAILLE_B || '15', 10); // par veille
const RESUMES_AFFICHES = 10; // résumés montrés en entier dans le rapport, par veille
const URL_BATCHES = 'https://api.anthropic.com/v1/messages/batches';

function pause(ms) { return new Promise((r) => setTimeout(r, ms)); }
function melanger(liste) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

// ----- Copie exacte des prompts de scripts/import-habitudes.js -----
const H = (function () {
function extraireJSON(texte) {
  const nettoye = texte.replace(/```json|```/g, '').trim();
  const match = nettoye.match(/\{[\s\S]*\}/);
  return { nettoye, objet: JSON.parse(match ? match[0] : nettoye) };
}
function promptTri(titreOriginal, abstractOriginal, nomHabitude) {
  return `Tu fais un PREMIER TRI RAPIDE d'études scientifiques pour une fiche sur l'habitude alimentaire (régime, pratique ou pattern alimentaire) : ${nomHabitude}

Titre : ${titreOriginal}
Résumé : ${abstractOriginal}

Réponds "false" UNIQUEMENT si l'étude est CLAIREMENT dans l'un de ces cas :
- elle porte uniquement sur des animaux, des cellules, des tissus isolés ou des modèles in vitro/in silico, sans aucun sujet humain ;
- le terme de recherche est un homonyme ou une confusion (autre sens du mot : technique chirurgicale ou nom de lieu sans rapport avec l'alimentation, alimentation d'animaux ou d'espèces anciennes étudiée en archéologie ou en biologie, jeûne imposé avant une intervention médicale ou utilisé comme test diagnostique...) ;
- l'habitude alimentaire n'a aucun rapport réel avec le sujet de l'étude (absente, ou mentionnée seulement en passant) ;
- l'étude porte sur l'élevage, l'alimentation animale, l'agronomie ou un procédé industriel ;
- il s'agit d'un protocole sans résultats, d'une notice de rétractation, d'un éditorial, d'un commentaire ou d'une lettre ;
- elle développe ou valide une méthode d'analyse, un questionnaire ou un outil de mesure ;
- cette habitude n'est qu'un facteur parmi d'autres (score de mode de vie, plusieurs régimes ou comportements étudiés ensemble), ou seulement le cadre commun à tous les groupes d'un essai qui teste en réalité autre chose (un complément, un aliment, un médicament) ; exception : une méta-analyse ou une revue systématique qui compare plusieurs régimes et rapporte un résultat propre à cette habitude n'est pas concernée ;
- Il s'agit d'un article de méthode (mise au point d'instruments génétiques, de modèles statistiques, de questionnaires ou d'outils de mesure) dont l'objet n'est pas l'effet de cette habitude sur la santé.
- elle porte uniquement sur les déterminants, les connaissances, les perceptions, les obstacles ou l'adhésion à cette habitude, sans mesurer de résultat de santé ;
- elle porte sur la composition, l'étiquetage ou la contamination des aliments, sans effet de santé mesuré chez des personnes.

Dans TOUS les autres cas, y compris en cas de doute, réponds "true" : une analyse plus fine sera faite ensuite.
Une étude chez l'humain qui ne trouve AUCUN effet ou AUCUNE association avec cette habitude est un résultat valable : réponds "true".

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

function promptAnalyse(titreOriginal, abstractOriginal, nomHabitude) {
  return `Tu es un rédacteur scientifique qui vulgarise des études de nutrition/santé pour un site grand public francophone.
 
Cette étude a été trouvée en recherchant des publications sur l'habitude alimentaire suivante : ${nomHabitude}
 
Titre original : ${titreOriginal}
Résumé original (anglais) : ${abstractOriginal}
 
Étape 1 — Vérifie le SUJET :
L'étude teste-t-elle vraiment et spécifiquement ce régime/pattern alimentaire (« ${nomHabitude} »), pas juste une mention en passant ou une comparaison lointaine ? Si l'étude porte sur un sujet différent qui a seulement été indexé sous ce terme par erreur ou de façon marginale, réponds "false".
 
Étape 2 — Évalue la pertinence humaine :
Cette étude mesure-t-elle un EFFET, un BÉNÉFICE ou une ASSOCIATION (sur la santé, une maladie, un marqueur biologique...) directement chez des sujets HUMAINS suivant ce régime ou y adhérant plus ou moins, ou via une méta-analyse/revue qui synthétise de tels résultats humains ?
Les études observationnelles (cohortes prospectives, études cas-témoins) mesurant l'adhésion à ce régime et son association avec la santé SONT pertinentes, au même titre que les essais cliniques et les méta-analyses.
Un résultat de santé désigne : une maladie ou son risque, des symptômes, un marqueur biologique, la mortalité, le poids ou la composition corporelle, la fonction cognitive ou la santé mentale, les performances cognitives ou scolaires.
Réponds "false" dans les cas suivants :
- L'étude porte uniquement sur des animaux ou des cellules en laboratoire, sans effet mesuré chez l'humain.
- L'étude décrit seulement la composition du régime, sans mesurer d'effet ou d'association de santé concret chez l'humain. Exception : une revue narrative ou mécanistique consacrée à cette habitude et à ses effets sur la santé (y compris si elle s'appuie surtout sur des données animales ou cellulaires) EST pertinente ; elle sera classée à part, au niveau de preuve le plus bas.
- Le critère étudié est l'adhésion au régime elle-même (niveau d'adhésion, ses déterminants, préférences, connaissances, ou efficacité d'une intervention pour faire adopter le régime), sans résultat de santé mesuré en lien avec ce régime.
- L'étude valide un outil de mesure, un questionnaire ou une méthode d'évaluation alimentaire.
- Le régime n'est qu'une variable d'ajustement, un indice parmi plusieurs autres, ou une composante d'une intervention multiple dont l'effet propre n'est pas isolé.
- Cette habitude n'est pas l'exposition principale de l'étude : étude sur de nombreux comportements ou facteurs de mode de vie (sommeil, tabac, activité physique, écrans...) ou sur plusieurs habitudes alimentaires à la fois, où celle-ci n'est qu'un élément parmi d'autres, même si une association chiffrée la concernant est rapportée. Elle n'est pertinente que si cette habitude est explicitement au centre de la question de recherche, par exemple nommée dans le titre ou dans l'objectif principal. Exception : une méta-analyse ou une revue systématique qui compare plusieurs régimes ou interventions et rapporte un résultat propre à « ${nomHabitude} » est pertinente, même si cette habitude n'est pas nommée dans le titre.
- Il s'agit d'un consensus d'experts (Delphi), d'une étude de perceptions ou d'opinions, d'un éditorial, d'un commentaire, d'une lettre ou d'un protocole d'étude sans résultats.
- Tout autre sujet hors nutrition/santé humaine.
 
Étape 3 — Si et seulement si pertinente sur les deux points ci-dessus, rédige les résumés en français.
 
Réponds UNIQUEMENT avec un objet JSON valide (rien avant, rien après), au format EXACT suivant. N'utilise JAMAIS de guillemets doubles (") à l'intérieur des textes — utilise des guillemets français « » ou des apostrophes si besoin. N'utilise JAMAIS de retour à la ligne à l'intérieur des valeurs texte.
 
Si l'étude N'EST PAS pertinente :
{
  "pertinent": false,
  "raison": "courte explication en français (une phrase)"
}
 
Si l'étude EST pertinente :
{
  "pertinent": true,
  "titre_traduit": "traduction française naturelle du titre",
  "resume_simplifie": "un résumé très simple et accessible en français (80-120 mots), sans jargon",
  "resume_reformule": "une reformulation plus détaillée en français (100-150 mots), qui garde davantage de nuance scientifique"
}
 
Règles importantes :
- Ne jamais transformer une corrélation en causalité si l'étude ne le permet pas (en particulier pour les études observationnelles)
- Rester factuel, ne pas exagérer les conclusions
- Reprendre les chiffres exactement tels qu’ils figurent dans le résumé original (effectifs, durées, doses, pourcentages, risques relatifs…), sans arrondir ni approximer (jamais « environ », « près de », « un tiers ») ; ne jamais inventer un chiffre absent du résumé.
- Dans le résumé simplifié, exprimer ces chiffres exacts en mots simples (par exemple « 18 % de risque en moins » pour un risque relatif de 0,82), sans intervalle de confiance ni valeur p.
- Dans le résumé reformulé, donner les chiffres complets (risque relatif ou différence, intervalle de confiance, valeur p) quand ils figurent dans le résumé original.
- Varier le style et la structure des phrases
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
  return { promptTri, interpreterTri, promptAnalyse, interpreterAnalyse, promptClassement, interpreterClassement };
})();

// ----- Copie exacte des prompts de scripts/import-nutriments.js -----
const N = (function () {
const LIBELLES_CATEGORIE = {
  nutriment: 'le nutriment',
  complement: 'le complément alimentaire',
  plante: 'la plante (prise en complément ou en extrait)',
};

// 27 nov. 2026 : un taux sanguin ou tissulaire relié à un résultat de santé compte comme mesure
// de l'exposition, SAUF pour ces fiches (littérature sur le statut sanguin très abondante :
// volume à mesurer avant de les inclure). Liste modifiable : ajouter ou retirer un slug suffit.
const NUTRIMENTS_SANS_TAUX_SANGUIN = ['vitamine-d', 'fer', 'vitamine-b9', 'vitamine-b12'];

function tauxSanguinExclu(nutriment) {
  return NUTRIMENTS_SANS_TAUX_SANGUIN.includes(nutriment.slug);
}

function libelleSujet(nutriment) {
  return `${LIBELLES_CATEGORIE[nutriment.categorie] || 'le nutriment'} : ${nutriment.nom}`;
}
function extraireJSON(texte) {
  const nettoye = texte.replace(/```json|```/g, '').trim();
  const match = nettoye.match(/\{[\s\S]*\}/);
  return { nettoye, objet: JSON.parse(match ? match[0] : nettoye) };
}
function promptTri(titreOriginal, abstractOriginal, nutriment) {
  return `Tu fais un PREMIER TRI RAPIDE d'études scientifiques pour une fiche sur ${libelleSujet(nutriment)}

Titre : ${titreOriginal}
Résumé : ${abstractOriginal}

Réponds "false" UNIQUEMENT si l'étude est CLAIREMENT dans l'un de ces cas :
- elle porte uniquement sur des animaux, des cellules, des tissus isolés ou des modèles in vitro/in silico, sans aucun sujet humain ;
- le terme de recherche est un homonyme ou désigne un autre usage que sa consommation : réactif ou outil de laboratoire (marquage à la biotine, acide ascorbique utilisé comme réactif...), médicament qui s'oppose à ce nutriment (anti-vitamine K), récepteur ou voie biologique étudiés pour eux-mêmes (récepteur des folates pour cibler un cancer, NAD en biologie cellulaire), traitement non nutritionnel (riboflavine pour la cornée), autre sens du mot ;
- le produit est uniquement appliqué sur la peau, les yeux ou les muqueuses, inhalé, injecté ou perfusé, sans aucune prise par la bouche ;
- ce sujet n'a aucun rapport réel avec l'étude (absent, ou mentionné seulement en passant) ;
- l'étude porte sur l'élevage, l'alimentation animale, l'agronomie, un procédé industriel ou la formulation d'un produit ;
- il s'agit d'un protocole sans résultats, d'une notice de rétractation, d'un éditorial, d'un commentaire ou d'une lettre ;
- elle développe ou valide une méthode d'analyse, un questionnaire ou un outil de mesure ;
- ce sujet n'est qu'un ingrédient parmi beaucoup d'autres (produit à nombreux ingrédients, score alimentaire, nombreux nutriments étudiés ensemble) sans effet propre isolé ; une association de 2 ou 3 ingrédients bien identifiés (par exemple vitamine D et calcium) reste pertinente ;
- elle porte uniquement sur la fréquence d'utilisation, les ventes, les connaissances ou les perceptions, sans mesurer de résultat de santé ;
- elle porte sur la composition, le dosage, l'étiquetage ou la contamination de produits, sans effet de santé observé chez des personnes${tauxSanguinExclu(nutriment)
    ? " ;\n- elle mesure uniquement un taux sanguin, un statut ou une carence, sans mesurer d'apport alimentaire ni de supplémentation."
    : '.'}

Dans TOUS les autres cas, y compris en cas de doute, réponds "true" : une analyse plus fine sera faite ensuite.
Une étude chez l'humain qui ne trouve AUCUN effet est un résultat valable : réponds "true".
Un effet indésirable, une intoxication ou une interaction observés chez l'humain sont pertinents : réponds "true".${tauxSanguinExclu(nutriment)
    ? ''
    : "\nUn taux de ce nutriment mesuré dans le sang ou les tissus (plasma, sérum, globules rouges, indice oméga-3…) et relié à un résultat de santé chez l'humain compte comme une exposition : réponds \"true\"."}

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

function promptAnalyse(titreOriginal, abstractOriginal, nutriment) {
  return `Tu es un rédacteur scientifique qui vulgarise des études de nutrition/santé pour un site grand public francophone.

Cette étude a été trouvée en recherchant des publications sur ${libelleSujet(nutriment)}

Titre original : ${titreOriginal}
Résumé original (anglais) : ${abstractOriginal}

Étape 1 — Vérifie le SUJET :
L'étude porte-t-elle vraiment et spécifiquement sur « ${nutriment.nom} » consommé par la bouche, que ce soit par l'alimentation, sous forme de complément ou d'extrait ? Si le terme désigne autre chose (réactif de laboratoire, médicament antagoniste, récepteur ou voie biologique étudiés pour eux-mêmes, traitement non nutritionnel, homonyme) ou si le sujet n'est mentionné qu'en passant, réponds "false".

Étape 2 — Évalue la pertinence humaine :
Cette étude mesure-t-elle un EFFET, un BÉNÉFICE, un RISQUE ou une ASSOCIATION (sur la santé, une maladie, un marqueur biologique, les performances physiques...) chez des sujets HUMAINS qui consomment ou prennent ce produit, ou via une méta-analyse ou une revue qui synthétise de tels résultats humains ?
Sont pertinents :
- les essais cliniques, méta-analyses et revues systématiques ;
- les études observationnelles (cohortes, cas-témoins) reliant l'apport alimentaire ou la prise de complément à un résultat de santé ;
- les effets indésirables, intoxications et interactions observés chez l'humain ;${tauxSanguinExclu(nutriment)
    ? ''
    : "\n- les études qui relient un taux de ce nutriment mesuré dans le sang ou les tissus (plasma, sérum, globules rouges, indice oméga-3…) à un résultat de santé chez l'humain : ce taux compte comme mesure de l'exposition, au même titre qu'un apport alimentaire ou une supplémentation ;"}
- une revue narrative ou mécanistique consacrée à ce sujet et à ses effets sur la santé (même fondée surtout sur des données animales ou cellulaires) : elle sera classée à part, au niveau de preuve le plus bas.
Un résultat de santé désigne : une maladie ou son risque, des symptômes, un marqueur biologique, la mortalité, le poids ou la composition corporelle, la fonction cognitive ou la santé mentale, les performances physiques, cognitives ou scolaires.
Réponds "false" dans les cas suivants :
- L'étude porte uniquement sur des animaux ou des cellules en laboratoire, sans effet mesuré chez l'humain (hors revue consacrée au sujet, voir ci-dessus).
- Le produit est uniquement appliqué sur la peau, les yeux ou les muqueuses, inhalé, injecté ou perfusé, sans prise par la bouche.
${tauxSanguinExclu(nutriment)
    ? "- L'étude mesure uniquement un taux sanguin, un statut ou une carence, sans mesurer l'apport alimentaire ni une supplémentation.\n"
    : ''}- Ce sujet n'est qu'un ingrédient parmi beaucoup d'autres (produit à nombreux ingrédients, score alimentaire, nombreux nutriments étudiés ensemble) et son effet propre n'est pas isolé. Une association de 2 ou 3 ingrédients bien identifiés, dont celui-ci (par exemple vitamine D et calcium), reste pertinente.
- Ce sujet n'est pas l'exposition principale de l'étude : revue ou étude portant sur de nombreux compléments, plantes ou nutriments à la fois, sur les facteurs de risque d'une maladie, ou sur les apports en nutriments en général, même si un résultat chiffré pour ce sujet y figure parmi d'autres. Une telle étude n'est pertinente que si ce sujet est explicitement au centre de la question de recherche, par exemple nommé dans le titre ou dans l'objectif principal. Exception : une méta-analyse ou une revue systématique qui compare plusieurs compléments, nutriments ou interventions et rapporte un résultat propre à « ${nutriment.nom} » est pertinente, même si ce sujet n'est pas nommé dans le titre.
- Le produit sert seulement d'outil d'étude (sonde pour tester une enzyme ou un transporteur, stimulus expérimental pour provoquer une réponse) ou il s'agit d'un article de méthode (instruments génétiques, modèles statistiques, stratégie d'échantillonnage), sans que l'objet soit son effet sur la santé. Une étude d'interaction entre ce produit et un médicament reste pertinente.
- L'étude porte uniquement sur la fréquence d'utilisation, les ventes, les connaissances, les perceptions ou les déterminants de la consommation, sans résultat de santé.
- L'étude décrit seulement la composition, le dosage, l'étiquetage, la qualité ou la contamination de produits, sans effet de santé observé chez des personnes.
- L'étude valide un outil de mesure, un questionnaire ou une méthode d'analyse.
- Il s'agit d'un consensus d'experts (Delphi), d'un éditorial, d'un commentaire, d'une lettre ou d'un protocole d'étude sans résultats.
- Tout autre sujet hors nutrition/santé humaine.

Étape 3 — Si et seulement si pertinente sur les deux points ci-dessus, rédige les résumés en français.

Réponds UNIQUEMENT avec un objet JSON valide (rien avant, rien après), au format EXACT suivant. N'utilise JAMAIS de guillemets doubles (") à l'intérieur des textes — utilise des guillemets français « » ou des apostrophes si besoin. N'utilise JAMAIS de retour à la ligne à l'intérieur des valeurs texte.

Si l'étude N'EST PAS pertinente :
{
  "pertinent": false,
  "raison": "courte explication en français (une phrase)"
}

Si l'étude EST pertinente :
{
  "pertinent": true,
  "titre_traduit": "traduction française naturelle du titre",
  "resume_simplifie": "un résumé très simple et accessible en français (80-120 mots), sans jargon",
  "resume_reformule": "une reformulation plus détaillée en français (100-150 mots), qui garde davantage de nuance scientifique"
}

Règles importantes :
- Ne jamais transformer une corrélation en causalité si l'étude ne le permet pas (en particulier pour les études observationnelles)
- Préciser s'il s'agit d'un apport par l'alimentation, d'un complément ou d'un extrait, et la dose quand elle est indiquée
- Rester factuel, ne pas exagérer les conclusions
- Reprendre les chiffres exactement tels qu’ils figurent dans le résumé original (effectifs, durées, doses, pourcentages, risques relatifs…), sans arrondir ni approximer (jamais « environ », « près de », « un tiers ») ; ne jamais inventer un chiffre absent du résumé.
- Dans le résumé simplifié, exprimer ces chiffres exacts en mots simples (par exemple « 18 % de risque en moins » pour un risque relatif de 0,82), sans intervalle de confiance ni valeur p.
- Dans le résumé reformulé, donner les chiffres complets (risque relatif ou différence, intervalle de confiance, valeur p) quand ils figurent dans le résumé original.
- Varier le style et la structure des phrases
- Rédiger uniquement en français`;
}

function interpreterAnalyse(texte) {
  const objet = extraireJSON(texte).objet;
  if (typeof objet.pertinent !== 'boolean') throw new Error('champ pertinent absent');
  return objet;
}

// Niveau de preuve selon l'échelle d'Oxford (CEBM 2011), étude par étude.
// Évalué à partir du titre et du résumé uniquement.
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
  return `Tu es un méthodologiste en médecine fondée sur les preuves. Classe l'étude ci-dessous selon l'échelle des niveaux de preuve d'Oxford (CEBM 2011), pour la question « ce nutriment, ce complément ou cette plante a-t-il cet effet sur la santé ? ». Base-toi uniquement sur le titre et le résumé.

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
  return { promptTri, interpreterTri, promptAnalyse, interpreterAnalyse, promptClassement, interpreterClassement };
})();

// ----- Fin des copies -----

// Description des deux veilles : tables et façon de passer le sujet aux prompts.
const VEILLES = [
  {
    nom: 'HABITUDES', p: H, table: 'habitudes_alimentaires', liens: 'habitudes_etudes', cle: 'habitude_id',
    rejets: 'candidats_rejetes_habitudes', colonnes: 'id, nom',
    sujet: (s) => s.nom, libelle: (s) => s.nom,
  },
  {
    nom: 'NUTRIMENTS', p: N, table: 'nutriments', liens: 'nutriments_etudes', cle: 'nutriment_id',
    rejets: 'candidats_rejetes_nutriments', colonnes: 'id, slug, nom, categorie',
    sujet: (s) => s, libelle: (s) => s.nom,
  },
];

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

async function sujets(v) {
  const { data, error } = await supabase.from(v.table).select(v.colonnes).range(0, 1999);
  if (error) throw new Error(error.message);
  return new Map(data.map((s) => [s.id, s]));
}

async function groupeA(v, tous) {
  const depuis = new Date(Date.now() - 60 * 86400000).toISOString();
  const { data: etudes, error } = await supabase
    .from('etudes')
    .select('id, titre_original, resume_original, resume_simplifie, resume_reformule, niveau_preuve, design_etude')
    .gte('created_at', depuis).not('niveau_preuve', 'is', null).range(0, 4999);
  if (error) throw new Error(error.message);
  const parId = new Map(etudes.filter((e) => e.resume_original && e.resume_simplifie).map((e) => [e.id, e]));
  const ids = melanger([...parId.keys()]);
  const liens = [];
  for (let i = 0; i < ids.length && liens.length < TAILLE_A * 3; i += 200) {
    const { data, error: e2 } = await supabase.from(v.liens).select(`${v.cle}, etude_id`).in('etude_id', ids.slice(i, i + 200));
    if (e2) throw new Error(e2.message);
    liens.push(...data);
  }
  const vus = new Set();
  const cas = [];
  for (const l of melanger(liens)) {
    if (cas.length >= TAILLE_A) break;
    if (vus.has(l.etude_id) || !tous.has(l[v.cle])) continue;
    vus.add(l.etude_id);
    const e = parId.get(l.etude_id);
    cas.push({
      id: `${v.nom[0]}a${cas.length}`, sujet: tous.get(l[v.cle]), titre: e.titre_original, resume: e.resume_original,
      sonnet: { simplifie: e.resume_simplifie, reformule: e.resume_reformule, niveau: e.niveau_preuve, design: e.design_etude },
    });
  }
  return cas;
}

async function groupeB(v, tous) {
  const { data: rejets, error } = await supabase
    .from(v.rejets).select(`${v.cle}, source_id, titre_original, raison`)
    .not('raison', 'is', null).not('raison', 'ilike', '[Haiku]%').range(0, 4999);
  if (error) throw new Error(error.message);
  const cas = [];
  for (const r of melanger(rejets).slice(0, TAILLE_B + 40)) {
    if (cas.length >= TAILLE_B) break;
    if (!tous.has(r[v.cle])) continue;
    try {
      const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`EXT_ID:${r.source_id} AND SRC:MED`)}&resultType=core&format=json`;
      const d = await (await fetch(url, { signal: AbortSignal.timeout(30000) })).json();
      const art = d.resultList?.result?.[0];
      if (art && art.abstractText) cas.push({ id: `${v.nom[0]}b${cas.length}`, sujet: tous.get(r[v.cle]), titre: art.title || r.titre_original, resume: art.abstractText, raisonSonnet: r.raison });
    } catch (e) { /* résumé introuvable : cas ignoré */ }
    await pause(200);
  }
  return cas;
}

function decision(c) {
  const t = c.tri.illisible ? `tri illisible (${c.tri.brut})` : c.tri.valeur.pertinent ? 'tri : gardée' : `tri : ÉCARTÉE (${c.tri.valeur.raison})`;
  const a = c.ana.illisible ? `analyse illisible (${c.ana.brut})` : c.ana.valeur.pertinent ? 'analyse : ACCEPTÉE' : `analyse : REJETÉE (${c.ana.valeur.raison})`;
  return `${t}\n${a}`;
}

async function main() {
  console.log('Test habitudes et nutriments : Haiku 5.5 pour le tri, l\'analyse et le niveau de preuve, mêmes prompts que la production. Rien ne sera enregistré.\n');
  const groupes = [];
  for (const v of VEILLES) {
    const tous = await sujets(v);
    const A = await groupeA(v, tous);
    const B = await groupeB(v, tous);
    console.log(`${v.nom} : groupe A (acceptées par Sonnet) ${A.length} cas, groupe B (rejetées par Sonnet) ${B.length} cas.`);
    groupes.push({ v, A, B });
  }

  const requetes = [];
  for (const { v, A, B } of groupes) {
    for (const c of [...A, ...B]) {
      requetes.push({ id: `tri-${c.id}`, maxTokens: 2000, prompt: v.p.promptTri(c.titre, c.resume, v.sujet(c.sujet)) });
      requetes.push({ id: `ana-${c.id}`, maxTokens: 8000, prompt: v.p.promptAnalyse(c.titre, c.resume, v.sujet(c.sujet)) });
    }
    for (const c of A) requetes.push({ id: `pre-${c.id}`, maxTokens: 4000, prompt: v.p.promptClassement(c.titre, c.resume) });
  }
  const { resultats, jetons } = await lot(requetes);

  const rapport = ['RAPPORT DU TEST HABITUDES ET NUTRIMENTS (rien n\'a été enregistré en base)'];
  const bilans = [];
  for (const { v, A, B } of groupes) {
    for (const c of [...A, ...B]) {
      c.tri = lire(resultats.get(`tri-${c.id}`), v.p.interpreterTri);
      c.ana = lire(resultats.get(`ana-${c.id}`), v.p.interpreterAnalyse);
      // Comme en production : le tri écarte, sinon l'analyse tranche (tri illisible = l'étude passe).
      c.retenue = !(c.tri.valeur && c.tri.valeur.pertinent === false) && c.ana.valeur?.pertinent === true;
    }
    for (const c of A) c.pre = lire(resultats.get(`pre-${c.id}`), v.p.interpreterClassement);

    rapport.push(`\n\n#################### ${v.nom} ####################`);
    rapport.push(`\n=================== GROUPE A : études ACCEPTÉES par Sonnet ===================`);
    A.forEach((c, i) => {
      const niveau = c.pre.illisible ? `classement illisible : ${c.pre.brut}` : `niveau ${c.pre.valeur.niveau} — ${c.pre.valeur.design}${c.pre.valeur.ajustement ? ` (${c.pre.valeur.ajustement})` : ''}`;
      const ecart = c.pre.valeur && c.pre.valeur.niveau !== c.sonnet.niveau ? '  *** NIVEAU DIFFÉRENT ***' : '';
      rapport.push(`\n------------------------------------------------------------\n[${c.id}] ${c.retenue ? 'GARDÉE' : '*** PERDUE ***'} — Fiche : ${v.libelle(c.sujet)}\nTitre : ${c.titre}\n${decision(c)}\nSonnet : niveau ${c.sonnet.niveau} — ${c.sonnet.design}\nHaiku 5.5 : ${niveau}${ecart}`);
      if (!c.retenue || ecart || i < RESUMES_AFFICHES) rapport.push(`\nRÉSUMÉ ORIGINAL :\n${c.resume}`);
      if (c.retenue && i < RESUMES_AFFICHES) {
        rapport.push(`\nSONNET (en base)\n  Simplifié : ${c.sonnet.simplifie}\n  Reformulé : ${c.sonnet.reformule}`);
        rapport.push(`HAIKU 5.5\n  Titre traduit : ${c.ana.valeur.titre_traduit}\n  Simplifié : ${c.ana.valeur.resume_simplifie}\n  Reformulé : ${c.ana.valeur.resume_reformule}`);
      }
    });
    rapport.push(`\n\n=================== GROUPE B : études REJETÉES par Sonnet ===================`);
    for (const c of B) {
      rapport.push(`\n------------------------------------------------------------\n[${c.id}] ${c.retenue ? '*** ACCEPTÉE ***' : 'rejetée'} — Fiche : ${v.libelle(c.sujet)}\nTitre : ${c.titre}\nRaison de Sonnet : ${c.raisonSonnet}\n${decision(c)}`);
      if (c.retenue) rapport.push(`RÉSUMÉ ORIGINAL :\n${c.resume}`);
    }
    const illisibles = [...A, ...B].filter((c) => c.tri.illisible || c.ana.illisible).length + A.filter((c) => c.pre.illisible).length;
    bilans.push(`${v.nom} : A gardées ${A.filter((c) => c.retenue).length}/${A.length} (dont écartées dès le tri : ${A.filter((c) => c.tri.valeur?.pertinent === false).length}) | B rejetées ${B.filter((c) => !c.retenue).length}/${B.length} | même niveau que Sonnet ${A.filter((c) => c.pre.valeur?.niveau === c.sonnet.niveau).length}/${A.length} | illisibles ${illisibles}`);
  }
  const cout = (jetons.entree * MODELE.entree + jetons.sortie * MODELE.sortie) / 1e6;
  bilans.push(`Total : jetons ${jetons.entree} en entrée, ${jetons.sortie} en sortie | coût ${cout.toFixed(3)} $`);
  rapport.push(`\n\n=================== BILAN ===================\n${bilans.join('\n')}`);
  fs.writeFileSync('rapport-habitudes-nutriments.txt', rapport.join('\n'));
  console.log(`\n##### Bilan #####\n${bilans.join('\n')}\n\nRapport complet : fichier « rapport-habitudes-nutriments » à télécharger en bas de la page du run. Rien n'a été enregistré en base.`);
}

main().catch((e) => { console.error('Erreur fatale :', e.message); process.exit(1); });
