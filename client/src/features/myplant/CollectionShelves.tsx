import { MYPLANT_POT_ASSETS } from './myplant-assets';

/** Prévia da coleção: 3 prateleiras × 3 vasos (plantas futuras). */
export function CollectionShelves({ equippedPotName }: { equippedPotName?: string }) {
  const shelves = [0, 1, 2];
  const slots = [0, 1, 2];
  return (
    <section className="myplant-shelves" aria-label="Coleção de plantas">
      <header className="myplant-shelves__head">
        <h2>Coleção</h2>
        <p>Em breve várias plantas nas prateleiras. Por agora, seus vasos.</p>
      </header>
      {shelves.map((shelf) => (
        <div className="myplant-shelf" key={shelf}>
          <div className="myplant-shelf__board" aria-hidden />
          <div className="myplant-shelf__slots">
            {slots.map((slot) => {
              const filled = shelf === 0 && slot === 0;
              return (
                <article
                  key={slot}
                  className={['myplant-shelf__slot', filled ? 'is-filled' : 'is-empty'].join(' ')}
                >
                  {filled ? (
                    <>
                      <div className="myplant-shelf__pot">
                        <img src={MYPLANT_POT_ASSETS.back} alt="" />
                        <img src={MYPLANT_POT_ASSETS.front} alt="" />
                      </div>
                      <span>{equippedPotName ?? 'Vaso equipado'}</span>
                    </>
                  ) : (
                    <>
                      <div className="myplant-shelf__pot myplant-shelf__pot--ghost">
                        <img src={MYPLANT_POT_ASSETS.back} alt="" />
                        <img src={MYPLANT_POT_ASSETS.front} alt="" />
                      </div>
                      <span>Em breve</span>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
