import { useId, useState } from 'react';
import { Copy } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { DONATION, donationCode, formatDonation, parseDonation } from '@/lib/donation';
import { settleInvite } from '@/lib/donation-invite';
import { JarArt, WaveArt } from './DonationArt';
import { PixQrCode } from './PixQrCode';

interface Props { open: boolean; onClose: () => void }

type Choice = number | 'custom' | 'bank';

/**
 * Doação voluntária por Pix ao desenvolvedor. Não é compra: não dá XP, Folhas nem itens,
 * e nada é enviado ao servidor — o pagamento acontece no app do banco de quem doa.
 */
export function SupportModal({ open, onClose }: Props) {
  const amountId = useId();
  const [choice, setChoice] = useState<Choice>('bank');
  const [custom, setCustom] = useState('');
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const [thanked, setThanked] = useState(false);

  const amount = choice === 'custom' ? parseDonation(custom) : choice === 'bank' ? null : choice;
  const refused = choice === 'custom' && custom !== '' && amount === null;
  const code = donationCode(amount);
  const options: { label: string; value: Choice }[] = [
    ...DONATION.suggestedAmounts.map((value) => ({ label: formatDonation(value), value })),
    { label: 'Outro valor', value: 'custom' },
    { label: 'Decidir no banco', value: 'bank' },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied('done');
      setThanked(true);
      settleInvite();
    } catch {
      // Sem permissão de área de transferência o código continua visível para copiar à mão.
      setCopied('failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy="support-title">
      <div className="max-h-[66vh] overflow-y-auto pr-2 text-stone-700">
        {open && <JarArt className="mx-auto size-32" />}
        <h2 id="support-title" className="text-xl font-extrabold text-stone-900">
          Apoiar o Evolyn
        </h2>
        <div className="mt-3 space-y-3 text-sm leading-relaxed">
          <p>
            O Evolyn é gratuito e continua gratuito. Se ele ajuda a sua evolução e você quiser
            retribuir o trabalho de quem o desenvolve, pode doar qualquer valor por Pix.
          </p>
          <p>
            Doar é opcional e <strong>não é uma compra</strong>: não dá XP, Folhas, itens nem
            vantagem alguma, e não libera nenhuma função.
          </p>
          <p>
            Recebedor: <strong className="text-stone-900">{DONATION.receiver}</strong>
          </p>

          {/* Grade simétrica: 3 valores na primeira linha, as 2 escolhas livres embaixo. */}
          <div role="group" aria-label="Valor" className="grid grid-cols-6 gap-2">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={choice === option.value}
                onClick={() => {
                  setChoice(option.value);
                  setCopied('idle');
                }}
                className={`${typeof option.value === 'number' ? 'col-span-2' : 'col-span-3'} min-h-11 cursor-pointer rounded-xl border px-2 text-sm font-bold transition ${
                  choice === option.value
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {choice === 'custom' && (
            <div>
              <label htmlFor={amountId} className="text-xs font-extrabold uppercase tracking-wide text-stone-600">
                Valor em reais
              </label>
              <input
                id={amountId}
                inputMode="decimal"
                value={custom}
                placeholder="Ex.: 15,00"
                aria-invalid={refused || undefined}
                aria-describedby={refused ? `${amountId}-error` : undefined}
                onChange={(event) => {
                  setCustom(event.target.value);
                  setCopied('idle');
                }}
                className="mt-1 block h-11 w-full max-w-[220px] rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900"
              />
              {refused && (
                <p id={`${amountId}-error`} className="mt-1 text-xs font-bold text-red-700">
                  Use só números, como 15 ou 15,50 (máximo de {formatDonation(DONATION.maxAmount)}).
                </p>
              )}
            </div>
          )}

          <PixQrCode value={code} />
          <p className="text-center text-sm text-stone-600">
            {amount === null ? (
              'Você escolhe o valor no app do banco.'
            ) : (
              <>
                Valor: <strong className="text-stone-900">{formatDonation(amount)}</strong>
              </>
            )}
          </p>
          <code className="block select-all break-all rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed text-stone-700">
            {code}
          </code>
          <button
            type="button"
            onClick={copy}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-bold text-white transition hover:bg-emerald-700"
          >
            <Copy size={16} />
            {copied === 'done' ? 'Código copiado' : 'Copiar código Pix'}
          </button>
          <p aria-live="polite" className="text-center text-xs text-red-700">
            {copied === 'failed' ? 'Não deu para copiar. Selecione o código acima e copie.' : ''}
          </p>

          {thanked && (
            <div role="status" className="flex flex-col items-center gap-2 rounded-xl bg-emerald-50 p-3 text-center text-emerald-900">
              <WaveArt className="h-[4.6rem] w-[5.25rem] shrink-0" />
              <p>
                <strong>Muito obrigado!</strong> Agora é só colar o código no Pix do seu banco. O
                Evolyn não fica sabendo se o pagamento foi feito, então o agradecimento já fica
                aqui: sua ajuda faz diferença de verdade.
              </p>
            </div>
          )}

          <ol className="list-decimal space-y-1 pl-5 text-stone-600">
            <li>No app do seu banco, abra o Pix e escolha “Ler QR Code” ou “Pix Copia e Cola”.</li>
            <li>
              Confira o nome do recebedor: <strong>{DONATION.receiver}</strong>. Se aparecer outro
              nome, não confirme.
            </li>
            <li>Confirme o valor e conclua. Muito obrigado!</li>
          </ol>
          <p className="text-xs text-stone-500">
            O Evolyn não registra a doação, não coleta dados de pagamento e não fica sabendo quem
            doou. Doou por engano? Escreva para fateeightcontato@gmail.com que o valor é devolvido.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-4 w-full rounded-xl border border-stone-300 py-3 font-bold text-stone-700 hover:bg-stone-50"
      >
        Fechar
      </button>
    </Modal>
  );
}
