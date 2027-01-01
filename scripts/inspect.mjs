import { imageSize } from "image-size";
import { fetchTree, hashTree } from "./hash-plugin.mjs";
import { scan } from "./security-scan.mjs";

const [, , remote, commit] = process.argv;
const { files, total } = fetchTree(remote, commit);
const media = [];
for (const [name, bytes] of files) {
  if (/\.(png|jpg|webp)$/.test(name)) {
    const { width, height } = imageSize(bytes);
    media.push({ name, width, height, bytes: bytes.length });
  }
}
console.log(JSON.stringify({
  remote, commit, contentSha256: hashTree(files), files: files.size, total, media,
  signals: [...new Set(scan(files).map(f => f.rule))],
}, null, 2));
