# Northfield Supply

```mermaid
flowchart LR
  Browser["Browser: Overview, Friday order, Catalog, Deliveries, Account, Customers, Warehouse, Purchasing, Payments"] --> Routes["Next.js routes: JSON validation and demo identity"]
  Routes --> OrderRules["Order rules: rebuild price and stock, check role, credit and approval"]
  OrderRules --> ERP["Typed ERP adapter: demo prices and stock"]
  OrderRules --> Store["OrderStore: server-only writes and conditional approval"]
  Store --> Memory["In-memory demo"]
  Store --> Pg["Postgres: transactions and RLS"]

  Routes --> Staff["Forecast, margins, lapsed customers: arithmetic on the sales ledger; costs for Northfield staff only"]
  Staff --> ERP
  Staff --> Store

  Routes --> Work["Warehouse, purchasing and payments: worked out from orders and an append-only work log"]
  Work --> ERP
  Work --> Store

  Routes --> Search["Hybrid catalog retrieval"]
  Search --> Local["Deterministic local vectors"]
  Search --> Index["Optional pgvector cosine index"]
  Encoder["Embeddings adapter: local vectors or configured encoder"] --> Index
  Search --> Filter["Drop discontinued, blocked and excluded items"]
  Filter --> Pick["Shortlist of up to eight: Claude, recorded answer or local matches"]
  Pick --> Guard["Verify picks and facts; round units to cases"]
  Guard --> Browser
```

The browser cannot submit contract prices as authoritative. The server resolves the customer from the demo session and rebuilds orders before saving them. Postgres migrations define role-scoped order reads and no direct browser write policies; the demo role switch is not production authentication. The pgvector index is optional and a missing index does not prevent offline search.
