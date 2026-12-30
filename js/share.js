/* Zeichnet das Teilen-Bild (1080 x 1920) lokal auf ein Canvas. */
window.TapShare = (function () {
  'use strict';
  const W = 1080, H = 1920, PAD = 96;
  const GOLD = '#f4cd73', TEXT = '#ede6d6', MUTED = '#a9bfc4';

  function wrap(ctx, text, width) {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
    return lines;
  }

  function fit(ctx, text, width, maxLines, size, font) {
    for (; size > 30; size -= 4) {
      ctx.font = font.replace('$', size);
      const lines = wrap(ctx, text, width);
      if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= width)) return { lines, size };
    }
    ctx.font = font.replace('$', size);
    return { lines: wrap(ctx, text, width).slice(0, maxLines), size };
  }

  async function render({ title, player, hero, facts, colors }) {
    const CINZEL = '700 $px Cinzel, serif', BOLD = '700 $px Manrope, sans-serif', BODY = '500 $px Manrope, sans-serif';
    await Promise.all([CINZEL, BOLD, BODY].map((f) => document.fonts.load(f.replace('$', 40))));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const text = (value, x, y, font, color) => { ctx.font = font; ctx.fillStyle = color; ctx.fillText(value, x, y); };

    ctx.fillStyle = '#0b1e26';
    ctx.fillRect(0, 0, W, H);
    colors.forEach((c, i) => {
      const x = colors.length === 1 ? W * 0.8 : (W * i) / (colors.length - 1);
      const glow = ctx.createRadialGradient(x, 0, 0, x, 0, 820);
      glow.addColorStop(0, c + '70');
      glow.addColorStop(1, c + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
    });
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 4;
    ctx.strokeRect(40, 40, W - 80, H - 80);

    const inner = W - 2 * PAD;
    const name = fit(ctx, player, inner, 1, 52, BOLD);
    text(name.lines[0], PAD, 180, BOLD.replace('$', name.size), TEXT);
    const head = fit(ctx, title, inner, 1, 92, CINZEL);
    text(head.lines[0], PAD, 290, CINZEL.replace('$', head.size), GOLD);

    text(hero.label, PAD, 480, BODY.replace('$', 40), MUTED);
    const big = fit(ctx, hero.value, inner, 3, 104, CINZEL);
    let y = 480 + big.size + 24;
    for (const line of big.lines) { text(line, PAD, y, CINZEL.replace('$', big.size), TEXT); y += big.size * 1.12; }
    text(hero.note, PAD, y - big.size * 0.35, BODY.replace('$', 40), MUTED);

    const top = 1010, rowH = 212, colW = inner / 2;
    facts.slice(0, 6).forEach((f, i) => {
      const x = PAD + (i % 2) * colW, fy = top + Math.floor(i / 2) * rowH;
      ctx.fillStyle = '#d9a441';
      if (i % 2 === 0) ctx.fillRect(PAD, fy - 40, inner, 2);
      text(f.label, x, fy + 20, BODY.replace('$', 34), MUTED);
      const v = fit(ctx, f.value, colW - 36, 2, 62, BOLD);
      v.lines.forEach((l, n) => text(l, x, fy + 34 + v.size * (n + 1) * 1.05, BOLD.replace('$', v.size), TEXT));
    });
    text('TAP – Track & Play', PAD, H - 110, BOLD.replace('$', 36), GOLD);

    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Kein Bild'))), 'image/png'));
  }

  function download(file) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = file.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  const canShare = (file) => !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] }));

  return { render, download, canShare };
})();
