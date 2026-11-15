import { Broto } from './Broto';

interface BrotoLoaderProps {
  label?: string;
  size?: number;
}

/**
 * Carregamento padrão do app: cada pet tem a sua animação (o Clássico pula, o Pássaro voa,
 * o Lutador soca...). Só CSS, sem arquivo de animação. Ver `.broto--loading` em broto.css.
 */
export function BrotoLoader({ label = 'Carregando', size = 112 }: BrotoLoaderProps) {
  return (
    <div className="broto-loader">
      <Broto className="broto--loading" size={size} idle={false} />
      <p className="broto-loader__label">
        {label}
        <span className="broto-loader__dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      </p>
    </div>
  );
}
