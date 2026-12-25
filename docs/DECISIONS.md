# Decisions and mistakes
1. Word scoring missed all four target products in the initial retrieval check. Combine words and vectors to retain precise product terms.
2. The steel cleaner was absent. Add an explicit demo SKU so a search cannot invent stock.
3. Local concept vectors keep demos repeatable. They only cover a limited vocabulary.
4. Store the encoder name to avoid comparing unrelated vector spaces after a model switch.
5. Filter the eight candidates before ranking by Claude. Some searches will return fewer items.
6. Keep case rounding in code. A buyer orders full cases even when asking for individual gloves.
7. A single match initially occupied one narrow tile. A full row brings the price and order action into view.

## Forecast and margins (23 Dec)
- Buyers can read their own order lines, so a cost column there would show them our margin. Costs stay in the ERP, and a margin is worked out only when staff ask for it.
- The floor is the owner's to set. A rep who could lower it would only be checking themselves.
- "Stopped buying" was two missed orders. A customer with gaps of a week and then a month would have been flagged too early, so the silence must also be twice their longer gaps.
- The ledger had totals only. It now has invoice lines that add up to the same totals.

## Interface rebuild (22 Dec)
- The first screens leaned on drawn trucks and product art. They looked like an illustration, not a tool, so every picture went and the data does the work.
- The next version drew every case as a square, with a large blue panel on top. It was striking for a minute and tiring after that: people who order supplies every week need rows, totals and dates. Now each screen has at most three figures and two main blocks.
- The home screen first had a chart of spending by week. It was clean and said nothing a buyer could act on. A board of items by week replaced it: it shows what is short, what was skipped and what changed, and cases can be changed right there.
- Replacements open in a side panel, so the order stays a clean table and each offer has room for its reason, price and arrival.
- The buyer's spending chart comes from its own endpoint that returns dates and totals only. Cost and margin stay on the rep's side, and a test checks it.
- Customers was added for the rep: a wholesaler loses more on an account that quietly stops buying than on one late line.
- One search field: an exact SKU keeps its local match on Enter, anything else is searched by need. Editing or clearing cancels the pending request.
