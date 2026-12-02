# AI usage

Loop was built with AI assistance (Grok Bot) for scaffolding, Foundry contract tests, UI wiring, and QoreChain SDK integration (QoreSeal / QoreSign / EVM window).

Human decisions and verification:
- Product scope and UX direction from the Build Before Q-Day PRD
- Manual review of contract tests (20/20 Foundry) and crypto prove script (`npm run prove`)
- Live testnet deploy of `LoopEscrow` on qorechain-diana by the builder after funding and opening an EVM authorization window
- No fabricated endpoints, keys, or demo data; all crypto paths call real `@qorechain/qoreseal` / `@qorechain/qoresign` APIs

AI did not submit the hackathon entry or sign transactions with a user's personal wallet keys beyond the dedicated deployer key generated for this project.
