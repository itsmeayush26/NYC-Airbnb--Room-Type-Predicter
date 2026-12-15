/* =========================================================
   Room Type Predictor: front-end logic
   ========================================================= */

const DEFAULT_CLASSES = ["Entire home/apt", "Private room", "Shared room"];

const ROOM_META = {
  "Entire home/apt": {
    color: "var(--amber)",
    blurb: "Guests get the whole place to themselves.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>'
  },
  "Private room": {
    color: "var(--cyan)",
    blurb: "A private room inside a home the host or others also use.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V8a2 2 0 012-2h12a2 2 0 012 2v12"/><path d="M3 20h18"/><path d="M8 13h8v4H8z"/></svg>'
  },
  "Shared room": {
    color: "var(--coral)",
    blurb: "A sleeping space guests share with other people.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20V5"/><path d="M21 20v-6a3 3 0 00-3-3H11v6"/><path d="M3 15h18"/><circle cx="7" cy="10" r="2"/></svg>'
  }
};
const FALLBACK_META = {
  color: "var(--amber)",
  blurb: "This is the room type the model picked for this listing.",
  icon: ROOM_META["Entire home/apt"].icon
};

const BOROUGH_CENTER = {
  "Manhattan":     [40.7831, -73.9712],
  "Brooklyn":      [40.6782, -73.9442],
  "Queens":        [40.7282, -73.7949],
  "Bronx":         [40.8448, -73.8648],
  "Staten Island": [40.5795, -74.1502]
};

// Approximate neighbourhood centres [lat, lng]
const NEIGHBOURHOODS = {
  "Manhattan": {
    "Harlem": [40.8116, -73.9465], "East Village": [40.7265, -73.9815],
    "Upper West Side": [40.7870, -73.9754], "Upper East Side": [40.7736, -73.9566],
    "Midtown": [40.7549, -73.9840], "Hell's Kitchen": [40.7638, -73.9918],
    "Chelsea": [40.7465, -74.0014], "West Village": [40.7358, -74.0036],
    "Lower East Side": [40.7150, -73.9843], "Washington Heights": [40.8417, -73.9393]
  },
  "Brooklyn": {
    "Williamsburg": [40.7081, -73.9571], "Bedford-Stuyvesant": [40.6872, -73.9418],
    "Bushwick": [40.6944, -73.9213], "Crown Heights": [40.6694, -73.9422],
    "Greenpoint": [40.7304, -73.9515], "Park Slope": [40.6710, -73.9777],
    "Flatbush": [40.6414, -73.9639], "Sunset Park": [40.6454, -74.0124],
    "Fort Greene": [40.6890, -73.9740], "Bay Ridge": [40.6264, -74.0299]
  },
  "Queens": {
    "Astoria": [40.7644, -73.9235], "Long Island City": [40.7447, -73.9485],
    "Flushing": [40.7675, -73.8331], "Jamaica": [40.7020, -73.7890],
    "Ridgewood": [40.7043, -73.9018], "Sunnyside": [40.7433, -73.9196],
    "Forest Hills": [40.7185, -73.8448], "Woodside": [40.7454, -73.9063]
  },
  "Bronx": {
    "Mott Haven": [40.8089, -73.9229], "Fordham": [40.8610, -73.8900],
    "Concourse": [40.8226, -73.9186], "Kingsbridge": [40.8815, -73.9028],
    "Riverdale": [40.8910, -73.9126], "Morris Heights": [40.8530, -73.9150],
    "Williamsbridge": [40.8780, -73.8570]
  },
  "Staten Island": {
    "St. George": [40.6437, -74.0735], "Tompkinsville": [40.6368, -74.0900],
    "Stapleton": [40.6270, -74.0775], "New Brighton": [40.6406, -74.0870],
    "Great Kills": [40.5536, -74.1500], "Port Richmond": [40.6339, -74.1355]
  }
};

const PRESETS = {
  home: {
    neighbourhood_group: "Manhattan", neighbourhood: "Hell's Kitchen",
    price: 220, minimum_nights: 3, number_of_reviews: 45,
    reviews_per_month: 1.1, calculated_host_listings_count: 2, availability_365: 220
  },
  private: {
    neighbourhood_group: "Brooklyn", neighbourhood: "Bedford-Stuyvesant",
    price: 75, minimum_nights: 2, number_of_reviews: 30,
    reviews_per_month: 0.9, calculated_host_listings_count: 1, availability_365: 120
  },
  shared: {
    neighbourhood_group: "Queens", neighbourhood: "Jamaica",
    price: 38, minimum_nights: 1, number_of_reviews: 12,
    reviews_per_month: 0.6, calculated_host_listings_count: 3, availability_365: 300
  }
};

/* ---------- Element refs ---------- */
const $ = (id) => document.getElementById(id);
const form = $("predictForm");
const boroughEl = $("neighbourhood_group");
const hoodEl = $("neighbourhood");
const latEl = $("latitude");
const lngEl = $("longitude");
const rangeEl = $("availability_365");
const apiUrlEl = $("apiUrl");
const submitBtn = $("submitBtn");

/* ---------- API address (remembered if storage is available) ---------- */
try {
  const saved = localStorage.getItem("roomPredictorApi");
  if (saved) apiUrlEl.value = saved;
} catch (_) { /* storage can be blocked; ignore */ }

const apiBase = () => apiUrlEl.value.trim().replace(/\/+$/, "");

/* ---------- API status pill ---------- */
async function checkApi() {
  const pill = $("apiStatus");
  pill.dataset.state = "checking";
  $("apiStatusText").textContent = "Checking API…";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(apiBase() + "/", { signal: ctrl.signal });
    if (!res.ok) throw new Error("bad status");
    pill.dataset.state = "online";
    $("apiStatusText").textContent = "API online";
  } catch (_) {
    pill.dataset.state = "offline";
    $("apiStatusText").textContent = "API offline. Click to retry";
  } finally {
    clearTimeout(timer);
  }
}
$("apiStatus").addEventListener("click", checkApi);
apiUrlEl.addEventListener("change", () => {
  try { localStorage.setItem("roomPredictorApi", apiUrlEl.value.trim()); } catch (_) {}
  checkApi();
});

/* ---------- Form behaviour ---------- */
function fillRangeTrack() {
  const pct = (rangeEl.value / rangeEl.max) * 100;
  rangeEl.style.setProperty("--fill", pct + "%");
  $("availabilityOut").textContent = rangeEl.value + " days";
}
rangeEl.addEventListener("input", fillRangeTrack);
fillRangeTrack();

function flash(el) {
  el.classList.remove("flash");
  void el.offsetWidth; // restart animation
  el.classList.add("flash");
}

function setCoords([lat, lng]) {
  latEl.value = lat;
  lngEl.value = lng;
  flash(latEl);
  flash(lngEl);
}

function populateNeighbourhoods(borough) {
  const list = $("neighbourhoodList");
  list.innerHTML = "";
  const hoods = NEIGHBOURHOODS[borough] || {};
  Object.keys(hoods).forEach((name) => {
    const opt = document.createElement("option");
    opt.value = name;
    list.appendChild(opt);
  });
  hoodEl.disabled = false;
  hoodEl.placeholder = "Type or pick a neighbourhood";
}

boroughEl.addEventListener("change", () => {
  populateNeighbourhoods(boroughEl.value);
  hoodEl.value = "";
  setCoords(BOROUGH_CENTER[boroughEl.value]);
});

hoodEl.addEventListener("input", () => {
  const hoods = NEIGHBOURHOODS[boroughEl.value] || {};
  if (hoods[hoodEl.value]) setCoords(hoods[hoodEl.value]);
});

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const p = PRESETS[btn.dataset.preset];
    boroughEl.value = p.neighbourhood_group;
    populateNeighbourhoods(p.neighbourhood_group);
    hoodEl.value = p.neighbourhood;
    setCoords(NEIGHBOURHOODS[p.neighbourhood_group][p.neighbourhood]);
    ["price", "minimum_nights", "number_of_reviews", "reviews_per_month",
     "calculated_host_listings_count", "availability_365"].forEach((k) => { $(k).value = p[k]; });
    fillRangeTrack();
  });
});

/* ---------- Result states ---------- */
const STATES = ["stateEmpty", "stateLoading", "stateError", "stateResult"];
function showState(id) {
  STATES.forEach((s) => { $(s).hidden = s !== id; });
}

function buildTower(el, count = 30) {
  el.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const w = document.createElement("i");
    w.style.animationDelay = (Math.random() * 1.1).toFixed(2) + "s";
    el.appendChild(w);
  }
}
buildTower(document.querySelector(".tower.ghost"));
buildTower(document.querySelector(".tower.loading"));

function countUp(el, to, decimals = 1, ms = 1000) {
  const start = performance.now();
  function frame(now) {
    const t = Math.min((now - start) / ms, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = (to * eased).toFixed(decimals) + "%";
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function lightWindows(towerEl, fraction) {
  buildTower(towerEl);
  const wins = [...towerEl.children];
  wins.forEach((w) => (w.style.animation = "none"));
  const order = wins.map((_, i) => i).sort(() => Math.random() - 0.5);
  const litCount = Math.round(fraction * wins.length);
  order.slice(0, litCount).forEach((idx, n) => {
    setTimeout(() => wins[idx].classList.add("lit"), 250 + n * 45);
  });
}

function renderResult(data) {
  const probs = (Array.isArray(data.Probability?.[0]) ? data.Probability[0] : data.Probability) || [];
  const classes = Array.isArray(data.classes) && data.classes.length === probs.length
    ? data.classes
    : (probs.length === DEFAULT_CLASSES.length ? DEFAULT_CLASSES : probs.map((_, i) => "Class " + (i + 1)));

  const label = String(data.predicted_room_type);
  let topIdx = classes.indexOf(label);
  if (topIdx === -1 && probs.length) topIdx = probs.indexOf(Math.max(...probs));
  const topProb = probs[topIdx] ?? 0;

  const meta = ROOM_META[label] || FALLBACK_META;
  const root = $("stateResult");
  root.style.setProperty("--accent", meta.color);

  $("resultIcon").innerHTML = meta.icon;
  $("resultLabel").textContent = label;
  $("resultBlurb").textContent = meta.blurb;

  showState("stateResult");

  countUp($("confidenceValue"), topProb * 100);
  lightWindows($("tower"), topProb);

  // Probability bars, sorted high to low
  const list = $("probList");
  list.innerHTML = "";
  classes
    .map((name, i) => ({ name, p: probs[i] ?? 0 }))
    .sort((a, b) => b.p - a.p)
    .forEach(({ name, p }) => {
      const li = document.createElement("li");
      li.style.setProperty("--bar", (ROOM_META[name] || FALLBACK_META).color);
      if (name === label) li.classList.add("top");
      li.innerHTML =
        '<div class="prob-head"><span></span><span>' + (p * 100).toFixed(1) + '%</span></div>' +
        '<div class="prob-track"><div class="prob-bar"></div></div>';
      li.querySelector(".prob-head span").textContent = name;
      list.appendChild(li);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        li.querySelector(".prob-bar").style.width = (p * 100) + "%";
      }));
    });
}

function renderError(message) {
  $("errorText").textContent = message;
  showState("stateError");
}

/* ---------- Submit ---------- */
function readPayload() {
  const num = (id) => Number($(id).value);
  return {
    latitude: num("latitude"),
    longitude: num("longitude"),
    price: num("price"),
    minimum_nights: Math.round(num("minimum_nights")),
    number_of_reviews: Math.round(num("number_of_reviews")),
    reviews_per_month: num("reviews_per_month"),
    calculated_host_listings_count: Math.round(num("calculated_host_listings_count")),
    availability_365: Math.round(num("availability_365")),
    neighbourhood_group: boroughEl.value.trim(),
    neighbourhood: hoodEl.value.trim()
  };
}

function describeApiError(body) {
  // FastAPI validation errors arrive as { detail: [ { loc, msg } ] }
  if (body && Array.isArray(body.detail)) {
    return body.detail
      .map((d) => (d.loc ? d.loc[d.loc.length - 1] + ": " : "") + d.msg)
      .join(". ");
  }
  if (body && typeof body.detail === "string") return body.detail;
  return "The server returned an error.";
}

async function predict() {
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  submitBtn.disabled = true;
  submitBtn.classList.add("busy");
  showState("stateLoading");

  const started = performance.now();
  try {
    const res = await fetch(apiBase() + "/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(readPayload())
    });

    let body = null;
    try { body = await res.json(); } catch (_) {}

    if (!res.ok) throw new Error(describeApiError(body));

    // Keep the loading animation visible long enough to read as feedback
    const wait = Math.max(0, 700 - (performance.now() - started));
    await new Promise((r) => setTimeout(r, wait));

    renderResult(body);
    $("apiStatus").dataset.state = "online";
    $("apiStatusText").textContent = "API online";
  } catch (err) {
    const network = err instanceof TypeError;
    renderError(network
      ? "Couldn't reach the API at " + apiBase() + ". Start the server with uvicorn and check that CORS allows this page."
      : err.message);
    if (network) {
      $("apiStatus").dataset.state = "offline";
      $("apiStatusText").textContent = "API offline. Click to retry";
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.classList.remove("busy");
  }
}

form.addEventListener("submit", (e) => { e.preventDefault(); predict(); });
$("retryBtn").addEventListener("click", predict);

checkApi();

/* =========================================================
   Night skyline: buildings with flickering windows
   ========================================================= */
(function skyline() {
  const canvas = $("skyline");
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let W = 0, H = 0, layers = [], offsetX = 0, targetX = 0, last = 0, tick = 0;

  function makeLayer(heightFrac, fill, litChance, depth) {
    const buildings = [];
    let x = -30;
    while (x < W + 60) {
      const w = 34 + Math.random() * 46;
      const h = H * heightFrac * (0.35 + Math.random() * 0.65);
      const cols = Math.max(1, Math.floor((w - 10) / 10));
      const rows = Math.max(1, Math.floor((h - 14) / 14));
      const windows = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const lit = Math.random() < litChance;
          windows.push({
            x: 7 + c * 10, y: 10 + r * 14,
            a: lit ? 0.9 : 0.08, target: lit ? 0.9 : 0.08
          });
        }
      }
      buildings.push({ x, w, h, windows });
      x += w + Math.random() * 6;
    }
    return { buildings, fill, litChance, depth };
  }

  function build() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    W = rect.width; H = rect.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layers = [
      makeLayer(0.62, "#0d1226", 0.16, 10),
      makeLayer(0.92, "#131937", 0.3, 26)
    ];
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    layers.forEach((layer) => {
      const shift = offsetX * layer.depth;
      layer.buildings.forEach((b) => {
        const bx = b.x + shift;
        ctx.fillStyle = layer.fill;
        ctx.fillRect(bx, H - b.h, b.w, b.h);
        b.windows.forEach((win) => {
          ctx.fillStyle = "rgba(255,191,71," + win.a.toFixed(2) + ")";
          ctx.fillRect(bx + win.x, H - b.h + win.y, 4, 6);
        });
      });
    });
  }

  function step(now) {
    const dt = now - last;
    last = now;
    tick += dt;

    // Every so often, flip a few windows on or off
    if (tick > 450) {
      tick = 0;
      layers.forEach((layer) => {
        for (let i = 0; i < 5; i++) {
          const b = layer.buildings[(Math.random() * layer.buildings.length) | 0];
          const win = b.windows[(Math.random() * b.windows.length) | 0];
          if (win) win.target = win.target > 0.5 ? 0.08 : 0.9;
        }
      });
    }

    // Ease windows toward their targets and the layers toward the cursor
    layers.forEach((layer) => layer.buildings.forEach((b) => b.windows.forEach((win) => {
      win.a += (win.target - win.a) * 0.08;
    })));
    offsetX += (targetX - offsetX) * 0.06;

    draw();
    requestAnimationFrame(step);
  }

  window.addEventListener("mousemove", (e) => {
    targetX = (e.clientX / window.innerWidth - 0.5) * -1; // range -0.5 to 0.5
  });

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(build, 150);
  });

  build();
  if (!reduce) requestAnimationFrame((t) => { last = t; step(t); });
})();
