// Small QR code maker (byte mode, error level L, up to 106 characters).
// Written for this project so the ticket works offline with no library.
function makeQR(text) {
  const bytes = [...new TextEncoder().encode(text)];
  // [data bytes, error-correction bytes] for QR versions 1 to 5
  const sizes = [[19, 7], [34, 10], [55, 15], [80, 20], [108, 26]];
  const v = sizes.findIndex(([d]) => bytes.length <= d - 2) + 1;
  if (!v) throw new Error("Link is too long for the ticket QR code");
  const [dataLen, ecLen] = sizes[v - 1], size = 17 + 4 * v;

  // 1. Text to bits: mode, length, characters, padding
  let bits = "0100" + bytes.length.toString(2).padStart(8, "0")
    + bytes.map(b => b.toString(2).padStart(8, "0")).join("") + "0000";
  bits = bits.slice(0, dataLen * 8);
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, "0");
  const data = bits.match(/.{8}/g).map(b => parseInt(b, 2));
  for (let pad = 0xec; data.length < dataLen; pad ^= 0xec ^ 0x11) data.push(pad);

  // 2. Reed-Solomon error correction, so a slightly damaged code still scans
  const mul = (a, b) => {
    let r = 0;
    for (; b; b >>= 1) { if (b & 1) r ^= a; a = (a << 1) ^ (a & 128 ? 0x11d : 0); }
    return r;
  };
  let gen = [1];
  for (let i = 0, root = 1; i < ecLen; i++, root = mul(root, 2)) {
    const next = [...gen, 0];
    gen.forEach((g, j) => next[j + 1] ^= mul(g, root));
    gen = next;
  }
  const ec = new Array(ecLen).fill(0);
  for (const d of data) {
    const factor = d ^ ec.shift();
    ec.push(0);
    for (let j = 0; j < ecLen; j++) ec[j] ^= mul(gen[j + 1], factor);
  }

  // 3. Fixed patterns: corners, timing lines, alignment square, format bits
  const grid = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) grid[y][x] = !!dark; };
  const square = (cx, cy, r, rings) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
      set(cx + dx, cy + dy, rings.includes(Math.max(Math.abs(dx), Math.abs(dy))));
  };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) square(x, y, 4, [0, 1, 3]);
  if (v > 1) square(size - 7, size - 7, 2, [0, 2]);
  let rem = 0b01000; // level L, mask pattern 0
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const format = ((0b01000 << 10) | rem) ^ 0x5412, f = i => (format >> i) & 1;
  for (let i = 0; i < 6; i++) set(8, i, f(i));
  set(8, 7, f(6)); set(8, 8, f(7)); set(7, 8, f(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, f(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, f(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, f(i));
  set(8, size - 8, true);

  // 4. Fill the free squares in a zigzag and flip a checkerboard (mask 0)
  const all = [...data, ...ec];
  let n = 0;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < size; k++) for (let x = right; x > right - 2; x--) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - k : k;
      if (grid[y][x] !== null) continue;
      const bit = n < all.length * 8 ? (all[n >> 3] >> (7 - (n & 7))) & 1 : 0;
      grid[y][x] = !!(bit ^ ((x + y) % 2 === 0));
      n++;
    }
  }
  return grid;
}
function qrSvg(text) {
  const g = makeQR(text), m = 4;
  const path = g.flatMap((row, y) => row.map((on, x) => on ? `M${x + m} ${y + m}h1v1h-1z` : "")).join("");
  return `<svg viewBox="0 0 ${g.length + 2 * m} ${g.length + 2 * m}" role="img" aria-label="QR code to choose your leaving time" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h99v99H0z"/><path d="${path}"/></svg>`;
}
