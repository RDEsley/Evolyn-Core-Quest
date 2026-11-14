import { describe, expect, it } from 'vitest';
import { renderSharePage } from '../src/routes/share.js';

describe('página de convite com prévia', () => {
  const html = renderSharePage({
    origin: 'https://evolyn.example',
    target: '/perfil/abc',
    title: 'Ana <script>alert(1)</script> está evoluindo',
    description: 'Nível 3 · "ótimo"',
    image: '/media/og/pet-neko.jpg',
    imageAlt: 'Neko-Plant',
  });

  it('traz as tags Open Graph com URLs absolutas', () => {
    expect(html).toContain('<meta property="og:image" content="https://evolyn.example/media/og/pet-neko.jpg" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain('content="0;url=/perfil/abc"');
  });

  it('escapa o nome da pessoa', () => {
    expect(html).not.toContain('<script>');
    expect(html).toContain('Ana &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&quot;ótimo&quot;');
  });
});
