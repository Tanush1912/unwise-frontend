import { readdirSync, statSync, writeFileSync } from "node:fs"

// Runs whenever worker.mjs is packed, because Cloudflare does not tell a worker how large a file is.
const folder = ".open-next/assets/film/"
writeFileSync(".open-next/film-sizes.json", JSON.stringify(Object.fromEntries(readdirSync(folder).map((name) => [`/film/${name}`, statSync(folder + name).size]))))
