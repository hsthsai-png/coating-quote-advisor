const pricingProfiles = {
  "standard-pu": {
    name: "通用防水 PU 塗層",
    ingredients: [
      { label: "溶劑型 PU 樹脂", cost: 1.92 },
      { label: "DMF 溶劑", cost: 0.385 },
      { label: "TDI 系交聯劑", cost: 0.255 },
      { label: "消泡 / 流平劑", cost: 0.135 }
    ],
    processCost: 0.3,
    riskNote: "屬價格競爭區，若客戶沒有特別環保要求，可作為入門方案。",
    recommendation: "建議以通用防水 PU 路線報價，先以穩定量產與成本可控作為主軸。"
  },
  "high-performance": {
    name: "高耐水壓機能型 PU",
    ingredients: [
      { label: "高物性 PU 樹脂", cost: 2.7 },
      { label: "DMF / MEK 混合溶劑", cost: 0.46 },
      { label: "HDI 系交聯劑", cost: 0.48 },
      { label: "機能助劑", cost: 0.24 }
    ],
    processCost: 0.45,
    riskNote: "物性要求高，建議把測試條件、打樣次數與交期風險寫進報價假設。",
    recommendation: "建議以高物性樹脂體系應對高耐水壓或高品牌規格專案。"
  },
  "waterborne": {
    name: "水性 / 無 PFAS 方案",
    ingredients: [
      { label: "水性 PU 樹脂", cost: 2.66 },
      { label: "水性分散介質與調整", cost: 0.28 },
      { label: "非氟替代助劑", cost: 0.42 },
      { label: "交聯與流平助劑", cost: 0.22 }
    ],
    processCost: 0.45,
    riskNote: "不是最低價方案，應主打品牌風險下降與法規合規價值。",
    recommendation: "建議把報價焦點放在永續、合規與客戶未來替代成本，而不是單比低價。"
  },
  lamination: {
    name: "貼合膠與複合加工",
    ingredients: [
      { label: "雙液型 PU 貼合膠", cost: 2.1 },
      { label: "固化 / 交聯體系", cost: 0.42 },
      { label: "流平與加工助劑", cost: 0.18 },
      { label: "貼合加工耗材", cost: 0.32 }
    ],
    processCost: 0.45,
    riskNote: "良率、剝離強度與基材相容性對最終成本影響很大。",
    recommendation: "應把材料費與貼合加工費拆開說明，並保留打樣與修正空間。"
  }
};

const customerMargins = {
  A: 0.3,
  B: 0.22,
  C: 0.18,
  N: 0.12
};

const customerLabels = {
  A: "A 級品牌客戶",
  B: "B 級 OEM / 貿易商",
  C: "C 級一般客戶",
  N: "新客戶首單"
};

const examples = {
  outdoor: {
    application: "戶外機能服防水布",
    customerTier: "B",
    productType: "standard-pu",
    targetSpec: "基礎防水、耐水壓 5,000-8,000 mm",
    requestText: "客戶希望做戶外防水布，首批 1000 kg，希望成本有競爭力，交期 30 天內，暫無特殊環保訴求。",
    orderQty: 1000,
    priceUnit: "kg",
    processMode: "standard",
    bufferRate: "0.04",
    needUv: false
  },
  mountain: {
    application: "登山外套高耐水壓面料",
    customerTier: "A",
    productType: "high-performance",
    targetSpec: "耐水壓 10,000 mm 以上，外觀穩定",
    requestText: "品牌客戶要登山外套用布，要求耐水壓 10,000 mm 以上，並且希望物性穩定、可追溯，交期可接受 45 天。",
    orderQty: 1800,
    priceUnit: "kg",
    processMode: "multi",
    bufferRate: "0.05",
    needUv: true
  },
  eco: {
    application: "永續機能布料",
    customerTier: "A",
    productType: "waterborne",
    targetSpec: "無 PFAS、品牌 ESG 訴求",
    requestText: "客戶有無 PFAS 訴求，希望提出環保替代方案，不一定追求最低價，但要有清楚的法規風險與商業說法。",
    orderQty: 1200,
    priceUnit: "kg",
    processMode: "multi",
    bufferRate: "0.05",
    needUv: false
  },
  lamination: {
    application: "布貼 TPU 薄膜複合材料",
    customerTier: "C",
    productType: "lamination",
    targetSpec: "剝離強度穩定，打樣快速",
    requestText: "中小型客戶要做布貼膜，量不大，但希望盡快拿到可測試版本。價格敏感，需要保留基本利潤。",
    orderQty: 300,
    priceUnit: "kg",
    processMode: "sampling",
    bufferRate: "0.04",
    needUv: false
  }
};

const els = {
  trialCode: document.querySelector("#trialCode"),
  validateTrialBtn: document.querySelector("#validateTrialBtn"),
  trialStatus: document.querySelector("#trialStatus"),
  trialMeta: document.querySelector("#trialMeta"),
  quoteForm: document.querySelector("#quoteForm"),
  copyBtn: document.querySelector("#copyBtn"),
  generateBtn: document.querySelector("#generateBtn"),
  targetPrice: document.querySelector("#targetPrice"),
  costTotal: document.querySelector("#costTotal"),
  marginValue: document.querySelector("#marginValue"),
  resultSections: document.querySelector("#resultSections"),
  aiStatus: document.querySelector("#aiStatus"),
  aiModel: document.querySelector("#aiModel"),
  refreshTrialsBtn: document.querySelector("#refreshTrialsBtn"),
  generateTrialsBtn: document.querySelector("#generateTrialsBtn"),
  adminStatus: document.querySelector("#adminStatus"),
  trialTableBody: document.querySelector("#trialTableBody")
};

let currentTrial = null;

function formatUsd(value) {
  return `USD ${value.toFixed(2)}`;
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function getProcessMeta(processMode) {
  if (processMode === "sampling") {
    return { lossRate: 0.1, labor: 0.25, admin: 0.2, extra: 0.18, label: "打樣 / 開發案" };
  }
  if (processMode === "multi") {
    return { lossRate: 0.05, labor: 0.25, admin: 0.2, extra: 0, label: "多道塗佈 / 高機能" };
  }
  return { lossRate: 0.04, labor: 0.25, admin: 0.2, extra: 0, label: "常規塗佈" };
}

function estimateUnitAdjustment(unit, orderQty) {
  if (unit === "yd") {
    return {
      label: "USD / yd",
      convertedPrice: orderQty >= 1000 ? 1.34 : 1.48,
      note: "概念版以常見量產換算估值呈現，正式版需按布重與塗佈量換算。"
    };
  }
  if (unit === "m") {
    return {
      label: "USD / m",
      convertedPrice: orderQty >= 1000 ? 1.46 : 1.62,
      note: "概念版以常見米數換算估值呈現，正式版需串布重與門幅資料。"
    };
  }
  return {
    label: "USD / kg",
    convertedPrice: null,
    note: "目前以 USD / kg 為主計算單位。"
  };
}

function describePriority(productType, customerTier) {
  if (productType === "waterborne") {
    return "合規與永續訴求";
  }
  if (productType === "lamination") {
    return "貼合穩定性與打樣效率";
  }
  if (productType === "high-performance") {
    return "高物性與品牌風險控管";
  }
  if (customerTier === "C" || customerTier === "N") {
    return "成本競爭與導入門檻";
  }
  return "量產穩定與價格平衡";
}

function getNegotiationTip(customerTier) {
  if (customerTier === "A") {
    return "A 級品牌客戶建議主打驗證穩定性、法規風險下降與交付可信度，不要先談最低價。";
  }
  if (customerTier === "B") {
    return "B 級客戶適合採三檔價格搭配不同 MOQ 與交期，保留階梯式議價空間。";
  }
  if (customerTier === "N") {
    return "新客戶首單可保留較低毛利，但要換取後續量產導入或明確回購條件。";
  }
  return "C 級客戶價格敏感，應先守住最低毛利，再用標準版規格壓低客製服務成本。";
}

function setTrialMeta(trial) {
  if (!trial) {
    els.trialMeta.innerHTML = "";
    return;
  }

  const activatedAt = trial.activated_at ? trial.activated_at.slice(0, 10) : "尚未啟用";
  const expiresAt = trial.expires_at ? trial.expires_at.slice(0, 10) : "尚未設定";
  els.trialMeta.innerHTML = `
    <div class="trial-pill">剩餘次數 ${trial.remaining_uses}</div>
    <div class="trial-pill">已用 ${trial.used_count} / ${trial.max_uses}</div>
    <div class="trial-pill">啟用日 ${activatedAt}</div>
    <div class="trial-pill">到期日 ${expiresAt}</div>
  `;
}

async function validateTrialCode() {
  const code = els.trialCode.value.trim().toUpperCase();
  if (!code) {
    els.trialStatus.textContent = "請先輸入試用碼。";
    els.trialStatus.className = "trial-status warn";
    setTrialMeta(null);
    currentTrial = null;
    return false;
  }

  try {
    const response = await fetch("/api/trial/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "試用碼驗證失敗");
    }
    currentTrial = data.trial;
    els.trialStatus.textContent = `試用碼有效。${currentTrial.remaining_uses} 次可用，效期至 ${currentTrial.expires_at.slice(0, 10)}。`;
    els.trialStatus.className = "trial-status ok";
    setTrialMeta(currentTrial);
    return true;
  } catch (error) {
    currentTrial = null;
    els.trialStatus.textContent = error.message;
    els.trialStatus.className = "trial-status warn";
    setTrialMeta(null);
    return false;
  }
}

function fillExample(exampleKey) {
  const data = examples[exampleKey];
  if (!data) {
    return;
  }
  document.querySelector("#application").value = data.application;
  document.querySelector("#customerTier").value = data.customerTier;
  document.querySelector("#productType").value = data.productType;
  document.querySelector("#targetSpec").value = data.targetSpec;
  document.querySelector("#requestText").value = data.requestText;
  document.querySelector("#orderQty").value = data.orderQty;
  document.querySelector("#priceUnit").value = data.priceUnit;
  document.querySelector("#processMode").value = data.processMode;
  document.querySelector("#bufferRate").value = data.bufferRate;
  document.querySelector("#needUv").checked = data.needUv;
}

function collectPayload() {
  const application = document.querySelector("#application").value.trim() || "未填寫應用";
  const customerTier = document.querySelector("#customerTier").value;
  const productType = document.querySelector("#productType").value;
  const targetSpec = document.querySelector("#targetSpec").value.trim() || "未指定";
  const requestText = document.querySelector("#requestText").value.trim() || "尚未提供額外說明。";
  const orderQty = Number(document.querySelector("#orderQty").value || 0);
  const priceUnit = document.querySelector("#priceUnit").value;
  const processMode = document.querySelector("#processMode").value;
  const bufferRate = Number(document.querySelector("#bufferRate").value);
  const needUv = document.querySelector("#needUv").checked;

  const profile = pricingProfiles[productType];
  const processMeta = getProcessMeta(processMode);
  const baseMaterialCost = profile.ingredients.reduce((sum, item) => sum + item.cost, 0);
  const uvCost = needUv ? 0.15 : 0;
  const manufacturingCost = baseMaterialCost + uvCost + profile.processCost + processMeta.labor + processMeta.admin + processMeta.extra;
  const bufferedCost = manufacturingCost * (1 + processMeta.lossRate) * (1 + bufferRate);
  const margin = customerMargins[customerTier];
  const targetPrice = bufferedCost / (1 - margin);
  const conservativePrice = targetPrice * 1.04;
  const strategicPrice = targetPrice * 0.97;
  const unitMeta = estimateUnitAdjustment(priceUnit, orderQty);

  return {
    trial_code: els.trialCode.value.trim().toUpperCase(),
    inputs: {
      application,
      customerTier,
      customerLabel: customerLabels[customerTier],
      productType,
      productLabel: profile.name,
      targetSpec,
      requestText,
      orderQty,
      priceUnit,
      processMode,
      processLabel: processMeta.label,
      bufferRate,
      needUv
    },
    pricing: {
      profile,
      processMeta,
      baseMaterialCost,
      uvCost,
      manufacturingCost,
      bufferedCost,
      margin,
      targetPrice,
      conservativePrice,
      strategicPrice,
      unitMeta
    }
  };
}

function renderSummary(pricing, inputs) {
  els.targetPrice.textContent = `${formatUsd(pricing.targetPrice)} / ${inputs.priceUnit}`;
  els.costTotal.textContent = `${formatUsd(pricing.bufferedCost)} / kg`;
  els.marginValue.textContent = `${Math.round(pricing.margin * 100)}%`;
}

function buildFallbackSections(payload) {
  const { inputs, pricing } = payload;
  const costLines = pricing.profile.ingredients.map((item) => `${item.label}: ${formatUsd(item.cost)}`);
  if (pricing.uvCost > 0) {
    costLines.push(`抗 UV 助劑: ${formatUsd(pricing.uvCost)}`);
  }
  costLines.push(`製程能耗與工序: ${formatUsd(pricing.profile.processCost + pricing.processMeta.extra)}`);
  costLines.push(`人工攤提: ${formatUsd(pricing.processMeta.labor)}`);
  costLines.push(`認證與管銷: ${formatUsd(pricing.processMeta.admin)}`);
  costLines.push(`損耗與匯率緩衝後成本: ${formatUsd(pricing.bufferedCost)}`);

  return [
    {
      title: "1. 需求理解",
      body: `
        <p>此案屬於 <strong>${inputs.application}</strong>，客戶類型為 <strong>${inputs.customerLabel}</strong>。目前主訴求為 <strong>${inputs.targetSpec}</strong>，輸入描述顯示此案重點偏向 ${describePriority(inputs.productType, inputs.customerTier)}。</p>
        <p>${escapeHtml(inputs.requestText)}</p>
      `
    },
    {
      title: "2. 建議材料與製程",
      body: `
        <p><strong>${pricing.profile.name}</strong> 是目前最適合的起手式。${pricing.profile.recommendation} ${pricing.profile.riskNote}</p>
        <ul>${pricing.profile.ingredients.map((item) => `<li>${item.label}</li>`).join("")}</ul>
      `
    },
    {
      title: "3. 成本試算",
      body: `
        <ul>${costLines.map((line) => `<li>${line}</li>`).join("")}</ul>
        <p>製程模式為 <strong>${inputs.processLabel}</strong>，損耗率採 <strong>${Math.round(pricing.processMeta.lossRate * 100)}%</strong>，匯率與物流緩衝採 <strong>${Math.round(inputs.bufferRate * 100)}%</strong>。</p>
      `
    },
    {
      title: "4. 售價建議",
      body: `
        <p>目標售價建議為 <strong>${formatUsd(pricing.targetPrice)} / ${inputs.priceUnit}</strong>。</p>
        <ul>
          <li>保守報價: ${formatUsd(pricing.conservativePrice)} / ${inputs.priceUnit}</li>
          <li>目標報價: ${formatUsd(pricing.targetPrice)} / ${inputs.priceUnit}</li>
          <li>策略報價: ${formatUsd(pricing.strategicPrice)} / ${inputs.priceUnit}</li>
        </ul>
        <p>${pricing.unitMeta.note}${pricing.unitMeta.convertedPrice ? ` 可先對外口頭說明為約 ${formatUsd(pricing.unitMeta.convertedPrice)} / ${pricing.unitMeta.label.replace("USD / ", "")} 的概念區間。` : ""}</p>
      `
    },
    {
      title: "5. 談判與議價策略",
      body: `
        <ul>
          <li>若客戶要求降價，優先交換條件，例如放大訂單量、預付款或拉長交期。</li>
          <li>${getNegotiationTip(inputs.customerTier)}</li>
          <li>直接降價不建議超過 5%，並應附帶 MOQ 或付款條件調整。</li>
        </ul>
      `
    },
    {
      title: "6. 假設與限制",
      body: `
        <ul>
          <li>AI 或網路異常時，會顯示規則式版本做為回退輸出。</li>
          <li>尚未帶入基材價格、實際布重、門幅與良率曲線。</li>
          <li>正式報價前仍需由研發或業務主管確認配方、可製性與風險條件。</li>
        </ul>
      `
    }
  ];
}

function parseAiTextToSections(text) {
  const normalized = text.replace(/\r/g, "").trim();
  if (!normalized) {
    return [];
  }

  const pieces = normalized
    .split(/\n(?=(?:\d+\.\s|###\s))/)
    .map((part) => part.trim())
    .filter(Boolean);

  return pieces.map((part) => {
    const lines = part.split("\n").filter(Boolean);
    const heading = lines.shift() || "AI 建議";
    const body = lines.map((line) => {
      const safe = escapeHtml(line).replaceAll("• ", "");
      if (safe.startsWith("- ")) {
        return `<li>${safe.slice(2)}</li>`;
      }
      if (line.trim().startsWith("•")) {
        return `<li>${escapeHtml(line.trim().slice(1).trim())}</li>`;
      }
      return `<p>${safe}</p>`;
    });

    const hasList = body.some((line) => line.startsWith("<li>"));
    const rendered = hasList
      ? `${body.filter((line) => line.startsWith("<p>")).join("")}<ul>${body.filter((line) => line.startsWith("<li>")).join("")}</ul>`
      : body.join("");

    return {
      title: escapeHtml(heading.replace(/^###\s*/, "").trim()),
      body: rendered
    };
  });
}

function renderSections(sections) {
  els.resultSections.innerHTML = sections.map((section) => `
    <article class="result-section">
      <h3>${section.title}</h3>
      ${section.body}
    </article>
  `).join("");
}

async function requestAiSections(payload) {
  const response = await fetch("/api/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `API request failed with ${response.status}`);
  }
  return data;
}

async function loadHealthStatus() {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) {
      throw new Error(`health ${response.status}`);
    }
    const data = await response.json();
    const storage = data.trial_storage_backend || "unknown";
    els.aiStatus.textContent = data.has_api_key ? `已連接 API / ${storage}` : `缺少 API Key / ${storage}`;
    els.aiModel.textContent = data.model || "未知";
  } catch {
    els.aiStatus.textContent = "後端未連線";
    els.aiModel.textContent = "無法取得";
  }
}

function renderTrialTable(trials) {
  els.trialTableBody.innerHTML = trials.map((trial) => `
    <tr>
      <td><code>${trial.code}</code></td>
      <td>${trial.status}</td>
      <td>${trial.remaining_uses} / ${trial.max_uses}</td>
      <td>${trial.expires_at ? trial.expires_at.slice(0, 10) : "-"}</td>
      <td><button class="secondary-btn reset-trial-btn" type="button" data-code="${trial.code}">重設</button></td>
    </tr>
  `).join("");

  document.querySelectorAll(".reset-trial-btn").forEach((button) => {
    button.addEventListener("click", async () => {
      await resetTrialCode(button.dataset.code);
    });
  });
}

async function loadTrialList() {
  try {
    const response = await fetch("/api/trials");
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "無法載入試用碼清單");
    }
    els.adminStatus.textContent = `已載入 ${data.trials.length} 組試用碼。`;
    renderTrialTable(data.trials);
  } catch (error) {
    els.adminStatus.textContent = error.message;
    els.trialTableBody.innerHTML = "";
  }
}

async function generateTrialCodes() {
  try {
    const response = await fetch("/api/trials/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count: 10 })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "新增試用碼失敗");
    }
    els.adminStatus.textContent = `已新增 ${data.created.length} 組試用碼。`;
    await loadTrialList();
  } catch (error) {
    els.adminStatus.textContent = error.message;
  }
}

async function resetTrialCode(code) {
  try {
    const response = await fetch("/api/trials/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "重設試用碼失敗");
    }
    els.adminStatus.textContent = `已重設 ${data.trial.code}。`;
    await loadTrialList();
  } catch (error) {
    els.adminStatus.textContent = error.message;
  }
}

function setBusyState(isBusy) {
  els.generateBtn.disabled = isBusy;
  els.generateBtn.textContent = isBusy ? "AI 分析中..." : "生成報價建議";
}

async function generateQuote() {
  const isValid = currentTrial ? true : await validateTrialCode();
  if (!isValid) {
    return;
  }

  const payload = collectPayload();
  renderSummary(payload.pricing, payload.inputs);
  setBusyState(true);

  try {
    const aiResult = await requestAiSections(payload);
    if (aiResult.trial) {
      currentTrial = aiResult.trial;
      els.trialStatus.textContent = `分析完成。剩餘 ${currentTrial.remaining_uses} 次，效期至 ${currentTrial.expires_at.slice(0, 10)}。`;
      els.trialStatus.className = "trial-status ok";
      setTrialMeta(currentTrial);
    }
    const parsed = parseAiTextToSections(aiResult.output_text || "");
    renderSections(parsed.length > 0 ? parsed : buildFallbackSections(payload));
  } catch (error) {
    console.error(error);
    const fallbackSections = buildFallbackSections(payload);
    fallbackSections.unshift({
      title: "AI 連線狀態",
      body: `<p>這次沒有成功取得 OpenAI 回應，因此先顯示規則式報價建議。原因: ${escapeHtml(error.message)}</p>`
    });
    renderSections(fallbackSections);
    if (String(error.message).includes("試用碼")) {
      currentTrial = null;
      els.trialStatus.textContent = error.message;
      els.trialStatus.className = "trial-status warn";
      setTrialMeta(null);
    }
  } finally {
    setBusyState(false);
  }
}

async function copyResult() {
  const text = document.querySelector(".result-card").innerText.trim();
  try {
    await navigator.clipboard.writeText(text);
    els.copyBtn.textContent = "已複製";
    window.setTimeout(() => {
      els.copyBtn.textContent = "複製結果";
    }, 1600);
  } catch {
    els.copyBtn.textContent = "複製失敗";
    window.setTimeout(() => {
      els.copyBtn.textContent = "複製結果";
    }, 1600);
  }
}

els.validateTrialBtn.addEventListener("click", async () => {
  await validateTrialCode();
});

els.quoteForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await generateQuote();
});

els.copyBtn.addEventListener("click", copyResult);
els.refreshTrialsBtn.addEventListener("click", loadTrialList);
els.generateTrialsBtn.addEventListener("click", generateTrialCodes);

document.querySelectorAll("[data-example]").forEach((button) => {
  button.addEventListener("click", () => fillExample(button.dataset.example));
});

fillExample("outdoor");
renderSections(buildFallbackSections(collectPayload()));
loadHealthStatus();
loadTrialList();
