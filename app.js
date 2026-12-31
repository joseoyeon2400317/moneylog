import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// 기존에 쓰시던 firebaseConfig 값 그대로 붙여넣으세요!
const firebaseConfig = {
  apiKey: "AIzaSyDzVbR5TgezWkwBbZivgvOGPqwxX75KhfA",
  authDomain: "moneylog-e1397.firebaseapp.com",
  projectId: "moneylog-e1397",
  storageBucket: "moneylog-e1397.firebasestorage.app",
  messagingSenderId: "143999776847",
  appId: "1:143999776847:web:6eedd6c7b55cb17b42d23a"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const DOC_REF = doc(db, "moneyLog", "main");

let state = {
  lastUpdated: "",
  goals: {
    yearlySaving: 12000000,
    monthlySaving: 1000000,
    monthlyBudget: 500000
  },
  categories: [
    { type: "expense", major: "필수지출", mid: "식비", minor: "일반식사" },
    { type: "expense", major: "필수지출", mid: "교통", minor: "대중교통" },
    { type: "income", major: "근로수입", mid: "급여", minor: "알바" },
    { type: "income", major: "기타수입", mid: "부수입", minor: "앱테크" }
  ],
  assets: [
    { group: "현금", name: "지갑", amount: 0 },
    { group: "외화", name: "엔화현금", amount: 0 },
    { group: "현금화 불가 포인트", name: "컬쳐랜드", amount: 0 }
  ],
  entries: []
};

let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let selectedPortfolioGroup = "";

const COLORS = ["#4a6fa5", "#c85a5a", "#5f9e8f", "#d4a657", "#7e6fa8", "#c98263", "#5b9aa9", "#7b8a97"];

// ===== 금액 유틸 =====
const parseMoney = (val) => Number(String(val ?? "").replace(/[^0-9]/g, "")) || 0;
const fmtNum = (n) => Number(n || 0).toLocaleString("ko-KR");
const fmt = (n) => `${fmtNum(n)}원`;

function toKoreanMoney(num) {
  const n = Math.floor(Number(num) || 0);
  if (n <= 0) return "0원";
  const eok = Math.floor(n / 100000000);
  const man = Math.floor((n % 100000000) / 10000);
  const rest = n % 10000;
  const parts = [];
  if (eok) parts.push(`${fmtNum(eok)}억`);
  if (man) parts.push(`${fmtNum(man)}만`);
  if (rest) parts.push(`${fmtNum(rest)}`);
  return parts.join(" ") + "원";
}

function setMoneyInputValue(inputEl, num) {
  const clean = Math.max(0, Math.floor(Number(num) || 0));
  inputEl.value = clean > 0 ? fmtNum(clean) : "";
  const previewId = inputEl.dataset.preview;
  if (previewId) {
    const pEl = document.getElementById(previewId);
    if (pEl) pEl.textContent = toKoreanMoney(clean);
  }
}

// 모든 금액 입력칸 자동 쉼표 적용
document.querySelectorAll(".money-input").forEach((inp) => {
  inp.addEventListener("input", () => {
    const num = parseMoney(inp.value);
    inp.value = num > 0 ? fmtNum(num) : "";
    const previewId = inp.dataset.preview;
    if (previewId) {
      const pEl = document.getElementById(previewId);
      if (pEl) pEl.textContent = toKoreanMoney(num);
    }
  });
});

// 단위 빠른 추가/초기화 버튼
document.querySelectorAll(".quick-btns").forEach((group) => {
  const targetInput = document.getElementById(group.dataset.target);
  if (!targetInput) return;
  group.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.reset) {
        setMoneyInputValue(targetInput, 0);
      } else {
        const add = Number(btn.dataset.add || 0);
        setMoneyInputValue(targetInput, parseMoney(targetInput.value) + add);
      }
    });
  });
});

// 토스트 알림
let toastTimer;
function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
}

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const nowTimeStr = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

function setSyncText(txt) {
  const a = document.getElementById("syncStatus");
  const b = document.getElementById("syncStatusMobile");
  if (a) a.textContent = txt;
  if (b) b.textContent = txt;
}

async function saveState(successMsg) {
  state.lastUpdated = new Date().toLocaleString("ko-KR");
  renderAll();
  try {
    await setDoc(DOC_REF, state);
    setSyncText("저장됨");
    if (successMsg) showToast(successMsg);
  } catch (e) {
    console.error("Firestore 저장 오류:", e);
    setSyncText("저장 오류");
    showToast("Firebase 저장 오류 (콘솔 확인)");
  }
}

onSnapshot(DOC_REF, (snap) => {
  if (snap.exists()) {
    state = { ...state, ...snap.data() };
  }
  setSyncText("실시간 연동");
  renderAll();
}, () => {
  setSyncText("오프라인/설정확인");
  renderAll();
});

// 탭 전환
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.target).classList.add("active");
  });
});

// 시간 자동/수동 토글
["income", "expense"].forEach((t) => {
  const chk = document.getElementById(`${t}AutoTime`);
  const inp = document.getElementById(`${t}ManualTime`);
  chk.addEventListener("change", () => { inp.disabled = chk.checked; });
});

function fillCatSelects(type) {
  const cats = state.categories.filter((c) => c.type === type);
  const majSel = document.getElementById(`${type}CatMajor`);
  const midSel = document.getElementById(`${type}CatMid`);
  const minSel = document.getElementById(`${type}CatMinor`);

  const majors = [...new Set(cats.map((c) => c.major))];
  majSel.innerHTML = majors.map((m) => `<option value="${m}">${m}</option>`).join("") || `<option value="기타">기타</option>`;

  const updateMid = () => {
    const mids = [...new Set(cats.filter((c) => c.major === majSel.value).map((c) => c.mid))];
    midSel.innerHTML = mids.map((m) => `<option value="${m}">${m}</option>`).join("") || `<option value="기타">기타</option>`;
    updateMin();
  };
  const updateMin = () => {
    const mins = [...new Set(cats.filter((c) => c.major === majSel.value && c.mid === midSel.value).map((c) => c.minor))];
    minSel.innerHTML = mins.map((m) => `<option value="${m}">${m}</option>`).join("") || `<option value="기타">기타</option>`;
  };
  majSel.onchange = updateMid;
  midSel.onchange = updateMin;
  updateMid();
}

function bindEntryForm(type) {
  document.getElementById(`${type}Form`).addEventListener("submit", async (e) => {
    e.preventDefault();
    const amount = parseMoney(document.getElementById(`${type}Amount`).value);
    const memo = document.getElementById(`${type}Memo`).value.trim();
    if (amount <= 0) { showToast("금액을 입력해 주세요."); return; }
    if (!memo) { showToast("내용을 입력해 주세요."); return; }
    const auto = document.getElementById(`${type}AutoTime`).checked;
    const time = auto ? nowTimeStr() : (document.getElementById(`${type}ManualTime`).value || nowTimeStr());

    state.entries.unshift({
      id: Date.now().toString(),
      type,
      date: todayStr(),
      time,
      amount,
      memo,
      major: document.getElementById(`${type}CatMajor`).value,
      mid: document.getElementById(`${type}CatMid`).value,
      minor: document.getElementById(`${type}CatMinor`).value
    });

    e.target.reset();
    document.getElementById(`${type}AutoTime`).checked = true;
    document.getElementById(`${type}ManualTime`).disabled = true;
    await saveState(type === "income" ? "수입이 추가되었습니다." : "지출이 추가되었습니다.");
  });
}
bindEntryForm("income");
bindEntryForm("expense");

window.deleteEntry = async (id) => {
  state.entries = state.entries.filter((e) => e.id !== id);
  await saveState("내역이 삭제되었습니다.");
};

// 목표 저장
document.getElementById("saveGoalsBtn").addEventListener("click", async () => {
  state.goals.yearlySaving = parseMoney(document.getElementById("yearlySavingGoalInput").value);
  state.goals.monthlySaving = parseMoney(document.getElementById("monthlySavingGoalInput").value);
  state.goals.monthlyBudget = parseMoney(document.getElementById("monthlyBudgetInput").value);
  await saveState("목표와 예산이 저장되었습니다.");
});

// 카테고리 추가/삭제
document.getElementById("addCategoryBtn").addEventListener("click", async () => {
  const type = document.getElementById("catTypeInput").value;
  const major = document.getElementById("catMajorInput").value.trim();
  const mid = document.getElementById("catMidInput").value.trim();
  const minor = document.getElementById("catMinorInput").value.trim();
  if (!major || !mid || !minor) {
    showToast("대·중·소 분류를 모두 입력해 주세요.");
    return;
  }
  state.categories.push({ type, major, mid, minor });
  document.getElementById("catMajorInput").value = "";
  document.getElementById("catMidInput").value = "";
  document.getElementById("catMinorInput").value = "";
  await saveState("카테고리가 추가되었습니다.");
});
window.deleteCategory = async (idx) => {
  state.categories.splice(idx, 1);
  await saveState("카테고리가 삭제되었습니다.");
};

// 자산 추가/수정 (버그 수정 및 토스트 피드백 추가)
document.getElementById("addAssetBtn").addEventListener("click", async () => {
  const groupEl = document.getElementById("assetGroupInput");
  const nameEl = document.getElementById("assetNameInput");
  const amountEl = document.getElementById("assetAmountInput");

  const group = groupEl.value.trim();
  const name = nameEl.value.trim();
  const amount = parseMoney(amountEl.value);

  if (!group || !name) {
    showToast("대분류와 항목명을 모두 입력해 주세요.");
    return;
  }

  const existing = state.assets.find((a) => a.group === group && a.name === name);
  const isEdit = Boolean(existing);
  if (existing) {
    existing.amount = amount;
  } else {
    state.assets.push({ group, name, amount });
  }

  groupEl.value = "";
  nameEl.value = "";
  setMoneyInputValue(amountEl, 0);
  await saveState(isEdit ? `"${name}" 금액이 수정되었습니다.` : `"${name}" 자산이 추가되었습니다.`);
});

window.editAsset = (idx) => {
  const a = state.assets[idx];
  if (!a) return;
  document.getElementById("assetGroupInput").value = a.group;
  document.getElementById("assetNameInput").value = a.name;
  setMoneyInputValue(document.getElementById("assetAmountInput"), a.amount);
  document.getElementById("assetAmountInput").focus();
  showToast(`"${a.name}" 정보를 불러왔습니다. 금액 수정 후 버튼을 누르세요.`);
};

window.deleteAsset = async (idx) => {
  state.assets.splice(idx, 1);
  await saveState("자산 항목이 삭제되었습니다.");
};

window.selectPortfolioGroup = (group) => {
  selectedPortfolioGroup = group;
  renderPortfolio();
};

document.getElementById("prevMonthBtn").addEventListener("click", () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
});
document.getElementById("nextMonthBtn").addEventListener("click", () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
});

function renderHome() {
  const now = new Date();
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  document.getElementById("homeDate").textContent =
    `${now.getMonth() + 1}월 ${now.getDate()}일 (${days[now.getDay()]})`;
  document.getElementById("lastUpdated").textContent =
    `마지막 수정: ${state.lastUpdated || "아직 없음"}`;

  const today = todayStr();
  const todayInc = state.entries.filter((e) => e.date === today && e.type === "income").reduce((s, e) => s + e.amount, 0);
  const todayExp = state.entries.filter((e) => e.date === today && e.type === "expense").reduce((s, e) => s + e.amount, 0);
  document.getElementById("homeIncome").textContent = fmt(todayInc);
  document.getElementById("homeExpense").textContent = fmt(todayExp);

  const savedUntilYesterday = state.entries
    .filter((e) => e.date < today)
    .reduce((s, e) => s + (e.type === "income" ? e.amount : -e.amount), 0);

  const totalSavedAll = savedUntilYesterday + todayInc - todayExp;

  const end2027 = new Date(2027, 11, 31);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const start2027 = new Date(2027, 0, 1);
  const refDate = yesterday < start2027 ? new Date(2026, 11, 31) : yesterday;
  const remainingDays = Math.max(1, Math.round((end2027 - refDate) / (1000 * 60 * 60 * 24)));

  const remainingGoal = Math.max(0, state.goals.yearlySaving - savedUntilYesterday);
  const dailyTarget = Math.ceil(remainingGoal / remainingDays);

  document.getElementById("todaySavingTarget").textContent = fmt(dailyTarget);
  document.getElementById("totalSavedDisplay").textContent = fmt(totalSavedAll);
  document.getElementById("savingFormulaDesc").textContent =
    `어제 기준 남은 저축액 ${fmt(remainingGoal)} ÷ 남은 일수 ${remainingDays}일`;

  const pct = state.goals.yearlySaving > 0 ? Math.min(100, Math.max(0, (totalSavedAll / state.goals.yearlySaving) * 100)) : 0;
  document.getElementById("yearlyProgressBar").style.width = `${pct.toFixed(1)}%`;
  document.getElementById("yearlyProgressText").textContent = `연간 목표 대비 ${pct.toFixed(1)}%`;

  const ym = today.slice(0, 7);
  const monthSaved = state.entries
    .filter((e) => e.date.startsWith(ym))
    .reduce((s, e) => s + (e.type === "income" ? e.amount : -e.amount), 0);
  document.getElementById("monthlySavingGoal").textContent = fmt(state.goals.monthlySaving);
  document.getElementById("monthlySavedCurrent").textContent = `이번 달 달성: ${fmt(monthSaved)}`;
}

function renderLists() {
  const today = todayStr();
  ["income", "expense"].forEach((type) => {
    const items = state.entries.filter((e) => e.date === today && e.type === type);
    const total = items.reduce((s, e) => s + e.amount, 0);
    document.getElementById(`${type}Total`).textContent = fmt(total);
    document.getElementById(`${type}List`).innerHTML = items.length
      ? items.map((e) => `
        <li class="entry-item">
          <div>
            <strong>${e.memo}</strong>
            <div class="entry-meta">${e.time} · ${e.major} > ${e.mid} > ${e.minor}</div>
          </div>
          <div class="item-actions">
            <strong class="${type === "income" ? "text-income" : "text-expense"}">${fmt(e.amount)}</strong>
            <button class="del-btn" onclick="deleteEntry('${e.id}')">×</button>
          </div>
        </li>`).join("")
      : `<li class="sub-text">오늘 등록된 내역이 없습니다.</li>`;
    fillCatSelects(type);
  });
}

function renderCalendar() {
  document.getElementById("calTitle").textContent = `${calYear}년 ${calMonth + 1}월`;
  const grid = document.getElementById("calendarGrid");
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const lastDate = new Date(calYear, calMonth + 1, 0).getDate();
  const today = todayStr();

  let html = "";
  for (let i = 0; i < firstDay; i++) html += `<div></div>`;
  for (let d = 1; d <= lastDate; d++) {
    const ds = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const inc = state.entries.filter((e) => e.date === ds && e.type === "income").reduce((s, e) => s + e.amount, 0);
    const exp = state.entries.filter((e) => e.date === ds && e.type === "expense").reduce((s, e) => s + e.amount, 0);
    html += `
      <div class="cal-cell ${ds === today ? "today" : ""}">
        <span>${d}</span>
        ${inc ? `<span class="cal-inc">+${fmtNum(inc)}</span>` : ""}
        ${exp ? `<span class="cal-exp">-${fmtNum(exp)}</span>` : ""}
      </div>`;
  }
  grid.innerHTML = html;

  const now = new Date();
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  const prevEndStr = `${prevMonthEnd.getFullYear()}-${String(prevMonthEnd.getMonth() + 1).padStart(2, "0")}-${String(prevMonthEnd.getDate()).padStart(2, "0")}`;

  document.getElementById("prevMonthEndLabel").textContent =
    `시작액 (${prevMonthEnd.getMonth() + 1}월 ${prevMonthEnd.getDate()}일 말 기준)`;

  const baseAssetsSum = state.assets.reduce((s, a) => s + Number(a.amount || 0), 0);
  const flowUntilPrevMonthEnd = state.entries
    .filter((e) => e.date <= prevEndStr)
    .reduce((s, e) => s + (e.type === "income" ? e.amount : -e.amount), 0);
  const thisMonthFlow = state.entries
    .filter((e) => e.date > prevEndStr && e.date <= today)
    .reduce((s, e) => s + (e.type === "income" ? e.amount : -e.amount), 0);

  const startingAsset = baseAssetsSum + flowUntilPrevMonthEnd;
  const currentTotalAsset = startingAsset + thisMonthFlow;

  document.getElementById("startingAssetDisplay").textContent = fmt(startingAsset);
  document.getElementById("currentTotalAsset").textContent = fmt(currentTotalAsset);

  const diffEl = document.getElementById("assetDiff");
  diffEl.textContent = (thisMonthFlow >= 0 ? "+" : "") + fmt(thisMonthFlow);
  diffEl.className = thisMonthFlow > 0 ? "text-income" : (thisMonthFlow < 0 ? "text-expense" : "");
}

function renderPortfolio() {
  // 1) 대분류별 합산
  const groupMap = {};
  state.assets.forEach((a) => {
    const g = (a.group || "기타").trim();
    groupMap[g] = (groupMap[g] || 0) + Number(a.amount || 0);
  });

  const groups = Object.entries(groupMap).sort((a, b) => b[1] - a[1]);
  const total = groups.reduce((s, [, v]) => s + v, 0);
  document.getElementById("portfolioTotal").textContent = fmt(total);

  if (!selectedPortfolioGroup || !(selectedPortfolioGroup in groupMap)) {
    selectedPortfolioGroup = groups.length ? groups[0][0] : "";
  }

  // 상단 도넛 (대분류)
  const groupChartEl = document.getElementById("donutChartGroup");
  const groupLegendEl = document.getElementById("portfolioGroupLegend");

  if (total <= 0) {
    groupChartEl.style.background = "conic-gradient(#e6e9ed 0deg 360deg)";
    groupLegendEl.innerHTML = `<li class="sub-text">설정에서 자산 금액을 입력해 주세요.</li>`;
  } else {
    let accDeg = 0;
    const grad = [];
    const legend = [];
    groups.forEach(([groupName, sum], i) => {
      if (sum <= 0) return;
      const pct = (sum / total) * 100;
      const deg = (sum / total) * 360;
      const c = COLORS[i % COLORS.length];
      grad.push(`${c} ${accDeg}deg ${accDeg + deg}deg`);
      accDeg += deg;
      legend.push(`
        <li class="legend-item clickable ${selectedPortfolioGroup === groupName ? "active" : ""}" onclick="selectPortfolioGroup('${groupName.replace(/'/g, "\\'")}')">
          <span><i class="dot" style="background:${c}"></i><strong>${groupName}</strong></span>
          <strong>${pct.toFixed(1)}% (${fmt(sum)})</strong>
        </li>`);
    });
    groupChartEl.style.background = `conic-gradient(${grad.join(",")})`;
    groupLegendEl.innerHTML = legend.join("");
  }

  // 2) 하단 탭 + 도넛 (선택한 대분류 내 세부 항목)
  const tabsEl = document.getElementById("portfolioGroupTabs");
  const badgeEl = document.getElementById("selectedGroupBadge");
  const detailChartEl = document.getElementById("donutChartDetail");
  const detailLegendEl = document.getElementById("portfolioDetailLegend");
  const detailTotalEl = document.getElementById("detailGroupTotal");
  const detailLabelEl = document.getElementById("detailGroupLabel");

  tabsEl.innerHTML = groups.map(([groupName]) => `
    <button type="button" class="tab-chip ${selectedPortfolioGroup === groupName ? "active" : ""}" onclick="selectPortfolioGroup('${groupName.replace(/'/g, "\\'")}')">${groupName}</button>
  `).join("");

  if (!selectedPortfolioGroup) {
    badgeEl.textContent = "선택 없음";
    detailLabelEl.textContent = "합계";
    detailTotalEl.textContent = "0원";
    detailChartEl.style.background = "conic-gradient(#e6e9ed 0deg 360deg)";
    detailLegendEl.innerHTML = `<li class="sub-text">표시할 자산 대분류가 없습니다.</li>`;
    return;
  }

  badgeEl.textContent = selectedPortfolioGroup;
  detailLabelEl.textContent = selectedPortfolioGroup;

  const subItems = state.assets
    .filter((a) => (a.group || "기타").trim() === selectedPortfolioGroup)
    .sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0));
  const subTotal = subItems.reduce((s, a) => s + Number(a.amount || 0), 0);
  detailTotalEl.textContent = fmt(subTotal);

  if (subTotal <= 0) {
    detailChartEl.style.background = "conic-gradient(#e6e9ed 0deg 360deg)";
    detailLegendEl.innerHTML = `<li class="sub-text">해당 대분류에 등록된 금액이 없습니다.</li>`;
    return;
  }

  let subDeg = 0;
  const subGrad = [];
  const subLegend = [];
  subItems.forEach((a, i) => {
    const amt = Number(a.amount || 0);
    if (amt <= 0) return;
    const pct = (amt / subTotal) * 100;
    const deg = (amt / subTotal) * 360;
    const c = COLORS[(i + 2) % COLORS.length];
    subGrad.push(`${c} ${subDeg}deg ${subDeg + deg}deg`);
    subDeg += deg;
    subLegend.push(`
      <li class="legend-item">
        <span><i class="dot" style="background:${c}"></i>${a.name}</span>
        <strong>${pct.toFixed(1)}% (${fmt(amt)})</strong>
      </li>`);
  });
  detailChartEl.style.background = `conic-gradient(${subGrad.join(",")})`;
  detailLegendEl.innerHTML = subLegend.join("");
}

function renderSettings() {
  setMoneyInputValue(document.getElementById("yearlySavingGoalInput"), state.goals.yearlySaving);
  setMoneyInputValue(document.getElementById("monthlySavingGoalInput"), state.goals.monthlySaving);
  setMoneyInputValue(document.getElementById("monthlyBudgetInput"), state.goals.monthlyBudget);

  document.getElementById("categoryList").innerHTML = state.categories.map((c, idx) => `
    <li class="chip">
      ${c.type === "income" ? "수입" : "지출"}-${c.major}-${c.mid}-${c.minor}
      <button class="del-btn" onclick="deleteCategory(${idx})">×</button>
    </li>`).join("");

  document.getElementById("assetItemList").innerHTML = state.assets.length
    ? state.assets.map((a, idx) => `
      <li class="entry-item">
        <span><strong>${a.group}</strong> - ${a.name}</span>
        <div class="item-actions">
          <strong>${fmt(a.amount)}</strong>
          <button type="button" class="edit-btn" onclick="editAsset(${idx})">수정</button>
          <button type="button" class="del-btn" onclick="deleteAsset(${idx})">×</button>
        </div>
      </li>`).join("")
    : `<li class="sub-text">등록된 자산 항목이 없습니다.</li>`;
}

function renderAll() {
  renderHome();
  renderLists();
  renderCalendar();
  renderPortfolio();
  renderSettings();
}