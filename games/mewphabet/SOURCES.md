# Mewphabet word sources

Every word a puzzle uses is written into its payload (`content/levels/mewphabet.json`,
`src/fixtures/generated.json`); the game bundles no word list.

- Words are checked against **ENABLE** (Enhanced North American Benchmark Lexicon),
  which its authors placed in the **public domain**.
- `scripts/generate.ts` also takes any frequency-ordered English word list, used
  only to prefer familiar words. It is not shipped or copied into the repo.
- The secret alphabets, the dictionary pages and the demo page are our own.

`src/fixtures/generated.json` holds generator output for the difficulty
simulation only; it is never played and may include odd ENABLE words. Words for
real puzzles are checked by eye.
