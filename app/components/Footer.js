import Link from 'next/link';
import Image from 'next/image';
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
      <Link href="/a-propos" style={{ color: '#6B6E63', textDecoration: 'none' }}>
        À propos
      </Link>
      {' · '}
      <Link href="/articles/pourquoi-ce-site" style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Pourquoi ce site
      </Link>
      {' · '}
      <Link href="/mentions-legales" style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Mentions légales
      </Link>
      {' · '}
      <Link href="/politique-confidentialite" style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Politique de confidentialité
      </Link>
      {' · '}
      <a href="mailto:contact@sciencetruths.com" style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Contact
      </a>
      {' · '}
      <Link href="/a-propos#relecture-scientifique" style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Relecture scientifique
      </Link>
      {/* 26 nov. 2026 : les articles quittent le menu (remplacés par « L'étude de la semaine ») et restent accessibles ici */}
      {' · '}
      <Link href="/articles" style={{ color: '#6B6E63', textDecoration: 'none' }}>
        Articles
      </Link>
    </footer>
  );
}
