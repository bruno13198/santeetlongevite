// Test du tri rapide (15 déc. 2026) : Haiku 4.5 (production) contre Haiku 5.5, même prompt.
// 16 déc. 2026 : Haiku 5.5 seul (Haiku 4.5 déjà testé : 200/200 gardées, 145/145 écartées).
// Haiku 5.5 réfléchit avant de répondre : avec 200 jetons sa réponse était coupée (137 illisibles).
// Il reçoit maintenant 2000 jetons.
// Le prompt promptTri et sa lecture interpreterTri sont copiés À L'IDENTIQUE de scripts/import-etudes.js.
// Deux groupes d'études :
//   A. études récentes (28 derniers jours) ACCEPTÉES sur une fiche aliment : le tri doit les garder toutes ;
//   B. candidats écartés par le tri Haiku ([Haiku] dans candidats_rejetes) : le tri devrait les écarter.
// Les résumés du groupe B sont relus sur Europe PMC (gratuit). RIEN n'est enregistré en base.

const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const TOUS_LES_MODELES = [
  { id: 'claude-haiku-5-5', nom: 'Haiku 5.5', entree: 0.05, sortie: 0.25, maxTokens: 2000 },
];
const MODELES_A_TESTER = (process.env.MODELES_A_TESTER || '5.5').split(',').map((m) => m.trim());
const MODELES = TOUS_LES_MODELES.filter((m) => MODELES_A_TESTER.some((x) => m.nom.endsWith(x)));
const TAILLE_A = parseInt(process.env.TAILLE_A || '200', 10);
const TAILLE_B = parseInt(process.env.TAILLE_B || '200', 10);
const URL_BATCHES = 'https://api.anthropic.com/v1/messages/batches';

function pause(ms) { return new Promise((r) => setTimeout(r, ms)); }
function melanger(liste) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}
function extraireJSON(texte) {
  const nettoye = texte.replace(/```json|```/g, '').trim();
  const match = nettoye.match(/\{[\s\S]*\}/);
  return { nettoye, objet: JSON.parse(match ? match[0] : nettoye) };
}

// ----- Copie exacte de scripts/import-etudes.js -----
function promptTri(titreOriginal, abstractOriginal, nomAliment) {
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

// Un lot par modèle, sans paramètre temperature (comme la production). Map id -> { ok, texte } ; jetons cumulés.
async function lot(modele, requetes) {
  const res = await appel(URL_BATCHES, {
    method: 'POST', headers: entetes(),
    body: JSON.stringify({ requests: requetes.map((r) => ({ custom_id: r.id, params: { model: modele.id, max_tokens: modele.maxTokens, messages: [{ role: 'user', content: r.prompt }] } })) }),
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
  let coupees = 0;
  for (const ligne of (await (await appel(url, { method: 'GET', headers: entetes() })).text()).split('\n')) {
    if (!ligne.trim()) continue;
    let o; try { o = JSON.parse(ligne); } catch (e) { continue; }
    const r = o.result || {};
    if (r.type === 'succeeded') {
      resultats.set(o.custom_id, { ok: true, texte: (r.message?.content || []).map((b) => b.text || '').join('') });
      if (r.message?.stop_reason === 'max_tokens') coupees++;
      jetons.entree += r.message?.usage?.input_tokens || 0;
      jetons.sortie += r.message?.usage?.output_tokens || 0;
    } else {
      resultats.set(o.custom_id, { ok: false });
      erreurs.add(r.error?.error?.message || r.type || 'inconnu');
    }
  }
  for (const m of [...erreurs].slice(0, 3)) console.log(`  [${modele.nom}] erreur de l'API : ${m}`);
  console.log(`  [${modele.nom}] réponses coupées (limite de ${modele.maxTokens} jetons atteinte) : ${coupees}`);
  return { resultats, jetons };
}

// Décision comme en production : réponse illisible ou en erreur = l'étude passe.
function decision(r) {
  if (!r || !r.ok) return { garde: true, illisible: true };
  try { const t = interpreterTri(r.texte); return { garde: t.pertinent !== false, raison: t.raison }; }
  catch (e) { return { garde: true, illisible: true }; }
}

async function groupeA() {
  const depuis = new Date(Date.now() - 28 * 86400000).toISOString();
  const { data: etudes, error } = await supabase.from('etudes').select('id, titre_original, resume_original').gte('created_at', depuis).range(0, 2999);
  if (error) throw new Error(error.message);
  const parId = new Map(etudes.filter((e) => e.resume_original).map((e) => [e.id, e]));
  const ids = [...parId.keys()];
  const liens = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error: e2 } = await supabase.from('aliments_etudes').select('aliment_id, etude_id').in('etude_id', ids.slice(i, i + 200));
    if (e2) throw new Error(e2.message);
    liens.push(...data);
  }
  const idsAliments = [...new Set(liens.map((l) => l.aliment_id))];
  const noms = new Map();
  for (let i = 0; i < idsAliments.length; i += 200) {
    const { data } = await supabase.from('aliments').select('id, nom').in('id', idsAliments.slice(i, i + 200));
    for (const a of data || []) noms.set(a.id, a.nom);
  }
  return melanger(liens).filter((l) => noms.has(l.aliment_id)).slice(0, TAILLE_A).map((l, i) => {
    const e = parId.get(l.etude_id);
    return { id: `a${i}`, aliment: noms.get(l.aliment_id), titre: e.titre_original, resume: e.resume_original };
  });
}

async function groupeB() {
  const { data: rejets, error } = await supabase.from('candidats_rejetes').select('aliment_id, source_id, titre_original, raison').ilike('raison', '[Haiku]%').range(0, 4999);
  if (error) throw new Error(error.message);
  const echantillon = melanger(rejets).slice(0, TAILLE_B + 40);
  const idsAliments = [...new Set(echantillon.map((r) => r.aliment_id))];
  const noms = new Map();
  for (let i = 0; i < idsAliments.length; i += 200) {
    const { data } = await supabase.from('aliments').select('id, nom').in('id', idsAliments.slice(i, i + 200));
    for (const a of data || []) noms.set(a.id, a.nom);
  }
  const cas = [];
  for (const r of echantillon) {
    if (cas.length >= TAILLE_B) break;
    if (!noms.has(r.aliment_id)) continue;
    try {
      const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`EXT_ID:${r.source_id} AND SRC:MED`)}&resultType=core&format=json`;
      const d = await (await fetch(url, { signal: AbortSignal.timeout(30000) })).json();
      const art = d.resultList?.result?.[0];
      if (art && art.abstractText) cas.push({ id: `b${cas.length}`, aliment: noms.get(r.aliment_id), titre: art.title || r.titre_original, resume: art.abstractText });
    } catch (e) { /* résumé introuvable : cas ignoré */ }
    await pause(200);
  }
  return cas;
}

async function main() {
  console.log(`Test du tri rapide (${MODELES.map((m) => m.nom).join(', ')}), même prompt que la production. Rien ne sera enregistré.\n`);
  const A = await groupeA();
  const B = await groupeB();
  console.log(`Groupe A (études acceptées, à garder) : ${A.length} cas. Groupe B (rejets [Haiku], à écarter) : ${B.length} cas.\n`);
  const tous = [...A, ...B];
  const bilan = [];
  for (const m of MODELES) {
    const { resultats, jetons } = await lot(m, tous.map((c) => ({ id: c.id, prompt: promptTri(c.titre, c.resume, c.aliment) })));
    const dA = A.map((c) => ({ c, d: decision(resultats.get(c.id)) }));
    const dB = B.map((c) => ({ c, d: decision(resultats.get(c.id)) }));
    const perdues = dA.filter((x) => !x.d.garde);
    const cout = (jetons.entree * m.entree + jetons.sortie * m.sortie) / 1e6;
    bilan.push({ m, gardeesA: dA.length - perdues.length, ecarteesB: dB.filter((x) => !x.d.garde).length, illisibles: [...dA, ...dB].filter((x) => x.d.illisible).length, cout, jetons });
    const exemplesIllisibles = [...A, ...B].map((c) => resultats.get(c.id)).filter((r) => r && r.ok && decision(r).illisible).slice(0, 3);
    for (const r of exemplesIllisibles) console.log(`  [${m.nom}] exemple de réponse illisible : "${r.texte.slice(0, 200)}"`);
    console.log(`\n##### ${m.nom} : études ACCEPTÉES qu'il aurait écartées (${perdues.length}) #####`);
    for (const x of perdues) console.log(`- [${x.c.aliment}] ${x.c.titre}\n    raison : ${x.d.raison}`);
  }
  console.log('\n##### Bilan #####');
  for (const b of bilan) {
    console.log(`${b.m.nom} : groupe A gardées ${b.gardeesA}/${A.length} | groupe B écartées ${b.ecarteesB}/${B.length} | illisibles ${b.illisibles} | jetons ${b.jetons.entree} en entrée, ${b.jetons.sortie} en sortie | coût ${b.cout.toFixed(3)} $`);
  }
  console.log('Rien n\'a été enregistré en base.');
}

main().catch((e) => { console.error('Erreur fatale :', e.message); process.exit(1); });
