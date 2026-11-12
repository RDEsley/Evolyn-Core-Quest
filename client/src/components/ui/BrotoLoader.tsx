import { Broto } from './Broto';

interface BrotoLoaderProps {
  label?: string;
  size?: number;
}

/** Carregamento padrão do app: o Broto pulando. Só CSS, sem arquivo de animação. */
export function BrotoLoader({ label = 'Carregando', size = 112 }: BrotoLoaderProps) {
  return (
    <div className="broto-loader">
      <Broto className="broto--hop" size={size} />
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
