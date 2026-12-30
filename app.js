import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// 기존 AllDayLog에서 쓰시던 firebaseConfig 값으로 교체하세요!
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

const fmt = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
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

async function saveState() {
  state.lastUpdated = new Date().toLocaleString("ko-KR");
  try {
    await setDoc(DOC_REF, state);
    setSyncText("저장됨");
  } catch (e) {
    console.error(e);
    setSyncText("저장 오류");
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
    const amount = Number(document.getElementById(`${type}Amount`).value);
    const memo = document.getElementById(`${type}Memo`).value.trim();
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
    await saveState();
  });
}
bindEntryForm("income");
bindEntryForm("expense");

window.deleteEntry = async (id) => {
  state.entries = state.entries.filter((e) => e.id !== id);
  await saveState();
};

document.getElementById("saveGoalsBtn").addEventListener("click", async () => {
  state.goals.yearlySaving = Number(document.getElementById("yearlySavingGoalInput").value || 0);
  state.goals.monthlySaving = Number(document.getElementById("monthlySavingGoalInput").value || 0);
  state.goals.monthlyBudget = Number(document.getElementById("monthlyBudgetInput").value || 0);
  await saveState();
});

document.getElementById("addCategoryBtn").addEventListener("click", async () => {
  const type = document.getElementById("catTypeInput").value;
  const major = document.getElementById("catMajorInput").value.trim();
  const mid = document.getElementById("catMidInput").value.trim();
  const minor = document.getElementById("catMinorInput").value.trim();
  if (!major || !mid || !minor) return;
  state.categories.push({ type, major, mid, minor });
  document.getElementById("catMajorInput").value = "";
  document.getElementById("catMidInput").value = "";
  document.getElementById("catMinorInput").value = "";
  await saveState();
});
window.deleteCategory = async (idx) => {
  state.categories.splice(idx, 1);
  await saveState();
};

document.getElementById("addAssetBtn").addEventListener("click", async () => {
  const group = document.getElementById("assetGroupInput").value.trim();
  const name = document.getElementById("assetNameInput").value.trim();
  const amount = Number(document.getElementById("assetAmountInput").value || 0);
  if (!group || !name) return;
  const existing = state.assets.find((a) => a.group === group && a.name === name);
  if (existing) existing.amount = amount;
  else state.assets.push({ group, name, amount });
  document.getElementById("assetGroupInput").value = "";
  document.getElementById("assetNameInput").value = "";
  document.getElementById("assetAmountInput").value = "";
  await saveState();
});
window.deleteAsset = async (idx) => {
  state.assets.splice(idx, 1);
  await saveState();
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
          <div>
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
        ${inc ? `<span class="cal-inc">+${inc.toLocaleString()}</span>` : ""}
        ${exp ? `<span class="cal-exp">-${exp.toLocaleString()}</span>` : ""}
      </div>`;
  }
  grid.innerHTML = html;

  // 전월 말일(28·29·30·31일) 자동 계산
  const now = new Date();
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0); // 전월 마지막 날
  const prevEndStr = `${prevMonthEnd.getFullYear()}-${String(prevMonthEnd.getMonth() + 1).padStart(2, "0")}-${String(prevMonthEnd.getDate()).padStart(2, "0")}`;

  document.getElementById("prevMonthEndLabel").textContent =
    `시작액 (${prevMonthEnd.getMonth() + 1}월 ${prevMonthEnd.getDate()}일 말 기준)`;

  // 설정에 입력된 자산 합계
  const baseAssetsSum = state.assets.reduce((s, a) => s + a.amount, 0);

  // 전월 말일까지의 누적 순흐름(수입 - 지출)
  const flowUntilPrevMonthEnd = state.entries
    .filter((e) => e.date <= prevEndStr)
    .reduce((s, e) => s + (e.type === "income" ? e.amount : -e.amount), 0);

  // 이번 달(전월 말일 이후 ~ 오늘)의 순흐름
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
  const colors = ["#4a6fa5", "#c85a5a", "#5f9e8f", "#d4a657", "#7e6fa8", "#c98263", "#5b9aa9"];
  const total = state.assets.reduce((s, a) => s + a.amount, 0);
  document.getElementById("portfolioTotal").textContent = fmt(total);

  if (total <= 0) {
    document.getElementById("donutChart").style.background = "conic-gradient(#e6e9ed 0deg 360deg)";
    document.getElementById("portfolioLegend").innerHTML = `<li class="sub-text">설정에서 자산 금액을 입력해 주세요.</li>`;
    return;
  }

  let accDeg = 0;
  const grad = [];
  const legend = [];
  state.assets.forEach((a, i) => {
    const pct = (a.amount / total) * 100;
    const deg = (a.amount / total) * 360;
    const c = colors[i % colors.length];
    grad.push(`${c} ${accDeg}deg ${accDeg + deg}deg`);
    accDeg += deg;
    legend.push(`
      <li class="legend-item">
        <span><i class="dot" style="background:${c}"></i>${a.group} - ${a.name}</span>
        <strong>${pct.toFixed(1)}% (${fmt(a.amount)})</strong>
      </li>`);
  });
  document.getElementById("donutChart").style.background = `conic-gradient(${grad.join(",")})`;
  document.getElementById("portfolioLegend").innerHTML = legend.join("");
}

function renderSettings() {
  document.getElementById("yearlySavingGoalInput").value = state.goals.yearlySaving;
  document.getElementById("monthlySavingGoalInput").value = state.goals.monthlySaving;
  document.getElementById("monthlyBudgetInput").value = state.goals.monthlyBudget;

  document.getElementById("categoryList").innerHTML = state.categories.map((c, idx) => `
    <li class="chip">
      ${c.type === "income" ? "수입" : "지출"}-${c.major}-${c.mid}-${c.minor}
      <button class="del-btn" onclick="deleteCategory(${idx})">×</button>
    </li>`).join("");

  document.getElementById("assetItemList").innerHTML = state.assets.map((a, idx) => `
    <li class="entry-item">
      <span><strong>${a.group}</strong> - ${a.name}</span>
      <span>${fmt(a.amount)} <button class="del-btn" onclick="deleteAsset(${idx})">×</button></span>
    </li>`).join("");
}

function renderAll() {
  renderHome();
  renderLists();
  renderCalendar();
  renderPortfolio();
  renderSettings();
}