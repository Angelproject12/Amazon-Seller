/* ============================================================
   Amazon Seller Profit Optimizer
   Vanilla JavaScript — no framework.
   Everything recalculates live on every input change.
   ============================================================ */

// ---------------------------------------------------------------
// State
// ---------------------------------------------------------------
const state = {
  categories: [],
  categoryId: null,
  sellingPrice: 49.99,
  costOfGoods: 14.0,
  shippingCost: 3.5,
  packagingCost: 1.2,
  otherCosts: 0.5,
  fulfilmentMode: 'fba', // 'fba' | 'fbm'
  fbaFee: 8.2,
  storageFee: 0.8,
  returnsFee: 0.6,
  handlingCost: 2.0,
  adType: 'sponsored-products',
  adPercent: 8,
  affiliateType: 'none',
  affiliatePercent: 5,
  campaigns: new Set(),
  campaignCost: 0,
};

let chart = null;

// ---------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------
const fmtMoney = (n) =>
  (Number.isFinite(n) ? n : 0).toLocaleString('en-AU', {
    style: 'currency',
    currency: 'AUD',
  });

const fmtPercent = (n, digits = 0) =>
  `${(Number.isFinite(n) ? n : 0).toFixed(digits)}%`;

/** Look up the referral fee rate (0-1) for a category at a given price. */
function referralRateFor(category, price) {
  if (!category) return 0;
  const tier = category.tiers.find((t) => t.upTo === null || price <= t.upTo);
  return tier ? tier.rate : category.tiers[category.tiers.length - 1].rate;
}

function getCategory() {
  return state.categories.find((c) => c.id === state.categoryId) || null;
}

/** Animate a text node's displayed number from its current value to a new one. */
function animateNumber(el, newValue, formatter) {
  if (!el) return;
  const prevRaw = el.dataset.raw ? parseFloat(el.dataset.raw) : 0;
  const target = Number.isFinite(newValue) ? newValue : 0;
  el.dataset.raw = String(target);

  if (Math.abs(prevRaw - target) < 0.0001) {
    el.textContent = formatter(target);
    return;
  }

  const duration = 260;
  const start = performance.now();

  function tick(now) {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = prevRaw + (target - prevRaw) * eased;
    el.textContent = formatter(current);
    if (progress < 1) {
      requestAnimationFrame(tick);
    } else {
      el.textContent = formatter(target);
      el.classList.remove('value-pop');
      // force reflow to restart animation
      void el.offsetWidth;
      el.classList.add('value-pop');
    }
  }
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------
// Core calculation engine
// ---------------------------------------------------------------
function calculate() {
  const category = getCategory();
  const revenue = state.sellingPrice;

  const referralRate = referralRateFor(category, revenue);
  const referralFee = revenue * referralRate;

  const adCost = revenue * (state.adPercent / 100);
  const affiliateRate = state.affiliateType === 'none' ? 0 : state.affiliatePercent / 100;
  const affiliateCost = revenue * affiliateRate;

  const campaignCost = state.campaignCost;

  const fulfilmentFee =
    state.fulfilmentMode === 'fba'
      ? state.fbaFee + state.storageFee + state.returnsFee
      : state.handlingCost;

  const totalCosts =
    state.costOfGoods +
    state.shippingCost +
    state.packagingCost +
    state.otherCosts +
    referralFee +
    adCost +
    affiliateCost +
    campaignCost +
    fulfilmentFee;

  const netProfit = revenue - totalCosts;
  const marginPercent = revenue > 0 ? (netProfit / revenue) * 100 : 0;
  const roiPercent = state.costOfGoods > 0 ? (netProfit / state.costOfGoods) * 100 : 0;

  // Break-even: solve for price P where fixed costs + variable-% costs = P
  // variable rate = referralRate + adPercent + affiliateRate (fees that scale with price)
  const variableRate = referralRate + state.adPercent / 100 + affiliateRate;
  const fixedCosts =
    state.costOfGoods +
    state.shippingCost +
    state.packagingCost +
    state.otherCosts +
    campaignCost +
    fulfilmentFee;
  const breakEvenPrice = variableRate < 1 ? fixedCosts / (1 - variableRate) : NaN;

  // Recommended selling price: aim for a healthy 30% margin
  const recommendedPrice = priceForTargetMargin(0.3, fixedCosts, variableRate, category);

  return {
    category,
    revenue,
    referralRate,
    referralFee,
    adCost,
    affiliateCost,
    campaignCost,
    fulfilmentFee,
    totalCosts,
    netProfit,
    marginPercent,
    roiPercent,
    breakEvenPrice,
    recommendedPrice,
    variableRate,
    fixedCosts,
  };
}

/**
 * Solve for the selling price that hits a target margin, given fixed costs
 * and a variable cost rate. Since the referral fee tier can change with
 * price, iterate a couple of times to converge on the correct tier.
 *   margin = (P - fixed - P*variableRate) / P  =>  P = fixed / (1 - variableRate - margin)
 */
function priceForTargetMargin(targetMargin, fixedCosts, baseVariableRate, category) {
  let price = state.sellingPrice || 1;
  for (let i = 0; i < 6; i++) {
    const referralRate = referralRateFor(category, price);
    const variableRate =
      referralRate + state.adPercent / 100 + (state.affiliateType === 'none' ? 0 : state.affiliatePercent / 100);
    const denom = 1 - variableRate - targetMargin;
    if (denom <= 0) return NaN;
    price = fixedCosts / denom;
  }
  return price;
}

// ---------------------------------------------------------------
// Business health scoring + recommendations
// ---------------------------------------------------------------
function scoreBusiness(result) {
  let score = 0;

  // Margin contributes up to 55 points (0% margin = 0, 35%+ margin = 55)
  score += Math.max(0, Math.min(55, (result.marginPercent / 35) * 55));

  // ROI contributes up to 25 points (0% = 0, 100%+ = 25)
  score += Math.max(0, Math.min(25, (result.roiPercent / 100) * 25));

  // Advertising efficiency: lower ad spend as % of revenue is better, up to 10 points
  const adShare = result.revenue > 0 ? (result.adCost / result.revenue) * 100 : 0;
  score += Math.max(0, 10 - adShare / 3);

  // Positive profit bonus
  if (result.netProfit > 0) score += 10;

  return Math.round(Math.max(0, Math.min(100, score)));
}

function ratingForScore(score) {
  if (score >= 85) return { label: 'Excellent', stars: 5, tone: 'good' };
  if (score >= 70) return { label: 'Good', stars: 4, tone: 'good' };
  if (score >= 50) return { label: 'Average', stars: 3, tone: 'warn' };
  if (score >= 30) return { label: 'Poor', stars: 2, tone: 'bad' };
  return { label: 'High Risk', stars: 1, tone: 'bad' };
}

function buildRecommendations(result, rating) {
  const recs = [];
  const adShare = result.revenue > 0 ? (result.adCost / result.revenue) * 100 : 0;

  if (rating.label === 'Excellent') {
    recs.push('Your product has a healthy profit margin.');
    recs.push('You can safely increase your advertising budget to grow volume.');
  } else if (rating.label === 'Good') {
    recs.push('Your pricing is competitive.');
    recs.push('Consider increasing your selling price slightly to improve your margin.');
  } else if (rating.label === 'Average') {
    if (adShare > 10) {
      recs.push('Advertising is consuming a significant portion of your revenue.');
    }
    recs.push('Consider reducing advertising or increasing your selling price.');
  } else {
    recs.push('Your current selling price is too low.');
    recs.push('Increase your selling price.');
    if (adShare > 8) recs.push('Reduce advertising.');
    if (state.affiliateType !== 'none') recs.push('Reduce affiliate commission.');
    recs.push('Consider switching between FBA and FBM.');
  }

  if (Number.isFinite(result.breakEvenPrice) && state.sellingPrice <= result.breakEvenPrice) {
    recs.push(`Your selling price is at or below your break-even price of ${fmtMoney(result.breakEvenPrice)}.`);
  }

  if (result.campaignCost > 0) {
    recs.push('Campaign costs are reducing your net profit — confirm the campaign is driving enough incremental sales to justify it.');
  }

  return recs;
}

// ---------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------
function renderReferralFeeDisplay(result) {
  const el = document.getElementById('referralFeeDisplay');
  if (!el) return;
  el.textContent = result.category
    ? `${fmtPercent(result.referralRate * 100, result.referralRate * 100 % 1 === 0 ? 0 : 1)} — ${result.category.name}`
    : 'Select a category';
}

function renderLiveResults(result) {
  animateNumber(document.getElementById('netProfit'), result.netProfit, fmtMoney);
  animateNumber(document.getElementById('marginPercent'), result.marginPercent, (v) => fmtPercent(v, 1));
  animateNumber(document.getElementById('roiPercent'), result.roiPercent, (v) => fmtPercent(v, 1));

  animateNumber(document.getElementById('rRevenue'), result.revenue, fmtMoney);
  animateNumber(document.getElementById('rReferralPct'), result.referralRate * 100, (v) => fmtPercent(v, 1));
  animateNumber(document.getElementById('rReferralAmt'), result.referralFee, fmtMoney);
  animateNumber(document.getElementById('rAdvertising'), result.adCost, fmtMoney);
  animateNumber(document.getElementById('rAffiliate'), result.affiliateCost, fmtMoney);
  animateNumber(document.getElementById('rCampaign'), result.campaignCost, fmtMoney);
  animateNumber(document.getElementById('rFulfilment'), result.fulfilmentFee, fmtMoney);
  animateNumber(document.getElementById('rShipping'), state.shippingCost, fmtMoney);
  animateNumber(document.getElementById('rPackaging'), state.packagingCost, fmtMoney);
  animateNumber(document.getElementById('rOther'), state.otherCosts, fmtMoney);
  animateNumber(document.getElementById('rTotalCosts'), result.totalCosts, fmtMoney);
  animateNumber(
    document.getElementById('rBreakeven'),
    Number.isFinite(result.breakEvenPrice) ? result.breakEvenPrice : 0,
    fmtMoney,
  );
  animateNumber(
    document.getElementById('rRecommended'),
    Number.isFinite(result.recommendedPrice) ? result.recommendedPrice : 0,
    fmtMoney,
  );

  document.getElementById('adCostInline').textContent = fmtMoney(result.adCost);
  document.getElementById('affiliateCostInline').textContent = fmtMoney(result.affiliateCost);

  const netProfitEl = document.getElementById('netProfit');
  netProfitEl.classList.remove('status-good', 'status-warn', 'status-bad');
  netProfitEl.classList.add(result.netProfit >= 0 ? 'status-good' : 'status-bad');
}

function renderBreakdown(result) {
  const container = document.getElementById('breakdownList');
  const items = [
    {
      label: 'Referral Fee',
      value: result.referralFee,
      reason: result.category
        ? `${result.category.name} incurs a ${fmtPercent(result.referralRate * 100, result.referralRate * 100 % 1 === 0 ? 0 : 1)} referral fee at this price.`
        : 'Select a category to see the referral fee.',
    },
    {
      label: 'Advertising',
      value: result.adCost,
      reason: `Calculated from Selling Price × Advertising % (${fmtMoney(result.revenue)} × ${state.adPercent}%).`,
    },
    {
      label: 'Affiliate',
      value: result.affiliateCost,
      reason:
        state.affiliateType === 'none'
          ? 'No affiliate program selected.'
          : `Calculated from Selling Price × Affiliate % (${fmtMoney(result.revenue)} × ${state.affiliatePercent}%).`,
    },
    {
      label: 'Fulfilment',
      value: result.fulfilmentFee,
      reason:
        state.fulfilmentMode === 'fba'
          ? 'Sum of FBA Fulfilment Fee, Storage Fee and Returns Processing Fee.'
          : 'Manual handling cost for self-fulfilled (FBM) orders.',
    },
    {
      label: 'Campaigns',
      value: result.campaignCost,
      reason:
        state.campaigns.size > 0
          ? `Manual cost for: ${[...state.campaigns].join(', ')}.`
          : 'No active campaigns.',
    },
  ];

  container.innerHTML = items
    .map(
      (item) => `
      <div class="breakdown-item">
        <div class="breakdown-item__label">
          ${escapeHtml(item.label)}
          <span class="info-dot" title="${escapeHtml(item.reason)}">i</span>
          <span class="breakdown-item__reason">${escapeHtml(item.reason)}</span>
        </div>
        <div class="breakdown-item__value">${fmtMoney(item.value)}</div>
      </div>`,
    )
    .join('');
}

function renderAdvisor(result) {
  const score = scoreBusiness(result);
  const rating = ratingForScore(score);
  const recs = buildRecommendations(result, rating);

  document.getElementById('scoreValue').textContent = score;
  document.getElementById('scoreStars').textContent = '★'.repeat(rating.stars) + '☆'.repeat(5 - rating.stars);

  const ratingEl = document.getElementById('scoreRating');
  ratingEl.textContent = rating.label;
  ratingEl.className = 'score-rating';
  ratingEl.classList.add(`status-${rating.tone}`);
  ratingEl.style.background =
    rating.tone === 'good' ? 'var(--good-soft)' : rating.tone === 'warn' ? 'var(--warn-soft)' : 'var(--bad-soft)';

  const circumference = 2 * Math.PI * 52;
  const fillEl = document.getElementById('scoreRingFill');
  fillEl.style.strokeDasharray = String(circumference);
  fillEl.style.strokeDashoffset = String(circumference - (score / 100) * circumference);
  fillEl.style.stroke =
    rating.tone === 'good' ? 'var(--good)' : rating.tone === 'warn' ? 'var(--warn)' : 'var(--bad)';

  document.getElementById('recommendationList').innerHTML = recs
    .map((r) => `<li>${escapeHtml(r)}</li>`)
    .join('');

  return { score, rating };
}

function renderPriceAdvisorTable(result) {
  const targets = [20, 25, 30, 35, 40];
  const rows = targets.map((pct) => {
    const price = priceForTargetMargin(pct / 100, result.fixedCosts, result.variableRate, result.category);
    const profit = Number.isFinite(price) ? price * (pct / 100) : NaN;
    return { pct, price, profit };
  });

  const tbody = document.querySelector('#priceAdvisorTable tbody');
  tbody.innerHTML = rows
    .map(
      (row) => `
      <tr class="${row.pct === 30 ? 'is-recommended' : ''}">
        <td>${row.pct}%${row.pct === 30 ? ' — Recommended' : ''}</td>
        <td>${Number.isFinite(row.price) ? fmtMoney(row.price) : '—'}</td>
        <td>${Number.isFinite(row.profit) ? fmtMoney(row.profit) : '—'}</td>
      </tr>`,
    )
    .join('');
}

function renderSummary(result, advisorInfo) {
  document.getElementById('sumProfit').textContent = fmtMoney(result.netProfit);
  document.getElementById('sumMargin').textContent = fmtPercent(result.marginPercent, 0);
  document.getElementById('sumHealth').textContent = `${advisorInfo.score} / 100`;

  const secondLargestLabel = (() => {
    const costs = [
      { label: 'Referral fees', value: result.referralFee },
      { label: 'Advertising', value: result.adCost },
      { label: 'Affiliate commission', value: result.affiliateCost },
      { label: 'Fulfilment', value: result.fulfilmentFee },
      { label: 'Campaigns', value: result.campaignCost },
    ].sort((a, b) => b.value - a.value);
    return costs[1]?.label ?? null;
  })();

  let recText;
  if (result.netProfit > 0) {
    recText = `Your product appears profitable. `;
    if (Number.isFinite(result.recommendedPrice) && result.recommendedPrice > state.sellingPrice) {
      recText += `Increasing your selling price to ${fmtMoney(result.recommendedPrice)} would improve your margin to approximately 30%. `;
    }
    if (secondLargestLabel) {
      recText += `${secondLargestLabel} is currently one of your largest costs.`;
    }
  } else {
    recText = `Your product is currently unprofitable at this price. `;
    if (Number.isFinite(result.breakEvenPrice)) {
      recText += `You need to sell above ${fmtMoney(result.breakEvenPrice)} just to break even. `;
    }
    if (Number.isFinite(result.recommendedPrice)) {
      recText += `Consider raising your price toward ${fmtMoney(result.recommendedPrice)} for a healthier margin.`;
    }
  }
  document.getElementById('sumRecommendation').textContent = recText;

  const overallEl = document.getElementById('sumOverall');
  let overall;
  if (advisorInfo.rating.label === 'Excellent' || advisorInfo.rating.label === 'Good') {
    overall = 'Overall Recommendation: Good product to launch.';
  } else if (advisorInfo.rating.label === 'Average') {
    overall = 'Overall Recommendation: Viable, but pricing or costs need attention.';
  } else {
    overall = 'Overall Recommendation: Reconsider pricing before launching.';
  }
  overallEl.textContent = overall;
}

function renderChart(result) {
  const ctx = document.getElementById('breakdownChart');
  if (!ctx || typeof Chart === 'undefined') return;

  const data = {
    labels: ['Cost of Goods', 'Referral Fee', 'Advertising', 'Affiliate', 'Campaigns', 'Fulfilment', 'Shipping & Pack.', 'Net Profit'],
    datasets: [
      {
        data: [
          Math.max(0, state.costOfGoods),
          Math.max(0, result.referralFee),
          Math.max(0, result.adCost),
          Math.max(0, result.affiliateCost),
          Math.max(0, result.campaignCost),
          Math.max(0, result.fulfilmentFee),
          Math.max(0, state.shippingCost + state.packagingCost + state.otherCosts),
          Math.max(0, result.netProfit),
        ],
        backgroundColor: [
          '#8a91a8',
          '#ff9900',
          '#e0455b',
          '#6366f1',
          '#d98c00',
          '#38bdf8',
          '#a3aabb',
          '#12a367',
        ],
        borderWidth: 0,
      },
    ],
  };

  if (chart) {
    chart.data = data;
    chart.update();
    return;
  }

  chart = new Chart(ctx, {
    type: 'doughnut',
    data,
    options: {
      cutout: '68%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: 'rgba(255,255,255,0.75)',
            boxWidth: 10,
            font: { size: 10.5, family: 'Inter' },
            padding: 10,
          },
        },
        tooltip: {
          callbacks: {
            label: (item) => ` ${item.label}: ${fmtMoney(item.raw)}`,
          },
        },
      },
    },
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);
}

// ---------------------------------------------------------------
// Master render loop
// ---------------------------------------------------------------
function recalculateAndRender() {
  const result = calculate();
  renderReferralFeeDisplay(result);
  renderLiveResults(result);
  renderBreakdown(result);
  const advisorInfo = renderAdvisor(result);
  renderPriceAdvisorTable(result);
  renderSummary(result, advisorInfo);
  renderChart(result);
}

// ---------------------------------------------------------------
// Wiring: inputs -> state -> recalc
// ---------------------------------------------------------------
function bindNumberInput(id, key) {
  const el = document.getElementById(id);
  el.addEventListener('input', () => {
    state[key] = parseFloat(el.value) || 0;
    recalculateAndRender();
  });
}

function bindSlider(id, valueId, key, suffix = '%') {
  const el = document.getElementById(id);
  const valueEl = document.getElementById(valueId);
  const update = () => {
    const min = parseFloat(el.min);
    const max = parseFloat(el.max);
    const val = parseFloat(el.value);
    el.style.setProperty('--fill', `${((val - min) / (max - min)) * 100}%`);
    valueEl.textContent = `${val}${suffix}`;
    state[key] = val;
  };
  el.addEventListener('input', () => {
    update();
    recalculateAndRender();
  });
  update();
}

function setupCategoryDropdown() {
  const select = document.getElementById('category');
  select.innerHTML = state.categories
    .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
    .join('');
  state.categoryId = state.categories[0]?.id ?? null;
  select.value = state.categoryId;
  select.addEventListener('change', () => {
    state.categoryId = select.value;
    recalculateAndRender();
  });
}

function setupFulfilmentToggle() {
  const buttons = document.querySelectorAll('#fulfilmentToggle .segmented__opt');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      buttons.forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.fulfilmentMode = btn.dataset.value;
      document.getElementById('fbaFields').style.display = state.fulfilmentMode === 'fba' ? 'grid' : 'none';
      document.getElementById('fbmFields').style.display = state.fulfilmentMode === 'fbm' ? 'grid' : 'none';
      recalculateAndRender();
    });
  });
}

function setupAdvertising() {
  document.getElementById('adType').addEventListener('change', (e) => {
    state.adType = e.target.value;
    recalculateAndRender();
  });
  bindSlider('adPercent', 'adPercentValue', 'adPercent');
}

function setupAffiliate() {
  const typeSelect = document.getElementById('affiliateType');
  const sliderField = document.getElementById('affiliateSliderField');

  typeSelect.addEventListener('change', () => {
    state.affiliateType = typeSelect.value;
    if (state.affiliateType === 'none') {
      sliderField.style.display = 'none';
    } else if (state.affiliateType === 'creator') {
      sliderField.style.display = 'block';
      state.affiliatePercent = 3;
      document.getElementById('affiliatePercent').value = 3;
      document.getElementById('affiliatePercentValue').textContent = '3%';
      document.getElementById('affiliatePercent').style.setProperty('--fill', `${(3 / 20) * 100}%`);
    } else {
      sliderField.style.display = 'block';
    }
    recalculateAndRender();
  });

  bindSlider('affiliatePercent', 'affiliatePercentValue', 'affiliatePercent');
}

function setupCampaigns() {
  document.querySelectorAll('#campaignChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      chip.classList.toggle('is-active');
      if (chip.classList.contains('is-active')) {
        state.campaigns.add(chip.textContent.trim());
      } else {
        state.campaigns.delete(chip.textContent.trim());
      }
      recalculateAndRender();
    });
  });
}

function setupTooltips() {
  const tooltip = document.getElementById('tooltip');
  document.querySelectorAll('.info-dot').forEach((dot) => {
    const show = (e) => {
      const text = dot.getAttribute('title') || dot.dataset.tip || '';
      if (!text) return;
      tooltip.textContent = text;
      const rect = dot.getBoundingClientRect();
      tooltip.style.left = `${Math.min(window.innerWidth - 250, rect.left)}px`;
      tooltip.style.top = `${rect.bottom + 8}px`;
      tooltip.classList.add('is-visible');
    };
    const hide = () => tooltip.classList.remove('is-visible');
    dot.addEventListener('mouseenter', show);
    dot.addEventListener('mouseleave', hide);
    dot.addEventListener('focus', show);
    dot.addEventListener('blur', hide);
  });
}

function setupThemeToggle() {
  const root = document.documentElement;
  const stored = localStorage.getItem('theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (stored === 'dark' || (!stored && prefersDark)) {
    root.classList.add('dark');
  }
  document.getElementById('theme-toggle').addEventListener('click', () => {
    root.classList.toggle('dark');
    localStorage.setItem('theme', root.classList.contains('dark') ? 'dark' : 'light');
    renderChart(calculate());
  });
}

// ---------------------------------------------------------------
// Boot
// ---------------------------------------------------------------
async function loadCategories() {
  const res = await fetch(`${import.meta.env.BASE_URL}data/categories.json`);
  if (!res.ok) throw new Error('Failed to load categories.json');
  return res.json();
}

async function init() {
  setupThemeToggle();

  state.categories = await loadCategories();
  setupCategoryDropdown();

  bindNumberInput('sellingPrice', 'sellingPrice');
  bindNumberInput('costOfGoods', 'costOfGoods');
  bindNumberInput('shippingCost', 'shippingCost');
  bindNumberInput('packagingCost', 'packagingCost');
  bindNumberInput('otherCosts', 'otherCosts');
  bindNumberInput('fbaFee', 'fbaFee');
  bindNumberInput('storageFee', 'storageFee');
  bindNumberInput('returnsFee', 'returnsFee');
  bindNumberInput('handlingCost', 'handlingCost');
  bindNumberInput('campaignCost', 'campaignCost');

  setupFulfilmentToggle();
  setupAdvertising();
  setupAffiliate();
  setupCampaigns();
  setupTooltips();

  document.querySelectorAll('.info-dot').forEach((dot) => {
    if (!dot.getAttribute('title')) {
      const tips = {
        'referral-tip': 'Amazon\u2019s referral fee is a percentage of your selling price, set by product category.',
        'ad-tip': 'Calculated from Selling Price \u00d7 Advertising %.',
        'affiliate-tip': 'Calculated from Selling Price \u00d7 Affiliate %.',
      };
      const key = dot.dataset.tip;
      if (key && tips[key]) dot.setAttribute('title', tips[key]);
    }
  });

  recalculateAndRender();
}

init().catch((err) => {
  console.error(err);
  document.querySelector('.shell').insertAdjacentHTML(
    'afterbegin',
    `<div class="card" style="border-color:#e0455b;"><strong>Something went wrong loading the app.</strong><br/>${escapeHtml(err.message)}</div>`,
  );
});
