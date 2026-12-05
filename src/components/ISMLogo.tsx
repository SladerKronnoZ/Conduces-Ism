import React from 'react';
import defaultIsmLogo from '../assets/ism-logo.png';

interface ISMLogoProps {
  customLogo?: string | null;
  interactive?: boolean;
  onClickLogo?: () => void;
}

export const ISMLogo: React.FC<ISMLogoProps> = ({
  customLogo,
  interactive = false,
  onClickLogo,
}) => {
  const logoSrc = customLogo || defaultIsmLogo;

  const content = (
    <img
      src={logoSrc}
      alt="ISM República Dominicana"
      className="ism-custom-logo-img"
    />
  );

  if (interactive && onClickLogo) {
    return (
      <button
        type="button"
        className="ism-logo-lockup ism-logo-clickable"
        onClick={onClickLogo}
        title="Haz clic para cambiar el logotipo"
        aria-label="Cambiar logotipo"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="ism-logo-lockup" aria-label="Logo ISM República Dominicana">
      {content}
    </div>
  );
};
