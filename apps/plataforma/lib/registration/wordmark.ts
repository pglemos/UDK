/**
 * Marca UDK em branco embutida no código. Não lê arquivo: a função serverless do Vercel
 * não garante que public/ esteja no bundle, e a credencial não pode depender disso.
 * Cópia de public/brand/udk-wordmark-white.svg.
 */
export const UDK_WORDMARK_WHITE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 402" role="img" aria-labelledby="title"><title id="title">UDK</title><path fill="#ffffff" fill-rule="evenodd" d="M 789 311 L 842 199 L 878 128 L 879 122 L 771 93 L 771 91 L 1101 91 L 1115 92 L 1127 95 L 1134 99 L 1140 106 L 1142 112 L 1140 122 L 1113 180 L 1086 237 L 1074 257 L 1060 274 L 1041 288 L 1024 296 L 1004 303 L 982 308 L 960 311 Z M 2000 0 L 1695 205 L 1838 402 L 1637 402 L 1507 239 L 1424 402 L 1276 402 L 1465 0 L 1624 0 L 1544 164 L 1799 0 Z M 771 0 L 596 402 L 1000 402 L 1036 400 L 1075 394 L 1110 383 L 1144 367 L 1172 348 L 1198 324 L 1218 299 L 1235 272 L 1291 155 L 1300 132 L 1304 111 L 1304 94 L 1301 77 L 1295 62 L 1285 48 L 1272 36 L 1255 25 L 1237 17 L 1217 11 L 1192 6 L 1165 3 L 1135 1 L 1103 0 Z M 159 0 L 0 341 L 0 354 L 3 365 L 8 375 L 16 383 L 25 390 L 37 395 L 51 399 L 68 401 L 91 402 L 385 402 L 414 401 L 440 398 L 464 394 L 486 387 L 507 377 L 525 365 L 542 351 L 556 333 L 569 313 L 714 0 L 526 0 L 394 286 L 385 300 L 374 310 L 361 314 L 346 313 L 159 313 L 150 311 L 146 306 L 146 299 L 151 286 L 282 0 Z"/></svg>`;

export function wordmarkDataUrl(): string {
  return `data:image/svg+xml,${encodeURIComponent(UDK_WORDMARK_WHITE_SVG)}`;
}
