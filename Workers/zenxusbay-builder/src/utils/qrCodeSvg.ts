// Pure TypeScript QR Code Matrix & SVG Generator (Byte Mode, ECC-L, Versions 1-8)
// Self-contained and deterministic - zero external image URLs or network calls.

const VERSION_SPECS: Array<{
  version: number;
  size: number;
  totalDataCodewords: number;
  eccCodewordsPerBlock: number;
  maxBytes: number;
}> = [
  { version: 1, size: 21, totalDataCodewords: 19, eccCodewordsPerBlock: 7, maxBytes: 17 },
  { version: 2, size: 25, totalDataCodewords: 34, eccCodewordsPerBlock: 10, maxBytes: 32 },
  { version: 3, size: 29, totalDataCodewords: 55, eccCodewordsPerBlock: 15, maxBytes: 53 },
  { version: 4, size: 33, totalDataCodewords: 80, eccCodewordsPerBlock: 20, maxBytes: 78 },
  { version: 5, size: 37, totalDataCodewords: 108, eccCodewordsPerBlock: 26, maxBytes: 106 },
  { version: 6, size: 41, totalDataCodewords: 136, eccCodewordsPerBlock: 18, maxBytes: 134 },
  { version: 7, size: 45, totalDataCodewords: 156, eccCodewordsPerBlock: 20, maxBytes: 154 },
  { version: 8, size: 49, totalDataCodewords: 194, eccCodewordsPerBlock: 24, maxBytes: 192 },
];

const ALIGNMENT_POSITIONS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
};

const BLOCK_COUNTS: Record<number, number> = {
  1: 1,
  2: 1,
  3: 1,
  4: 1,
  5: 1,
  6: 2,
  7: 2,
  8: 2,
};

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeReedSolomonEcc(data: Uint8Array, eccCount: number): Uint8Array {
  const gen = buildGeneratorPoly(eccCount);
  const res = new Uint8Array(data.length + eccCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function encodeByteModeData(text: string): {
  version: number;
  size: number;
  codewords: Uint8Array;
} {
  const encoder = new TextEncoder();
  const rawBytes = encoder.encode(text);
  const spec =
    VERSION_SPECS.find((v) => rawBytes.length <= v.maxBytes) ??
    VERSION_SPECS[VERSION_SPECS.length - 1];
  const bytes = rawBytes.slice(0, spec.maxBytes);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxDataBits = spec.totalDataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < maxDataBits; i++) {
    bits.push(0);
  }
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxDataBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx += 1;
  }

  const dataCw = new Uint8Array(spec.totalDataCodewords);
  for (let i = 0; i < spec.totalDataCodewords; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i * 8 + b];
    }
    dataCw[i] = val;
  }

  const blocks = BLOCK_COUNTS[spec.version];
  const shortLen = Math.floor(spec.totalDataCodewords / blocks);
  const longBlocks = spec.totalDataCodewords % blocks;
  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < blocks; b++) {
    const len = shortLen + (b >= blocks - longBlocks ? 1 : 0);
    const slice = dataCw.slice(offset, offset + len);
    dataBlocks.push(slice);
    eccBlocks.push(computeReedSolomonEcc(slice, spec.eccCodewordsPerBlock));
    offset += len;
  }

  const out: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.eccCodewordsPerBlock; i++) {
    for (const blk of eccBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }

  return {
    version: spec.version,
    size: spec.size,
    codewords: new Uint8Array(out),
  };
}

function computeFormatBits(mask: number): number {
  const data = (0b01 << 3) | (mask & 0b111);
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

export function generateQrMatrix(text: string): boolean[][] {
  const { version, size, codewords } = encodeByteModeData(text || 'https://localhost:3000');

  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark;
      isFunc[r][c] = true;
    }
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (isBorder || isCore));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    if (!isFunc[6][i]) setFunc(6, i, dark);
    if (!isFunc[i][6]) setFunc(i, 6, dark);
  }

  setFunc(size - 8, 8, true);

  const align = ALIGNMENT_POSITIONS[version] || [];
  for (const r of align) {
    for (const c of align) {
      if (isFunc[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const isEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2;
          const isCenter = dr === 0 && dc === 0;
          setFunc(r + dr, c + dc, isEdge || isCenter);
        }
      }
    }
  }

  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    if (i < 7) setFunc(size - 1 - i, 8, false);
  }

  if (version >= 7) {
    let rem = version << 12;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    const verBits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((verBits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        const upward = ((right + 1) & 2) === 0;
        const row = upward ? size - 1 - vert : vert;
        if (isFunc[row][col]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        modules[row][col] = dark;
      }
    }
  }

  const applyMaskAndScore = (mask: number): { grid: boolean[][]; penalty: number } => {
    const g = modules.map((row, r) =>
      row.map((val, c) => {
        if (isFunc[r][c]) return val;
        let flip = false;
        switch (mask) {
          case 0:
            flip = (r + c) % 2 === 0;
            break;
          case 1:
            flip = r % 2 === 0;
            break;
          case 2:
            flip = c % 3 === 0;
            break;
          case 3:
            flip = (r + c) % 3 === 0;
            break;
          case 4:
            flip = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
            break;
          case 5:
            flip = ((r * c) % 2) + ((r * c) % 3) === 0;
            break;
          case 6:
            flip = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
            break;
          case 7:
            flip = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
            break;
        }
        return flip ? !val : val;
      }),
    );

    const fmt = computeFormatBits(mask);
    for (let i = 0; i <= 5; i++) {
      const bit = ((fmt >>> i) & 1) === 1;
      g[8][i] = bit;
      g[size - 1 - i][8] = bit;
    }
    g[8][7] = ((fmt >>> 6) & 1) === 1;
    g[size - 7][8] = ((fmt >>> 6) & 1) === 1;
    g[8][8] = ((fmt >>> 7) & 1) === 1;
    g[8][size - 8] = ((fmt >>> 7) & 1) === 1;
    g[7][8] = ((fmt >>> 8) & 1) === 1;
    g[8][size - 7] = ((fmt >>> 8) & 1) === 1;
    for (let i = 9; i < 15; i++) {
      const bit = ((fmt >>> i) & 1) === 1;
      g[14 - i][8] = bit;
      g[8][size - 15 + i] = bit;
    }

    let penalty = 0;
    let darkCount = 0;
    for (let r = 0; r < size; r++) {
      let runLen = 1;
      for (let c = 0; c < size; c++) {
        if (g[r][c]) darkCount++;
        if (c > 0 && g[r][c] === g[r][c - 1]) {
          runLen++;
        } else {
          if (runLen >= 5) penalty += runLen - 2;
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += runLen - 2;
    }
    for (let c = 0; c < size; c++) {
      let runLen = 1;
      for (let r = 1; r < size; r++) {
        if (g[r][c] === g[r - 1][c]) {
          runLen++;
        } else {
          if (runLen >= 5) penalty += runLen - 2;
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += runLen - 2;
    }
    const pct = (darkCount * 100) / (size * size);
    penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return { grid: g, penalty };
  };

  let best = applyMaskAndScore(0);
  for (let m = 1; m < 8; m++) {
    const candidate = applyMaskAndScore(m);
    if (candidate.penalty < best.penalty) {
      best = candidate;
    }
  }
  return best.grid;
}

export function generateQrSvgString(
  text: string,
  options?: { fg?: string; bg?: string; sizePx?: number; quietZone?: number },
): string {
  const matrix = generateQrMatrix(text);
  const fg = options?.fg ?? '#09090B';
  const bg = options?.bg ?? '#FFFFFF';
  const quiet = options?.quietZone ?? 2;
  const dim = matrix.length + quiet * 2;
  const sizePx = options?.sizePx ?? 160;

  let path = '';
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) {
        path += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="QR Code for ${text.replace(/"/g, '&quot;')}"><rect width="${dim}" height="${dim}" fill="${bg}"/><path d="${path}" fill="${fg}"/></svg>`;
}
