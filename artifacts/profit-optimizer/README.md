# Amazon Seller Profit Optimizer

A live profitability and pricing decision tool for Amazon Australia sellers, built with plain HTML, CSS and vanilla JavaScript (no frontend framework).

## What it does

Enter a product's category, price and costs and everything recalculates instantly — referral fees, advertising, affiliate commission, campaign costs, fulfilment fees, net profit, margin, ROI, break-even price and a recommended selling price. There is no "Calculate" button.

The app also produces:

- A **Business Health Score** (0–100) with a star rating and plain-English recommendations.
- A **Selling Price Advisor** table showing the price needed to hit 20/25/30/35/40% target margins, with 30% highlighted as the recommended target.
- A **Business Summary** with an overall launch recommendation.

## Files

- `index.html` — page structure and content
- `src/style.css` — glassmorphism theme, layout, dark/light mode, animations
- `src/script.js` — all calculation logic and DOM rendering (modular functions, no globals leaked beyond `state`)
- `public/data/categories.json` — Amazon Australia referral fee rates per category (never hardcoded in JS)

## Referral fee categories

Loaded from `public/data/categories.json`. Each category has one or more price tiers (`upTo` + `rate`); the app looks up the applicable tier for the current selling price.

## Notes

- Fee figures for FBA (Fulfilment Fee, Storage Fee, Returns Processing Fee) are manual inputs in this version, as planned for V1.
- All monetary values are AUD.
