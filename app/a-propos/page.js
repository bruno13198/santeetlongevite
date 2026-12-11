import Link from 'next/link';
import { Fraunces, IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google';
import styles from './page.module.css';
import RelectureForm from '../components/RelectureForm';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-display',
});

const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-body',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
});

// 6 déc. 2026 : page signée, contenu du site mis à jour (problèmes de santé, étude de la semaine,
// recommandations officielles), distinction entre ce qui est automatique et ce qui est vérifié à la main,
// date de mise à jour. À changer à chaque révision du texte.
// 11 déc. 2026 : ajout des études importantes de la semaine (contenu du site et vérification).
const DERNIERE_MISE_A_JOUR = '11 décembre 2026';

export const metadata = {
  title: 'À propos — ScienceTruths',
  description:
    "Qui fait ScienceTruths, d'où viennent les études, comment elles sont évaluées, ce qui est automatique et ce qui est vérifié à la main, les limites du site et son indépendance.",
  alternates: { canonical: 'https://sciencetruths.com/a-propos' },
};

export default function APropos() {
  return (
    <main className={`${fraunces.variable} ${plexSans.variable} ${plexMono.variable} ${styles.page}`}>
      <div className={styles.wrap}>

        <p className={styles.eyebrow}>ScienceTruths — À propos</p>
        <h1 className={styles.h1}>Qui fait ce site, et comment</h1>

        {/* --- Qui fait le site --- */}
        <section className={styles.section}>
          <p className={styles.tag} data-tone="mono">Qui fait le site</p>
          <p className={styles.body}>
            Je m'appelle Bruno Lopez. ScienceTruths est un projet personnel, commencé en juillet 2026.
            Je suis passionné de science et de nutrition, mais je n'ai pas de formation
            scientifique ou médicale.
          </p>
          <p className={styles.body}>
            Je l'ai créé pour deux raisons. Je voulais rendre accessible en français une veille
            des études scientifiques, en faire un outil de tri performant et complet. Et je voulais
            aller à rebours des discours qui vendent des compléments alimentaires ou fabriquent des
            « super-aliments » à partir de données minces.
          </p>
          <p className={styles.body}>
            Le site traite pour l'instant de nutrition. Le sport et le sommeil sont prévus ensuite.
          </p>
        </section>

        {/* --- Ce que contient le site --- */}
        <section className={styles.section}>
          <p className={styles.tag} data-tone="mono">Ce que contient le site</p>
          <p className={styles.body}>
            <strong>La <Link href="/veille-scientifique">veille scientifique</Link></strong> : plus de
            16 000 études, réparties en fiches (aliments, régimes et habitudes alimentaires,
            nutriments, compléments et plantes, additifs et contaminants). De nouvelles études sont
            ajoutées chaque lundi.
          </p>
          <p className={styles.body}>
            <strong>Les <Link href="/sante">problèmes de santé</Link></strong> : une page par problème,
            qui rassemble les études qui le concernent, tous aliments et compléments confondus.
          </p>
          <p className={styles.body}>
            <strong><Link href="/etude-de-la-semaine">L'étude de la semaine</Link></strong> : une étude
            récente et solide, présentée en détail chaque semaine.
          </p>
          <p className={styles.body}>
            <strong>Les <Link href="/etudes-importantes">études importantes de la semaine</Link></strong> :
            chaque lundi, une sélection des études les plus solides ajoutées à la veille (synthèses
            d'essais, essais randomisés, cohortes prospectives d'au moins 1 000 participants et
            synthèses d'études observationnelles), classées par domaine de santé.
          </p>
          <p className={styles.body}>
            <strong>Les <Link href="/recommandations">recommandations officielles</Link></strong> : les
            repères des agences de santé (Santé publique France, ANSES, OMS, EFSA et d'autres), avec un
            lien vers chaque document source.
          </p>
        </section>

        {/* --- D'où viennent les études --- */}
        <section className={styles.section}>
          <p className={styles.tag} data-tone="mono">D'où viennent les études</p>
          <p className={styles.body}>
            Les études sont collectées chaque semaine dans Europe PMC, une base publique qui
            référence la littérature biomédicale, y compris PubMed. Seules les études menées chez
            l'homme sont retenues dans la veille.
          </p>
          {/* 24 oct. 2026 : couverture de la recherche précisée. */}
          <p className={styles.body}>
            Pour chaque sujet, une recherche par mots-clés couvre surtout les études publiées ces
            dernières années ; l'historique plus ancien sera complété progressivement. La veille
            vise l'exhaustivité sur les études menées chez l'homme, sans pouvoir la garantir.
          </p>
          <p className={styles.body}>
            Chaque étude affichée renvoie vers sa publication d'origine.
          </p>
        </section>

        {/* --- Comment elles sont évaluées --- */}
        <section className={styles.section}>
          <p className={styles.tag} data-tone="mono">Comment elles sont évaluées</p>
          <p className={styles.body}>
            <strong>Dans la veille</strong>, chaque étude reçoit un{' '}
            <Link href="/niveaux-de-preuve">niveau de preuve</Link> de 1 à 5, selon l'échelle du
            Centre for Evidence-Based Medicine de l'université d'Oxford (2011). Ce niveau dépend du
            type d'étude : une méta-analyse d'essais contrôlés pèse plus qu'une étude sur quelques
            volontaires. Il ne dit pas si l'aliment est efficace.
          </p>
          <p className={styles.body}>
            Pour chaque problème de santé qu'elle concerne, l'étude reçoit aussi un{' '}
            <Link href="/niveaux-de-preuve#sens-de-l-effet">sens de l'effet</Link> : favorable, nul,
            défavorable ou mitigé.
          </p>
          <p className={styles.body}>
            <strong>Dans les articles</strong>, chaque conclusion reçoit un grade de A à D selon
            GRADE, le système utilisé notamment par l'OMS et Cochrane. Le grade mesure la solidité
            de l'ensemble des preuves sur une question, pas l'importance de l'effet. Chaque
            article explique pourquoi un grade a été attribué.
          </p>
          <p className={styles.body}>
            Quand les données sont insuffisantes, l'article le dit, plutôt que de proposer une
            conclusion.
          </p>
        </section>

        {/* --- Automatique et vérifié --- */}
        <section className={styles.section}>
          <p className={styles.tag} data-tone="mono">Ce qui est automatique, ce qui est vérifié à la main</p>
          <p className={styles.body}>
            Je ne peux pas lire seul des milliers de publications. Pour la veille, un modèle
            d'intelligence artificielle travaille en deux temps : il écarte d'abord les études hors
            sujet, puis il rédige le résumé en français de chaque étude retenue et propose son niveau
            de preuve et le sens de son effet, selon des règles identiques pour toutes.
          </p>
          <p className={styles.body}>
            Ces résumés sont produits automatiquement à partir des résumés des études (les
            abstracts), pas de leur texte intégral. Ils ne sont pas relus un par un. Quand un
            niveau a été corrigé après coup, la fiche l'indique.
          </p>
          <p className={styles.body}>
            <strong>L'étude de la semaine</strong> est relue à la main : les chiffres et les
            conclusions sont vérifiés sur l'article complet lorsqu'il est accessible, sinon sur le
            résumé publié.
          </p>
          <p className={styles.body}>
            <strong>Les études importantes de la semaine</strong> sont sélectionnées automatiquement
            selon les règles ci-dessus. Leur liste est relue chaque semaine : les études qui
            paraissent mal classées sont vérifiées sur leur résumé et corrigées.
          </p>
          <p className={styles.body}>
            <strong>Les recommandations officielles</strong> sont vérifiées une par une : chaque
            repère est comparé au document officiel cité, et rien n'est ajouté qui n'y figure pas.
          </p>
          <p className={styles.body}>
            Les articles sont rédigés avec l'aide de l'IA à partir des études citées, puis relus
            et validés par moi avant publication.
          </p>
        </section>

        {/* --- Limites --- */}
        <section className={styles.section}>
          <p className={styles.tag} data-tone="mono">Les limites</p>
          <p className={styles.body}>
            Les résumés de la veille peuvent contenir des erreurs : contresens, chiffre mal repris,
            niveau de preuve ou sens de l'effet mal attribué. Un abstract peut aussi présenter les
            résultats d'une étude de façon plus favorable que l'étude elle-même.
          </p>
          <p className={styles.body}>
            Les articles et les études de la semaine sont relus, mais pas encore par un professionnel
            de santé.
          </p>
          <p className={styles.body}>
            Rien sur ce site ne remplace un avis médical individualisé.
          </p>
        </section>

        {/* --- Indépendance --- */}
        <section className={styles.section}>
          <p className={styles.tag} data-tone="mono">Indépendance</p>
          <p className={styles.body}>
            Le site n'affiche aucune publicité, ne contient aucun lien d'affiliation et n'a aucun
            lien avec des marques ou des vendeurs, de compléments alimentaires ou d'autre chose.
          </p>
        </section>

        {/* --- Corriger et contribuer --- */}
        <section id="relecture-scientifique" className={styles.section}>
          <p className={styles.tag} data-tone="evidence">Corriger et contribuer</p>
          <p className={styles.body}>
            Pour signaler une erreur sur une étude, utilisez le lien « Signaler une erreur » placé
            sous chacune d'elles. Pour un article, écrivez à{' '}
            <a href="mailto:contact@sciencetruths.com">contact@sciencetruths.com</a>.
          </p>
          {/* 24 oct. 2026 : appel à relecteurs centré sur les résumés d'études de la veille. */}
          <p className={styles.body}>
            Je cherche aussi de bonnes volontés pour relire ponctuellement les résumés d'études de
            la veille, et à l'occasion les articles : médecins, médecins nutritionnistes,
            pharmaciens, diététiciens-nutritionnistes,
            chercheurs ou doctorants en nutrition, physiologie, sport ou médecine préventive. Il
            s'agirait de signaler les contresens, les chiffres mal repris, les niveaux de preuve
            mal attribués ou les formulations excessives.
          </p>
          <p className={styles.body}>
            La relecture se ferait à votre rythme, quelques heures de temps en temps, bénévolement
            dans un premier temps. Les relecteurs qui le souhaitent sont nommés sur le site. Je
            reste responsable des choix éditoriaux du site. Pour préserver son indépendance, je ne
            peux accueillir que des relecteurs sans lien avec une marque de compléments
            alimentaires.
          </p>

          <div style={{ marginTop: '32px' }}>
            <RelectureForm />
          </div>
        </section>

        <p className={styles.body} style={{ marginTop: '32px', color: '#6B6E63' }}>
          Bruno Lopez — page mise à jour le {DERNIERE_MISE_A_JOUR}.
        </p>

      </div>
    </main>
  );
}
