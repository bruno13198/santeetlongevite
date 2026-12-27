'use client';

import { useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/next';

// 21 nov. 2026 : n'enregistre pas les visites des robots qui exécutent les pages
// (PetalBot, Googlebot…), pour ne compter que les vrais visiteurs.
const ROBOTS = /bot|crawl|spider|slurp|headless|lighthouse|preview/i;

// 25 nov. 2026 : certains robots se déguisent en navigateur d'ordinateur avec une version figée et très
// ancienne (par exemple « Edg/101 », sortie en 2022). Sur ordinateur, Chrome et Edge se mettent à jour
// seuls ; la version 109 est la dernière disponible sous Windows 7 et 8.1, on garde donc ces visiteurs-là.
// Les téléphones ne sont pas concernés : un vieux téléphone peut rester bloqué sur une ancienne version.
const VERSION_MINIMALE_ORDINATEUR = 109;

// 27 déc. 2026 : une visite n'est comptée qu'après un vrai geste (souris, doigt, molette ou clavier).
// Les aspirateurs qui pilotent un vrai navigateur chargent la page sans jamais y toucher.
// L'événement « scroll » n'est pas utilisé : un programme peut le déclencher sans molette ni doigt.
const GESTES = ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'keydown'];

function versionFigeeSurOrdinateur(ua) {
  if (/Mobile|Android|iPhone|iPad/i.test(ua)) return false;
  const edge = ua.match(/Edg\/(\d+)/);
  const chrome = ua.match(/Chrome\/(\d+)/);
  const version = edge ? Number(edge[1]) : chrome ? Number(chrome[1]) : null;
  return version !== null && version < VERSION_MINIMALE_ORDINATEUR;
}

// 27 déc. 2026 : ordinateurs sous Linux écartés du comptage (92 % des visites le 22 déc., presque toutes de
// robots). Les téléphones Android et les Chromebook, dont le système dérive de Linux, restent comptés.
function ordinateurLinux(ua) {
  return /Linux/i.test(ua) && !/Android|CrOS/i.test(ua);
}

function estUnRobot() {
  if (typeof navigator === 'undefined') return false;
  // Navigateur qui se déclare piloté par un programme
  if (navigator.webdriver) return true;
  const ua = navigator.userAgent || '';
  // « Cubot » est une marque de téléphone, pas un robot.
  if (ROBOTS.test(ua) && !/cubot/i.test(ua)) return true;
  return ordinateurLinux(ua) || versionFigeeSurOrdinateur(ua);
}

export default function AnalyticsSansRobots() {
  const [humain, setHumain] = useState(false);

  useEffect(() => {
    if (humain || estUnRobot()) return undefined;
    function auPremierGeste(evenement) {
      // isTrusted : faux si le geste est simulé par un script de la page
      if (evenement.isTrusted) setHumain(true);
    }
    const options = { passive: true, capture: true };
    GESTES.forEach((geste) => window.addEventListener(geste, auPremierGeste, options));
    return () => GESTES.forEach((geste) => window.removeEventListener(geste, auPremierGeste, options));
  }, [humain]);

  // La mesure ne démarre (et ne compte la page en cours) qu'après le premier geste.
  if (!humain) return null;
  return <Analytics beforeSend={(evenement) => (estUnRobot() ? null : evenement)} />;
}
