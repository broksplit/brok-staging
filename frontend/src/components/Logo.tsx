import { Link } from 'react-router-dom';

import brokLogo from '../assets/brok-logo.png.png';
import brokLogoLight from '../assets/brok-copertina-logo.png.png';

interface LogoProps {
  /** Altezza in px. Navbar: 32, Sidebar: 40 */
  height?: number;
  /** Se true, il logo è un link alla dashboard */
  linkToDashboard?: boolean;
  /** Variante per sfondo scuro (logo chiaro) */
  dark?: boolean;
}

export default function Logo({ height = 32, linkToDashboard = true, dark = false }: LogoProps) {
  const src = dark ? brokLogoLight : brokLogo;
  const img = (
    <img
      src={src}
      alt="brøk"
      className="w-auto object-contain"
      style={{ height }}
    />
  );

  if (linkToDashboard) {
    return (
      <Link to="/dashboard" className="flex items-center">
        {img}
      </Link>
    );
  }

  return <div className="flex justify-center">{img}</div>;
}
