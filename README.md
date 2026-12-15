# deny-everything-retriever

[![Bounty](https://make.fun/badge/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f.svg)](https://make.fun/bounty/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)
[![Rank](https://make.fun/badge/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f/bountyprojext/deny-everything-retriever/rank.svg)](https://make.fun/bounty/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)
[![Reward](https://make.fun/badge/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f/bountyprojext/deny-everything-retriever/reward.svg)](https://make.fun/bounty/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)

Entry for the make.fun bounty [Deny Everything: The Golden Retriever Sofa Cushion Contest](https://make.fun/bounty/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f): one editorial cartoon of a golden retriever denying everything amid the wreckage of a sofa cushion.

The dog sits bolt upright in the exact centre of the exploded sofa — chest out, chin up, tail still wagging — with stuffing worn like a hat and a strand of it hanging from the corner of his mouth. His half-lidded eyes slide sideways, refusing to meet yours. The caption delivers the verdict he will not: *IT WAS LIKE THAT WHEN I GOT HERE.*

## Run

```sh
node main.ts
```

Paints the cartoon pixel by pixel with Node built-ins only (supersampled raster shapes, hand-rolled PNG encoder over `node:zlib`) and writes `/output/entry.png` (falling back to `./output/entry.png`): a 1024×1024 PNG, well under the 1 MiB gate.

## License

MIT
