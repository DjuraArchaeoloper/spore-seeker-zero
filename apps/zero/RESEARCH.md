# Why Payfold

A project quotes a freelance fee today, fixes the token count, and pays two weeks later. The contributor has a dollar budget. Their decision is how much of the fee to ask for in USDC before signing. The deliverable is a counteroffer they can actually send. We selected Trading & Financial Markets because the primary task is managing exposure before payday.

## Competition

The build window is December 1–15, 2026. Entries close December 15 at 23:59 UTC. The event has four tracks and five prizes per track. All four judge a specific need, central use of CoinGecko, end-to-end execution, meaningful Solana integration and a clear demo. The track-specific questions materially change what to build. [Sponsor hub](https://superteam.fun/earn/hackathon/long-tail/)

| Track | What its judges emphasize | Implication for Payfold |
| --- | --- | --- |
| [Trading & Financial Markets](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/) | Numerical correctness and visible risks | Show exact historical windows, dollar outcomes and the limits of historical prices. |
| [Consumer Apps](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/) | An unfamiliar user can finish a task without help | Start with a populated offer and real results. |
| [Analytics, Data & Media](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/) | Accurate, original insight worth sharing | Give the counterparty an auditable calculation. |
| [AI Agents](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/) | Grounded, reliable actions | Deterministic arithmetic is sufficient for this decision. |

The organizers explicitly allow read-only onchain data. The builder kit offers four reference apps, including a screener and decision log. Payfold starts upstream of a trade, when two people can still negotiate who carries the price risk. [Builder kit](https://faint-thicket-5vqq.here.now/)

CargoBill won the stablecoins track of Solana Breakout with supply-chain payments. Txtx won Radar infrastructure with engineering runbooks. These precedents support taking a narrow professional workflow seriously. They provide no evidence of demand for Payfold. [Breakout results](https://blog.colosseum.com/announcing-the-winners-of-the-solana-breakout-hackathon/) · [Radar results](https://blog.colosseum.com/announcing-the-winners-of-the-solana-radar-hackathon/)

## Candidates considered

| Candidate and intended user | First useful interaction | Strongest objection and decision |
| --- | --- | --- |
| Market claim checker for journalists | Paste a claim about a token doubling, compare its highs and closes, collect evidence | Interpreting natural-language claims and finding the right interval can take longer than checking a chart. Recurrence depends on a newsroom habit we have not verified. Rejected. |
| Payroll runway for DAO treasurers | Drop in a treasury address and see payroll coverage | A wallet balance cannot reveal offchain obligations, vesting or which assets a DAO may spend. First use demands private context. Rejected. |
| Fixed-token pay negotiation for contributors | Change the payment delay and immediately see whether a fee would have covered a personal minimum | A current swap quote alone is easy to reproduce. Historical due-date replay plus a usable counteroffer makes a different decision possible. Selected. |

## Market and competition

Superteam Earn already distributes freelance gigs and bounties. Request Finance offers business invoicing, contractor payments and reconciliation. Jupiter supplies an immediately useful spot conversion estimate. A freelancer can already combine those tools with a spreadsheet. Payfold's proposed advantage is completing one pre-agreement decision, including a dated mix of token units and USDC, without balancing a spreadsheet or connecting a wallet. These are observations about published workflows, not a claim of exclusive features. [Superteam Earn](https://superteam.fun/earn/) · [Request Finance](https://www.request.finance/) · [Jupiter quote documentation](https://dev.jup.ag/docs/swap/get-quote)

Wise's transfer pricing puts the amount received and costs in front of the sender. We borrowed the emphasis on an amount a person can act on. Historical token marks and routed USDC estimates still need their own labels. [Wise pricing](https://wise.com/gb/pricing/)

The investment objection is distribution. An invoicing platform could implement this feature, many contributors already insist on stablecoins, and token exposure sometimes starts at vesting rather than invoicing. A plausible first distribution experiment is a calculator linked from a token-denominated bounty. Interview both counterparties and observe whether a copied proposal is actually used. No consumers have been interviewed for this build.

A concrete example of the payment convention is Jupiter Mission #4. Its completed listing records 68 submissions and prizes denominated in JUP. It establishes that people perform work for fixed token awards. The default $2,500 example inside Payfold is a hypothetical negotiated fee. [Completed Jupiter bounty](https://superteam.fun/earn/listing/jupiter-mission-4)

CoinGecko's own 2025 MCP winners included GeckoPilot and a crypto trading simulator. That made a general-purpose market assistant a difficult choice to differentiate. The long-tail opportunity here is the ability to replay an offer by Solana mint, including assets without a familiar exchange ticker. The token-address OHLCV endpoint supplies daily USD closes. Holder distributions, megafilter discovery and live trade feeds address different questions and would add little to this calculation. Solana's mint identity and read-only multi-venue swap routing let the contributor check the specific asset and proposed quantity. [CoinGecko winners](https://www.coingecko.com/learn/mcp-hackathon-winners-2025) · [CoinGecko token OHLCV](https://docs.coingecko.com/reference/token-ohlcv-token-address) · [Jupiter routing](https://dev.jup.ag/docs/swap/get-quote)

## The paper prototype decision

We tested a $2,500 fee, $2,000 minimum and 14-day delay before building the interface. Applying a spot price alone returned the original $2,500 by construction. Replaying observed price ratios exposed a $1,913.81 worst period in JUP, and solving for the stable share produced a concrete counteroffer. We kept the historical comparison and made a routed spot quote a second, separately labeled check. These were engineering and first-use critiques, not participant tests.
