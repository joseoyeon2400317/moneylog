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

const DEFAULT_UNITS = [
  { name: "원", rate: 1, pos: "suffix" },
  { name: "P", rate: 1, pos: "suffix" },
  { name: "JP¥", rate: 9.2, pos: "prefix" },
  { name: "US$", rate: 1400, pos: "prefix" },
  { name: "돈(금)", rate: 500000, pos: "suffix" }
];

let state = {
  lastUpdated: "",
  goals: {
    yearEndTarget: 0,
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
  units: [...DEFAULT_UNITS],
  assets: [
    { group: "현금", name: "지갑", unit: "원", qty: 0, rate: 1, amount: 0 },
    { group: "외화", name: "엔화현금", unit: "JP¥", qty: 0, rate: 9.2, amount: 0 },
    { group: "현금화 불가 포인트", name: "컬쳐랜드", unit: "원", qty: 0, rate: 1, amount: 0 }
  ],
  entries: [],
  snapshots: [] // { date: '2026-12-31', total: 0, groups: { '현금': 0 }, items: [...] }
};

let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let selectedPortfolioGroup = "";

const COLORS = ["#4a6fa5", "#c85a5a", "#5f9e8f", "#d4a657", "#7e6fa8", "#c98263", "#5b9aa9", "#7b8a97"];

// ===== 숫자/단위 포맷 유틸 =====
const parseMoney = (val) => Number(String(val ?? "").replace(/[^0-9]/g, "")) || 0;
const parseDecimal = (val) => {
  const cleaned = String(val ?? "").replace(/[^0-9.]/g, "");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
};
const fmtNum = (n) => Number(n || 0).toLocaleString("ko-KR");
const fmt = (n) => `${fmtNum(Math.round(Number(n || 0)))}원`;

function formatUnitQty(qty, unitName) {
  const qStr = fmtNum(qty);
  const u = state.units.find((x) => x.name === unitName);
  const pos = u?.pos || (unitName === "JP¥" || unitName === "US$" || unitName.startsWith("€") ? "prefix" : "suffix");
  if (pos === "prefix") return `${unitName} ${qStr}`;
  return `${qStr}${unitName}`;
}

function formatUnitRate(rate, unitName) {
  if (unitName === "원") return "1원 기준";
  if (unitName === "P") return `1P = ${fmtNum(rate)}원`;
  return `1${unitName} = ${fmtNum(rate)}원`;
}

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
  if (!inputEl) return;
  const clean = Math.max(0, Math.floor(Number(num) || 0));
  inputEl.value = clean > 0 ? fmtNum(clean) : "";
  const previewId = inputEl.dataset.preview;
  if (previewId) {
    const pEl = document.getElementById(previewId);
    if (pEl) pEl.textContent = toKoreanMoney(clean);
  }
}

document.querySelectorAll(".money-input").forEach((inp) => {
  inp.addEventListener("input", () => {
    const num = parseMoney(inp.value);
    inp.value = num > 0 ? fmtNum(num) : "";
    const previewId = inp.dataset.preview;
    if (previewId) {
      const pEl = document.getElementById(previewId);
      if (pEl) pEl.textContent = toKoreanMoney(num);
    }
    if (inp.id === "yearEndTargetInput") updateAutoCalcPreview();
  });
});

document.querySelectorAll(".quick-btns").forEach((group) => {
  const targetInput = document.getElementById(group.dataset.target);
  if (!targetInput) return;
  group.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.reset) setMoneyInputValue(targetInput, 0);
      else setMoneyInputValue(targetInput, parseMoney(targetInput.value) + Number(btn.dataset.add || 0));
      if (targetInput.id === "yearEndTargetInput") updateAutoCalcPreview();
    });
  });
});

function getCurrentTotalAssets() {
  return (state.assets || []).reduce((s, a) => s + Number(a.amount || 0), 0);
}

function updateAutoCalcPreview() {
  const target = parseMoney(document.getElementById("yearEndTargetInput").value);
  const current = getCurrentTotalAssets();
  const diff = Math.max(0, target - current);
  document.getElementById("autoCalcFormula").textContent =
    `총 목표 ${fmt(target)} - 현재 총자산 ${fmt(current)} = ${fmt(diff)}`;
}

document.getElementById("applyAutoGoalBtn").addEventListener("click", () => {
  const target = parseMoney(document.getElementById("yearEndTargetInput").value);
  const current = getCurrentTotalAssets();
  const diff = Math.max(0, target - current);
  setMoneyInputValue(document.getElementById("yearlySavingGoalInput"), diff);
  showToast(`연간 저축 목표액에 ${fmt(diff)}이 적용되었습니다. [목표 저장]을 눌러주세요.`);
});

function updateAssetCalcPreview() {
  const qty = parseDecimal(document.getElementById("assetQtyInput").value);
  const rate = parseDecimal(document.getElementById("assetRateInput").value);
  const total = Math.round(qty * rate);
  document.getElementById("assetCalcPreview").textContent = `환산: ${fmt(total)} (${toKoreanMoney(total)})`;
}
document.getElementById("assetQtyInput").addEventListener("input", updateAssetCalcPreview);
document.getElementById("assetRateInput").addEventListener("input", updateAssetCalcPreview);

document.getElementById("assetUnitSelect").addEventListener("change", (e) => {
  const unitName = e.target.value;
  const u = state.units.find((x) => x.name === unitName);
  document.getElementById("assetRateInput").value = u ? u.rate : 1;
  updateAssetCalcPreview();
});

function normalizeState() {
  if (!Array.isArray(state.units) || !state.units.length) state.units = [...DEFAULT_UNITS];

  // 구버전 단위명 자동 매핑
  state.units = state.units.map((u) => {
    if (u.name === "엔") return { ...u, name: "JP¥", pos: "prefix" };
    if (u.name === "달러") return { ...u, name: "US$", pos: "prefix" };
    if (u.name === "금 1돈") return { ...u, name: "돈(금)", pos: "suffix" };
    return { ...u, pos: u.pos || (u.name === "JP¥" || u.name === "US$" ? "prefix" : "suffix") };
  });

  // 기존 Firestore 데이터에 P(포인트) 단위가 없으면 자동 추가
  if (!state.units.some((u) => u.name === "P")) {
    state.units.splice(1, 0, { name: "P", rate: 1, pos: "suffix" });
  }

  state.assets = (state.assets || []).map((a) => {
    let unit = a.unit || "원";
    if (unit === "엔") unit = "JP¥";
    if (unit === "달러") unit = "US$";
    if (unit === "금 1돈") unit = "돈(금)";
    const rate = Number(a.rate ?? (unit === "원" || unit === "P" ? 1 : (state.units.find((u) => u.name === unit)?.rate || 1)));
    const qty = a.qty !== undefined ? Number(a.qty) : (rate > 0 ? Number(a.amount || 0) / rate : 0);
    const amount = Math.round(qty * rate);
    return { ...a, unit, qty, rate, amount };
  });
  if (!Array.isArray(state.snapshots)) state.snapshots = [];
}

let toastTimer;
function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2300);
}

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const nowTimeStr = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

function getSuggestedSnapshotDate() {
  const has20261231 = state.snapshots.some((s) => s.date === "2026-12-31");
  if (!has20261231) return "2026-12-31";
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, "0")}-${String(lastDay.getDate()).padStart(2, "0")}`;
}

function setSyncText(txt) {
  ["syncStatus", "syncStatusMobile"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  });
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
    normalizeState();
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
  state.goals.yearEndTarget = parseMoney(document.getElementById("yearEndTargetInput").value);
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
  if (!major || !mid || !minor) { showToast("대·중·소 분류를 모두 입력해 주세요."); return; }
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

// 단위 추가/수정/삭제
document.getElementById("addUnitBtn").addEventListener("click", async () => {
  const nameEl = document.getElementById("unitNameInput");
  const rateEl = document.getElementById("unitRateInput");
  const posEl = document.getElementById("unitPosSelect");
  const name = nameEl.value.trim();
  const rate = parseDecimal(rateEl.value);
  const pos = posEl.value;
  if (!name || rate <= 0) { showToast("단위명과 0보다 큰 시세를 입력해 주세요."); return; }

  const existing = state.units.find((u) => u.name === name);
  if (existing) {
    existing.rate = rate;
    existing.pos = pos;
  } else {
    state.units.push({ name, rate, pos });
  }

  nameEl.value = "";
  rateEl.value = "";
  await saveState(`"${name}" 단위가 추가/수정되었습니다.`);
});

window.editUnit = (idx) => {
  const u = state.units[idx];
  if (!u) return;
  document.getElementById("unitNameInput").value = u.name;
  document.getElementById("unitRateInput").value = u.rate;
  document.getElementById("unitPosSelect").value = u.pos || "suffix";
  document.getElementById("unitRateInput").focus();
  showToast(`"${u.name}" 시세를 수정 후 버튼을 눌러주세요.`);
};

window.deleteUnit = async (idx) => {
  const u = state.units[idx];
  if (!u || u.name === "원") { showToast("기본 단위 '원'은 삭제할 수 없습니다."); return; }
  state.units.splice(idx, 1);
  await saveState("단위가 삭제되었습니다.");
};

// 자산 추가/수정
document.getElementById("addAssetBtn").addEventListener("click", async () => {
  const groupEl = document.getElementById("assetGroupInput");
  const nameEl = document.getElementById("assetNameInput");
  const unitSel = document.getElementById("assetUnitSelect");
  const qtyEl = document.getElementById("assetQtyInput");
  const rateEl = document.getElementById("assetRateInput");

  const group = groupEl.value.trim();
  const name = nameEl.value.trim();
  const unit = unitSel.value || "원";
  const qty = parseDecimal(qtyEl.value);
  const rate = parseDecimal(rateEl.value);
  const amount = Math.round(qty * rate);

  if (!group || !name) { showToast("대분류와 항목명을 모두 입력해 주세요."); return; }
  if (rate <= 0) { showToast("시세는 0보다 크게 입력해 주세요."); return; }

  const existing = state.assets.find((a) => a.group === group && a.name === name);
  const isEdit = Boolean(existing);
  if (existing) {
    existing.unit = unit;
    existing.qty = qty;
    existing.rate = rate;
    existing.amount = amount;
  } else {
    state.assets.push({ group, name, unit, qty, rate, amount });
  }

  groupEl.value = "";
  nameEl.value = "";
  qtyEl.value = "";
  updateAssetCalcPreview();
  await saveState(isEdit ? `"${name}" 자산이 수정되었습니다.` : `"${name}" 자산이 추가되었습니다.`);
});

window.editAsset = (idx) => {
  const a = state.assets[idx];
  if (!a) return;
  document.getElementById("assetGroupInput").value = a.group;
  document.getElementById("assetNameInput").value = a.name;
  document.getElementById("assetUnitSelect").value = a.unit || "원";
  document.getElementById("assetQtyInput").value = a.qty ?? a.amount;
  document.getElementById("assetRateInput").value = a.rate ?? 1;
  updateAssetCalcPreview();
  document.getElementById("assetQtyInput").focus();
  showToast(`"${a.name}" 정보를 불러왔습니다.`);
};

window.deleteAsset = async (idx) => {
  state.assets.splice(idx, 1);
  await saveState("자산 항목이 삭제되었습니다.");
};

// 월말 기록 저장/삭제/상세토글
document.getElementById("saveSnapshotBtn").addEventListener("click", async () => {
  const dateVal = document.getElementById("snapshotDateInput").value;
  if (!dateVal) { showToast("기록할 날짜를 선택해 주세요."); return; }

  const groups = {};
  const items = state.assets.map((a) => {
    const g = (a.group || "기타").trim();
    const amt = Number(a.amount || 0);
    groups[g] = (groups[g] || 0) + amt;
    return { group: g, name: a.name, unit: a.unit || "원", qty: Number(a.qty || 0), rate: Number(a.rate || 1), amount: amt };
  });
  const total = items.reduce((s, a) => s + a.amount, 0);

  const existingIdx = state.snapshots.findIndex((s) => s.date === dateVal);
  const snapObj = { date: dateVal, total, groups, items };
  if (existingIdx >= 0) state.snapshots[existingIdx] = snapObj;
  else state.snapshots.push(snapObj);

  state.snapshots.sort((a, b) => a.date.localeCompare(b.date));
  await saveState(`${dateVal} 기준 월말 자산 기록이 저장되었습니다.`);
});

window.deleteSnapshot = async (idx) => {
  state.snapshots.splice(idx, 1);
  await saveState("월말 기록이 삭제되었습니다.");
};

window.toggleSnapshotDetail = (idx) => {
  const el = document.getElementById(`snap-detail-${idx}`);
  if (el) el.classList.toggle("open");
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

  const baseAssetsSum = getCurrentTotalAssets();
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

function renderSnapshots() {
  const dateInp = document.getElementById("snapshotDateInput");
  if (!dateInp.value) dateInp.value = getSuggestedSnapshotDate();
  document.getElementById("snapshotCurrentPreview").textContent = fmt(getCurrentTotalAssets());

  const sorted = [...state.snapshots].sort((a, b) => a.date.localeCompare(b.date));
  const chartWrap = document.getElementById("trendChartWrap");

  if (sorted.length < 2) {
    chartWrap.innerHTML = `<p class="sub-text">2개 이상의 월말 기록이 쌓이면 추이 그래프가 표시됩니다.</p>`;
  } else {
    const W = 520, H = 180, P = 34;
    const vals = sorted.map((s) => s.total);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const range = Math.max(1, maxV - minV);
    const pts = sorted.map((s, i) => {
      const x = P + (i / (sorted.length - 1)) * (W - P * 2);
      const y = H - P - ((s.total - minV) / range) * (H - P * 2);
      return { x, y, s };
    });
    const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
    chartWrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="180" style="display:block;">
        <path d="${pathD}" fill="none" stroke="#4a6fa5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        ${pts.map((p) => `
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#4a6fa5" />
          <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="10" fill="#22262b">${toKoreanMoney(p.s.total)}</text>
          <text x="${p.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#6c7580">${p.s.date.slice(2, 7)}</text>
        `).join("")}
      </svg>`;
  }

  const listEl = document.getElementById("snapshotList");
  const desc = [...sorted].reverse();
  if (!desc.length) {
    listEl.innerHTML = `<li class="sub-text">아직 저장된 월말 기록이 없습니다.</li>`;
    return;
  }

  listEl.innerHTML = desc.map((snap, revIdx) => {
    const origIdx = state.snapshots.findIndex((s) => s.date === snap.date);
    const groupEntries = Object.entries(snap.groups || {});
    const detailHtml = groupEntries.map(([gName, gSum]) => {
      const subItems = (snap.items || []).filter((it) => it.group === gName);
      return `
        <div class="snap-group">
          <div class="snap-group-title"><span>${gName}</span><span>${fmt(gSum)}</span></div>
          ${subItems.map((it) => `
            <div class="snap-sub-row">
              <span>${it.name} (${formatUnitQty(it.qty, it.unit)})</span>
              <span>${fmt(it.amount)}</span>
            </div>`).join("")}
        </div>`;
    }).join("");

    return `
      <li class="entry-item snapshot-card">
        <div class="snapshot-head" style="width:100%;" onclick="toggleSnapshotDetail(${revIdx})">
          <div>
            <strong>${snap.date} 기준</strong>
            <div class="entry-meta">대분류 ${groupEntries.length}개 · 상세보기 ▾</div>
          </div>
          <div class="item-actions">
            <strong style="color:var(--primary);">${fmt(snap.total)}</strong>
            <button type="button" class="del-btn" onclick="event.stopPropagation(); deleteSnapshot(${origIdx})">×</button>
          </div>
        </div>
        <div id="snap-detail-${revIdx}" class="snapshot-detail" style="width:100%;">${detailHtml}</div>
      </li>`;
  }).join("");
}

function renderSettings() {
  setMoneyInputValue(document.getElementById("yearEndTargetInput"), state.goals.yearEndTarget || 0);
  setMoneyInputValue(document.getElementById("yearlySavingGoalInput"), state.goals.yearlySaving);
  setMoneyInputValue(document.getElementById("monthlySavingGoalInput"), state.goals.monthlySaving);
  setMoneyInputValue(document.getElementById("monthlyBudgetInput"), state.goals.monthlyBudget);
  updateAutoCalcPreview();

  document.getElementById("categoryList").innerHTML = state.categories.map((c, idx) => `
    <li class="chip">
      ${c.type === "income" ? "수입" : "지출"}-${c.major}-${c.mid}-${c.minor}
      <button class="del-btn" onclick="deleteCategory(${idx})">×</button>
    </li>`).join("");

  const unitSel = document.getElementById("assetUnitSelect");
  const prevUnit = unitSel.value;
  unitSel.innerHTML = state.units.map((u) => `<option value="${u.name}">${u.name}</option>`).join("");
  if (prevUnit && state.units.some((u) => u.name === prevUnit)) {
    unitSel.value = prevUnit;
  }
  const activeUnit = state.units.find((u) => u.name === unitSel.value);
  if (!document.getElementById("assetRateInput").value && activeUnit) {
    document.getElementById("assetRateInput").value = activeUnit.rate;
  }

  document.getElementById("unitList").innerHTML = state.units.map((u, idx) => `
    <li class="entry-item">
      <div>
        <strong>${u.name}</strong>
        <div class="entry-meta">예시: ${formatUnitQty(3, u.name)}</div>
      </div>
      <div class="item-actions">
        <span class="sub-text">${formatUnitRate(u.rate, u.name)}</span>
        <button type="button" class="edit-btn" onclick="editUnit(${idx})">수정</button>
        ${u.name !== "원" ? `<button class="del-btn" onclick="deleteUnit(${idx})">×</button>` : ""}
      </div>
    </li>`).join("");

  const assetListEl = document.getElementById("assetItemList");
  if (!state.assets.length) {
    assetListEl.innerHTML = `<li class="sub-text">등록된 자산 항목이 없습니다.</li>`;
  } else {
    // 대분류별로 묶기 (원본 idx 보존해서 수정/삭제 정상 동작)
    const grouped = {};
    state.assets.forEach((a, idx) => {
      const g = (a.group || "기타").trim();
      if (!grouped[g]) grouped[g] = [];
      grouped[g].push({ item: a, idx });
    });

    // 대분류 이름순 정렬
    const sortedGroups = Object.keys(grouped).sort((a, b) => a.localeCompare(b, "ko"));

    assetListEl.innerHTML = sortedGroups.map((groupName) => {
      const entries = grouped[groupName];
      const groupSum = entries.reduce((s, { item }) => s + Number(item.amount || 0), 0);
      const itemsHtml = entries.map(({ item: a, idx }) => `
        <li class="entry-item" style="margin-bottom:6px;">
          <div>
            <strong>${a.name}</strong>
            <div class="entry-meta">
              ${formatUnitQty(a.qty, a.unit)} (${formatUnitRate(a.rate, a.unit)})
            </div>
          </div>
          <div class="item-actions">
            <strong>${fmt(a.amount)}</strong>
            <button type="button" class="edit-btn" onclick="editAsset(${idx})">수정</button>
            <button type="button" class="del-btn" onclick="deleteAsset(${idx})">×</button>
          </div>
        </li>`).join("");

      return `
        <li class="asset-group-block" style="list-style:none;">
          <div class="asset-group-header">
            <span>${groupName}</span>
            <span class="group-sum">${fmt(groupSum)}</span>
          </div>
          <ul class="entry-list" style="margin-top:0;">${itemsHtml}</ul>
        </li>`;
    }).join("");
  }
}

function renderAll() {
  renderHome();
  renderLists();
  renderCalendar();
  renderPortfolio();
  renderSnapshots();
  renderSettings();
}