// URL of a file under public/data, tagged with the build's version. GitHub
// Pages lets browsers cache data files, so without the tag a returning visitor
// can keep seeing the previous deploy's tables after a data update.
declare const __DATA_VERSION__: string

export function dataUrl(path: string): string {
  return `${import.meta.env.BASE_URL}data/${path}?v=${__DATA_VERSION__}`
}
