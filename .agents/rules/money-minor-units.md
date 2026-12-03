---
trigger: glob
globs: '**/apps/backend/prisma/**, **/modules/*/src/**/*.entity.ts, **/modules/*/src/**/*.vo.ts, **/modules/*/src/**/*.dto.ts, **/packages/shared/src/vo/*.vo.ts'
description: 'Money Is an Integer in Minor Units With Its ISO 4217 Currency'
---

<!-- Generated from .claude/rules/money-minor-units.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Money Is an Integer in Minor Units With Its ISO 4217 Currency

An amount is stored and passed as an integer in the currency's smallest unit (cents for BRL), always next to its ISO 4217 code (`BRL`, `USD`). Floating point cannot represent `0.1` exactly, so sums and the platform fee drift by cents, and an amount without its currency cannot be shown or converted once the product accepts more than one. Format only at display time, with `Intl.NumberFormat(locale, { style: 'currency', currency })`.

## Incorrect

A float amount with no currency.

```prisma
model ClubSubscription {
  id    String @id
  price Float
}
```

## Correct

Integer minor units plus the currency code.

```prisma
model ClubSubscription {
  id          String @id
  priceAmount Int    @map("price_amount") // 2990 = R$ 29,90
  currency    String @db.Char(3)
}
```
