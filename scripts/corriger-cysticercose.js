// 21 déc. 2026 : correction ponctuelle des résumés qui attribuent la cysticercose à la consommation
// de viande de porc mal cuite. Faits retenus : manger du porc cru ou mal cuit contenant des larves donne
// le ténia intestinal (téniasis) ; la cysticercose vient de l'ingestion d'œufs de Taenia solium rejetés
// dans les selles d'un porteur (mains sales, eau ou aliments souillés, auto-infestation).
// Haiku 5.5 ne corrige que les phrases fausses sur la transmission et laisse le reste du texte intact.
// ECRIRE=false (par défaut) : n'enregistre rien, produit un rapport avant/après (rapport-cysticercose.md).
// ECRIRE=true : enregistre les résumés corrigés et ajoute une ligne par étude au registre corrections_etudes.

const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const ECRIRE = process.env.ECRIRE === 'true';
const MODELE = 'claude-haiku-5-5'; // ne jamais envoyer de paramètre temperature (refusé par ce modèle)
const URL_BATCHES = 'https://api.anthropic.com/v1/messages/batches';
const ATTENTE_MAX_MIN = 120;

const entetes = () => ({
  'x-api-key': process.env.ANTHROPIC_API_KEY,
  'anthropic-version': '2023-06-01',
  'content-type': 'application/json',
});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function appel(url, options) {
  for (let essai = 1; essai <= 5; essai++) {
    const res = await fetch(url, options);
    if (res.ok) return res;
    if (essai === 5 || ![429, 500, 502, 503, 529].includes(res.status)) {
      throw new Error(`Erreur API ${res.status} : ${await res.text()}`);
    }
    await pause(5000 * essai);
  }
}

function prompt(e) {
  return `Tu relis le résumé en français d'une étude scientifique, publié sur un site d'information santé.

Faits établis sur Taenia solium (ténia du porc) :
- Manger de la viande de porc crue ou mal cuite contenant des larves (cysticerques) donne le ténia adulte dans l'intestin : c'est le téniasis.
- La cysticercose (larves dans les muscles, la peau, l'œil, le cerveau ; neurocysticercose pour le cerveau) vient de l'ingestion d'œufs de Taenia solium rejetés dans les selles d'une personne porteuse du ténia : mains sales, eau ou aliments souillés (par exemple des légumes crus), ou auto-infestation chez un porteur. Manger du porc mal cuit ne donne pas la cysticercose ; il entretient seulement le cycle en créant des porteurs.

Ta tâche : repère dans les deux résumés ci-dessous les phrases qui disent ou laissent entendre que la cysticercose (ou la neurocysticercose) s'attrape en mangeant de la viande de porc, et corrige-les selon ces faits.
Règles :
- Ne modifie QUE ces phrases. Tout le reste du texte doit rester identique, mot pour mot.
- Une phrase qui relie correctement le porc mal cuit au téniasis (ténia intestinal) est juste : ne la change pas.
- Si le résumé original de l'étude affirme lui-même ce mode de transmission, reformule au minimum pour rester exact sans attribuer l'erreur aux auteurs.
- Garde le style et la longueur, n'ajoute aucune autre information.
- Si aucune phrase n'est fausse, réponds avec "modifie": false et recopie les deux résumés tels quels.

Titre de l'étude : ${e.titre_original}
Résumé original (anglais) : ${e.resume_original || '(non disponible)'}

Résumé simplifié actuel : ${e.resume_simplifie}

Résumé reformulé actuel : ${e.resume_reformule}

Réponds UNIQUEMENT avec un objet JSON valide, sans guillemets doubles à l'intérieur des textes (utilise « » ou des apostrophes) et sans retour à la ligne dans les valeurs :
{"modifie": true, "resume_simplifie": "...", "resume_reformule": "...", "explication": "phrases corrigées en quelques mots"}`;
}

function lireJSON(texte) {
  const nettoye = texte.replace(/```json|```/g, '').trim();
  const m = nettoye.match(/\{[\s\S]*\}/);
  const o = JSON.parse(m ? m[0] : nettoye);
  if (typeof o.modifie !== 'boolean' || typeof o.resume_simplifie !== 'string' || typeof o.resume_reformule !== 'string') {
    throw new Error('réponse incomplète');
  }
  return o;
}

async function executerLot(taches) {
  const res = await appel(URL_BATCHES, {
    method: 'POST',
    headers: entetes(),
    body: JSON.stringify({
      requests: taches.map((t) => ({
        custom_id: t.id,
        params: { model: MODELE, max_tokens: 8000, messages: [{ role: 'user', content: t.prompt }] },
      })),
    }),
  });
  const lot = await res.json();
  console.log(`Lot ${lot.id} envoyé (${taches.length} requêtes).`);
  const debut = Date.now();
  let infos;
  do {
    if (Date.now() - debut > ATTENTE_MAX_MIN * 60000) throw new Error('Lot non terminé à temps.');
    await pause(30000);
    infos = await (await appel(`${URL_BATCHES}/${lot.id}`, { headers: entetes() })).json();
  } while (infos.processing_status !== 'ended');
  console.log(`Lot terminé (réussies : ${infos.request_counts.succeeded}, erreurs : ${infos.request_counts.errored}).`);
  const resultats = new Map();
  const texte = await (await appel(infos.results_url, { headers: entetes() })).text();
  for (const ligne of texte.split('\n')) {
    if (!ligne.trim()) continue;
    const o = JSON.parse(ligne);
    if (o.result?.type === 'succeeded') {
      resultats.set(o.custom_id, (o.result.message.content || []).map((b) => b.text || '').join(''));
    }
  }
  return resultats;
}

async function main() {
  console.log(`Correction cysticercose : ${ECRIRE ? 'ENREGISTREMENT en base' : 'rapport seulement, rien n\'est enregistré'}.`);
  const { data, error } = await supabase
    .from('etudes')
    .select('id, source_id, titre_original, resume_original, resume_simplifie, resume_reformule')
    .or('resume_simplifie.ilike.%cysticerc%,resume_reformule.ilike.%cysticerc%')
    .range(0, 1999);
  if (error) throw error;
  const candidates = data.filter((e) => /porc/i.test(`${e.resume_simplifie} ${e.resume_reformule}`));
  console.log(`${data.length} étude(s) parlent de cysticercose, ${candidates.length} mentionnent le porc et seront relues.`);

  let restantes = candidates;
  const reponses = new Map();
  for (let tentative = 1; tentative <= 3 && restantes.length > 0; tentative++) {
    const brut = await executerLot(restantes.map((e) => ({ id: `${e.id}-t${tentative}`, prompt: prompt(e) })));
    const echecs = [];
    for (const e of restantes) {
      try {
        reponses.set(e.id, lireJSON(brut.get(`${e.id}-t${tentative}`) || ''));
      } catch (err) {
        echecs.push(e);
      }
    }
    if (echecs.length) console.log(`${echecs.length} réponse(s) illisible(s)${tentative < 3 ? ', nouvelle tentative' : ', abandon'}.`);
    restantes = echecs;
  }

  const lignes = ['# Correction des résumés sur la cysticercose', ''];
  let modifiees = 0;
  let enregistrees = 0;
  for (const e of candidates) {
    const r = reponses.get(e.id);
    if (!r || !r.modifie) continue;
    if (r.resume_simplifie === e.resume_simplifie && r.resume_reformule === e.resume_reformule) continue;
    modifiees++;
    lignes.push(`## ${e.source_id} — ${e.titre_original}`, '', `Correction : ${r.explication || ''}`, '',
      `**Simplifié avant :** ${e.resume_simplifie}`, '', `**Simplifié après :** ${r.resume_simplifie}`, '',
      `**Reformulé avant :** ${e.resume_reformule}`, '', `**Reformulé après :** ${r.resume_reformule}`, '', '---', '');
    if (ECRIRE) {
      const { error: errMaj } = await supabase
        .from('etudes')
        .update({ resume_simplifie: r.resume_simplifie, resume_reformule: r.resume_reformule })
        .eq('id', e.id);
      if (errMaj) { console.log(`Échec de l'enregistrement pour ${e.source_id} : ${errMaj.message}`); continue; }
      await supabase.from('corrections_etudes').insert({
        source_id: String(e.source_id),
        titre: e.titre_original,
        type_correction: 'resume',
        avant: `Simplifié : ${e.resume_simplifie} | Reformulé : ${e.resume_reformule}`,
        apres: `Simplifié : ${r.resume_simplifie} | Reformulé : ${r.resume_reformule}`,
        raison: `Transmission de la cysticercose corrigée (ingestion d'œufs de Taenia solium, pas viande de porc mal cuite) : ${r.explication || ''}`,
      });
      enregistrees++;
    }
  }
  fs.writeFileSync('rapport-cysticercose.md', lignes.join('\n'));
  console.log(`\n##### Bilan #####\nRelues : ${candidates.length} | à corriger : ${modifiees} | sans réponse lisible : ${restantes.length} | enregistrées : ${enregistrees}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
