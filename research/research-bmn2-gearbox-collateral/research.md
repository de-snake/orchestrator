# Deep Research: BMN2 as Collateral in Gearbox Lending Protocol

**Date:** 2026-02-18
**Status:** Complete
**Questions researched:** 13/13
**Sources consulted:** 40

---

## Research Questions

### Landscape
| # | Status | Question |
|---|--------|----------|
| L1 | done | What is the current state of tokenized hashrate products — who else besides Blockstream offers hashrate-backed securities/tokens, and how do they compare? |
| L2 | done | What is Gearbox Protocol's current architecture — how does it handle collateral types, and what yield strategies does it support? |
| L3 | done | What DeFi protocols currently accept Liquid Network assets or security tokens as collateral, if any? |

### Mechanics
| # | Status | Question |
|---|--------|----------|
| M1 | done | How does BMN2 technically work on the Liquid Network — what token standard, how is it transferred, and what are the KYC/transfer restrictions? |
| M2 | done | How does Gearbox's credit account and allowed-list system work — what's the process for adding a new collateral type? |
| M3 | done | What bridge or wrapper mechanisms exist to bring Liquid Network tokens (like BMN2) into Ethereum/EVM DeFi? |

### Comparison
| # | Status | Question |
|---|--------|----------|
| C1 | done | How does using BMN2 as collateral compare to other BTC yield strategies in DeFi (e.g., staking WBTC, Babylon BTC staking, mining-backed tokens)? |
| C2 | done | What are the tradeoffs of BMN2 vs direct BTC spot exposure for generating yield in lending protocols? |

### Case Studies
| # | Status | Question |
|---|--------|----------|
| S1 | done | Has anyone successfully used hashrate-backed tokens or mining notes as DeFi collateral before? What were the results? |
| S2 | done | What existing integrations or partnerships does STOKR/Blockstream have with DeFi protocols or lending platforms? |

### Failure Modes
| # | Status | Question |
|---|--------|----------|
| F1 | done | What are the regulatory risks of using a Luxembourg-registered security token as DeFi collateral — could this create compliance issues for Gearbox? |
| F2 | done | What are the liquidity and price discovery risks for BMN2 — how would a lending protocol reliably value it for collateral purposes? |
| F3 | done | What happens to BMN2 collateral if hashrate economics deteriorate (e.g., hashprice crashes, mining becomes unprofitable) — how would liquidation work? |

---

## Questions & Findings

### L1: What is the current state of tokenized hashrate products — who else besides Blockstream offers hashrate-backed securities/tokens, and how do they compare?

**Sources:**
1. [Tokenizing Hashrate: Blockstream Mining Note 2 (BMN2)](https://hashrateindex.com/blog/tokenizing-hashrate-blockstream-mining-note-2-bmn2/) — blog — 2024-08-08
2. [Blockstream Mining Raises Fresh Round of Note That Offers Exposure to Bitcoin Hashrate](https://www.coindesk.com/business/2024/09/05/blockstream-mining-starts-third-investment-round-for-hashrate-backed-tokenized-note) — blog — 2024-09-05
3. [Omnes Mining Note (OMN)](https://www.omnes.io/omn) — docs — 2025
4. [GoMining — Review of the RWA Protocol That Tokenizes Physical Bitcoin Hashrate](https://medium.com/coinmonks/gomining-review-of-the-rwa-protocol-that-tokenizes-physical-bitcoin-hashrate-1c0d7ea6c455) — blog — 2024-03-13
5. [Mining As A Service vs Securitised Hash Rate](https://www.sazmining.com/blog/mining-as-a-service-securitised-hash-rate) — blog — undated
6. [Bitcoin Hashrate Tokens Are Still a Mess](https://compassmining.io/education/bitcoin-hashrate-tokens-are-still-a-mess) — blog — 2023

**Finding:**

Blockstream remains the dominant player in the tokenized hashrate securities space, having pioneered the model with BMN1 in 2021 and following up with BMN2 in mid-2024. BMN1 ran for 36 months, issued approximately 156 tokens through STOKR, raised over $50M, and delivered a 32% BTC-denominated return and 57% fiat return. BMN2 is structured as a 48-month EU-compliant security token at $31,000 per token, each representing 1 PH/s of hashrate, issued on the Liquid Network. It features improvements over BMN1 including interim redemption rights (for holders of 30%+ of circulating supply), potential Fidelity Digital Assets custody, and a 50% buffer against hashrate shortfalls (up from 10%). Secondary trading occurs on SideSwap, MERJ Exchange, and Bitfinex Securities [1][2].

Two notable competitors have emerged. **Omnes** (omnes.io) is launching the Omnes Mining Note (OMN), a near-identical product structured as a Luxembourg securitization fund with a 48-month term, 1 PH/s per token backing, a $200M target raise, and a $200,000 minimum investment. OMN uses the ERC-3643 standard for compliance (KYC/AML) rather than Blockstream's Liquid Network issuance [3]. **GoMining** takes a very different approach, tokenizing hashrate as NFTs on Ethereum/Polygon rather than as regulated securities. GoMining NFTs represent "liquid bitcoin hashrate" (LBH) and allow users to mine BTC through a gamified interface without operating hardware, but its NFT model lacks the regulatory clarity of Luxembourg securitization frameworks [4]. Additionally, **Luxor Technology** offers hashrate forwards (derivatives up to 12 months), which are distinct from tokenized securities but serve overlapping hedging purposes [1].

The space remains nascent and, as Compass Mining observed, "still a mess" — with issues around utility, investor trust, secondary market liquidity, and design limitations preventing broader adoption [6]. Blockstream's approach stands out for its regulatory compliance (EU-registered, ISIN assigned), secondary market infrastructure, and track record.

**Confidence:** Medium-High
**Open threads:** Omnes has not yet launched — worth monitoring. Luxor's hashrate forwards market and any new entrants from traditional mining companies warrant tracking.

---

### L2: What is Gearbox Protocol's current architecture — how does it handle collateral types, and what yield strategies does it support?

**Sources:**
1. [Gearbox Protocol V3: The Onchain Credit Layer](https://blog.gearbox.finance/gearbox-protocol-v3-the-onchain-credit-layer/) — blog — 2023-10-31
2. [Gearbox Protocol: 2024 Recap and Wind of Change](https://blog.gearbox.finance/gearbox-protocol-2024-recap-and-wind-of-change/) — blog — 2024-12-23
3. [Gearbox Protocol - Composable Leverage](https://gearbox.finance/) — docs — current
4. [Gearbox: Modular Leverage](https://blog.gearbox.finance/gearbox-modular-leverage/) — blog — 2024-04-29
5. [Consensys: Gearbox Protocol Overview](https://consensys.io/blog/gearbox-protocol-a-composable-leverage-protocol-in-defi) — blog — undated

**Finding:**

Gearbox Protocol V3 is built around **Credit Account abstraction** — each borrower gets a dedicated smart contract that holds both collateral and borrowed funds. Passive lenders deposit assets into lending pools and earn yield (with ERC-4626 "Diesel tokens" representing shares), while leverage users borrow via Credit Accounts to execute trades, farm yields, or create leveraged positions across integrated DeFi protocols. Up to 10x leverage is available [1][3].

Collateral handling in V3 introduced: **collateral limits** (protocol-wide caps per asset), the **Quotas system** (individual users reserve how much of a capped collateral asset counts toward their Health Factor), **Gauges** (voted on by GEAR stakers to determine interest rate premiums per quota), and **Risk-Specific Lending Pools** (Alpha pools vs. bluechip pools allowing lenders to opt into risk tiers) [1].

Yield strategies supported include: leveraged staking (stETH, ezETH, eETH), leveraged LP farming (Curve, Convex, Yearn), leveraged basis yield (Ethena sUSDe), leveraged restaking (Symbiotic, EigenLayer), and margin trading on Uniswap. In 2024, 40+ new assets were integrated across Ethereum, Arbitrum, and Optimism. The protocol earned over $4M in revenue with 80%+ pool utilization. Key 2025 plans include Credit Account Abstraction in wallets, permissionless multi-chain deployment, and AI agent-driven strategy management [2].

**Confidence:** High
**Open threads:** Gearbox docs undergoing restructuring around "permissionless credit layer" rebrand for 2025.

---

### L3: What DeFi protocols currently accept Liquid Network assets or security tokens as collateral, if any?

**Sources:**
1. [Liquid Network homepage](https://liquid.net/) — docs — current
2. [Blockstream: Liquid Network Security Tokens](https://blockstream.com/liquid/security-tokens/) — docs — current
3. [Blockstream Strategic Update 2025](https://blockstream.com/press-releases/2025-04-28-blockstream-shares-key-strategic-update-growth-expansion-2025/) — press release — 2025-04-28
4. [Blockstream to Launch 3 Funds After Securing Multi-Billion Dollar Investment](https://www.coindesk.com/business/2025/03/04/blockstream-to-launch-3-funds-after-securing-multi-billion-dollar-investment) — blog — 2025-03-04
5. [Liquid Ecosystem Update](https://blog.blockstream.com/liquid-ecosystem-update/) — blog — 2023-01-06
6. [Guide to using the Liquid Network](https://atlas21.com/guide-to-using-the-liquid-network/) — blog — 2025-02-04

**Finding:**

**No mainstream DeFi lending protocols (Aave, Compound, Maker, Morpho, etc.) currently accept Liquid Network native assets as collateral.** Liquid operates as a federated Bitcoin sidechain with its own UTXO model and Confidential Transactions, architecturally incompatible with EVM-based DeFi without bridging. The Liquid ecosystem has its own nascent financial infrastructure: SideSwap (atomic swaps/DEX), TDEX, and Fuji.Money (experimental synthetic assets/loans on Liquid using L-BTC as collateral) [5][6].

Liquid Network TVL is $4.2B, with $2.1B in Mifiel promissory notes, $645M in BMN2, $97M in USDT, $30M in USTBL. These assets trade within the Liquid ecosystem (Bitfinex Securities, MERJ Exchange, SideSwap) rather than being composable with Ethereum DeFi [1][2].

Notably, Blockstream's 2025 strategic pivot includes a **Bitcoin-backed lending fund** (Income Fund, $100K-$5M loans) and a hedge fund (Alpha Fund) — Blockstream is building its own lending infrastructure rather than relying on existing DeFi protocols [3][4]. The July 2025 launch of **Simplicity** (smart contract language for Liquid) could eventually enable more DeFi-like primitives natively on Liquid.

**Confidence:** Medium-High
**Open threads:** Fuji.Money's current status deserves verification. Simplicity smart contracts could change the Liquid DeFi picture. Blockstream's institutional funds may create a closed-loop lending ecosystem.

---

### M1: How does BMN2 technically work on the Liquid Network — what token standard, how is it transferred, and what are the KYC/transfer restrictions?

**Sources:**
1. [Transfer Restricted Assets - Liquid Developer Docs](https://docs.liquid.net/docs/transfer-restricted-assets) — docs — 2022 (updated 2025)
2. [Tokenizing Hashrate: Blockstream Mining Note 2 (BMN2)](https://hashrateindex.com/blog/tokenizing-hashrate-blockstream-mining-note-2-bmn2/) — blog — 2024-08-08
3. [Blockstream and STOKR Launch BMN2](https://blockstream.com/press-releases/2024-07-18-blockstream-and-stokr-reunite-for-the-launch-of-the-blockstream-mining-note-2/) — press release — 2024-07-18
4. [BMN2 Relevant Information Document - Bitfinex Securities](https://static.bitfinex.com/securities/BMN2-Offering-Document.pdf) — docs — 2025-07
5. [Blockstream AMP Overview](https://docs.liquid.net/docs/blockstream-amp-overview) — docs — 2022

**Finding:**

BMN2 is a **Liquid Network Issued Asset** — not an ERC-20 or any Ethereum-compatible token. There is no "token standard" in the ERC-20 sense; each asset is identified by a unique 256-bit asset ID derived from its issuance transaction, and the Liquid consensus layer natively tracks UTXO balances. Liquid uses Confidential Transactions by default, meaning both asset type and amount are cryptographically blinded [1][4].

BMN2 is specifically a **Transfer Restricted Asset** managed through **Blockstream AMP** (Asset Management Platform) [1][5]. Before the Blockstream Green wallet co-signs any transaction involving BMN2, it queries the AMP server to verify that the receiving address belongs to an investor who: (a) has a registered Green Managed Assets Account (GAID), and (b) is assigned to the correct **categories** defined by the issuer (STOKR/ORO Fund). These categories encode KYC/accreditation requirements — verified non-U.S. qualified investors who have passed KYC through STOKR [2][3]. If the receiver doesn't meet requirements, Green refuses to co-sign and the transfer is blocked. The issuer can also define a custom authorization API endpoint for more granular control [1].

Transfers can only occur between Blockstream Green Managed Assets wallets or back to the issuer's treasury. Secondary trading on Bitfinex Securities, SideSwap, and MERJ all flows through the AMP authorization layer. Each BMN2 is fractionalizable to 0.01 BMN2 and has an ISIN [2][4].

**Confidence:** High
**Open threads:** Exact AMP category codes for BMN2 are not public.

---

### M2: How does Gearbox's credit account and allowed-list system work — what's the process for adding a new collateral type?

**Sources:**
1. [Building Adapters - Gearbox Dev Docs](https://dev.gearbox.finance/integrations/build/overview) — docs — current
2. [Debt and Collateral - Gearbox Dev Docs](https://dev.gearbox.finance/core/debt-collateral) — docs — current
3. [Adding Required Price Feeds - Gearbox Permissionless Docs](https://docs.gearbox.fi/gearbox-permissionless-doc/step-by-step-guides/adding-required-price-feeds) — docs — 2025
4. [Main DAO Governance - Gearbox Docs](https://docs.gearbox.finance/governance/setup) — docs — 2024
5. [Gearbox Protocol V3: The Onchain Credit Layer](https://blog.gearbox.fi/gearbox-protocol-v3-the-onchain-credit-layer/) — blog — 2023-10-31
6. [Dual-oracle pricing and loss policy](https://docs.gearbox.fi/gearbox-permissionless-doc/competitive-advantages/dual-oracle-pricing-and-loss-policy) — docs — 2025

**Finding:**

Gearbox enforces solvency via an **Allowed List** policy with two dimensions: an **allowed contracts list** (which DeFi protocols the Credit Account can interact with) and an **allowed tokens list** (which ERC-20 tokens count as collateral) [1][2]. Only tokens on the allowed list, with proper price feeds and risk parameters, contribute to collateral calculation.

Adding a new collateral type requires multiple steps. First, the token must be **ERC-20** (non-rebasing; rebasing tokens need a wrapper). A **price feed** must exist — Gearbox V3 uses a **dual-oracle system** with a Main feed (for liquidation health checks) and a Reserve feed (protects LPs from oracle manipulation) [6]. The Price Feed Store (PFS) is a chain-specific registry; only the **Instance Owner** multisig can add tokens and feeds to PFS [3]. If the token lacks a Chainlink feed (LP tokens, wrapped positions), a custom price feed contract must be written. Second, if users need to interact with an external protocol to acquire/manage the token, an **adapter** must be built — inheriting `AbstractAdapter` to ensure interactions flow through the Credit Account safely [1]. Adapters must pass security audits. Third, DAO governance (Snapshot votes + multisig) sets **risk parameters**: Liquidation Threshold, quota limits (per-account and per-pool), quota interest rate, and trading fees [2][4]. Most collateral tokens are **quoted tokens**, meaning users must explicitly reserve a quota. Tokens can be given **forbidden** status if risk conditions change [2].

Gearbox is moving toward a **permissionless** model where curators can configure new credit pools and collateral without full DAO votes, but the Instance Owner multisig still gates PFS additions [3].

**Confidence:** High
**Open threads:** Gearbox permissionless docs undergoing migration. Worth checking governance forum for recent collateral addition proposals.

---

### M3: What bridge or wrapper mechanisms exist to bring Liquid Network tokens (like BMN2) into Ethereum/EVM DeFi?

**Sources:**
1. [Smart Bitcoin RSK-BTC, L-BTC and pBTC — How do they compare?](https://medium.com/pnetwork/smart-bitcoin-rsk-btc-l-btc-and-pbtc-how-do-they-compare-18ee84436bf0) — blog — 2020-04-09
2. [Technical Overview - Liquid Developer Docs](https://docs.liquid.net/docs/technical-overview) — docs — current
3. [Transfer Restricted Assets - Liquid Developer Docs](https://docs.liquid.net/docs/transfer-restricted-assets) — docs — current
4. [Liquid Network Homepage](https://liquid.net/) — site — current
5. [Analyzing tBTC against wBTC and cbBTC](https://www.lxresearch.co/analyzing-tbtc-against-wbtc-and-cbbtc/) — blog — 2024-11-15

**Finding:**

There is currently **no production bridge or wrapper mechanism** that can bring arbitrary Liquid Network Issued Assets (including BMN2) to Ethereum or any EVM chain. The challenge is twofold: architectural and regulatory.

Architecturally, Liquid's peg mechanism only works for **L-BTC** (native BTC peg asset), managed by the Liquid Federation (~65 functionaries). There is no generalized bridge for other Issued Assets. Existing BTC-to-Ethereum bridges (wBTC, tBTC, cbBTC) custody native BTC and mint ERC-20 equivalents — none support Liquid assets [1][2][5].

Regulatorily, BMN2's **Transfer Restricted** status via AMP creates a hard constraint. Every transfer requires AMP server authorization verifying the receiver's KYC category. A bridge contract on Ethereum would not have a Green Managed Assets Account and couldn't satisfy transfer restrictions. The token literally cannot move to a non-approved address [3].

A hypothetical pathway would require: (1) a custodial intermediary holding BMN2 in an AMP-registered wallet and minting a corresponding ERC-20 "wrapped BMN2" on Ethereum, with (2) the wrapper enforcing equivalent KYC/transfer restrictions on the EVM side (similar to ERC-1400/ERC-3643 security token standards), and (3) explicit authorization from both STOKR and Blockstream. No such mechanism exists today or appears to be in development. Blockstream's ecosystem is intentionally Bitcoin-native.

**Confidence:** High
**Open threads:** Blockstream acquired Distributed Lab (Nov 2025) and launched Simplicity on Liquid (July 2025) — could theoretically enable more programmable bridging. Worth investigating whether RWA platforms (Securitize, Centrifuge) have explored Liquid-to-Ethereum bridges.

---

### F2: What are the liquidity and price discovery risks for BMN2 — how would a lending protocol reliably value it for collateral purposes?

**Sources:**
1. [BMN2 Dashboard: Blockstream Mining](https://bmn2.mining.blockstream.com/) — docs — 2026-02-08
2. [Improving Lending Protocols with Liquidity Oracles](https://www.pyth.network/blog/improving-lending-protocols-with-liquidity-oracles) — blog — 2022-08-09
3. [BMN2 Price - Phemex](https://phemex.com/price/blockstream-mining-note-2) — docs — 2026-02-18
4. [Blockstream Mining Note 2 - RWA.xyz](https://app.rwa.xyz/assets/BMN2) — docs — 2026
5. [5 RWA Oracle Designs That Survive Liquidity Crunches](https://medium.com/@duckweave/5-rwa-oracle-designs-that-survive-liquidity-crunches-a6db631e9f35) — blog — 2026-01-02
6. [Euler Docs - Price Oracles](https://docs.euler.finance/concepts/core/price-oracles) — docs — 2025

**Finding:**

BMN2 faces severe liquidity and price discovery challenges that would make it exceptionally difficult to use as DeFi lending collateral. The BMN2 dashboard [1] reports a current value per token of approximately $52,000-$57,000 as of early February 2026, with ~19,455 BMN2 tokens in circulation representing ~$1B in total value. However, secondary market trading is extraordinarily thin. Price aggregator sites like Phemex [3] show 24-hour trading volumes as low as $53 — effectively zero meaningful liquidity. The token trades on SideSwap DEX, Bitfinex Securities, and MERJ Exchange, but none of these are venues that existing DeFi oracle networks (Chainlink, Pyth, etc.) monitor. RWA.xyz [4] tracks BMN2 with an ISIN (LU2954899014) and reports a NAV of ~$51,199, but this is a calculated figure, not a market-traded price.

The oracle problem for BMN2 is essentially unsolvable with current infrastructure. Standard DeFi oracles rely on aggregating price data from high-frequency, high-volume trading venues. As Pyth's research on liquidity oracles [2] explains, lending protocols need to account for market impact — if collateral cannot be liquidated at the oracle price, the protocol absorbs bad debt. For BMN2, the market impact of liquidating even a single token could be massive given daily volumes near zero. A BMN2 oracle would likely need to be a custom NAV-based oracle: each token's value = (BTC already mined per token * BTC price) + (remaining days * current hashprice), which is exactly the formula Blockstream publishes on the BMN2 dashboard [1]. However, this is a model-based price, not a market price, and no standard DeFi oracle provider publishes it. Building such an oracle would require accepting a bespoke price feed from Blockstream itself — introducing trust assumptions and single-point-of-failure risks fundamentally at odds with Gearbox's dual independent oracle requirement [6].

Given these constraints, an appropriate LTV would need to be extremely conservative — likely 20-30% at most — to account for illiquidity discount, inability to liquidate quickly, and NAV model risk. By comparison, liquid assets like ETH or WBTC typically get 75-82% LTV. Even at 25% LTV, the protocol would face the practical problem that no liquidator could profitably purchase BMN2 collateral in a timely manner.

**Confidence:** High
**Open threads:** Whether Blockstream has plans to publish an API-accessible price feed; whether MERJ Exchange listing provides meaningful price discovery; exact spread on SideSwap BMN2/L-BTC atomic swaps.

---

### F1: What are the regulatory risks of using a Luxembourg-registered security token as DeFi collateral — could this create compliance issues for Gearbox?

**Sources:**
1. [Tokenised RWAs — Legal-Risk Cartography](https://research.llamarisk.com/research/tokenised-rwas-legal-risk-cartography) — research — 2025-05-19
2. [EU Regulations: Challenges for DeFi Lending Protocols](https://research.llamarisk.com/research/eu-regulations-defi-protocols) — research — 2024-04-04
3. [RWA Tokenization in the EU: Most Suitable Jurisdictions](https://legalnodes.com/article/rwa-tokenization-in-the-eu-most-suitable-jurisdictions-and-regulatory-frameworks-for-2025-and-beyond) — blog — 2025-10-29
4. [Luxembourg's New Law: a Game Changer for Crypto Assets & Green Bonds?](https://www.dlapiper.com/en-us/insights/publications/2025/02/luxembourgs-new-law-a-game-changer-for-crypto-assets-green-bonds) — blog — 2025-02-11
5. [STOKR Product Update - December 2024](https://stokr.io/stoke-post/product-update-december-2024) — blog — 2024-12-20
6. [Decentralisation under MiCA: the Definitive Handbook for DeFi](https://blog.bcas.io/decentralisation-under-mica-the-definitive-handbook-for-defi) — blog — 2024-09-03

**Finding:**

BMN2 is unambiguously a security — a Luxembourg-registered securitization note with ISIN LU2954899014, falling squarely under MiFID II as a transferable security [3]. This has profound implications for any DeFi protocol handling it. Under EU law [1], DeFi protocols that "list, pool, or lend" tokens qualifying as securities encounter technology-neutral capital-markets statutes. A lending protocol accepting BMN2 as collateral could be re-characterized as operating a "multilateral trading facility" (MiFID II Art. 4(1)(22)) or providing "investment services" if it facilitates exchange, custody, or liquidation of securities. MiFID II requires entities performing these functions to obtain specific licenses — an MTF license, transparency obligations under RTS 2, and market surveillance capabilities. A permissionless protocol like Gearbox cannot obtain these.

MiCA explicitly does not cover security tokens — Recital 22 excludes them, leaving them under MiFID II/Prospectus Regulation [2][6]. MiCA also excludes lending and borrowing of crypto-assets from its scope. This creates a regulatory gap: DeFi lending of non-security crypto-assets is currently unregulated in the EU, but lending involving actual securities has never been in a grey zone — it is regulated under existing securities law. LlamaRisk identifies specific liability vectors [1]: DAO governance-token holders could face "joint and several liability under partnership analogies"; core developers could be identified as "persons in control" of DLT markets (per ESMA 2023 guidance); and interface operators are the "easiest enforcement hook."

The Luxembourg dimension adds further complexity [3][4]. BMN2 is issued by a Luxembourg securitization vehicle governed by EU Prospectus Regulation and Luxembourg securitization law. Using it in a permissionless smart contract could be construed as unauthorized public offering or unauthorized operation of a secondary market. STOKR's own platform [5] implements MiFID II professional certification and U.S. accreditation checks — even the issuer treats distribution as requiring securities-law gatekeeping. The precedent from Aave is instructive: Aave launched "Horizon" as an isolated, permissioned deployment specifically to handle RWAs while maintaining securities-law compliance through wallet whitelisting for accredited investors only [1].

**Confidence:** High
**Open threads:** EU Commission's DeFi assessment report (due Dec 2024) may clarify treatment of security tokens in DeFi lending. DLT Pilot Regime (up for review in 2026) could provide a sandbox pathway.

---

### S2: What existing integrations or partnerships does STOKR/Blockstream have with DeFi protocols or lending platforms?

**Sources:**
1. [STOKR Surpasses $1 Billion in Tokenized Asset Volume](https://stokr.io/stoke-post/$1-billion-tokenized-asset-volume) — press release — 2025-05-27
2. [STOKR Product Update - December 2024](https://stokr.io/stoke-post/product-update-december-2024) — blog — 2024-12-20
3. [STOKR, STOs, and the Reformation of Capital Markets](https://blog.liquid.net/stokr-stos-and-the-reformation-of-capital-markets/) — blog — 2021-11-15
4. [Blockstream and STOKR Reunite for Launch of BMN2](https://blockstream.com/press-releases/2024-07-18-blockstream-and-stokr-reunite-for-the-launch-of-the-blockstream-mining-note-2/) — press release — 2024-07-18
5. [ERC3643 Association Welcomes 24 New Members](https://www.erc3643.org/news/erc3643-association-welcomes-24-new-members-to-advance-the-institutional-tokenization-standard) — press release — 2025-06-10

**Finding:**

Neither STOKR nor Blockstream has any announced integration with a DeFi lending protocol, and there is no evidence of any bridge from Liquid Network to EVM or any exploration of ERC-3643 or other EVM-compatible security token standards by either organization. STOKR's entire infrastructure is built on the Liquid Network using Blockstream's AMP for transfer restrictions and KYC enforcement [3]. STOKR has positioned itself as building "capital markets on Bitcoin" rather than pursuing multi-chain or EVM strategies. The company surpassed $1B in tokenized asset volume in May 2025 [1], driven primarily by BMN2 ($790M) and hashrate-backed debt products ($400M+). Its growth strategy is focused on institutional partnerships and a Tokenization-as-a-Service (TaaS) API — oriented toward traditional finance, not DeFi.

STOKR's platform [2] is focused on conventional capital-markets infrastructure: KYC via Sumsub, fiat payments via Mangopay, MiFID II professional certification. Secondary market data comes from SideSwap and Bitfinex Securities. There is no mention of any DeFi integration, EVM bridging, or smart-contract lending functionality.

Blockstream's trajectory confirms this direction. In July 2025, Blockstream launched "Simplicity" (smart contracting for Bitcoin/Liquid), designed to stay within the Bitcoin ecosystem. They also acquired Elysium Lab to form "Blockstream Europe" in Switzerland and integrated Distributed Lab's engineering team — all focused on Bitcoin-native infrastructure. Notably, STOKR is NOT a member of the ERC3643 Association [5], whose 92+ members include DTCC, ABN AMRO, Fireblocks, and tZERO. The absence from this consortium is a strong signal that EVM integration is not on their roadmap.

**Confidence:** High
**Open threads:** Whether STOKR's February 2026 update contains new DeFi announcements; whether Simplicity could enable DeFi-like operations natively on Liquid; whether any third party has independently attempted to bridge Liquid assets to EVM.

---

### C1: How does using BMN2 as collateral compare to other BTC yield strategies in DeFi?

**Sources:**
1. [BTC Yield Strategies: Restaking and Pendle Markets](https://research.nansen.ai/articles/btc-yield-strategies-restaking-and-pendle-markets) — research — 2025
2. [The Ultimate Guide to The Best Bitcoin Yields in 2025](https://blog.prodigy.fi/the-ultimate-guide-to-the-best-bitcoin-yields-in-2025/) — blog — 2025
3. [LBTC: A New Era of DeFi Powered by Lombard's Liquid Staked Bitcoin](https://www.stakingrewards.com/journal/research/lbtc-a-new-era-of-defi-for-bitcoin) — research — Sep 2024
4. [Bitcoin DeFi Yield Farming in 2025](https://blog.1token.tech/bitcoin-defi-yield-farming-in-2025-landscape-strategies-and-institutional-access/) — blog — 2025
5. [Lombard x EigenLayer Partnership](https://www.lombard.finance/blog/lombard-eigen-layer-infinite-possibilities-for-bitcoin) — blog — Apr 2025
6. [Top Protocols for Bitcoin Staking and Restaking](https://coinbureau.com/analysis/top-bitcoin-staking-protocols/) — analysis — Jul 2025

**Finding:**

The BTC DeFi yield landscape in 2025-2026 has matured significantly, with BTCFi TVL growing over 2,000% from ~$300M in early 2024 to over $7B by mid-2025 [2]. Dominant strategies offer 5-12% APY with high liquidity: Lombard LBTC delivers 6.3-12% APY across Pendle pools on Ethereum, Base, and Berachain [1]; Babylon native staking yields 1-3% APY in BABY tokens (up to 5% boosted) with over $4B TVL [2]; Pendle BTC pools offer 8-12% fixed APY and up to 45% floating on LBTC pools [2]; Solv Protocol's SolvBTC.BBN provides 5-7.2% APY [1]. EigenLayer BTC restaking via LBTC is now live, enabling layered yields from Babylon staking plus AVS security [5]. All these strategies feature instant or short-term liquidity — Pendle pools have 15-106 day maturities, and underlying tokens (LBTC, SolvBTC, eBTC) can be traded anytime on DEXes [1].

A hypothetical BMN2-backed yield strategy would be structurally inferior on nearly every dimension. BMN2 is locked for 48 months with zero on-chain liquidity ($53/day volume), cannot be tokenized on EVM without a nonexistent custodial wrapper, and carries mining-specific risks absent from liquid staking. BMN1 delivered ~9% annualized BTC return, competitive with Babylon's base yields but well below leveraged Pendle strategies [6]. The capital efficiency gap is enormous — a DeFi user can deploy BTC into LBTC, stake on Babylon, restake on EigenLayer, and enter Pendle pools simultaneously, achieving layered yields of 10-15%+ while retaining full liquidity.

**Confidence:** High
**Open threads:** Actual net BTC yield from BMN2 after all Blockstream operational costs remains unclear. Pendle V3 may further widen the gap.

---

### C2: What are the tradeoffs of BMN2 vs direct BTC spot exposure for generating yield in lending protocols?

**Sources:**
1. [Tokenizing Hashrate: Blockstream Mining Note 2 (BMN2)](https://hashrateindex.com/blog/tokenizing-hashrate-blockstream-mining-note-2-bmn2/) — blog — Aug 2024
2. [Blockstream's BMN2 Series 3 Press Release](https://blockstream.com/press-releases/2024-09-05-blockstream-mining-note-bmn2-series3/) — press release — Sep 2024
3. [How Bitcoin Miners and Hodlers Are Generating Yield in 2025](https://gomining.com/blog/how-bitcoin-miners-and-hodlers-are-generating-yield-in-2025) — blog — 2025
4. [The State of Crypto Leverage: Q3 2025](https://www.galaxy.com/insights/research/crypto-leverage-q3-2025-defi-cefi-lending-digital-asset-treasury-debt-futures-perpetuals) — research — Nov 2025
5. [Hashrate Index Roundup Feb 16, 2026](https://hashrateindex.com/blog/hashrate-index-roundup-february-16-2026/) — data — Feb 2026

**Finding:**

Capital efficiency strongly favors direct BTC. BMN2 costs ~$31,000 per PH/s (Series 3) and locks capital for 48 months until September 2028 with no interim liquidity [2]. An equivalent $31,000 of BTC can immediately be deposited into Aave, Gearbox, or Compound as collateral, borrowing stablecoins at 50-75% LTV and deploying into additional yield strategies. Galaxy's Q3 2025 research shows on-chain borrowing now accounts for over 80% of the crypto lending market [4].

The yield mechanisms carry different, largely uncorrelated risk profiles. BMN2's yield comes from mining revenue (block subsidy + fees) minus operational costs — subject to hashprice risk. As of Feb 2026, hashprice is $34/PH/s/day with BTC at ~$68,900 and difficulty still elevated [5]. Direct BTC in lending protocols generates yield from borrower interest payments with smart contract risk as the primary threat. BMN2 faces difficulty growth, halving impact, hardware obsolescence, and Blockstream operational risk; DeFi yields face exploits, oracle failures, and liquidity crises.

The economic argument for buying BMN2 and borrowing against it makes no sense even hypothetically. The wrapped token would have no oracle, no liquidation market, and no protocol acceptance. An investor is strictly better off buying BTC directly, depositing as collateral, borrowing stablecoins, and deploying into yield strategies — achieving both price exposure and yield with full liquidity.

**Confidence:** High
**Open threads:** Blockstream's Income Fund / Alpha Fund may offer a more rational yield path for BMN2 holders than any DeFi integration.

---

### S1: Has anyone successfully used hashrate-backed tokens or mining notes as DeFi collateral before?

**Sources:**
1. [Sygnum Hashrate-Backed Loan](https://www.sygnum.com/news/sygnums-hashrate-backed-loan-accelerates-green-crypto-mining/) — press release — 2022
2. [SATO Technologies Refinances Sygnum Loan](https://www.newsfilecorp.com/release/174206/) — press release — Jul 2023
3. [Unsustainable Bitcoin Mining Debt Led to Record Defaults in 2022](https://hashrateindex.com/blog/untenable-bitcoin-mining-debt-led-to-defaults-acquisition-in-2022/) — analysis — Jan 2023
4. [Bankrupt Crypto Miner Sends 27,403 Machines to NYDIG](https://news.bloomberglaw.com/crypto/bankrupt-crypto-miner-sends-27-403-machines-to-lender-nydig) — news — Feb 2023
5. [GoMining Digital Miners as DeFi Collateral (Reddit)](https://www.reddit.com/r/gomining/comments/1qusqnt/) — forum — Feb 2026
6. [SATO Technologies Strategic Review](https://www.stocktitan.net/news/CCPUF/) — news — Feb 2026

**Finding:**

No one has successfully used hashrate-backed tokens as DeFi collateral. The closest precedents are all centralized with mixed results. Sygnum Bank launched the most notable hashrate-backed lending product in 2022: miners pledge computational power, and Sygnum sells mined coins to repay debt [1]. SATO Technologies borrowed CHF 6.79M at 9.5% over 3 years [2]. By February 2026, SATO entered strategic review and loan forbearance with Sygnum — the model struggled through post-halving hashprice compression [6].

The ASIC-backed lending wave of 2020-2021 provides a broader cautionary tale. An estimated $2-4B in ASIC financing debt accumulated [3]. When Bitcoin crashed in 2022, miners defaulted on $227-238M in known loans, with NYDIG, Galaxy, and Foundry clawing back exahashes of equipment. Core Scientific sent 27,403 machines to NYDIG for a $38.6M loan — the collateral was only worth ~$25M, a 35% shortfall [4]. Key lesson: illiquid, depreciating collateral performs catastrophically in downturns because there is no liquid secondary market for rapid liquidation.

GoMining is the closest to DeFi integration with hashrate NFTs on Ethereum/BNB/TON. Their roadmap includes NFT miners as DeFi collateral in "early 2026" [5], but this remains unrealized. No DeFi lending protocol currently accepts GoMining NFTs.

**Confidence:** High
**Open threads:** GoMining's early-2026 DeFi collateral roadmap. Luxor's Miner Financing product ($200M+ notional volume) as potential tokenizable CeFi primitive.

---

### F3: What happens to BMN2 collateral if hashrate economics deteriorate — how would liquidation work?

**Sources:**
1. [Bitcoin Hashprice Hits Record Low as BTC Falls Below $70,000](https://theminermag.com/news/2026-02-05/bitcoin-hashprice-record-low) — news — Feb 2026
2. [Hashrate Index Roundup February 16, 2026](https://hashrateindex.com/blog/hashrate-index-roundup-february-16-2026/) — data — Feb 2026
3. [The Halving Since the Halving: Growing Network Difficulty](https://hashrateindex.com/blog/the-halving-since-the-halving-growing-bitcoin-network-difficulty/) — analysis — Nov 2025
4. [Bitcoin Mining ROI Soars to 1,000 Days](https://www.ccn.com/education/crypto/bitcoin-mining-roi-1000-days-hash-revenue-down-35-survival-explained/) — analysis — Dec 2025
5. [Why is Bitcoin Mining Hashrate Falling?](https://hashrateindex.com/blog/why-is-bitcoin-mining-hashrate-falling/) — analysis — Dec 2025
6. [Bitcoin Mining's Profitability Crisis](https://www.ainvest.com/news/bitcoin-mining-profitability-crisis-flow-analysis-hashrate-collapse-coming-difficulty-relief-2602/) — news — Feb 2026

**Finding:**

The hashrate deterioration scenario is not hypothetical — it is actively unfolding. As of February 16, 2026, USD hashprice sits at $34.05/PH/s/day, down from ~$55 in mid-2025, hitting a record low of $32/PH/s/day on February 5 when BTC fell below $70,000 [1][2]. BTC-denominated hashprice has been cut in half since the April 2024 halving (~0.0008 to ~0.0004 BTC/PH/s/day), driven by difficulty growth [3]. Mining ROI has stretched to ~1,000 days — hardware purchased now won't break even before the next 2028 halving [4]. Multiple negative difficulty adjustments occurred in late 2025 for the first time since July 2022, with ~400,000 machines shut down in China [5][6]. Only miners with electricity at or below $0.06/kWh and next-gen ASICs (<20 J/TH) remain profitable.

For BMN2, this is corrosive. Each token represents a fixed 1 PH/s contract, but Blockstream's operational costs are deducted before BTC delivery at maturity. If hashprice stays at $34/PH/s/day while production costs approach $44/PH/s/day (average miner figure), Blockstream would mine at a loss for BMN2 holders. The ~$52K per-token NAV would collapse as expected future mining output shrinks.

Liquidation of BMN2 as DeFi collateral is practically impossible. The token has $53/day volume, no oracle, is transfer-restricted via AMP (KYC per transfer), and is a regulated security. A liquidation event would require finding a KYC-verified buyer willing to purchase a depreciating mining contract with 2+ years remaining, on the Liquid Network, at sufficient discount. No such buyer pool exists. Unlike liquid BTC collateral where bots execute in seconds, BMN2 liquidation would require days to weeks of manual negotiation. This makes BMN2 categorically unsuitable as collateral in any protocol requiring timely liquidation.

**Confidence:** High
**Open threads:** Blockstream's specific cost pass-through provisions in the BMN2 prospectus. Whether Blockstream has hedging strategies for BMN2 holders during hashprice downturns. BMN2 must survive through the next 2028 halving cycle.

---

## Thematic Synthesis

### Theme 1: The Fundamental Incompatibility Wall

BMN2 and EVM DeFi exist in separate universes with no bridge between them. BMN2 is a Liquid Network UTXO asset with Confidential Transactions and AMP transfer restrictions; Gearbox requires ERC-20 tokens with dual Chainlink/custom oracle feeds. No technical bridge exists, and BMN2's KYC-gated transfer mechanism makes one architecturally impossible without custodial intermediation and issuer cooperation — neither of which STOKR/Blockstream has shown interest in.
- Supported by: L3, M1, M3, S2
- Key sources: Liquid Developer Docs, Blockstream AMP docs, ERC3643 Association membership list

### Theme 2: The Liquidity Desert

Even if BMN2 could be wrapped and brought to Ethereum, it would be unusable as lending collateral. With $53/day trading volume, no oracle coverage, and a buyer pool restricted to KYC-verified investors on niche venues (SideSwap, Bitfinex Securities, MERJ), there is no price discovery mechanism and no liquidation market. Gearbox's dual-oracle requirement is unsatisfiable. A NAV-based oracle from Blockstream would introduce unacceptable trust assumptions and a single point of failure.
- Supported by: F2, F3, M2
- Key sources: BMN2 Dashboard, Phemex, Pyth Network research, Gearbox dev docs

### Theme 3: Regulatory Impossibility for Permissionless DeFi

BMN2 is an ISIN-bearing Luxembourg-registered security under MiFID II. Permissionless protocols accepting it as collateral risk being classified as unauthorized MTFs or investment service providers. DAO members and developers face personal liability. The only viable model is Aave Horizon-style permissioned markets with wallet whitelisting — fundamentally incompatible with Gearbox's permissionless architecture.
- Supported by: F1, M1, S2
- Key sources: LlamaRisk legal cartography, MiCA analysis, STOKR product documentation

### Theme 4: Mining Economics Are Working Against BMN2 Right Now

Hashprice hit record lows in February 2026 ($32-34/PH/s/day). Mining ROI has stretched to 1,000 days. BMN2's 48-month lock means holders are trapped in deteriorating economics with no exit. The ASIC-backed lending wave of 2020-2021 ended in $227M+ defaults and 35% collateral shortfalls — a cautionary precedent for any attempt to lend against mining exposure.
- Supported by: F3, S1, C2
- Key sources: The Miner Mag, Hashrate Index, CCN mining analysis, Bloomberg Law

### Theme 5: Superior Alternatives Exist

The BTC DeFi yield landscape now offers 5-15% APY through liquid, composable strategies (Lombard LBTC, Babylon staking, Pendle, EigenLayer restaking) with instant liquidity and mature infrastructure. BMN2's ~9% annualized BTC return (based on BMN1) is competitive on yield alone but catastrophically worse on every other dimension: liquidity, capital efficiency, composability, and exit optionality.
- Supported by: C1, C2, L2
- Key sources: Nansen research, Galaxy Digital, Prodigy.fi, Lombard Finance

---

## Key Takeaways

1. **BMN2 cannot be used as Gearbox collateral** — five independent hard blockers (not ERC-20, transfer restricted, no oracle, no liquidity, regulated security) each individually prevent it, and all five apply simultaneously.

2. **The only viable architecture is a CeDeFi product**: a permissioned market (Aave Horizon model) accepting a custodial wrapped BMN2 (ERC-3643) with a custom NAV oracle, restricted to whitelisted KYC'd wallets — but this requires STOKR/Blockstream cooperation they have shown zero interest in.

3. **The economic case is weak even if technically possible**: BMN2's ~9% BTC yield is matched or exceeded by liquid DeFi strategies (Babylon + Pendle: 8-15%) that offer instant exit, composability, and no mining-specific risks.

4. **Hashrate economics are deteriorating**: record-low hashprice ($32-34/PH/s/day), 1,000-day mining ROI, and the upcoming 2028 halving make BMN2 a risky collateral type even in the best-case technical scenario.

5. **Blockstream is building its own lending ecosystem** (Income Fund, Alpha Fund) — they are not interested in bridging to EVM DeFi, making third-party wrapper efforts unlikely to receive cooperation.

---

## Gaps & Open Questions

### What We Know Well
- Technical architecture of BMN2 (Liquid, AMP, transfer restrictions) — high confidence
- Gearbox's collateral requirements (ERC-20, dual oracle, governance) — high confidence
- Regulatory classification (MiFID II security, not MiCA) — high confidence
- Absence of any Liquid-to-EVM bridge — high confidence
- Current hashrate economics and mining profitability crisis — high confidence

### What We Know Partially
- BMN2's exact fee structure and cost pass-through provisions (prospectus not fully reviewed)
- Gearbox's permissionless curator model details (docs undergoing migration)
- GoMining's progress toward DeFi collateral integration (roadmapped but unrealized)
- EU Commission's DeFi assessment report (was due Dec 2024, status unknown)

### What We Don't Know
- Whether Blockstream has internal plans for EVM integration that haven't been announced
- The DLT Pilot Regime review (2026) outcome — could it create a sandbox for security tokens in DeFi?
- Whether Simplicity smart contracts on Liquid could enable DeFi-like lending natively, bypassing the bridge problem entirely
- Whether any RWA tokenization platform (Securitize, Centrifuge) has privately explored Liquid asset bridging

### Recommended Follow-Up
- Review the BMN2 prospectus (ISIN LU2954899014) for exact cost pass-through and early termination provisions
- Monitor GoMining's DeFi collateral feature launch (roadmapped early 2026)
- Track the DLT Pilot Regime review for security-token-in-DeFi sandbox possibilities
- Explore whether Blockstream's Simplicity language enables on-chain lending natively on Liquid as an alternative to bridging

---

## Source Index

| # | Title | Type | Date | URL | Used In |
|---|-------|------|------|-----|---------|
| 1 | Tokenizing Hashrate: BMN2 | blog | 2024-08 | hashrateindex.com | L1, M1, C2 |
| 2 | Blockstream BMN2 Series 3 | press | 2024-09 | blockstream.com | L1, C2 |
| 3 | Omnes Mining Note | docs | 2025 | omnes.io | L1 |
| 4 | GoMining Review | blog | 2024-03 | medium.com | L1 |
| 5 | Gearbox V3: Onchain Credit Layer | blog | 2023-10 | blog.gearbox.finance | L2, M2 |
| 6 | Gearbox 2024 Recap | blog | 2024-12 | blog.gearbox.finance | L2 |
| 7 | Liquid Network homepage | docs | current | liquid.net | L3 |
| 8 | Blockstream Strategic Update 2025 | press | 2025-04 | blockstream.com | L3 |
| 9 | Blockstream 3 Funds Launch | blog | 2025-03 | coindesk.com | L3 |
| 10 | Transfer Restricted Assets - Liquid Docs | docs | 2025 | docs.liquid.net | M1, M3 |
| 11 | Blockstream AMP Overview | docs | 2022 | docs.liquid.net | M1 |
| 12 | Building Adapters - Gearbox Dev Docs | docs | current | dev.gearbox.finance | M2 |
| 13 | Debt and Collateral - Gearbox Dev Docs | docs | current | dev.gearbox.finance | M2 |
| 14 | Dual-oracle pricing - Gearbox | docs | 2025 | docs.gearbox.fi | M2 |
| 15 | Smart Bitcoin comparison (pNetwork) | blog | 2020-04 | medium.com | M3 |
| 16 | tBTC vs wBTC vs cbBTC | blog | 2024-11 | lxresearch.co | M3 |
| 17 | BMN2 Dashboard | docs | 2026-02 | bmn2.mining.blockstream.com | F2 |
| 18 | Pyth: Liquidity Oracles | blog | 2022-08 | pyth.network | F2 |
| 19 | RWA Oracle Designs | blog | 2026-01 | medium.com | F2 |
| 20 | Tokenised RWAs Legal-Risk Cartography | research | 2025-05 | research.llamarisk.com | F1 |
| 21 | EU Regulations: DeFi Lending Protocols | research | 2024-04 | research.llamarisk.com | F1 |
| 22 | RWA Tokenization EU Jurisdictions | blog | 2025-10 | legalnodes.com | F1 |
| 23 | Luxembourg New Law (DLA Piper) | blog | 2025-02 | dlapiper.com | F1 |
| 24 | MiCA Handbook for DeFi | blog | 2024-09 | blog.bcas.io | F1 |
| 25 | STOKR $1B Volume | press | 2025-05 | stokr.io | S2 |
| 26 | ERC3643 Association Members | press | 2025-06 | erc3643.org | S2 |
| 27 | BTC Yield Strategies (Nansen) | research | 2025 | research.nansen.ai | C1 |
| 28 | Best Bitcoin Yields 2025 | blog | 2025 | blog.prodigy.fi | C1 |
| 29 | Lombard LBTC Research | research | 2024-09 | stakingrewards.com | C1 |
| 30 | State of Crypto Leverage Q3 2025 | research | 2025-11 | galaxy.com | C2 |
| 31 | Sygnum Hashrate-Backed Loan | press | 2022 | sygnum.com | S1 |
| 32 | SATO Technologies Refinance | press | 2023-07 | newsfilecorp.com | S1 |
| 33 | Mining Debt Defaults 2022 | analysis | 2023-01 | hashrateindex.com | S1 |
| 34 | Core Scientific → NYDIG | news | 2023-02 | bloomberglaw.com | S1 |
| 35 | Bitcoin Hashprice Record Low | news | 2026-02 | theminermag.com | F3 |
| 36 | Hashrate Index Feb 16 2026 | data | 2026-02 | hashrateindex.com | F3, C2 |
| 37 | Halving Since the Halving | analysis | 2025-11 | hashrateindex.com | F3 |
| 38 | Mining ROI 1,000 Days | analysis | 2025-12 | ccn.com | F3 |
| 39 | Why Mining Hashrate Falling | analysis | 2025-12 | hashrateindex.com | F3 |
| 40 | Mining Profitability Crisis | news | 2026-02 | ainvest.com | F3 |

