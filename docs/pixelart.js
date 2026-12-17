// SVG pixel paths are shared by the preview, clipboard, animation frames and downloads.
(function (root) {
  'use strict';
  const sprites = ['robot', 'wave', 'wink', 'smile', 'diver', 'buoy', 'chest', 'star', 'book', 'treasure'];
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const cache = new Map();

  // Sample the vector strokes once and combine horizontal runs. The result remains crisp at every export size.
  function pixels(key, width, height, step, stroke, draw) {
    if (cache.has(key)) return cache.get(key);
    const cols = Math.ceil(width / step), rows = Math.ceil(height / step);
    ctx.canvas.width = cols;
    ctx.canvas.height = rows;
    ctx.scale(1 / step, 1 / step);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(step, stroke);
    draw(ctx);
    const data = ctx.getImageData(0, 0, cols, rows).data;
    let path = '';
    for (let y = 0; y < rows; y++) {
      let start = -1;
      for (let x = 0; x <= cols; x++) {
        if (x < cols && data[4 * (y * cols + x) + 3] >= 100) {
          if (start < 0) start = x;
        } else if (start >= 0) {
          const length = (x - start) * step;
          path += 'M' + start * step + ' ' + y * step + 'h' + length + 'v' + step + 'h-' + length + 'Z';
          start = -1;
        }
      }
    }
    if (cache.size >= 300) cache.delete(cache.keys().next().value);
    cache.set(key, path);
    return path;
  }

  function letter(g, x, weight, ink, shadow) {
    if (!g.d.length) return '';
    const path = pixels('type:' + weight + ':' + g.d.join(' '), 64, 60, 3, weight, c => {
      c.translate(6, 0);
      g.d.forEach(d => c.stroke(new Path2D(d)));
    });
    return '<g transform="translate(' + (x - 6) + ' 0)" stroke="none" shape-rendering="crispEdges">' +
      '<path transform="translate(0 3)" fill="' + shadow + '" d="' + path + '"/><path fill="' + ink + '" d="' + path + '"/></g>';
  }

  function glyph(svg, stroke) {
    const path = pixels('icon:' + stroke + ':' + svg, 24, 24, 1, stroke, c => {
      // Only local, vendored Lucide primitives reach this parser.
      const doc = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">' + svg + '</svg>', 'image/svg+xml');
      doc.querySelectorAll('path,line,rect,polyline,polygon,ellipse,circle').forEach(el => {
        const a = name => Number(el.getAttribute(name));
        const shape = new Path2D();
        switch (el.localName) {
          case 'path': c.stroke(new Path2D(el.getAttribute('d'))); return;
          case 'line': shape.moveTo(a('x1'), a('y1')); shape.lineTo(a('x2'), a('y2')); break;
          case 'rect': shape.roundRect(a('x'), a('y'), a('width'), a('height'), a('rx')); break;
          case 'ellipse': case 'circle':
            shape.ellipse(a('cx'), a('cy'), a('r') || a('rx'), a('r') || a('ry'), 0, 0, Math.PI * 2); break;
          default: {
            const pts = el.getAttribute('points').trim().split(/[ ,]+/).map(Number);
            for (let i = 0; i < pts.length; i += 2) shape.lineTo(pts[i], pts[i+1]);
            if (el.localName === 'polygon') shape.closePath();
          }
        }
        c.stroke(shape);
      });
    });
    return path ? '<path stroke="none" fill="currentColor" shape-rendering="crispEdges" d="' + path + '"/>' : svg;
  }

  function image(name, x, y, w, h, slice) {
    return '<image href="' + root.StudioArt[name] + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
      '" preserveAspectRatio="xMidYMid ' + (slice ? 'slice' : 'meet') + '" style="image-rendering:pixelated"/>';
  }
  function landscape(world, w, h, opacity) {
    if (world === 'anchor') {
      const width = Math.max(w, h*3);
      return '<svg width="' + w + '" height="' + h + '" overflow="hidden"><g opacity="' + opacity + '">' +
        image('anchor', (w-width)/2, (h-width/3)/2, width, width/3) + '</g></svg>';
    }
    return '<g opacity="' + opacity + '">' + image(world === 'anchor' ? 'anchor' : 'bot', 0, 0, w, h, true) + '</g>';
  }
  root.StudioPixel = { sprites, glyph, letter, landscape, image };
})(window);
