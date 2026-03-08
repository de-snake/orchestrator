# Deep Research: Gearbox vs Morpho/Euler/Aave — RWA Lending Compliance Comparison

**Date:** 2026-02-18
**Status:** Complete
**Progress:** 12/12 questions done

---

## Research Questions

### Landscape
| # | Status | Question |
|---|--------|----------|
| L1 | done | What RWA lending integrations do Morpho, Euler, and Aave currently have in production, and which tokenized security issuers are they working with? |
| L2 | done | What is the current regulatory landscape for on-chain lending against tokenized securities (US, EU, APAC) — what do regulators expect from DeFi lending platforms handling securities? |
| L3 | done | Has Securitize already integrated with Morpho, Euler, or Aave for any RWA use case, and what was the architecture? |

### Mechanics
| # | Status | Question |
|---|--------|----------|
| M1 | done | How do Morpho, Euler, and Aave handle per-account isolation vs pooled positions — and what are the compliance implications of each architecture? |
| M2 | done | How do Morpho, Euler, and Aave implement KYC gating, permissioned pools, or whitelisted-only markets? |
| M3 | done | How do Morpho, Euler, and Aave handle asset freezes, sanctions compliance, and court-order holds at the protocol level? |

### Comparison
| # | Status | Question |
|---|--------|----------|
| C1 | done | How does Gearbox's Credit Account isolation model compare to Morpho's isolated markets, Euler's sub-accounts, and Aave's pooled model for meeting transfer agent obligations (UBO tracking, freeze, reassignment)? |
| C2 | done | How does liquidation work across these protocols when the collateral is a restricted-transfer security token — who can receive the tokens, and what happens if no whitelisted liquidator is available? |

### Case Studies
| # | Status | Question |
|---|--------|----------|
| S1 | done | What real deployments exist of tokenized securities as lending collateral on any DeFi protocol — what worked and what broke? |
| S2 | done | Have any DeFi lending protocols faced regulatory enforcement actions or received no-action guidance related to handling securities? |

### Failure Modes
| # | Status | Question |
|---|--------|----------|
| F1 | done | What are the failure modes specific to Gearbox's architecture for RWA lending — where could the compliance layer break or create operational risk that wouldn't exist on simpler protocols? |
| F2 | done | What are the risks of freeze-blocking-liquidation (as Gearbox proposes) — could this create systemic bad debt, and how do alternatives handle the freeze-vs-liquidation tension? |

---

## Questions & Findings

### L1: What RWA lending integrations do Morpho, Euler, and Aave currently have in production, and which tokenized security issuers are they working with?

**Sources:**
1. [The Morpho RWA Playbook](https://morpho.org/blog/the-morpho-rwa-playbook-make-tokenized-rwas-productive-via-defi-lending/) — blog — 2025-10-22
2. [Aave Horizon Launches](https://aave.com/blog/horizon-launch) — blog — 2025-08-25
3. [BlackRock Enters DeFi as sBUIDL Launches on Euler and Avalanche](https://coincentral.com/blackrock-enters-defi-as-sbuidl-launches-on-euler-and-avalanche/) — blog — 2025-05-15
4. [Enhancing RWA Returns With Gauntlet's Optimization Engine](https://www.gauntlet.xyz/resources/enhancing-rwa-returns-with-gauntlets-optimization-engine) — blog — 2025-04-30
5. [CoinDesk: Aave Labs Debuts Horizon](https://www.coindesk.com/business/2025/08/25/aave-labs-debuts-horizon-to-let-institutions-borrow-stablecoins-against-tokenized-assets) — news — 2025-08-27
6. [Securitize and VanEck Bring VBILL to Aave Horizon](https://securitize.io/learn/blog/Securitize-and-VanEck-Bring-VBILL-to-Aave-Horizon-and-Adopt-Chainlink-NAVLink-Feeds) — blog — 2025-11-06

**Finding:**

**Morpho** has the most developed and diverse RWA lending integrations. Its permissionless isolated-market architecture allows any tokenized RWA to be listed as collateral. Three major live integrations: (a) Fasanara's mF-ONE via Midas RWA (~$190M collateral); (b) Apollo's sACRED tokenized by Securitize, with levered looping managed by Gauntlet on Polygon via Compound Blue; (c) Pareto Credit vaults with FalconX (77% LTV), KYC via Keyring Network. Liquidity routed through curated USDC vaults (Steakhouse Financial).

**Aave** launched **Aave Horizon** (Aug 2025) — a dedicated permissioned lending market on Aave v3.3 for institutional RWA borrowing. Collateral from Superstate (USTB, USCC), Centrifuge (JRTSY, JAAA), with Circle's USYC added later. Borrowable: USDC, Ripple's RLUSD, GHO. Network includes Securitize, VanEck (VBILL), WisdomTree, Ant Digital, OpenEden, KAIO, Ethena, Chainlink. aTokens on Horizon are non-transferable. $450M+ deposits.

**Euler** has one notable RWA integration: **sBUIDL** (BlackRock's tokenized Treasury fund) issued by Securitize, launched May 2025 on Avalanche, curated by Re7 Labs. Holders borrow USDC/AUSD against sBUIDL. Euler's modular ERC-4626 vault architecture makes permissionless RWA market creation straightforward.

**Confidence:** High
**Open threads:** Euler may have additional smaller RWA vaults not publicly promoted. Morpho's integrations may have expanded since Oct 2025.
**Tool issues:** None

---

### L3: Has Securitize already integrated with Morpho, Euler, or Aave for any RWA use case, and what was the architecture?

**Sources:**
1. [CoinDesk: Tokenized Apollo Credit Fund Makes DeFi Debut](https://www.coindesk.com/markets/2025/04/30/tokenized-apollo-credit-fund-makes-defi-debut-with-levered-yield-strategy-by-securitize-gauntlet) — news — 2025-04-30
2. [Enhancing RWA Returns With Gauntlet's Optimization Engine](https://www.gauntlet.xyz/resources/enhancing-rwa-returns-with-gauntlets-optimization-engine) — blog — 2025-04-30
3. [The Morpho RWA Playbook](https://morpho.org/blog/the-morpho-rwa-playbook-make-tokenized-rwas-productive-via-defi-lending/) — blog — 2025-10-22
4. [BlackRock Enters DeFi as sBUIDL Launches on Euler and Avalanche](https://coincentral.com/blackrock-enters-defi-as-sbuidl-launches-on-euler-and-avalanche/) — blog — 2025-05-15
5. [sBUIDL explained](https://www.tradingview.com/news/cointelegraph:b6ec71094094b:0-sbuidl-blackrock-s-tokenized-treasury-fund-explained/) — news — 2025-05-29
6. [Securitize adopts Chainlink for tokenized fund collateral on Aave](https://securitize.io/learn/blog/Securitize-and-VanEck-Bring-VBILL-to-Aave-Horizon-and-Adopt-Chainlink-NAVLink-Feeds) — blog — 2025-11-06

**Finding:**

Yes — Securitize has live production integrations with **all three protocols**, each with a distinct architecture:

**Securitize + Morpho (Apollo ACRED, Apr 2025):** Apollo's $1B Diversified Credit Fund has a tokenized feeder (ACRED) issued by Securitize. Securitize's **sToken** wraps ACRED into sACRED (ERC-20, preserves KYC). sACRED deposited as collateral into a Morpho market on Polygon. Borrower takes USDC loan and loops back into sACRED. Gauntlet automates the leverage ratio. Only accredited/qualified KYC'd investors can mint sACRED.

**Securitize + Euler (BlackRock sBUIDL, May 2025):** BlackRock's BUIDL (short-term Treasuries, $1.7B+) locked in Securitize's sToken vault, minting sBUIDL. Deposited as collateral into Euler v2 EVK vault on Avalanche. Users borrow USDC/AUSD against it. Curated by Re7 Labs. First-ever direct DeFi integration for sBUIDL.

**Securitize + Aave (VanEck VBILL, Nov 2025):** VanEck's VBILL (tokenized short-term Treasuries) issued on Securitize platform, deposited as collateral on Aave Horizon. Chainlink NAVLink provides on-chain NAV pricing. Non-transferable aTokens respect issuer transfer restrictions.

Common thread: Securitize's **sToken** framework acts as a compliance-preserving wrapper converting regulated securities into DeFi-composable ERC-20s.

**Confidence:** High
**Open threads:** Exact LTVs and liquidation parameters for each integration. Whether sToken architecture supports per-account freeze on these protocols. Progression of ACRED from Polygon to Ethereum mainnet.
**Tool issues:** None

---

### M1: How do Morpho, Euler, and Aave handle per-account isolation vs pooled positions — and what are the compliance implications of each architecture?

**Sources:**
1. [Morpho or Euler? Comparing lending hyperstructures](https://mirror.xyz/emodev.eth/28BqhKqnvnxJJSGp1UFH0--tR2yp3GDBrUxnXLdGdSg) — blog — 2024-12-03
2. [Euler V2 Lite Paper](https://docs.euler.finance/lite-paper/) — docs — 2025-05-25
3. [Morpho: Institutional Grade Lending Infrastructure](https://morpho.org/blog/morpho-institutional-grade-lending-infrastructure/) — blog — 2025-01-16
4. [Morpho vs Aave - Arch Lending](https://archlending.com/blog/morpho-vs-aave) — blog — 2026-02-08
5. [Aave V3 ACLManager Documentation](https://aave.com/docs/aave-v3/smart-contracts/acl-manager) — docs — 2022+

**Finding:**

**Aave** uses a pooled (monolithic) architecture. All depositors of a given asset share a single liquidity pool. Positions are not isolated per-account — all suppliers hold fungible aTokens. Compliance implication: commingling problem — regulated capital sits with anonymous participants. Freezing affects the entire reserve across all users. No per-account hold capability. Aave V3's "Isolation Mode" isolates debt ceiling risk for specific collateral tokens, not per-borrower accounts.

**Morpho** uses fully isolated markets at the base layer. Each market is a single loan/collateral pair with fixed parameters. Collateral cannot be borrowed out (no rehypothecation). Protocol is fully immutable — no governance can alter or freeze markets. Compliance-friendly for per-position isolation, but no admin can enforce per-account compliance actions at the protocol layer. Supply-side commingling still occurs at the Vault aggregation layer.

**Euler V2** is a factory for ERC-4626 vaults connected via the Ethereum Vault Connector (EVC). Each address gets 256 sub-accounts. Governed vaults retain a governor who can adjust parameters and potentially enforce access control via hooks. Ungoverned/finalized vaults have fixed parameters and no admin intervention. Middle ground between Aave's centralized control and Morpho's immutability.

**For Gearbox comparison:** Gearbox's isolated Credit Account model (one smart contract wallet per borrower) offers the strongest per-account isolation. Each borrower's collateral and debt lives in a distinct contract, making per-account enforcement, freezing, and auditing straightforward. Aave is the hardest to adapt for per-borrower compliance. Morpho approximates per-position isolation but lacks per-account contract wallets. Euler's sub-accounts are a software abstraction, not true contract-level isolation.

**Confidence:** High
**Open threads:** Aave V4's "hub and spoke" architecture may change isolation story.
**Tool issues:** None

---

### M2: How do Morpho, Euler, and Aave implement KYC gating, permissioned pools, or whitelisted-only markets?

**Sources:**
1. [Morpho: Institutional Grade Lending Infrastructure](https://morpho.org/blog/morpho-institutional-grade-lending-infrastructure/) — blog — 2025-01-16
2. [Fireblocks Whitelists 30 Licensed Financial Institutions for Aave Arc](https://fireblocks.com/press/fireblocks-whitelists-30-licensed-financial-institutions-to-participate-in-permissioned-defi-with-the-launch-of-aave-arc) — press — 2022-01-05
3. [Euler V2 Hooks and Custom Logic](https://docs.euler.finance/developers/evk/hooks-custom-logic/) — docs — 2025
4. [Morpho or Euler? Comparing lending hyperstructures](https://mirror.xyz/emodev.eth/28BqhKqnvnxJJSGp1UFH0--tR2yp3GDBrUxnXLdGdSg) — blog — 2024-12-03
5. [10 Permissioned Pools Making DeFi Actually Compliant](https://medium.com/@Nexumo_/10-permissioned-pools-making-defi-actually-compliant-41f26b3dc10b) — blog — 2025-12-18

**Finding:**

**Aave** has the most battle-tested KYC gating via **Aave Arc** (Jan 2022) — a separate Aave V2 deployment where only Fireblocks-vetted addresses (30 licensed institutions at launch) can participate. The newer **Aave Horizon** extends this for RWA. The gating is at the pool-deployment level — institutions must choose between the permissioned deployment (limited liquidity, whitelisted only) or the main permissionless pools (deep liquidity, no KYC).

**Morpho** achieves KYC gating indirectly through **permissioned collateral tokens**. A market using a KYC-wrapped token (e.g., "verUSDC") as collateral only admits wallets that hold the wrapped token. Morpho itself has no built-in whitelisting — the protocol is fully immutable and permissionless. Gating must be at the token wrapper or Vault level.

**Euler V2** provides the most architecturally native solution via its **hook system**. The EVK allows vault governors to attach hook contracts executing custom logic on any operation (deposit, withdraw, borrow, repay). The `HookTargetAccessControl` contract demonstrates role-based access control restricting deposits/borrowing to whitelisted addresses. More flexible than Aave Arc (no separate deployment needed) and more native than Morpho's token-wrapping approach.

**For Gearbox context:** Gearbox's SecuritizeKYCFactory + DegenNFT gating is the most granular — enforces KYC at account creation, routes all operations through the factory, and can block individual accounts. No other protocol offers this level of per-account control natively.

**Confidence:** High
**Open threads:** Aave Horizon's exact technical architecture (V3 vs V4). Morpho Bundler gating capabilities.
**Tool issues:** Medium article was paywalled.

---

### M3: How do Morpho, Euler, and Aave handle asset freezes, sanctions compliance, and court-order holds at the protocol level?

**Sources:**
1. [Aave V3 ACLManager Documentation](https://aave.com/docs/aave-v3/smart-contracts/acl-manager) — docs — 2022+
2. [Guide to Protocol Risk Controls - Gauntlet](https://medium.com/gauntlet-networks/guide-to-protocol-risk-controls-f29ab78aad30) — blog — 2023-03-21
3. [Aave pauses V2, freezes assets on V3 - The Block](https://www.theblock.co/post/261552/aave-pauses-v2-on-ethereum-freezes-certain-assets-on-v3-due-to-reported-issue) — news — 2023
4. [Morpho: Institutional Grade Lending Infrastructure](https://morpho.org/blog/morpho-institutional-grade-lending-infrastructure/) — blog — 2025-01-16
5. [Euler V2 Hooks and Custom Logic](https://docs.euler.finance/developers/evk/hooks-custom-logic/) — docs — 2025

**Finding:**

**Aave** has the most mature emergency controls. V3's ACLManager has EMERGENCY_ADMIN (pause/unpause reserves or entire pool) and RISK_ADMIN (freeze/unfreeze reserves). **Freeze** prevents new supplies/borrows but allows repayments, withdrawals, and liquidations. **Pause** halts everything. Both can be applied per-asset. However, **Aave has no mechanism to freeze a specific user's account or position** — all enforcement is at the asset/reserve level, affecting all users equally. No per-account hold for court orders.

**Morpho** has **no protocol-level freeze, pause, or emergency mechanism whatsoever**. Fully immutable, no admin role. Relies entirely on external layers: (a) token-level blacklists (e.g., USDC's Circle blacklist), (b) front-end blocking. No way to freeze a specific user's collateral or prevent withdrawal at the protocol layer.

**Euler V2** — initial web research suggested Euler only had generic hook-based compliance capabilities. However, **primary source code review** of [`ERC4626EVCCollateralSecuritize.sol`](https://github.com/euler-xyz/evk-periphery/blob/development/src/Vault/deployed/ERC4626EVCCollateralSecuritize.sol) and its base [`ERC4626EVCCollateralFreezable.sol`](https://github.com/euler-xyz/evk-periphery/blob/development/src/Vault/implementation/ERC4626EVCCollateralFreezable.sol) reveals Euler has built a **purpose-built Securitize compliance vault** with:

- **Per-account freeze**: `freeze(addressPrefix)` freezes an entire EVC account family. All ops (deposit, withdraw, transfer, redeem) revert. `balanceOf()` returns 0 during checks to prevent borrowing against frozen collateral. Audit fix (Nov 2025) addressed "Frozen accounts can still borrow against frozen collateral."
- **Compliance check via DS Token**: `isTransferCompliant()` calls Securitize's `ComplianceServiceRegulated.preTransferCheck()` — the same DS Token compliance service.
- **Governor seize (reassignment)**: `seize(from, to, amount)` — governor-only, forcibly transfers shares to a compliant address. This is the burn & reissue equivalent.
- **UBO tracking**: `_addressPrefixBalances` mapping tracks aggregate balance per EVC owner prefix, updated on every transfer via `_update()`.
- **Liquidation gating**: Shares only transfer during liquidation if controller is verified by `controllerPerspective` AND recipient passes `isTransferCompliant()`.
- **Global pause**: Separate from per-account freeze.

This makes Euler a much stronger competitor than initially assessed. However, critical differences remain: Euler's freeze only covers the *collateral vault shares* — the user can still interact with other vaults and the borrowing side. The vault is collateral-only; borrowing happens from a separate EVK vault without these compliance controls. The code is newer (audit fixes Nov 2025) with less production history.

**For Gearbox context:** Gearbox's per-account freeze via `setFrozenStatus()` remains more comprehensive — it immobilizes the *entire Credit Account* (deposits, withdrawals, debt operations, liquidation — everything). However, Gearbox is **no longer unique** in offering per-account freeze. Euler now has comparable per-account freeze capability on the collateral side, plus governor seize and UBO tracking. The remaining Gearbox advantages are: (1) holistic freeze covering both debt and collateral, (2) true smart contract wallet isolation vs EVC sub-account abstraction, (3) single routing layer through KYCFactory.

**Confidence:** High (updated with primary source code review)
**Open threads:** Whether Aave Horizon adds per-account freeze. How USDC/USDT blacklists interact with each protocol's withdrawal/liquidation flows. Whether Euler's Securitize vault is deployed in production yet or still in development (code is on `development` branch). Whether a companion Securitize-aware borrowing vault exists on the Euler side.
**Tool issues:** None

---

### C1: How does Gearbox's Credit Account isolation model compare to Morpho's isolated markets, Euler's sub-accounts (and new Securitize vault), and Aave's pooled model for meeting transfer agent obligations (UBO tracking, freeze, reassignment)?

**Sources:**
1. [Gearbox Dev Docs — Credit Accounts](https://dev.gearbox.finance/credit/liquidation) — docs — 2024
2. [Gearbox Docs — Unlocking Credit for RWAs](https://docs.gearbox.finance/) — docs — 2025
3. [Morpho Docs — Gates in Morpho Vaults](https://docs.morpho.org/curate/concepts/gates/) — docs — 2026-01-02
4. [Morpho Docs — Handling Permissioned Tokens](https://docs.morpho.org/curate/tutorials-market-v1/permissioned-assets/) — docs — 2025
5. [Morpho RWA Playbook](https://morpho.org/blog/the-morpho-rwa-playbook-make-tokenized-rwas-productive-via-defi-lending/) — blog — 2025-10-22
6. [Euler Docs — Liquidations and EVC](https://docs.euler.finance/concepts/risk/liquidations) — docs — 2025
7. [Euler EVC Whitepaper](https://evc.wtf/docs/whitepaper/) — docs — 2024
8. [Aave Horizon RWA Market Docs](https://aave.com/docs/aave-v3/horizon) — docs — 2025
9. [Aave Arc — PermissionManager](https://aave-arc.gitbook.io/docs/contracts-interacting-with-protocol/permissionmanager) — docs — 2021
10. [Jorge Serna / Securitize — Understanding Transfer Restrictions](https://medium.com/securitize/understanding-transfer-restrictions-for-digital-securities-4652ef97813f) — blog — 2019

**Finding:**

**Gearbox** is the strongest native fit for transfer agent obligations. Each borrower gets a dedicated smart contract wallet (Credit Account), making UBO tracking trivially one-to-one: the SecuritizeKYCFactory links each wallet to a verified identity at origination. `setFrozenStatus()` freezes ALL operations on a specific account — including withdrawals, collateral swaps, and critically, liquidation. `setInvestor()` enables reassignment of the account to a new beneficial owner (estate transfer, court order), directly mirroring a transfer agent's book-entry reassignment. This is native protocol-level compliance, not bolted on via a wrapper [1][2].

**Morpho** takes a fundamentally different approach. The core protocol is fully immutable with no admin keys, no freeze, no per-account controls. Compliance is via token-level wrappers (sToken) and Vault V2's new four-gate system (controls who can receive/send shares and assets) [3][4]. Gates provide permissioning for vault access but do not provide per-account freeze or UBO reassignment at the protocol level. For UBO tracking, Morpho relies on the token issuer's own registry. The Morpho contract and GeneralAdapter1 must be whitelisted by the token issuer. Isolation is at the market level, not individual account level [3][5].

**Euler V2** sits between the two. The EVC provides sub-accounts (256 per address prefix), and the purpose-built `ERC4626EVCCollateralSecuritize` vault adds per-account freeze, governor seize, and UBO tracking via `_addressPrefixBalances` [6][7]. The Securitize vault integrates `preTransferCheck()` and enforces that liquidation recipients pass `isTransferCompliant()`. However, this compliance layer covers only the collateral vault — the borrowing vault does not have these controls.

**Aave** is the least granular. All users share a single pool per asset. Freeze/pause operates at the reserve level, affecting everyone. **Aave Horizon** improves this: RWA aTokens are non-transferable, the issuer can prevent a user from increasing borrows, and the issuer can migrate an entire position to a new wallet (reassignment equivalent). However, Horizon still lacks per-account freeze that blocks liquidation [8]. Aave Arc used a PermissionManager with role-based whitelisting (DEPOSITOR, BORROWER, LIQUIDATOR) but at the pool level [9].

**Confidence:** High
**Open threads:** Whether Euler's Securitize vault freeze blocks liquidation the same way Gearbox's does. Whether Aave Horizon's issuer admin functions extend to blocking liquidation for a specific user.
**Tool issues:** None

---

### C2: How does liquidation work across these protocols when the collateral is a restricted-transfer security token — who can receive the tokens, and what happens if no whitelisted liquidator is available?

**Sources:**
1. [Gearbox Dev Docs — Liquidating a Credit Account](https://dev.gearbox.finance/credit/liquidation) — docs — 2024
2. [Gearbox Dev Docs — Liquidation Logic (GitHub)](https://github.com/Gearbox-protocol/dev-docs/blob/main/pages/core/liquidation.md) — repo — 2024
3. [DL News — Gearbox deposits recover](https://www.dlnews.com/articles/defi/how-gearbox-tvl-recovered-restaking-slump-and-surge-to-340m/) — blog — 2025-09-10
4. [Morpho Blue Liquidation Bot](https://github.com/morpho-org/morpho-blue-liquidation-bot) — repo — 2025
5. [Morpho Docs — Handling Permissioned Tokens](https://docs.morpho.org/curate/tutorials-market-v1/permissioned-assets/) — docs — 2025
6. [Euler Docs — Liquidations](https://docs.euler.finance/concepts/risk/liquidations) — docs — 2025
7. [Euler Docs — EVC Integration Guide](https://docs.euler.finance/developers/evc/integration-guide/) — docs — 2025
8. [Aave Horizon RWA Market Docs](https://aave.com/docs/aave-v3/horizon) — docs — 2025
9. [Aave Arc — PermissionedLendingPool](https://aave-arc.gitbook.io/docs/contracts-interacting-with-protocol/permissionedlendingpool) — docs — 2021

**Finding:**

The liquidation of restricted-transfer security tokens is the hardest compliance problem in RWA lending because standard DeFi liquidation assumes any address can receive seized collateral.

**Gearbox** uses a direct collateral seizure model. The liquidator provides stablecoins to repay the borrower's debt, and collateral (RWA tokens) is transferred from the Credit Account directly to the liquidator — through the RWA token's own `transfer()` function [1][2]. This means the liquidator **must be Securitize-whitelisted** to receive the restricted-transfer tokens. The protocol calculates deterministically how much debt is repaid and how much collateral the liquidator receives (based on oracle prices, a liquidation discount, and protocol fees). There is no auction or governance intervention. This puts Gearbox in the same position as Morpho and Euler: the liquidator must pass the token-level compliance check. The key risk is bootstrapping a sufficient pool of KYC'd liquidators who are willing and capitalized to act. If frozen, liquidation is blocked entirely.

**Morpho** relies entirely on token-level enforcement. Liquidation transfers collateral from the Morpho contract to the liquidator's address. The token's `transfer()` will revert if the liquidator is not whitelisted [4][5]. If no whitelisted liquidator is available, the position accumulates bad debt until one appears or the debt is socialized across vault depositors. The Morpho liquidation bot shows no special handling for permissioned tokens [4].

**Euler** handles this through the EVC's `controlCollateral` function. During liquidation, the controller vault calls `controlCollateral` on the collateral vault, transferring shares from violator to liquidator [6][7]. In the Securitize vault, this is gated: the liquidator must be verified by `controllerPerspective` AND pass `isTransferCompliant()`. If frozen, the transfer is blocked entirely. Bad debt socializes across depositors of the lending vault.

**Aave Horizon** uses non-transferable aTokens and whitelisted liquidators. The issuer has admin capabilities to migrate positions and prevent new borrows [8]. Aave Arc explicitly defined a LIQUIDATOR role — only whitelisted addresses can call `liquidationCall()` [9]. Oracle safeguards (Chainlink price bounds) specifically prevent faulty liquidations of RWA collateral.

**Summary:** The "no whitelisted liquidator" scenario creates bad debt in all four protocols. All four require the liquidator to be whitelisted at the token or protocol level to receive restricted-transfer security tokens. The core challenge is identical across protocols: bootstrapping a sufficient pool of KYC'd, capitalized liquidators. Gearbox's per-account Credit Account model does not provide a structural advantage here — the liquidator still receives the RWA token and must be whitelisted. Aave Horizon's explicit LIQUIDATOR role and Euler's `controllerPerspective` verification are architecturally equivalent to Gearbox's reliance on the RWA token's `transfer()` whitelist check.

**Confidence:** High (corrected per primary source — Gearbox offer doc confirms liquidator receives RWA tokens directly)
**Open threads:** Exact Aave Horizon liquidation mechanics (docs say "adapted" but don't publish implementation). Whether Morpho Vault V2 gates could whitelist a dedicated liquidation contract routing tokens only to compliant recipients. How each protocol plans to bootstrap the whitelisted liquidator pool.
**Tool issues:** None

---

### F1: What are the failure modes specific to Gearbox's architecture for RWA lending — where could the compliance layer break or create operational risk that wouldn't exist on simpler protocols?

**Sources:**
1. [DeFi Liquidation Vulnerabilities and Mitigation Strategies](https://www.cyfrin.io/blog/defi-liquidation-vulnerabilities-and-mitigation-strategies) — blog — Feb 2025
2. [RWA Protocol Audits: Specialized Expertise](https://www.cyfrin.io/blog/rwa-protocol-audits-why-real-world-asset-security-requires-specialized-expertise) — blog — Feb 2026
3. [ChainSecurity Gearbox V3 Core Audit](https://www.chainsecurity.com/security-audit/gearbox-v3-core) — audit — 2023
4. [Gearbox Liquidation Developer Docs](https://github.com/Gearbox-protocol/dev-docs/blob/main/pages/core/liquidation.md) — docs — ongoing
5. [Systemic Risks of DeFi Collateral Interdependence (Stream Finance)](https://www.ainvest.com/news/systemic-risks-defi-collateral-interdependence-lessons-stream-finance-93m-collapse-2511/) — news — Nov 2025
6. [Liquidation avoidance by front-running (SigmaPrime)](https://solodit.cyfrin.io/issues/liquidation-avoidance-by-front-running-liquidatecreditaccount-with-ownership-transfer-sigmaprime-none-gearbox-pdf) — audit finding

**Finding:**

Gearbox's RWA architecture introduces five categories of failure mode absent on simpler protocols:

**1. DefaultKYCUnderlying wrapper risk:** Every stablecoin transfer is intercepted with a freeze check. Any bug, gas spike, or unexpected revert in the wrapper's `transfer()` path blocks not just user operations but also liquidation settlement and pool repayment. The Stream Finance collapse [5] demonstrated how wrapper/synthetic asset layers amplify contagion: when Stream's xUSD froze, $284M in loans across multiple protocols became unresolvable because the collateral became untransferrable.

**2. SecuritizeWallet single point of failure:** All operations route through Investor → KYCFactory → SecuritizeWallet → CreditFacade. If the SecuritizeWallet is paused, upgraded, or misconfigured, every Credit Account operation halts simultaneously. The ChainSecurity audit [3] already flagged "Too Many Bots Can Block Liquidation" — adding the SecuritizeWallet intermediary multiplies denial-of-service vectors.

**3. Constrained liquidator pool:** Liquidators must hold Securitize KYC credentials, drastically shrinking the pool vs permissionless MEV bots. Cyfrin's taxonomy [1] identifies "liquidation denial of service" as a critical failure class. A prior audit finding [6] showed that front-running `liquidateCreditAccount` with an ownership transfer could block liquidation — in the RWA context, similar vectors exist since the liquidator must be KYC-whitelisted.

**4. Per-account misconfiguration risk:** Each Credit Account is a separate smart contract. The compliance layer must be correctly enforced at every individual account. A misconfiguration in the KYCFactory that fails to gate one account creation, or a race condition between KYC revocation and account operations, could allow uncompliant positions.

**5. OnDemandKYCUnderlying liveness dependency:** The on-demand KYC variant introduces oracle-like liveness dependencies. If the on-demand check has latency or downtime, it could block legitimate operations or allow operations during a window when compliance status has been revoked but not propagated on-chain.

**Confidence:** High
**Open threads:** The specific audit report for periphery-v3 PR #40 should be reviewed when published. Gas overhead of DefaultKYCUnderlying under mainnet congestion. Interaction between SecuritizeDegenNFT gating and liquidation paths.
**Tool issues:** None

---

### F2: What are the risks of freeze-blocking-liquidation (as Gearbox proposes) — could this create systemic bad debt, and how do alternatives handle the freeze-vs-liquidation tension?

**Sources:**
1. [DeFi Liquidation Vulnerabilities and Mitigation Strategies](https://www.cyfrin.io/blog/defi-liquidation-vulnerabilities-and-mitigation-strategies) — blog — Feb 2025
2. [How Aave Liquidations Perform Under Volatile Conditions](https://aave.com/blog/historical-liquidations) — blog — Feb 2026
3. [Systemic Risks of DeFi Collateral Interdependence (Stream Finance)](https://www.ainvest.com/news/systemic-risks-defi-collateral-interdependence-lessons-stream-finance-93m-collapse-2511/) — news — Nov 2025
4. [OECD: DeFi Liquidations — Volatility and Liquidity](https://www.oecd.org/content/dam/oecd/en/publications/reports/2023/07/defi-liquidations_89cba79d/0524faaf-en.pdf) — paper — July 2023
5. [Gearbox V3 Core Liquidation Docs](https://github.com/Gearbox-protocol/dev-docs/blob/main/pages/core/liquidation.md) — docs — ongoing
6. [Euler Vault Kit / Liquidations Docs](https://docs.euler.finance/concepts/risk/liquidations) — docs — 2025

**Finding:**

The freeze-blocks-liquidation design creates a direct pathway to systemic bad debt absent in all three competitors. When `setFrozenStatus()` is called, ALL operations are blocked including liquidation. If collateral depreciates during the freeze (market movements, interest accrual), the position moves from liquidatable to insolvent with no intervention possible. The lending pool absorbs the bad debt [5].

**Scale of risk:** Aave's Feb 2026 liquidation data [2] shows $202.47M in collateral was seized during a single 10-20% drawdown within 48 hours. If those positions had been frozen, all $202.47M would have become bad debt. Regulatory freezes (sanctions, court orders) can last weeks or months — far longer than market downturns. The OECD [4] documents that even short delays (minutes to hours) convert liquidatable positions into insolvent ones during volatile markets. A multi-week freeze is categorically different in risk magnitude.

**How alternatives handle the tension:**

- **Morpho**: No freeze at all — safest from bad debt perspective, but cannot satisfy regulatory freeze requirements.
- **Aave**: Per-asset freeze explicitly **allows liquidations to continue**. Blocks new supply and borrow but keeps the liquidation pathway open. Most balanced design: compliance officers freeze new activity while the protocol's solvency mechanism continues functioning [2].
- **Euler V2**: Per-account freeze where `balanceOf()` returns 0 for frozen accounts during checks [6]. This prevents frozen collateral from being used to borrow, but exact liquidation behavior during freeze is unclear. If freeze blocks liquidation, shares Gearbox's bad debt risk.

**The perverse outcome:** The freeze mechanism designed to protect the legal process inflicts financial damage on innocent pool LPs who have no connection to the frozen borrower. The Stream Finance incident [3] provides a real-world analogue: $284M in loans became unresolvable when withdrawals froze.

**A better design:** Separate "freeze new operations" from "freeze liquidation" — halt the borrower's voluntary actions while preserving the pool's solvency through forced liquidation. Alternatively, a time-bounded freeze (e.g., 48-hour grace period before liquidation resumes) would limit bad debt while giving compliance officers an intervention window. Notably, in many jurisdictions, secured creditor remedies survive asset freezes.

**Confidence:** High
**Open threads:** Whether Gearbox's pool insurance fund is sized for freeze-related bad debt. Whether a "freeze-with-liquidation-grace-period" has been proposed or rejected by Gearbox. Legal analysis of whether allowing liquidation of frozen accounts violates court freeze orders.
**Tool issues:** None

---

### L2: What is the current regulatory landscape for on-chain lending against tokenized securities (US, EU, APAC) — what do regulators expect from DeFi lending platforms handling securities?

**Sources:**
1. [CFTC Letter No. 25-39 — Tokenized Collateral Guidance](https://www.cftc.gov/csl/25-39/download) — docs — Dec 8, 2025
2. [SEC Staff No-Action Letter to DTC for Tokenization Services](https://www.carltonfields.com/insights/publications/2025/sec-staff-no-action-letter-to-dtc-for-tokenization-services) — blog/analysis — Dec 31, 2025
3. [CFTC Opens the Door to Digital Asset Collateral](https://www.cadwalader.com/resources/clients-friends-memos/cftc-opens-the-door-to-digital-asset-collateral--regulatory-guidance-no-action-relief-and-practical-implications) — blog/analysis — Dec 2025
4. [TDC Crypto Lending Letter to SEC Crypto Task Force](https://www.sec.gov/files/ctf-written-input-tdc-crypto-lending-letter-response-072525.pdf) — comment letter — Jul 25, 2025
5. [EBA-ESMA Joint Report on Crypto-Assets (Art. 142 MiCAR)](https://www.eba.europa.eu/sites/default/files/2025-01/5fe168a2-e5a6-41a1-a1b4-87a35ecebb5c/Joint%20Report%20on%20recent%20developments%20in%20crypto-assets%20%28Art%20142%20MiCAR%29.pdf) — report — Jan 2025
6. [IOSCO Final Report: Tokenization of Financial Assets](https://www.iosco.org/library/pubdocs/pdf/IOSCOPD809.pdf) — report — Nov 2025
7. [EY: Unleash Scale in Securities Lending with Digital Assets](https://www.ey.com/en_us/insights/financial-services/securities-lending-with-digital-assets) — report — Apr 28, 2025

**Finding:**

**United States.** The regulatory posture shifted dramatically in 2025 toward accommodation. The CFTC's December 2025 "Digital Assets Pilot Program" (Letter 25-39) explicitly permits tokenized assets (US Treasuries, agency securities, corporate bonds, money market fund shares, equities) as collateral in futures/swaps markets [1][3]. The SEC's December 2025 no-action letter to DTC permits tokenized securities on approved blockchains, but only to whitelisted wallets, only for highly liquid securities, with DTC retaining final record-of-entitlement authority [2]. The SEC has not yet issued formal guidance on whether DeFi lending protocols handling tokenized securities must register as exchanges or broker-dealers, but the Crypto Task Force is moving toward sandbox/pilot frameworks rather than blanket prohibition [4].

**EU.** MiCA (fully in force Dec 2024) covers CASPs but explicitly excludes "fully decentralized" DeFi. The Jan 2025 EBA-ESMA joint report flagged crypto lending risks (absence of creditworthiness checks, contagion from collateral chains, AML gaps) and recommended the Commission consider dedicated DeFi legislation beyond MiCA [5]. The DLT Pilot Regime (since Mar 2023) permits regulated entities to operate DLT-based market infrastructures for tokenized securities. IOSCO's Nov 2025 report recommends "same activity, same risk, same regulatory outcome" and highlights repos and collateral markets as key growth areas [6].

**APAC.** Singapore's MAS leads through Project Guardian (live pilots of tokenized bond repos and cross-border collateral). Hong Kong SFC requires full licensing under SFO. Japan permits security token offerings under amended FIEA. No APAC jurisdiction provides a permissionless DeFi-native pathway for tokenized securities lending — all expect KYC/AML, licensed intermediaries, and client asset segregation.

**Confidence:** Medium-High
**Open threads:** SEC formal guidance on DeFi protocols handling tokenized securities expected 2026. EU Article 142 MiCAR process may produce dedicated DeFi legislation. APAC Project Guardian Phase 3 outcomes pending.
**Tool issues:** None

---

### S1: What real deployments exist of tokenized securities as lending collateral on any DeFi protocol — what worked and what broke?

**Sources:**
1. [Caladan Report: From Pools to Vaults — The $21B RWA Wave](https://externalcontent.blob.core.windows.net/pdfs/From%20Pools%20to%20Vaults_RWA%20Lending_Caladan%20Report..pdf) — report — Jan 2026
2. [Securitize: BlackRock's BUIDL Accepted as Collateral on Crypto.com and Deribit](https://securitize.io/learn/press/BlackRocks-BUIDL-Tokenized-by-Securitize-Accepted-as-Collateral-on-Cryptocom-and-Deribit) — press — 2025
3. [BUIDL Accepted as Collateral on Binance](https://www.prnewswire.com/news-releases/blackrocks-buidl-tokenized-by-securitize-now-accepted-as-collateral-for-trading-on-binance-and-launches-on-bnb-chain-302613374.html) — press — Nov 14, 2025
4. [Morpho V2: Liberating the Potential of Onchain Loans](https://morpho.org/blog/morpho-v2-liberating-the-potential-of-onchain-loans/) — blog — Jun 12, 2025
5. [Uniswap Labs and Securitize Collaborate on BUIDL Liquidity](http://www.ottawacitizen.com/pmn/business-wire-news-releases-pmn/uniswap-labs-and-securitize-collaborate-to-unlock-liquidity-options-for-blackrocks-buidl) — press — Feb 11, 2026
6. [BlockTower & Centrifuge: 97% Cost Savings in Securitization](https://centrifuge.io/case-study/blocktower-centrifuge) — case study — Oct 2024

**Finding:**

**What's live and working:** The Caladan report (Jan 2026) identifies Morpho as the dominant venue, growing from $11M to $6.4B TVL in 24 months and originating $1.25B+ in institutional loans through Coinbase alone [1]. Specific live deployments: Sentora RLUSD Market ($225M+ TVL), Fasanara mF-ONE (private credit receivables), Apollo ACRED (Securitize-tokenized, Gauntlet-managed leverage), Pareto x FalconX Credit Vaults (KYC-gated via Keyring, 77% LTV). Societe Generale became the first G-SIB to select Morpho for MiCA-compliant institutional lending [1]. BlackRock's BUIDL ($2.9B) is now accepted as off-exchange collateral on Binance, Crypto.com, and Deribit [2][3], with Uniswap collaboration announced Feb 2026 for DeFi liquidity [5]. On the Canton Network, 45 financial institutions piloted cross-chain collateral mobility with tokenized gilts, Eurobonds, and gold.

**What broke or remains challenging:** Pooled-model protocols (Aave V3) face systemic risk contagion — the CRV incident demonstrated how a single collateral issue threatened the entire pool [1]. Capital inefficiency from idle reserves (50-60% utilization) and slow governance for new market listings limit pooled models. Private credit models (Maple, Goldfinch) face persistent challenges in default risk management, legal enforceability, and capital recovery. Broadly, tokenized securities as DeFi collateral face: oracle risk (pricing illiquid securities on-chain), redemption delays (BUIDL requires T+1 settlement back to fiat), and lack of standardized legal wrappers for borrower default scenarios.

**Confidence:** High
**Open threads:** Morpho V2 (Jun 2025) introduces fixed-rate, fixed-term loans with on-chain compliance — most significant upgrade for tokenized securities lending but not yet fully deployed. Whether BUIDL can be integrated as DeFi collateral at scale (vs CeFi exchanges) remains open.
**Tool issues:** None

---

### S2: Have any DeFi lending protocols faced regulatory enforcement actions or received no-action guidance related to handling securities?

**Sources:**
1. [SEC Charges Celsius Network and Alex Mashinsky with Fraud](https://www.sec.gov/newsroom/press-releases/2023-133) — enforcement — Jul 13, 2023
2. [SEC BlockFi Settlement — $100M for Unregistered Crypto Lending](https://www.clearyenforcementwatch.com/2022/02/sec-takes-aim-at-crypto-lending-in-blockfi-settlement-calls-on-market-to-come-into-compliance-is-regulatory-clarity-coming-soon/) — analysis — Feb 2022
3. [SEC Charges TradeStation Crypto for Unregistered Lending](https://www.sec.gov/files/litigation/admin/2024/33-11269.pdf) — enforcement — Feb 7, 2024
4. [CFTC Orders Against Opyn, ZeroEx, Deridex for Illegal DeFi Derivatives](https://www.cftc.gov/PressRoom/PressReleases/8774-23) — enforcement — Sep 7, 2023
5. [CFTC Order Against Uniswap Labs](https://www.cftc.gov/PressRoom/PressReleases/8961-24) — enforcement — Sep 4, 2024
6. [SEC No-Action Letter to DTC](https://www.carltonfields.com/insights/publications/2025/sec-staff-no-action-letter-to-dtc-for-tokenization-services) — guidance — Dec 31, 2025
7. [CFTC Letter No. 25-39: Tokenized Collateral](https://www.cftc.gov/csl/25-39/download) — guidance — Dec 8, 2025
8. [TDC Crypto Lending Letter to SEC](https://www.sec.gov/files/ctf-written-input-tdc-crypto-lending-letter-response-072525.pdf) — comment — Jul 2025

**Finding:**

**Enforcement has targeted centralized lending platforms, not permissionless protocols.** BlockFi ($100M, Feb 2022), Celsius (fraud charges, Jul 2023), and TradeStation (Feb 2024) were all charged for offering unregistered securities through interest-bearing crypto lending accounts [1][2][3]. BarnBridge was treated as an unregistered investment company, the closest hit to protocol-level DeFi — but its governance was heavily centralized through founders. **No pure DeFi lending protocol (Aave, Compound, Morpho, Gearbox) has received an SEC or CFTC enforcement action for its lending activities.**

**CFTC has targeted DeFi protocols directly for derivatives** (not lending). Opyn, ZeroEx, and Deridex charged Sep 2023 for illegal digital asset derivatives [4]. Uniswap Labs settled Sep 2024 ($175K penalty) for leveraged/margined retail commodity transactions [5].

**Affirmative guidance is emerging.** SEC's Dec 2025 no-action letter to DTC blesses tokenized securities on public blockchains through DTC's intermediary framework [6]. CFTC's Dec 2025 tokenized collateral guidance permits tokenized Treasuries/securities as margin collateral [7]. TDC argued to the SEC (Jul 2025) that non-custodial lending protocols are "alegal" technology services, not securities issuers, and the Commission should narrow BlockFi/BarnBridge precedents for truly decentralized protocols [8]. The current SEC Crypto Task Force posture suggests willingness to distinguish permissionless protocols from centralized operators.

**Confidence:** High
**Open threads:** SEC response to TDC letter expected 2026 — definitive for whether protocols handling tokenized securities face registration. BarnBridge precedent (pools as investment companies) remains valid law and could theoretically apply to vaults holding tokenized securities.
**Tool issues:** None

---

## Thematic Synthesis

### Theme 1: Gearbox Has the Strongest Native Compliance Architecture — But It's Overkill If sToken Works

Gearbox's Credit Account model is the only architecture where transfer agent obligations (UBO tracking, per-account freeze, investor reassignment) are met natively at the protocol level. Every other protocol relies on external layers — Morpho on token wrappers, Aave on separate permissioned deployments, Euler on a purpose-built periphery vault. However, Securitize's existing production integrations on all three competitors demonstrate that the sToken wrapper pattern *already works* for the compliance use cases that matter in practice. The question is whether Securitize needs protocol-level compliance (Gearbox) or token-level compliance (sToken on Morpho/Euler/Aave) is sufficient.
- Supported by: L3, M1, M2, M3, C1
- Key sources: Gearbox offer doc, Euler Securitize vault code, Morpho RWA Playbook, Aave Horizon docs

### Theme 2: The Freeze-vs-Liquidation Tension Is the Critical Design Decision

Gearbox's choice to block liquidation on frozen accounts reflects legal purity (a freeze means nothing moves) but creates a direct pathway to systemic bad debt. Aave's approach — freeze blocks new activity but allows liquidation — is financially safer. Morpho avoids the problem entirely (no freeze). Euler's approach is unclear but may share Gearbox's risk. This is not a theoretical concern: Aave data shows $202M seized in a single 48-hour drawdown, and regulatory freezes can last months. A more nuanced design (time-bounded freeze, or separating voluntary ops from forced liquidation) would better serve both legal and financial objectives.
- Supported by: F2, C2, M3
- Key sources: Aave liquidation data, OECD paper on DeFi liquidations, Stream Finance collapse analysis, Cyfrin taxonomy

### Theme 3: Euler Is a Closer Competitor Than Expected

Initial web research suggested Euler had only generic hook-based compliance. Primary source code review revealed a purpose-built `ERC4626EVCCollateralSecuritize` vault with per-account freeze, governor seize, UBO tracking, and Securitize DS Token compliance checks. This narrows Gearbox's advantage considerably. Euler's remaining gaps: compliance only covers the collateral vault (not borrowing side), the code is newer (Nov 2025 audit fixes, `development` branch), and it uses EVC sub-accounts rather than true smart contract wallet isolation.
- Supported by: M3 (updated), C1, Euler source code
- Key sources: ERC4626EVCCollateralSecuritize.sol, ERC4626EVCCollateralFreezable.sol

### Theme 4: The Whitelisted Liquidator Problem Is Universal — No Protocol Solves It

All four protocols face the same fundamental challenge: liquidators must be Securitize-whitelisted to receive restricted-transfer security tokens. Gearbox's liquidation transfers RWA tokens directly from the Credit Account to the liquidator (via the token's `transfer()` function), putting it in the same position as Morpho, Euler, and Aave. None of the protocols has a structural advantage here. The risk is operational: bootstrapping a sufficient pool of KYC'd, capitalized liquidators willing to hold illiquid RWA tokens at a discount. This is a Securitize-side problem more than a protocol-side problem — Securitize must ensure enough whitelisted liquidators exist regardless of which protocol is used.
- Supported by: C2, F1, Gearbox offer doc (Section 4: Liquidation)
- Key sources: Gearbox offer doc lines 111-118, Cyfrin vulnerability taxonomy

### Theme 5: The Regulatory Tailwind Is Real but Favors Intermediary Models

US regulators (CFTC Dec 2025 tokenized collateral guidance, SEC DTC no-action letter) are actively enabling tokenized securities as collateral, but through intermediary frameworks with whitelisted wallets — not through permissionless DeFi. No pure DeFi lending protocol has faced enforcement for lending activities, but the regulatory direction favors the kind of controlled, permissioned architecture that Securitize + any protocol can provide. This regulatory posture doesn't inherently favor Gearbox over competitors — it favors Securitize's own compliance layer regardless of which protocol sits underneath.
- Supported by: L2, S2
- Key sources: CFTC Letter 25-39, SEC DTC no-action letter, TDC comment letter

---

## Key Takeaways

1. **Gearbox offers the strongest native compliance architecture** for transfer agent obligations (per-account freeze, UBO tracking, reassignment), but Securitize already has working production integrations on Morpho, Euler, and Aave using the simpler sToken wrapper pattern.

2. **Freeze-blocking-liquidation is Gearbox's most significant risk** — it creates a direct pathway to bad debt that doesn't exist on Aave (which allows liquidation during freeze) or Morpho (which has no freeze). Negotiate a time-bounded freeze or separated freeze/liquidation design.

3. **Euler is a stronger competitor than it appears** — its purpose-built Securitize vault (`ERC4626EVCCollateralSecuritize`) has per-account freeze, governor seize, and UBO tracking, narrowing Gearbox's compliance advantage to holistic account freeze and true contract-level isolation.

4. **The whitelisted liquidator problem is universal** — all four protocols require the liquidator to be Securitize-whitelisted to receive restricted-transfer tokens. Gearbox has no structural advantage here. This is a Securitize-side operational problem regardless of which protocol is chosen.

5. **The integration layer is the highest-risk code** — the Securitize-specific components (KYCFactory, SecuritizeWallet, DefaultKYCUnderlying) are newer, less audited, and add complexity that can amplify failure modes (wrapper bugs block all operations, single routing point, constrained liquidator pool).

6. **Regulatory tailwinds favor Securitize's compliance layer regardless of which protocol sits underneath** — CFTC and SEC guidance enables tokenized collateral through intermediary/whitelisted-wallet frameworks that Securitize already provides.

---

## Gaps & Open Questions

### What We Know Well
- Architectural comparison across all four protocols (isolation, freeze, KYC, liquidation)
- Gearbox's compliance strengths and the freeze-vs-liquidation risk
- Euler's actual Securitize integration capabilities (from source code)
- Securitize's existing production integrations on competitors
- US/EU regulatory direction for tokenized collateral

### What We Know Partially
- Euler's Securitize vault production readiness (code is on `development` branch, audit fixes Nov 2025)
- Exact Aave Horizon liquidation mechanics for RWA collateral (docs say "adapted" but don't publish implementation)
- Whether Euler's freeze blocks liquidation the same way Gearbox's does
- How each protocol plans to bootstrap a sufficient pool of KYC'd, capitalized liquidators

### What We Don't Know
- Audit status and findings for Gearbox's periphery-v3 PR #40 (the Securitize integration layer)
- Whether Gearbox has considered or rejected a time-bounded freeze design
- Legal analysis of whether allowing liquidation of frozen accounts actually violates court freeze orders (secured creditor remedies often survive asset freezes)
- Gas overhead of DefaultKYCUnderlying wrapper under mainnet congestion
- How Gearbox's pool insurance fund is sized relative to potential freeze-related bad debt

### Recommended Follow-Up
- Request the audit report for periphery-v3 PR #40 from Gearbox
- Ask Gearbox whether a "freeze voluntary ops / allow forced liquidation" design was considered
- Plan the whitelisted liquidator bootstrapping: how many KYC'd liquidators are needed, and what incentives drive their participation?
- Compare Euler's Securitize vault maturity timeline against Gearbox's — if Euler ships to production first, the competitive landscape changes
- Get legal opinion on freeze-vs-liquidation: in your jurisdiction(s), must a freeze block liquidation, or can secured creditor remedies proceed?

---

## Source Index

| # | Title | Type | Date | Used In |
|---|-------|------|------|---------|
| 1 | Morpho RWA Playbook | blog | 2025-10-22 | L1, L3, M1, C1, S1 |
| 2 | Aave Horizon Launch | blog | 2025-08-25 | L1, C1, C2 |
| 3 | BlackRock sBUIDL on Euler/Avalanche | blog | 2025-05-15 | L1, L3 |
| 4 | Gauntlet RWA Optimization Engine | blog | 2025-04-30 | L1, L3 |
| 5 | Securitize + VanEck VBILL on Aave Horizon | blog | 2025-11-06 | L1, L3 |
| 6 | Morpho: Institutional Grade Lending | blog | 2025-01-16 | M1, M2, M3 |
| 7 | Morpho or Euler? Comparing Hyperstructures | blog | 2024-12-03 | M1, M2 |
| 8 | Euler V2 Lite Paper | docs | 2025-05-25 | M1 |
| 9 | Aave V3 ACLManager Docs | docs | 2022+ | M1, M3 |
| 10 | Fireblocks / Aave Arc Whitelisting | press | 2022-01-05 | M2 |
| 11 | Euler V2 Hooks and Custom Logic | docs | 2025 | M2, M3 |
| 12 | ERC4626EVCCollateralSecuritize.sol | repo | 2025-11-20 | M3, C1 |
| 13 | ERC4626EVCCollateralFreezable.sol | repo | 2025-11-20 | M3, C1 |
| 14 | Aave pauses V2, freezes V3 assets | news | 2023 | M3 |
| 15 | Gearbox Dev Docs — Liquidation | docs | 2024 | C1, C2, F1 |
| 16 | Morpho Docs — Gates | docs | 2026-01-02 | C1 |
| 17 | Morpho Docs — Permissioned Tokens | docs | 2025 | C1, C2 |
| 18 | Euler EVC Whitepaper | docs | 2024 | C1 |
| 19 | Aave Horizon RWA Docs | docs | 2025 | C1, C2 |
| 20 | Aave Arc PermissionManager | docs | 2021 | C1, C2 |
| 21 | Cyfrin: DeFi Liquidation Vulnerabilities | blog | 2025-02 | F1, F2 |
| 22 | Cyfrin: RWA Protocol Audits | blog | 2026-02 | F1 |
| 23 | ChainSecurity Gearbox V3 Core Audit | audit | 2023 | F1 |
| 24 | Stream Finance Collapse | news | 2025-11 | F1, F2 |
| 25 | Aave: How Liquidations Perform Under Volatility | blog | 2026-02 | F2 |
| 26 | OECD: DeFi Liquidations | paper | 2023-07 | F2 |
| 27 | CFTC Letter 25-39 Tokenized Collateral | guidance | 2025-12-08 | L2, S2 |
| 28 | SEC No-Action Letter to DTC | guidance | 2025-12-31 | L2, S2 |
| 29 | EBA-ESMA Joint Report Art. 142 MiCAR | report | 2025-01 | L2 |
| 30 | IOSCO Tokenization of Financial Assets | report | 2025-11 | L2 |
| 31 | SEC BlockFi Settlement ($100M) | enforcement | 2022-02 | S2 |
| 32 | SEC Celsius/Mashinsky Charges | enforcement | 2023-07 | S2 |
| 33 | CFTC Orders — Opyn, ZeroEx, Deridex | enforcement | 2023-09 | S2 |
| 34 | Caladan: From Pools to Vaults ($21B RWA) | report | 2026-01 | S1 |
| 35 | TDC Crypto Lending Letter to SEC | comment | 2025-07 | L2, S2 |

