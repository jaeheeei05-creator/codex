const students = [
  { id: "s1", name: "강하윤", birth: "2021.03.18", className: "햇살반", trait: "친구의 말을 듣고 차례를 기다리는 모습" },
  { id: "s2", name: "김도윤", birth: "2020.11.02", className: "햇살반", trait: "몸을 크게 움직이는 놀이에 적극적으로 참여하는 모습" },
  { id: "s3", name: "박서아", birth: "2021.07.25", className: "햇살반", trait: "새로운 재료를 탐색하며 표현하려는 모습" },
  { id: "s4", name: "이준호", birth: "2020.12.14", className: "햇살반", trait: "자신의 생각을 문장으로 말하려는 모습" },
  { id: "s5", name: "최유나", birth: "2021.05.09", className: "햇살반", trait: "주변 자연물에 관심을 보이며 질문하는 모습" },
];

const state = {
  selectedIds: new Set(),
  drafts: {},
  savedLogs: JSON.parse(localStorage.getItem("ilogSavedLogs") || "[]"),
};

const loginView = document.querySelector("#loginView");
const workspaceView = document.querySelector("#workspaceView");
const studentList = document.querySelector("#studentList");
const studentSearch = document.querySelector("#studentSearch");
const selectedCount = document.querySelector("#selectedCount");
const individualMemos = document.querySelector("#individualMemos");
const generatedLogs = document.querySelector("#generatedLogs");
const historyList = document.querySelector("#historyList");
const saveStatus = document.querySelector("#saveStatus");

document.querySelector("#loginForm").addEventListener("submit", (event) => {
  event.preventDefault();
  loginView.classList.add("hidden");
  workspaceView.classList.remove("hidden");
});

document.querySelector("#selectAllBtn").addEventListener("click", () => {
  const visibleIds = getFilteredStudents().map((student) => student.id);
  const allSelected = visibleIds.every((id) => state.selectedIds.has(id));
  visibleIds.forEach((id) => (allSelected ? state.selectedIds.delete(id) : state.selectedIds.add(id)));
  render();
});

studentSearch.addEventListener("input", renderStudents);
document.querySelector("#historySearch").addEventListener("input", renderHistory);
document.querySelector("#generateBtn").addEventListener("click", generateLogs);
document.querySelector("#saveBtn").addEventListener("click", saveLogs);

["commonMemo", "lengthOption", "areaOption", "toneOption"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("input", autosave);
});

function getFilteredStudents() {
  const query = studentSearch.value.trim().toLowerCase();
  return students.filter((student) => `${student.name} ${student.className}`.toLowerCase().includes(query));
}

function renderStudents() {
  studentList.innerHTML = getFilteredStudents()
    .map(
      (student) => `
        <label class="student-card">
          <input type="checkbox" data-student-id="${student.id}" ${state.selectedIds.has(student.id) ? "checked" : ""} />
          <span>
            <strong>${student.name}</strong>
            <span>${student.className} · ${student.birth}</span>
          </span>
        </label>
      `
    )
    .join("");

  studentList.querySelectorAll("input").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      checkbox.checked ? state.selectedIds.add(checkbox.dataset.studentId) : state.selectedIds.delete(checkbox.dataset.studentId);
      renderSelectedWork();
    });
  });
}

function renderSelectedWork() {
  const selected = students.filter((student) => state.selectedIds.has(student.id));
  selectedCount.textContent = `${selected.length}명 선택`;
  individualMemos.innerHTML = selected
    .map(
      (student) => `
        <div class="memo-card">
          <h4>${student.name} 개별 메모</h4>
          <textarea rows="3" data-memo-id="${student.id}" placeholder="${student.name}에게만 반영할 관찰 내용을 입력하세요.">${state.drafts[student.id]?.memo || ""}</textarea>
        </div>
      `
    )
    .join("");

  individualMemos.querySelectorAll("textarea").forEach((textarea) => {
    textarea.addEventListener("input", () => {
      state.drafts[textarea.dataset.memoId] = {
        ...state.drafts[textarea.dataset.memoId],
        memo: textarea.value,
      };
      autosave();
    });
  });
}

function generateLogs() {
  const selected = students.filter((student) => state.selectedIds.has(student.id));
  if (selected.length === 0) {
    alert("보육 일지를 작성할 원아를 먼저 선택해 주세요.");
    return;
  }

  const commonMemo = document.querySelector("#commonMemo").value.trim();
  if (!commonMemo) {
    alert("관찰 내용을 간단히 입력해 주세요.");
    return;
  }

  const length = document.querySelector("#lengthOption").value;
  const area = document.querySelector("#areaOption").value;
  const tone = document.querySelector("#toneOption").value;

  generatedLogs.innerHTML = selected
    .map((student, index) => {
      const memo = state.drafts[student.id]?.memo || "";
      const sourceMemo = `${commonMemo} ${memo}`.trim();
      const analyzedArea = area === "자동 분석" ? inferArea(sourceMemo) : area;
      const text = buildLog({ student, commonMemo, memo, length, tone, area: analyzedArea, variant: index });
      state.drafts[student.id] = { ...state.drafts[student.id], text, area: analyzedArea };
      return renderLogCard(student, text, analyzedArea);
    })
    .join("");

  generatedLogs.querySelectorAll("textarea").forEach((textarea) => {
    textarea.addEventListener("input", () => {
      state.drafts[textarea.dataset.logId] = {
        ...state.drafts[textarea.dataset.logId],
        text: textarea.value,
      };
      autosave();
    });
  });

  autosave("생성 내용 자동 저장됨");
}

function hasFinalConsonant(word) {
  const last = [...word].pop();
  if (!last) return false;
  const code = last.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

function particle(word, pair) {
  const [withBatchim, withoutBatchim] = pair.split("/");
  return `${word}${hasFinalConsonant(word) ? withBatchim : withoutBatchim}`;
}

function cleanMemo(memo) {
  return memo
    .replace(/[.。]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/함\b/g, "하는 모습이 관찰됨")
    .replace(/함께함/g, "함께 참여함")
    .trim();
}

function pickBySeed(items, seed) {
  return items[Math.abs(seed) % items.length];
}

function studentSeed(student, variant = 0) {
  return [...`${student.id}${student.name}`].reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 3), variant * 29);
}

function getChildLens(student, seed) {
  const lensByStudent = {
    s1: ["친구의 놀이를 살피며 자연스럽게 참여하는 모습", "차례와 약속을 이해하려는 태도", "또래와 안정적으로 어울리는 과정"],
    s2: ["몸을 움직이며 놀이에 몰입하는 모습", "활동 규칙을 경험하며 조절해 보는 과정", "에너지를 놀이 안에서 긍정적으로 표현하는 태도"],
    s3: ["재료와 상황을 섬세하게 탐색하는 모습", "새로운 표현을 시도하는 과정", "자신만의 방식으로 놀이를 확장하는 태도"],
    s4: ["생각을 말로 전하려는 모습", "교사의 질문에 반응하며 표현을 넓히는 과정", "놀이 상황을 언어로 연결하는 태도"],
    s5: ["주변 변화에 호기심을 보이는 모습", "발견한 것을 질문으로 이어 가는 과정", "탐색한 내용을 놀이 안에서 다시 확인하는 태도"],
  };

  return pickBySeed(lensByStudent[student.id] || ["자신의 속도에 맞춰 참여하는 모습"], seed);
}

function sentenceFromMemo(memo, student, variant = 0) {
  const text = cleanMemo(memo);
  if (!text) return "";

  const activity = pickActivity(text);
  const seed = studentSeed(student, variant);
  const childLens = getChildLens(student, seed);
  const social = /친구|또래|함께|차례|양보|도움|협동/.test(text);
  const routine = /식사|점심|간식|수면|낮잠|정리|화장실|손씻|옷|신발/.test(text);
  const expression = /말|이야기|표현|질문|대답|요청/.test(text);
  const movement = /실외|뛰|걷|오르|내리|공|몸|움직/.test(text);

  const openings = [
    `${activity} 과정에서 ${particle(childLens, "이/가")} 관찰되었습니다`,
    `${activity}에 참여하며 ${particle(childLens, "을/를")} 자연스럽게 보여 주었습니다`,
    `${activity} 중 ${particle(childLens, "이/가")} 이어졌습니다`,
    `${particle(activity, "을/를")} 경험하며 ${particle(childLens, "이/가")} 두드러졌습니다`,
    `${activity} 상황에서 ${particle(childLens, "을/를")} 바탕으로 놀이에 참여했습니다`,
  ];

  const details = [];
  if (social) {
    details.push("친구의 행동을 살피며 같은 놀이 흐름 안에 머무르는 시간이 있었습니다");
    details.push("또래와 함께하는 상황에서 기다림과 참여를 번갈아 경험했습니다");
  }
  if (routine) {
    details.push("일과가 바뀌는 순간에도 교사의 안내를 듣고 다음 행동으로 옮겨 보았습니다");
    details.push("정리와 식사처럼 반복되는 생활 장면에서 스스로 해 보려는 태도가 나타났습니다");
  }
  if (expression) {
    details.push("필요한 것을 말이나 표정으로 전하며 상호작용을 이어 갔습니다");
    details.push("자신의 생각을 짧게 표현하고 교사의 반응을 확인하는 모습이 보였습니다");
  }
  if (movement) {
    details.push("공간과 몸의 움직임을 조절하며 활동에 활기 있게 참여했습니다");
    details.push("움직임의 크기와 방향을 조절해 보며 신체 경험을 넓혔습니다");
  }
  if (details.length === 0) {
    details.push("활동 흐름을 살피며 익숙한 방식으로 참여하려는 모습이 이어졌습니다");
    details.push("교사의 안내를 기반으로 놀이 상황에 천천히 적응해 갔습니다");
  }

  return `${pickBySeed(openings, seed)}. ${pickBySeed(details, seed + variant + 3)}.`;
}

function pickActivity(text) {
  if (/모래/.test(text)) return "모래놀이";
  if (/블록|쌓기/.test(text)) return "블록놀이";
  if (/그림|색칠|미술|만들/.test(text)) return "미술 활동";
  if (/노래|악기|율동/.test(text)) return "음률 활동";
  if (/책|동화/.test(text)) return "동화 감상";
  if (/실외|놀이터|산책/.test(text)) return "실외놀이";
  if (/식사|점심|간식/.test(text)) return "식사 시간";
  if (/수면|낮잠/.test(text)) return "휴식 시간";
  return "오늘의 놀이와 일과";
}

function inferArea(text) {
  if (/친구|차례|함께|양보|협동|또래/.test(text)) return "사회관계";
  if (/말|이야기|표현|질문|문장|요청|대답/.test(text)) return "의사소통";
  if (/뛰|걷|움직|신체|실외|공|오르|내리/.test(text)) return "신체운동";
  if (/그림|색|노래|만들|미술|악기|율동/.test(text)) return "예술경험";
  return "자연탐구";
}

function buildLog({ student, commonMemo, memo, length, tone, area, variant }) {
  const nameTopic = particle(student.name, "은/는");
  const nameSubject = particle(student.name, "이/가");
  const seed = studentSeed(student, variant);
  const refinedCommon = sentenceFromMemo(commonMemo, student, variant);
  const refinedMemo = sentenceFromMemo(memo, student, variant + 1);

  const introOptions = [
    `${nameTopic} 오늘의 놀이 흐름 안에서 자신의 관심을 차분히 드러냈습니다.`,
    `${nameTopic} 익숙한 일과 속에서 안정감을 보이며 활동에 참여했습니다.`,
    `${nameTopic} 또래와 교사의 반응을 살피며 놀이를 이어 갔습니다.`,
    `${nameTopic} 주어진 활동을 자신의 속도로 탐색하며 하루를 보냈습니다.`,
    `${nameTopic} 관심 있는 장면에 집중하며 자연스럽게 참여했습니다.`,
  ];

  const intro = tone === "간결하게" ? `${nameTopic} ${refinedCommon}` : `${pickBySeed(introOptions, seed)} ${refinedCommon}`;

  const personalDetail =
    length === "짧게"
      ? ""
      : ` ${pickBySeed(
          [
            `특히 ${student.trait}이 인상적이었습니다`,
            `${student.name}의 ${student.trait}이 활동 안에서 자연스럽게 나타났습니다`,
            `교사는 ${student.trait}을 놓치지 않고 격려했습니다`,
            `${nameSubject} 보여 준 ${student.trait}을 중심으로 긍정적인 피드백을 제공했습니다`,
          ],
          seed + 5
        )}.`;

  const areaDetail =
    length === "자세히"
      ? ` ${pickBySeed(
          [
            `이번 관찰은 ${area} 발달과 연결해 볼 수 있어 이후에도 비슷한 경험을 확장해 제공할 예정입니다`,
            `${area} 측면에서 의미 있는 변화가 보여 다음 활동에서도 같은 관심이 이어지는지 살펴보겠습니다`,
            `${area} 경험이 자연스럽게 누적될 수 있도록 놀이 자료와 상호작용 방식을 조정하겠습니다`,
          ],
          seed + 9
        )}.`
      : "";

  const individualDetail = refinedMemo ? ` 개별적으로는 ${refinedMemo}` : "";

  const closingOptions =
    tone === "간결하게"
      ? ["내일도 같은 관심이 이어지는지 관찰하겠습니다.", "다음 활동에서도 참여 변화를 살펴보겠습니다.", "비슷한 상황에서의 반응을 이어서 관찰하겠습니다."]
      : tone === "학부모 안내문처럼"
        ? [
            "가정에서도 오늘 경험을 짧게 떠올려 보며 아이의 시도와 표현을 따뜻하게 격려해 주세요.",
            "가정에서는 아이가 기억하는 놀이 장면을 편안히 이야기할 수 있도록 질문해 주시면 좋겠습니다.",
            "오늘 보인 작은 시도가 자신감으로 이어질 수 있도록 가정에서도 충분히 인정해 주세요.",
          ]
        : [
            "앞으로도 아이가 안정감을 느끼며 스스로 시도할 수 있도록 세심하게 지원하겠습니다.",
            "교사는 아이의 흥미가 이어지는 지점을 살피며 다음 놀이로 자연스럽게 연결하겠습니다.",
            "이후에도 개별 반응을 관찰하며 필요한 도움을 알맞게 제공하겠습니다.",
            "같은 활동 안에서도 아이만의 표현이 드러날 수 있도록 관찰과 지원을 이어 가겠습니다.",
          ];

  return `${intro}${individualDetail}${personalDetail}${areaDetail} ${pickBySeed(closingOptions, seed + variant + 13)}`.replace(/\s+/g, " ").trim();
}

function renderLogCard(student, text, area) {
  return `
    <article class="log-card">
      <div class="tag-row">
        <span class="tag">${student.name}</span>
        <span class="tag">${area}</span>
        <span class="tag">개별 표현 다양화</span>
      </div>
      <textarea data-log-id="${student.id}">${text}</textarea>
    </article>
  `;
}

function saveLogs() {
  const selected = students.filter((student) => state.selectedIds.has(student.id));
  const today = new Date().toISOString().slice(0, 10);
  const newLogs = selected
    .filter((student) => state.drafts[student.id]?.text)
    .map((student) => ({
      id: `${student.id}-${Date.now()}`,
      date: today,
      studentName: student.name,
      className: student.className,
      area: state.drafts[student.id].area,
      text: state.drafts[student.id].text,
    }));

  if (newLogs.length === 0) {
    alert("저장할 생성 일지가 없습니다.");
    return;
  }

  state.savedLogs = [...newLogs, ...state.savedLogs].slice(0, 30);
  localStorage.setItem("ilogSavedLogs", JSON.stringify(state.savedLogs));
  saveStatus.textContent = `${newLogs.length}건 저장 완료`;
  renderHistory();
}

function renderHistory() {
  const query = document.querySelector("#historySearch").value.trim();
  const logs = state.savedLogs.filter((log) => log.studentName.includes(query));
  historyList.innerHTML =
    logs
      .map(
        (log) => `
          <article class="history-item">
            <h4>${log.studentName}</h4>
            <span>${log.date} · ${log.className} · ${log.area}</span>
            <p>${log.text.slice(0, 92)}${log.text.length > 92 ? "..." : ""}</p>
          </article>
        `
      )
      .join("") || `<p class="empty">저장된 일지가 없습니다.</p>`;
}

function autosave(message = "작성 내용 자동 저장됨") {
  localStorage.setItem(
    "ilogAutosave",
    JSON.stringify({
      commonMemo: document.querySelector("#commonMemo").value,
      drafts: state.drafts,
      updatedAt: new Date().toISOString(),
    })
  );
  saveStatus.textContent = message;
}

function render() {
  renderStudents();
  renderSelectedWork();
  renderHistory();
}

render();
