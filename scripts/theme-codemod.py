"""Converte cores fixas claras de regras CSS para os tokens do tema Evolyn 1.0.

Uso: python scripts/theme-codemod.py <padrao-do-seletor> <arquivo.css> [...]
Só mexe em regras cujo seletor contém o padrão. Imprime um resumo.
"""
import re
import sys

pattern = sys.argv[1]
files = sys.argv[2:]

COLOR_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|\bwhite\b")


def parse(c):
    c = c.strip()
    if c == 'white':
        return (255, 255, 255, 1.0)
    if c.startswith('#'):
        h = c[1:]
        if len(h) in (3, 4):
            h = ''.join(ch * 2 for ch in h)
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return (r, g, b, a)
    inner = c[c.index('(') + 1:-1].replace(',', ' ').replace('/', ' ')
    parts = [p for p in inner.split() if p]
    if len(parts) < 3:
        return None
    try:
        r, g, b = (float(p) for p in parts[:3])
    except ValueError:
        return None
    a = 1.0
    if len(parts) > 3:
        p = parts[3]
        a = float(p[:-1]) / 100 if p.endswith('%') else float(p)
    return (r, g, b, a)


def lum(r, g, b):
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255


def sat(r, g, b):
    mx, mn = max(r, g, b), min(r, g, b)
    return 0 if mx == 0 else (mx - mn) / mx


def pct(a):
    return f"{round(a * 100)}%"


def map_color(prop, raw):
    v = parse(raw)
    if v is None:
        return None
    r, g, b, a = v
    L, S = lum(r, g, b), sat(r, g, b)
    is_bg = prop.startswith('background') or prop in ('fill',)
    is_border = prop.startswith('border') or prop.startswith('outline')
    is_shadow = 'shadow' in prop
    if is_shadow:
        # Sombras claras viram brilho sutil; escuras ficam.
        if L > 0.8:
            return f"rgb(255 255 255 / {pct(min(a, 0.08))})"
        return None
    if is_bg:
        if L > 0.82:
            base = 'var(--ev-surface-2)' if S < 0.06 else f"color-mix(in srgb, {raw} 16%, var(--ev-surface-1))"
            if S < 0.06 and L > 0.97:
                base = 'var(--ev-surface-1)'
            if a < 0.999:
                return f"color-mix(in srgb, {base} {pct(a)}, transparent)"
            return base
        if L < 0.25 and S < 0.35 and a < 0.3:
            # véus escuros sobre claro (hover/sulcos) viram véus claros
            return f"rgb(255 255 255 / {pct(min(0.12, a * 1.4))})"
        return None
    if is_border:
        if L < 0.3 and S < 0.45 and a < 0.5:
            return 'var(--ev-line)'
        if L > 0.8:
            return 'var(--ev-line)' if S < 0.15 else f"color-mix(in srgb, {raw} 40%, transparent)"
        return None
    if prop == 'color' or prop in ('stroke', 'caret-color', 'text-decoration-color'):
        if S < 0.25:
            if L < 0.3:
                return 'var(--ev-ink)'
            if L < 0.62:
                return 'var(--ev-ink-2)'
            if L < 0.85:
                return 'var(--ev-ink-3)'
            return None
        if L < 0.55:
            # acento escuro (verde/âmbar/roxo de texto) clareado para fundo escuro
            return f"color-mix(in srgb, {raw} 45%, white)"
        return None
    return None


DECL_RE = re.compile(r"([a-z-]+)\s*:\s*([^;{}]+)(;?)")
BLOCK_RE = re.compile(r"([^{}]*)\{([^{}]*)\}")

changed = 0
for path in files:
    text = open(path, encoding='utf-8').read()

    def fix_block(m):
        global changed
        sel, body = m.group(1), m.group(2)
        clean_sel = re.sub(r"/\*.*?\*/", "", sel, flags=re.S)
        if pattern not in clean_sel or clean_sel.strip().startswith('@'):
            return m.group(0)

        def fix_decl(d):
            global changed
            prop, value, semi = d.group(1), d.group(2), d.group(3)
            if prop.startswith('--'):
                return d.group(0)

            def fix_color(c):
                global changed
                new = map_color(prop, c.group(0))
                if new is None:
                    return c.group(0)
                changed += 1
                return new

            return f"{prop}: {COLOR_RE.sub(fix_color, value)}{semi}"

        return sel + '{' + DECL_RE.sub(fix_decl, body) + '}'

    text = BLOCK_RE.sub(fix_block, text)
    open(path, 'w', encoding='utf-8', newline='\n').write(text)

print('cores convertidas:', changed)
