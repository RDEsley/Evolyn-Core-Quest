import qrcode from 'qrcode-generator';

const QUIET_ZONE = 4;

/** QR Code em SVG, sempre preto no branco para qualquer leitor reconhecer (Pix, convite). */
export function PixQrCode({ value, label = 'QR Code do Pix' }: { value: string; label?: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const total = count + QUIET_ZONE * 2;
  let path = '';
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (qr.isDark(row, column)) path += `M${column + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
    }
  }

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      className="mx-auto h-auto w-full max-w-[220px] rounded-xl border border-stone-200 bg-white"
    >
      <rect width={total} height={total} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
