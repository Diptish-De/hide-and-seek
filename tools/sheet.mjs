// node tools/sheet.mjs out.jpg cols width a.jpg b.jpg ... : contact sheet
import sharp from 'sharp';
const [out, cols, w, ...f] = process.argv.slice(2), C = +cols, W = +w; const im = await Promise.all(f.map((x) => sharp(x).resize(W).toBuffer({ resolveWithObject: true }))), H = Math.max(...im.map((i) => i.info.height));
await sharp({ create: { width: C * W, height: Math.ceil(f.length / C) * H, channels: 3, background: '#000' } }).composite(im.map((i, k) => ({ input: i.data, left: (k % C) * W, top: ((k / C) | 0) * H }))).jpeg({ quality: 82 }).toFile(out);
