// ==========================================
// 1. APNA API ENDPOINT YAHAN SET KAREIN
// ==========================================
const API_BASE_URL = "..."; // Yahan apna API URL likhein (e.g. https://wasifali.biz.id/public_apis/sim-info-api.php?search=https://wasifali.biz.id/public_apis/sim-info-api.php?search=)

// ==========================================
// 2. DATA FETCHING & PARSING ENGINE
// ==========================================
window.PortalApiService = {
  async fetchRecords(query) {
    if (!API_BASE_URL || API_BASE_URL === "...") {
      throw new Error("Pehle api-service.js file mein API_BASE_URL set karein.");
    }

    const separator = API_BASE_URL.includes("?") ? "&" : "?";
    const requestUrl = API_BASE_URL.endsWith("=")
      ? `${API_BASE_URL}${encodeURIComponent(query)}&_t=${Date.now()}`
      : `${API_BASE_URL}${separator}search=${encodeURIComponent(query)}&_t=${Date.now()}`;

    const response = await fetch(requestUrl, {
      method: "GET",
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`API Server Error: HTTP ${response.status}`);
    }

    const rawText = await response.text();
    let parsedJson;
    try {
      parsedJson = JSON.parse(rawText);
    } catch (e) {
      throw new Error("API se valid JSON response nahi mila.");
    }

    return this.normalizeRecords(parsedJson, query);
  },

  // Single ya Multiple records ko extract karke UI cards ke liye tayyar karna
  normalizeRecords(rawData, searchedQuery) {
    let items = [];

    if (Array.isArray(rawData)) {
      items = rawData;
    } else if (rawData && typeof rawData === "object") {
      if (Array.isArray(rawData.data)) items = rawData.data;
      else if (Array.isArray(rawData.results)) items = rawData.results;
      else if (Array.isArray(rawData.records)) items = rawData.records;
      else if (rawData.data && typeof rawData.data === "object") items = [rawData.data];
      else items = [rawData];
    }

    if (!items.length) {
      throw new Error("API se koi record nahi mila.");
    }

    return items.map((item) => {
      const flat = [];
      const walk = (node) => {
        if (!node || typeof node !== "object") return;
        for (const [key, val] of Object.entries(node)) {
          if (val !== null && typeof val === "object") {
            walk(val);
          } else {
            flat.push([key.toLowerCase().replace(/[^a-z0-9]/g, ""), String(val ?? "").trim()]);
          }
        }
      };
      walk(item);

      const pick = (patterns) => {
        for (const [k, v] of flat) {
          if (v && patterns.some((p) => k === p || k.includes(p))) return v;
        }
        return null;
      };

      const detectedNumber = pick(["number", "mobile", "phone", "msisdn"]) || (searchedQuery.length === 11 ? searchedQuery : "N/A");

      return {
        number: detectedNumber,
        name: pick(["name", "holder", "owner", "fullname", "subscriber", "title"]) || "N/A",
        cnic: pick(["cnic", "nic", "idcard", "identity", "id"]) || (searchedQuery.length === 13 ? searchedQuery : "N/A"),
        network: pick(["network", "operator", "sim", "carrier", "provider"]) || this.detectNetworkPrefix(detectedNumber),
        address: pick(["address", "location", "city", "area", "region"]) || "N/A"
      };
    });
  },

  detectNetworkPrefix(phone) {
    const p = String(phone).slice(0, 4);
    if (/^030[0-9]$/.test(p)) return "Jazz (Mobilink)";
    if (/^032[0-9]$/.test(p)) return "Jazz (Warid)";
    if (/^031[0-9]$/.test(p)) return "Zong (CMPak)";
    if (/^033[0-9]$/.test(p)) return "Ufone (PTML)";
    if (/^034[0-9]$/.test(p)) return "Telenor Pakistan";
    if (/^0355$/.test(p)) return "SCO (SCOM)";
    return "N/A";
  }
};
