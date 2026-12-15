// Change this if your FastAPI server runs on another host or port.
const API_BASE_URL ="https://nyc-airbnb-room-type-predicter-ayush.onrender.com";


const form = document.getElementById("predictionForm");
const submitButton = form.querySelector(".predict-btn");
const emptyState = document.getElementById("emptyState");
const resultContent = document.getElementById("resultContent");
const predictionValue = document.getElementById("predictionValue");
const confidenceText = document.getElementById("confidenceText");
const confidenceFill = document.getElementById("confidenceFill");
const probabilityList = document.getElementById("probabilityList");
const errorBox = document.getElementById("errorBox");
const apiStatus = document.getElementById("apiStatus");
const statusDot = document.getElementById("statusDot");
const toast = document.getElementById("toast");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function setLoading(isLoading) {
  submitButton.disabled = isLoading;
  submitButton.querySelector("span:first-child").textContent = isLoading ? "Analysing listing..." : "Predict room type";
  submitButton.querySelector(".arrow").textContent = isLoading ? "◌" : "↗";
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
  statusDot.classList.remove("online");
}

function normaliseProbabilities(raw) {
  // The supplied API returns model.predict_proba(row).tolist(), usually [[...]].
  if (!Array.isArray(raw)) return [];
  const values = Array.isArray(raw[0]) ? raw[0] : raw;
  return values.map((value, index) => ({
    label: `Class ${index + 1}`,
    value: Number(value)
  })).filter(item => Number.isFinite(item.value));
}

function renderResult(data) {
  const prediction = data.predicted_room_type ?? data.prediction ?? data.predicted_class;
  if (prediction === undefined || prediction === null) {
    throw new Error("The API response did not include predicted_room_type.");
  }

  const probabilities = normaliseProbabilities(data.Probability ?? data.probability ?? data.probabilities);
  const maxProbability = probabilities.length ? Math.max(...probabilities.map(p => p.value)) : null;
  const percentage = maxProbability === null ? null : Math.max(0, Math.min(100, maxProbability * 100));

  predictionValue.textContent = String(prediction).replaceAll("_", " ");
  confidenceText.textContent = percentage === null ? "Not provided" : `${percentage.toFixed(1)}%`;
  confidenceFill.style.width = percentage === null ? "0%" : `${percentage}%`;

  probabilityList.innerHTML = "";
  if (probabilities.length) {
    probabilities
      .map((item, index) => ({...item, index}))
      .sort((a, b) => b.value - a.value)
      .forEach(item => {
        const percent = Math.max(0, Math.min(100, item.value * 100));
        const row = document.createElement("div");
        row.className = "prob-row";
        const label = document.createElement("span");
        label.textContent = item.label;
        const value = document.createElement("strong");
        value.textContent = `${percent.toFixed(2)}%`;
        const track = document.createElement("div");
        track.className = "prob-mini";
        const bar = document.createElement("span");
        bar.style.width = `${percent}%`;
        track.appendChild(bar);
        row.append(label, value, track);
        probabilityList.appendChild(row);
      });
  } else {
    probabilityList.textContent = "The API did not return probability values.";
  }

  emptyState.classList.add("hidden");
  resultContent.classList.remove("hidden");
  errorBox.classList.add("hidden");
  statusDot.classList.add("online");
  apiStatus.textContent = `Connected · ${API_BASE_URL}/predict`;
  document.getElementById("resultPanel").scrollIntoView({behavior: "smooth", block: "nearest"});
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.classList.add("hidden");

  if (!form.reportValidity()) return;

  const formData = new FormData(form);
  const payload = {
    latitude: Number(formData.get("latitude")),
    longitude: Number(formData.get("longitude")),
    price: Number(formData.get("price")),
    minimum_nights: Number(formData.get("minimum_nights")),
    number_of_reviews: Number(formData.get("number_of_reviews")),
    reviews_per_month: Number(formData.get("reviews_per_month")),
    calculated_host_listings_count: Number(formData.get("calculated_host_listings_count")),
    availability_365: Number(formData.get("availability_365")),
    neighbourhood_group: String(formData.get("neighbourhood_group")).trim(),
    neighbourhood: String(formData.get("neighbourhood")).trim()
  };

  setLoading(true);
  try {
    const response = await fetch(`${API_BASE_URL}/predict`, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data.detail ? (typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail)) : `HTTP ${response.status}`;
      throw new Error(detail);
    }
    renderResult(data);
    showToast("Prediction generated successfully");
  } catch (error) {
    const message = error.name === "TypeError"
      ? `Could not reach the FastAPI server. Start it with uvicorn main:app --reload and check that ${API_BASE_URL} is correct.`
      : error.message;
    showError(message);
    apiStatus.textContent = "API connection or prediction error";
  } finally {
    setLoading(false);
  }
});

form.addEventListener("reset", () => {
  window.setTimeout(() => {
    errorBox.classList.add("hidden");
    resultContent.classList.add("hidden");
    emptyState.classList.remove("hidden");
    confidenceFill.style.width = "0%";
    statusDot.classList.remove("online");
    apiStatus.textContent = `API endpoint: ${API_BASE_URL}`;
    showToast("Form reset");
  }, 0);
});

// Quick health check so the status indicator reflects whether the API is reachable.
fetch(`${API_BASE_URL}/`)
  .then(response => {
    if (!response.ok) throw new Error("API unavailable");
    statusDot.classList.add("online");
    apiStatus.textContent = `API reachable · ${API_BASE_URL}`;
  })
  .catch(() => {
    statusDot.classList.remove("online");
    apiStatus.textContent = `API endpoint: ${API_BASE_URL}`;
  });
