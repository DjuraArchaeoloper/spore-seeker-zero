import { payout, replay } from "./model.js";

const $ = (id) => document.getElementById(id);
const usd = (value, digits = 0) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const quantity = (n) =>
  Number(n).toLocaleString("en-US", { maximumFractionDigits: 8 });
const dateLabel = (ts) =>
  new Date(ts * 1000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const instant = (iso) =>
  new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC";
const icon = (name) =>
  '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const recorded = document.getElementById("recorded-markets");
const preview = recorded ? JSON.parse(recorded.textContent) : null;
const api = async (path) => {
  if (preview) {
    if (path === "/catalog.json") return preview.catalog;
    const url = new URL(path, "https://payfold.invalid");
    const data = preview.markets[url.searchParams.get("mint")];
    if (url.pathname === "/api/market" && data) return data;
    throw new Error("This preview includes five recorded markets.");
  }
  const response = await fetch(path);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Market data unavailable.");
  return data;
};
let catalog = [],
  market,
  current,
  requestId = 0,
  modalVersion = 0,
  hovered = -1;
const storeKey = "payfold.offers.v1";

function showError(message) {
  current = null;
  $("result").hidden = true;
  $("error").hidden = false;
  $("error").textContent = message;
}

async function loadMarket(mint) {
  const id = ++requestId;
  market = null;
  $("status").textContent = "Loading data";
  $("status").className = "status";
  $("asof").textContent = "Fetching market history";
  $("compact-terms").textContent = "Loading token offer";
  showError("Reading Solana trading days…");
  try {
    const data = await api("/api/market?mint=" + encodeURIComponent(mint));
    if (id !== requestId) return;
    market = data;
    $("status").textContent =
      data.mode === "live" ? "Live source" : "Saved data";
    $("status").className = "status " + (data.mode === "live" ? "live" : "");
    $("asof").textContent =
      (data.mode === "live" ? "Retrieved " : "Snapshot from ") +
      instant(data.retrieved);
    $("unit").options[1].textContent = data.symbol;
    $("token-symbol").textContent = data.symbol.slice(0, 1);
    $("token-symbol").dataset.token = data.symbol;
    render();
  } catch (err) {
    if (id !== requestId) return;
    $("status").textContent = "Unavailable";
    $("asof").textContent = "No market data loaded";
    $("compact-terms").textContent = "Select a payment token";
    showError(err.message);
  }
}

function render() {
  if (!market) return;
  const amount = $("fee").valueAsNumber,
    floor = $("floor").valueAsNumber;
  const fee = $("unit").value === "token" ? amount * market.price : amount;
  const days = Number(
    document.querySelector('input[name="days"]:checked').value,
  );
  const percent = $("split").valueAsNumber;
  $("split").style.setProperty("--split", percent + "%");
  $("stable-percent").textContent = percent + "% USDC";
  $("token-percent").textContent = 100 - percent + "% " + market.symbol;
  $("compact-terms").textContent = Number.isFinite(fee)
    ? usd(fee) +
      " · " +
      (100 - percent) +
      "% " +
      market.symbol +
      " · Due in " +
      days +
      " days"
    : "Enter an offer amount";
  try {
    if (fee < 0.01 || fee > 1e7 || floor > 1e7)
      throw new Error(
        "Enter an offer between $0.01 and $10 million and a minimum up to $10 million.",
      );
    const result = replay(market.closes, fee, floor, days, percent);
    payout(fee, percent, market);
    current = { fee, floor, days, percent, result };
    $("error").hidden = true;
    $("result").hidden = false;
    $("worst").textContent = usd(result.worst.value, 2);
    const gap = result.worst.value - floor;
    $("gap").className = gap < -1e-8 ? "gap" : "gap good";
    $("gap").textContent =
      Math.abs(gap) < 0.005
        ? "At your minimum"
        : usd(Math.abs(gap), Math.abs(gap) < 1 ? 2 : 0) +
          (gap < 0 ? " below minimum" : " above minimum");
    $("missed").textContent =
      result.missed +
      " of " +
      result.windows.length +
      " past " +
      days +
      "-day pay periods fell below " +
      usd(floor, floor % 1 ? 2 : 0) +
      ".";
    $("proposal-title").textContent =
      result.required === null
        ? "Review the fee"
        : result.missed
          ? "Build a counteroffer"
          : "Put it in writing";
    $("proposal-hint").textContent =
      result.required === null
        ? "Your minimum exceeds the agreed fee. Revisit the total before setting the split."
        : result.missed
          ? "A " +
            result.required +
            "% USDC share covered your minimum in every replay."
          : "Your current split covered the minimum in every replay.";
    hovered = -1;
    draw();
  } catch (err) {
    showError(err.message);
  }
}

function draw() {
  const { result, floor } = current,
    points = result.windows;
  const width = $("plot").clientWidth,
    left = 42,
    right = width - 8,
    top = 8,
    bottom = 141;
  $("plot").setAttribute("viewBox", "0 0 " + width + " 150");
  const values = points.map((w) => w.value);
  const low = Math.min(floor, ...values),
    high = Math.max(floor, ...values);
  const pad = Math.max((high - low) * 0.1, high * 0.008, 0.005);
  const ymin = Math.max(0, low - pad),
    ymax = high + pad;
  const y = (v) => bottom - ((v - ymin) / (ymax - ymin)) * (bottom - top);
  const x = (w) =>
    left +
    ((w.end - points[0].end) / Math.max(1, points.at(-1).end - points[0].end)) *
      (right - left);
  const coord = (w) => x(w).toFixed(2) + " " + y(w.value).toFixed(2);
  const ticks = [0, 0.5, 1]
    .map((f) => {
      const val = ymin + (ymax - ymin) * f,
        pos = y(val);
      const amount = new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(val);
      return (
        '<line x1="' +
        left +
        '" x2="' +
        right +
        '" y1="' +
        pos +
        '" y2="' +
        pos +
        '" stroke="#e9e8ef" stroke-dasharray="3 4"/><text x="' +
        (left - 8) +
        '" y="' +
        (pos + 4) +
        '" text-anchor="end" fill="#666477" font-family="monospace" font-size="11">$' +
        amount +
        "</text>"
      );
    })
    .join("");
  // Break the line at missing calendar intervals instead of implying continuous observations.
  const groups = [];
  for (const w of points) {
    if (!groups.length || w.end - groups.at(-1).at(-1).end > 86400)
      groups.push([]);
    groups.at(-1).push(w);
  }
  const traces = groups
    .map((g) => {
      const line = "M" + g.map(coord).join(" L");
      return (
        '<path d="' +
        line +
        " L" +
        x(g.at(-1)) +
        " " +
        bottom +
        " L" +
        x(g[0]) +
        " " +
        bottom +
        ' Z" fill="url(#wash)"/><path d="' +
        line +
        '" fill="none" stroke="#5545df" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
        (g.length === 1
          ? '<circle cx="' +
            x(g[0]) +
            '" cy="' +
            y(g[0].value) +
            '" r="2" fill="#5545df"/>'
          : "")
      );
    })
    .join("");
  const point = hovered >= 0 ? points[hovered] : result.worst;
  $("plot").innerHTML =
    '<defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#9c89ff" stop-opacity=".43"/><stop offset="1" stop-color="#b4aaff" stop-opacity=".08"/></linearGradient></defs>' +
    ticks +
    traces +
    '<line x1="' +
    left +
    '" x2="' +
    right +
    '" y1="' +
    y(floor) +
    '" y2="' +
    y(floor) +
    '" stroke="#ae712d" stroke-dasharray="5 4"/><circle cx="' +
    x(point) +
    '" cy="' +
    y(point.value) +
    '" r="4.1" fill="#5141dc" stroke="white" stroke-width="2"/>';
  $("first-date").textContent = dateLabel(points[0].end);
  $("last-date").textContent = dateLabel(points.at(-1).end);
  $("plot-readout").textContent =
    hovered < 0 ? "Low on " + dateLabel(point.end) : dateLabel(point.end) + " · " + usd(point.value, 2);
}
$("plot").addEventListener("pointermove", (e) => {
  if (!current) return;
  const rect = $("plot").getBoundingClientRect(),
    pct = (e.clientX - rect.left - 42) / (rect.width - 50);
  const ws = current.result.windows,
    end = ws[0].end + pct * (ws.at(-1).end - ws[0].end);
  const index = ws.reduce(
    (a, v, i) => (Math.abs(v.end - end) < Math.abs(ws[a].end - end) ? i : a),
    0,
  );
  if (index !== hovered) {
    hovered = index;
    draw();
  }
});
$("plot").addEventListener("pointerleave", () => {
  if (current) {
    hovered = -1;
    draw();
  }
});
$("plot").addEventListener("keydown", (e) => {
  if (!current || !["ArrowRight", "ArrowLeft"].includes(e.key)) return;
  e.preventDefault();
  hovered = Math.max(
    0,
    Math.min(
      current.result.windows.length - 1,
      hovered + (e.key === "ArrowRight" ? 1 : -1),
    ),
  );
  draw();
});

new ResizeObserver(() => {
  if (current) draw();
}).observe($("plot"));

function modal(kicker, html) {
  modalVersion++;
  $("dialog-kicker").textContent = kicker;
  $("dialog-content").innerHTML = html;
  $("detail").setAttribute("aria-labelledby", "modal-title");
  if (!$("detail").open) $("detail").showModal();
  $("detail").scrollTop = 0;
  return modalVersion;
}
$("dialog-close").onclick = () => $("detail").close();
$("detail").addEventListener("close", () => modalVersion++);
$("detail").onclick = (e) => {
  if (e.target === $("detail")) {
    const r = $("detail").getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      $("detail").close();
  }
};

function makeSheet() {
  const { fee, floor, days, percent, result } = current;
  const proposalPercent =
    result.required === null ? percent : Math.max(percent, result.required);
  const terms = payout(fee, proposalPercent, market);
  const replayed = replay(market.closes, fee, floor, days, proposalPercent);
  return {
    id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
    created: new Date().toISOString(),
    symbol: market.symbol,
    mint: market.mint,
    sourceTime: market.retrieved,
    mode: market.mode,
    price: market.price,
    days,
    fee,
    floor,
    requested: percent,
    percent: proposalPercent,
    ...terms,
    originalLow: result.worst.value,
    low: replayed.worst.value,
    sample: replayed.windows.length,
    missed: replayed.missed,
    first: replayed.windows[0].start,
    last: replayed.windows.at(-1).end,
  };
}
function textTerms(s) {
  return (
    "Proposed payment terms\n\nFor the " +
    usd(s.fee, 2) +
    " fee, I propose " +
    quantity(s.stable) +
    " USDC and " +
    quantity(s.tokens) +
    " " +
    s.symbol +
    " on Solana, payable " +
    s.days +
    " calendar days after agreement. The token quantity is fixed at agreement.\n\nToken mint: " +
    s.mint +
    "\nReference price: $" +
    s.price +
    " per " +
    s.symbol +
    ", retrieved " +
    instant(s.sourceTime) +
    " (" +
    s.mode +
    ").\n\nBudget check: the proposed split fell below my " +
    usd(s.floor, 2) +
    " minimum in " +
    s.missed +
    " of " +
    s.sample +
    " historical periods. Lowest historical value: " +
    usd(s.low, 2) +
    ". History covered " +
    new Date(s.first * 1000).toISOString().slice(0, 10) +
    " through " +
    new Date(s.last * 1000).toISOString().slice(0, 10) +
    ".\n\nHistorical closing values assume USDC at $1 and exclude fees, taxes and price impact. Actual proceeds may differ.\nData provided by CoinGecko: https://www.coingecko.com/en/api"
  );
}
function savedSheets() {
  try {
    const rows = JSON.parse(localStorage.getItem(storeKey) || "[]");
    return Array.isArray(rows)
      ? rows
          .filter(
            (s) =>
              s &&
              typeof s.id === "string" &&
              Number.isFinite(s.fee) &&
              typeof s.symbol === "string",
          )
          .slice(0, 30)
      : [];
  } catch {
    return [];
  }
}
function displaySheet(s, saved = false) {
  const v = modal(
    saved ? "SAVED OFFER" : "PAYMENT PROPOSAL",
    '<h2 id="modal-title">Your payment terms</h2><p>' +
      (s.percent !== s.requested
        ? "Move from " +
          s.requested +
          "% to <strong>" +
          s.percent +
          "% USDC</strong> to cover your minimum across the sampled paydays."
        : s.missed
          ? "Your minimum exceeds the protection this split provided. Consider negotiating the total fee."
          : "Your selected split covered your minimum across the sampled paydays.") +
      '</p><div class="receipt"><div class="receipt-head"><span>PAYFOLD</span><span>SOLANA</span></div><dl>' +
      "<div><dt>Fixed token pay</dt><dd>" +
      quantity(s.tokens) +
      " " +
      escape(s.symbol) +
      "</dd></div><div><dt>Stable pay</dt><dd>" +
      quantity(s.stable) +
      " USDC</dd></div><div><dt>Payable in</dt><dd>" +
      s.days +
      ' days</dd></div></dl><div class="receipt-foot"><span>' +
      usd(s.fee, 2) +
      ' agreed fee</span><i class="barcode" aria-hidden="true"></i></div></div>' +
      '<table class="data-table"><caption class="sub-label">Lowest historical payday</caption><tr><td>Original split</td><td>' +
      usd(s.originalLow, 2) +
      "</td></tr><tr><td>Proposed split</td><td>" +
      usd(s.low, 2) +
      "</td></tr></table>" +
      '<div class="quote" id="quote-info"></div><p class="fine">' +
      escape(
        s.mode === "live"
          ? "Market data retrieved "
          : "Saved market data from ",
      ) +
      instant(s.sourceTime) +
      '. Historical dollar values exclude fees, taxes and price impact. <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Powered by CoinGecko API</a>.</p>' +
      '<div class="actions"><button id="copy-terms" class="primary">' +
      icon("copy") +
      'Copy terms</button><button id="save-terms" class="secondary">' +
      icon("folder") +
      (saved ? "Download text" : "Save offer") +
      '</button></div><p class="feedback" id="feedback" role="status"></p>',
  );
  const printable = textTerms(s);
  $("copy-terms").onclick = async () => {
    try {
      await navigator.clipboard.writeText(printable);
      $("feedback").textContent = "Terms copied. Ready to send.";
    } catch {
      const t = document.createElement("textarea");
      t.value = printable;
      t.setAttribute("aria-label", "Proposal text to copy");
      t.style.width = "100%";
      t.style.height = "90px";
      $("feedback").replaceChildren(t);
      t.focus();
      t.select();
    }
  };
  $("save-terms").onclick = () => {
    if (saved) {
      const url = URL.createObjectURL(
        new Blob([printable], { type: "text/plain" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "payfold-payment-terms.txt";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    try {
      const list = savedSheets().filter((row) => row.id !== s.id);
      localStorage.setItem(storeKey, JSON.stringify([s, ...list].slice(0, 30)));
      $("feedback").textContent = "Offer saved in this browser.";
      $("save-terms").disabled = true;
    } catch {
      $("feedback").textContent =
        "Browser storage is unavailable. Copy the terms to keep them.";
    }
  };
  if (saved) {
    $("quote-info").innerHTML =
      "<p>Saved " +
      instant(s.created) +
      ". This sheet preserves the amounts you proposed.</p>";
    return;
  }
  if (preview) {
    $("quote-info").innerHTML =
      "<p>This portable demo uses recorded data. Run Payfold to check a live Jupiter route.</p>";
    return;
  }
  if (s.raw === "0") {
    $("quote-info").innerHTML =
      "<p>All pay is denominated in USDC. No token conversion is needed.</p>";
    return;
  }
  $("quote-info").innerHTML =
    "<p>Checking the proposed token amount against a live Jupiter route…</p>";
  api(
    "/api/quote?mint=" +
      encodeURIComponent(s.mint) +
      "&amount=" +
      encodeURIComponent(s.raw),
  )
    .then((q) => {
      if (modalVersion !== v) return;
      $("quote-info").innerHTML =
        "<h3>Conversion check now</h3><p>Jupiter quoted <strong>" +
        quantity(q.out) +
        " USDC</strong> for the token portion. With stable pay, that totals " +
        quantity(Number(q.out) + s.stable) +
        " USDC before network and off-ramp costs. Quote only · Solana slot " +
        escape(q.slot) +
        " · " +
        instant(q.retrieved) +
        ".</p>";
    })
    .catch(() => {
      if (modalVersion === v)
        $("quote-info").innerHTML =
          "<p>Current conversion quote unavailable. The historical replay uses closing prices.</p>";
    });
}
$("draft-open").onclick = () => {
  if (!current) return;
  try {
    displaySheet(makeSheet());
  } catch (error) {
    showError(error.message);
  }
};
$("saved-open").onclick = () => {
  const sheets = savedSheets();
  modal(
    "LOCAL ARCHIVE",
    '<h2 id="modal-title">Saved offers</h2><p>' +
      (sheets.length
        ? "Your latest 30 proposals are kept in this browser."
        : "Draft terms from a payday replay, then choose Save offer to keep a copy here.") +
      '</p><div class="saved-list" id="saved-list"></div>',
  );
  for (const s of sheets) {
    const button = document.createElement("button");
    button.className = "saved-item";
    button.innerHTML =
      "<span><strong>" +
      usd(s.fee, 2) +
      " · " +
      escape(s.symbol) +
      "</strong><small>" +
      s.percent +
      "% USDC · " +
      s.days +
      " days</small></span><small>" +
      instant(s.created).slice(0, 10) +
      "</small>";
    button.onclick = () => displaySheet(s, true);
    $("saved-list").append(button);
  }
};
$("method-open").onclick = () => {
  const details = market
    ? "<h3>Current source</h3><p>" +
      escape(market.name) +
      " (" +
      escape(market.symbol) +
      ") · " +
      market.closes.length +
      " completed daily closes · " +
      escape(market.mode) +
      " data retrieved " +
      instant(market.retrieved) +
      '.</p><p class="address"><a target="_blank" rel="noreferrer" href="https://explorer.solana.com/address/' +
      encodeURIComponent(market.mint) +
      '">' +
      escape(market.mint) +
      "</a></p>"
    : "";
  modal(
    "REPLAY METHOD",
    '<h2 id="modal-title">How Payfold works</h2><h3>Fix the token amount</h3><p>Enter a dollar fee or a token quantity. Payfold values the offer at the retrieved USD price. A USDC share replaces the same dollar value of token pay.</p><h3>Replay each payday</h3><p>For each available start date in the last 120 completed UTC days, fix the token quantity at that day’s close. Revalue it exactly 7, 14 or 30 calendar days later. Skip pairs with a missing endpoint. The chart groups outcomes by payday.</p><h3>Find payment terms</h3><p>Payfold finds the smallest whole-percent USDC share that met your minimum in every sampled period, keeping any larger share you chose. Overlapping periods are historical examples. They cannot establish the chance of a future shortfall.</p><p>USDC is valued at $1. Taxes, liquidity, fees, late payment and a USDC depeg can reduce the amount received. The separate Jupiter quote checks a current route for the proposed token amount.</p>' +
      details +
      '<p class="fine"><a href="https://docs.coingecko.com/reference/token-ohlcv-token-address" target="_blank" rel="noreferrer">CoinGecko token OHLCV documentation</a></p>',
  );
};
$("terms-toggle").onclick = () => {
  const expanded = document
    .querySelector(".terms")
    .classList.toggle("expanded");
  $("terms-toggle").textContent = expanded ? "Done" : "Edit terms";
  $("terms-toggle").setAttribute("aria-expanded", String(expanded));
};
["fee", "floor", "split", "delays"].forEach((id) =>
  $(id).addEventListener("input", render),
);
$("unit").onchange = () => {
  if (current && market)
    $("fee").value =
      $("unit").value === "token"
        ? Number(
            (current.fee / market.price).toFixed(Math.min(8, market.decimals)),
          )
        : current.fee.toFixed(2);
  render();
};
$("token").onchange = () => {
  const custom = $("token").value === "custom";
  $("mint-box").hidden = !custom;
  if (!custom) {
    loadMarket($("token").value);
    return;
  }
  ++requestId;
  market = null;
  $("status").textContent = "Choose mint";
  $("status").className = "status";
  $("asof").textContent = "Waiting for a Solana mint";
  $("token-symbol").textContent = "+";
  $("token-symbol").dataset.token = "";
  $("compact-terms").textContent = "Custom token";
  showError("Load a Solana mint to replay this offer.");
  $("mint").focus();
};
$("load-mint").onclick = () => loadMarket($("mint").value.trim());
$("mint").onkeydown = (e) => {
  if (e.key === "Enter") $("load-mint").click();
};
try {
  catalog = await api("/catalog.json");
  for (const t of catalog)
    $("token").add(new Option(t.name + " (" + t.symbol + ")", t.mint));
  if (!preview) $("token").add(new Option("Another Solana mint…", "custom"));
  await loadMarket(catalog[0].mint);
} catch {
  showError("The token catalog could not load. Refresh to try again.");
}
