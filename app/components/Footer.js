import Link from 'next/link';
import Image from 'next/image';

// 21 déc. 2026 : préchargement automatique désactivé sur les liens du pied de page (prefetch={false}),
// comme pour le menu (Nav.js) : le pied de page est présent sur toutes les pages, et chacun de ses liens
// déclenchait sinon un chargement en arrière-plan à chaque visite.

export default function Footer() {
  return (
    <footer
      style={{
        marginTop: '60px',
        padding: '24px 40px',
        borderTop: '1px solid #eee',
        textAlign: 'center',
        fontSize: '13px',
        color: '#6B6E63',
      }}
    >
      <div style={{ marginBottom: '12px', opacity: 0.6 }}>
        <Image
          src="/logo-nav.png"
          alt="ScienceTruths"
          width={38}
          height={24}
        />
      </div>
      {/* 8 déc. 2026 : « À propos » et « Pourquoi ce site » quittent le menu du haut et sont placés ici, en tête */}
      <Link href="/a-propos" prefetch={false} style={{ color: '#6B6E63', textDecoration: 'none' }}>
        À propos
      </Link>
      {' · '}
      <Link href="/articles/pourquoi-ce-site" prefetch={false} style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Pourquoi ce site
      </Link>
      {' · '}
      <Link href="/mentions-legales" prefetch={false} style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Mentions légales
      </Link>
      {' · '}
      <Link href="/politique-confidentialite" prefetch={false} style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Politique de confidentialité
      </Link>
      {' · '}
      <a href="mailto:contact@sciencetruths.com" style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Contact
      </a>
      {' · '}
      <Link href="/a-propos#relecture-scientifique" prefetch={false} style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Relecture scientifique
      </Link>
      {/* 26 nov. 2026 : les articles quittent le menu (remplacés par « L'étude de la semaine ») et restent accessibles ici */}
      {' · '}
      <Link href="/articles" prefetch={false} style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Articles
      </Link>
    </footer>
  );
}
