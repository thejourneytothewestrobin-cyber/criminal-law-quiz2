(() => {
  "use strict";

  const STORAGE_KEY = "xingzhi-criminal-law-app-v1";
  const questionById = new Map(QUESTIONS.map((question) => [question.id, question]));
  const topicById = new Map(TOPICS.map((topic) => [topic.id, topic]));
  const screenIds = ["home", "topics", "practice", "quiz", "review", "profile"];
  const defaultState = {
    records: {},
    bookmarks: [],
    history: [],
    theme: "light"
  };

  let state = loadState();
  let currentScreen = "home";
  let topicFilter = "全部";
  let reviewTab = "wrong";
  let quiz = null;
  let lastPractice = { type: "daily", options: {} };
  let deferredInstallPrompt = null;
  let toastTimer = null;

  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));

  function loadState() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!stored || typeof stored !== "object") return { ...defaultState };
      return {
        records: stored.records && typeof stored.records === "object" ? stored.records : {},
        bookmarks: Array.isArray(stored.bookmarks) ? stored.bookmarks.filter((id) => questionById.has(id)) : [],
        history: Array.isArray(stored.history) ? stored.history.slice(-1500) : [],
        theme: stored.theme === "dark" ? "dark" : "light"
      };
    } catch {
      return { ...defaultState };
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function localDate(timestamp = Date.now()) {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
    }
    return result;
  }

  function dailyQuestions() {
    const today = localDate();
    const seed = [...today].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return [...QUESTIONS]
      .sort((left, right) => {
        const leftScore = (left.id.charCodeAt(0) * 31 + left.id.charCodeAt(3) * seed) % 997;
        const rightScore = (right.id.charCodeAt(0) * 31 + right.id.charCodeAt(3) * seed) % 997;
        return leftScore - rightScore;
      })
      .slice(0, 10);
  }

  function getWrongIds() {
    return Object.entries(state.records)
      .filter(([, record]) => record.lastCorrect === false)
      .sort((left, right) => String(right[1].lastAt).localeCompare(String(left[1].lastAt)))
      .map(([id]) => id)
      .filter((id) => questionById.has(id));
  }

  function totals() {
    let attempts = 0;
    let correctAttempts = 0;
    Object.values(state.records).forEach((record) => {
      attempts += Number(record.attempts || 0);
      correctAttempts += Number(record.correctCount || 0);
    });
    return {
      attempts,
      correctAttempts,
      uniqueAnswered: Object.keys(state.records).length,
      accuracy: attempts ? Math.round((correctAttempts / attempts) * 100) : null
    };
  }

  function todayCount() {
    const today = localDate();
    return state.history.filter((item) => localDate(item.at) === today).length;
  }

  function studyStreak() {
    const dates = [...new Set(state.history.map((item) => localDate(item.at)))].sort().reverse();
    if (!dates.length) return 0;
    const today = localDate();
    const yesterday = localDate(Date.now() - 86400000);
    if (dates[0] !== today && dates[0] !== yesterday) return 0;
    let cursor = new Date(`${dates[0]}T12:00:00`);
    let streak = 0;
    const dateSet = new Set(dates);
    while (dateSet.has(localDate(cursor.getTime()))) {
      streak += 1;
      cursor = new Date(cursor.getTime() - 86400000);
    }
    return streak;
  }

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    const themeMeta = $('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = state.theme === "dark" ? "#161513" : "#9f342c";
    $("#themeToggle").setAttribute("aria-label", state.theme === "dark" ? "切换浅色模式" : "切换深色模式");
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2200);
  }

  function navigate(screen) {
    if (!screenIds.includes(screen)) return;
    currentScreen = screen;
    $$(".screen").forEach((section) => {
      const active = section.id === `screen-${screen}`;
      section.hidden = !active;
      section.classList.toggle("is-active", active);
    });
    $$(".bottom-nav [data-go]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.go === screen);
    });
    document.body.classList.toggle("quiz-active", screen === "quiz");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (screen === "home") renderHome();
    if (screen === "topics") renderTopics();
    if (screen === "practice") renderPracticeControls();
    if (screen === "review") renderReview();
    if (screen === "profile") renderProfile();
  }

  function renderHome() {
    const summary = totals();
    const today = todayCount();
    const wrongCount = getWrongIds().length;
    const progress = Math.round((summary.uniqueAnswered / QUESTIONS.length) * 100);
    $("#homeTotal").textContent = String(QUESTIONS.length);
    $("#homeAnswered").textContent = String(summary.uniqueAnswered);
    $("#homeRing").style.setProperty("--progress", `${progress}%`);
    $("#homeProgressText").textContent = progress
      ? `已完成 ${progress}%，错题会优先出现在复习页`
      : "从第一题开始建立判断框架";
    $("#todayAnswered").textContent = String(today);
    $("#todayBar").style.width = `${Math.min(100, today * 10)}%`;
    $("#homeAccuracy").textContent = summary.accuracy === null ? "--" : `${summary.accuracy}%`;
    $("#homeWrongCount").textContent = String(wrongCount);
    renderHomeTopics();
  }

  function renderHomeTopics() {
    const picked = [TOPICS[0], TOPICS[2], TOPICS[5], TOPICS[10], TOPICS[12], TOPICS[14]];
    $("#homeTopics").innerHTML = picked.map((topic, index) => `
      <button class="topic-preview-card" type="button" data-topic-practice="${topic.id}">
        <span class="num">${String(index + 1).padStart(2, "0")}</span>
        <span>
          <strong>${escapeHtml(topic.title)}</strong>
          <small>${escapeHtml(topic.domain)} · ${escapeHtml(topic.badge)}</small>
        </span>
        <span aria-hidden="true">→</span>
      </button>
    `).join("");
  }

  function renderTopics() {
    const filtered = topicFilter === "全部" ? TOPICS : TOPICS.filter((topic) => topic.domain === topicFilter);
    $("#topicList").innerHTML = filtered.map((topic) => {
      const topicQuestions = QUESTIONS.filter((question) => question.topicId === topic.id);
      return `
        <details class="topic-card">
          <summary>
            <span class="topic-domain">${escapeHtml(topic.domain)}</span>
            <span>
              <h2>${escapeHtml(topic.title)}</h2>
              <small>${escapeHtml(topic.source)} · ${topicQuestions.length} 题</small>
            </span>
            <span aria-hidden="true">＋</span>
          </summary>
          <div class="topic-detail">
            <p>${escapeHtml(topic.summary)}</p>
            <ul class="rule-list">
              ${topic.rules.map((rule) => `<li>${escapeHtml(rule)}</li>`).join("")}
            </ul>
            <div class="topic-detail-actions">
              <button class="primary-btn" type="button" data-topic-practice="${topic.id}">专项练习 ${topicQuestions.length} 题</button>
              <button class="secondary-btn" type="button" data-topic-bookmark="${topic.id}">只练收藏</button>
            </div>
          </div>
        </details>
      `;
    }).join("");
  }

  function renderPracticeControls() {
    const domain = $("#domainSelect").value;
    const available = domain === "全部" ? TOPICS : TOPICS.filter((topic) => topic.domain === domain);
    const previous = $("#topicSelect").value;
    $("#topicSelect").innerHTML = [
      '<option value="全部">全部必考考点</option>',
      ...available.map((topic) => `<option value="${topic.id}">${escapeHtml(topic.title)}</option>`)
    ].join("");
    if (available.some((topic) => topic.id === previous)) $("#topicSelect").value = previous;
  }

  function buildPracticeItems(type, options = {}) {
    if (type === "daily") return dailyQuestions();
    if (type === "random20") return shuffle(QUESTIONS).slice(0, 20);
    if (type === "general") return shuffle(QUESTIONS.filter((question) => topicById.get(question.topicId).domain === "总则")).slice(0, 20);
    if (type === "special") return shuffle(QUESTIONS.filter((question) => topicById.get(question.topicId).domain === "分则")).slice(0, 20);
    if (type === "wrong") return getWrongIds().map((id) => questionById.get(id));
    if (type === "bookmarks") return shuffle(state.bookmarks.map((id) => questionById.get(id)).filter(Boolean));
    if (type === "topic") {
      return shuffle(QUESTIONS.filter((question) => question.topicId === options.topicId));
    }
    if (type === "topic-bookmarks") {
      return state.bookmarks
        .map((id) => questionById.get(id))
        .filter((question) => question && question.topicId === options.topicId);
    }
    if (type === "custom") {
      let filtered = QUESTIONS.filter((question) => {
        const topic = topicById.get(question.topicId);
        const domainMatches = options.domain === "全部" || topic.domain === options.domain;
        const topicMatches = options.topicId === "全部" || question.topicId === options.topicId;
        return domainMatches && topicMatches;
      });
      filtered = shuffle(filtered);
      return filtered.slice(0, Math.min(Number(options.count || 20), filtered.length));
    }
    return [];
  }

  function startPractice(type, options = {}) {
    const items = buildPracticeItems(type, options);
    if (!items.length) {
      if (type === "wrong") showToast("当前没有错题，先完成一组练习吧");
      else if (type === "bookmarks") showToast("收藏夹还是空的，答题时可点“收藏”");
      else if (type === "topic-bookmarks") showToast("这个考点下还没有收藏题");
      else showToast("当前范围没有可练习的题目");
      return;
    }
    lastPractice = { type, options };
    quiz = {
      items,
      index: 0,
      answered: 0,
      correct: 0,
      wrong: 0,
      sessionBookmarks: new Set(),
      locked: false
    };
    $("#quizResult").hidden = true;
    $("#quizCard").hidden = false;
    navigate("quiz");
    renderQuestion();
  }

  function currentQuestion() {
    return quiz ? quiz.items[quiz.index] : null;
  }

  function renderQuestion() {
    if (!quiz || !currentQuestion()) return;
    const question = currentQuestion();
    const topic = topicById.get(question.topicId);
    quiz.locked = false;
    $("#bookmarkCurrentBtn").hidden = false;
    $("#quizProgressLabel").textContent = `${quiz.index + 1} / ${quiz.items.length}`;
    $("#quizProgressBar").style.width = `${((quiz.index + 1) / quiz.items.length) * 100}%`;
    $("#quizTopic").textContent = topic.title;
    $("#quizType").textContent = question.type === "judge" ? "判断题" : "单选题";
    $("#quizStem").textContent = question.prompt;
    $("#optionList").innerHTML = question.options.map((option, index) => `
      <button class="option-btn" type="button" data-option="${index}">
        <span class="option-letter">${String.fromCharCode(65 + index)}</span>
        <span>${escapeHtml(option)}</span>
      </button>
    `).join("");
    $("#feedback").hidden = true;
    $("#nextQuestionBtn").hidden = true;
    $("#nextQuestionBtn").textContent = quiz.index === quiz.items.length - 1 ? "查看结果 →" : "下一题 →";
    updateBookmarkButton();
  }

  function updateBookmarkButton() {
    const question = currentQuestion();
    if (!question) return;
    const bookmarked = state.bookmarks.includes(question.id);
    const button = $("#bookmarkCurrentBtn");
    button.setAttribute("aria-pressed", String(bookmarked));
    button.textContent = bookmarked ? "★ 已收藏" : "☆ 收藏";
  }

  function answerQuestion(selectedIndex) {
    if (!quiz || quiz.locked) return;
    const question = currentQuestion();
    const correct = selectedIndex === question.answer;
    quiz.locked = true;
    quiz.answered += 1;
    if (correct) quiz.correct += 1;
    else quiz.wrong += 1;

    $$(".option-btn", $("#optionList")).forEach((button, index) => {
      button.disabled = true;
      if (index === question.answer) button.classList.add("is-correct");
      if (index === selectedIndex && !correct) button.classList.add("is-wrong");
    });

    const previous = state.records[question.id] || {
      attempts: 0,
      correctCount: 0,
      wrongCount: 0
    };
    state.records[question.id] = {
      attempts: Number(previous.attempts || 0) + 1,
      correctCount: Number(previous.correctCount || 0) + (correct ? 1 : 0),
      wrongCount: Number(previous.wrongCount || 0) + (correct ? 0 : 1),
      lastCorrect: correct,
      lastAt: Date.now()
    };
    state.history.push({ id: question.id, correct, at: Date.now() });
    state.history = state.history.slice(-1500);
    saveState();

    const feedback = $("#feedback");
    feedback.hidden = false;
    const feedbackTitle = $("#feedbackTitle");
    feedbackTitle.textContent = correct ? "判断正确" : "这一步需要修正";
    feedbackTitle.className = `feedback-title ${correct ? "correct" : "wrong"}`;
    $("#feedbackExplanation").textContent = question.explanation;
    $("#feedbackKey").textContent = question.key;
    $("#nextQuestionBtn").hidden = false;
    feedback.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function nextQuestion() {
    if (!quiz) return;
    if (quiz.index >= quiz.items.length - 1) {
      showQuizResult();
      return;
    }
    quiz.index += 1;
    renderQuestion();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showQuizResult() {
    $("#quizCard").hidden = true;
    $("#quizResult").hidden = false;
    $("#bookmarkCurrentBtn").hidden = true;
    $("#quizProgressBar").style.width = "100%";
    $("#quizProgressLabel").textContent = `${quiz.items.length} / ${quiz.items.length}`;
    $("#resultScore").textContent = `${quiz.correct} / ${quiz.answered}`;
    const accuracy = quiz.answered ? Math.round((quiz.correct / quiz.answered) * 100) : 0;
    $("#resultAccuracy").textContent = `${accuracy}%`;
    $("#resultWrong").textContent = String(quiz.wrong);
    $("#resultBookmarked").textContent = String(quiz.sessionBookmarks.size);
    $("#resultSummary").textContent = accuracy >= 85
      ? "判断框架已经比较稳，建议回看错题后再做一次随机组。"
      : accuracy >= 60
        ? "主干已建立，错题多集中在细节区分，建议逐题阅读判断抓手。"
        : "先回看考点速览，再用错题重练建立最小判断框架。";
    $("#reviewWrongNowBtn").disabled = quiz.wrong === 0;
  }

  function toggleBookmark() {
    const question = currentQuestion();
    if (!question) return;
    const index = state.bookmarks.indexOf(question.id);
    if (index >= 0) {
      state.bookmarks.splice(index, 1);
      showToast("已取消收藏");
    } else {
      state.bookmarks.push(question.id);
      quiz.sessionBookmarks.add(question.id);
      showToast("已加入收藏，可在复习页重练");
    }
    saveState();
    updateBookmarkButton();
  }

  function renderReview() {
    const wrongIds = getWrongIds();
    $("#wrongTotal").textContent = String(wrongIds.length);
    $("#bookmarkTotal").textContent = String(state.bookmarks.length);
    const ids = reviewTab === "wrong" ? wrongIds : state.bookmarks;
    if (!ids.length) {
      $("#reviewList").innerHTML = `<div class="empty-state">${reviewTab === "wrong" ? "当前没有错题。保持这个状态。" : "还没有收藏题目，答题时可随时收藏重点。"}</div>`;
      return;
    }
    $("#reviewList").innerHTML = ids.map((id) => {
      const question = questionById.get(id);
      const topic = topicById.get(question.topicId);
      const meta = reviewTab === "wrong"
        ? `上次答错 · 累计错 ${state.records[id]?.wrongCount || 1} 次`
        : `${topic.domain} · ${topic.title}`;
      return `
        <article class="review-item">
          <div>
            <strong>${escapeHtml(question.prompt)}</strong>
            <small>${escapeHtml(meta)}</small>
          </div>
          <div>
            <button type="button" data-review-practice="${question.id}">重做</button>
            ${reviewTab === "bookmarks" ? `<button type="button" data-remove-bookmark="${question.id}">移除</button>` : ""}
          </div>
        </article>
      `;
    }).join("");
  }

  function renderProfile() {
    const summary = totals();
    const streak = studyStreak();
    $("#profileTotal").textContent = String(summary.attempts);
    $("#profileAccuracy").textContent = summary.accuracy === null ? "--" : `${summary.accuracy}%`;
    $("#profileAccuracyBar").style.width = `${summary.accuracy || 0}%`;
    $("#studyDays").textContent = String(streak);
    $("#coverageCount").textContent = String(summary.uniqueAnswered);
    const cover = $("#coverageCount").parentElement.querySelector("small");
    if (cover) cover.textContent = ` / ${QUESTIONS.length}`;
    $("#coverageBar").style.width = `${(summary.uniqueAnswered / QUESTIONS.length) * 100}%`;
    let advice = "建议先从任意 10 题开始。";
    if (summary.attempts > 0 && summary.accuracy < 60) advice = "先回看考点速览，再做错题重练。";
    else if (summary.attempts > 0 && summary.accuracy < 85) advice = "主干已建立，重点补齐错题中的细节区分。";
    else if (summary.attempts > 0) advice = "正确率稳定，可以尝试更大范围的随机练习。";
    $("#profileAdvice").textContent = advice;

    $("#domainBars").innerHTML = ["总则", "分则"].map((domain) => {
      const ids = QUESTIONS.filter((question) => topicById.get(question.topicId).domain === domain).map((question) => question.id);
      const seen = ids.filter((id) => state.records[id]).length;
      const rate = ids.length ? Math.round((seen / ids.length) * 100) : 0;
      return `
        <div class="domain-row">
          <span>${domain}</span>
          <div class="domain-track" aria-label="${domain}覆盖 ${rate}%"><i style="width:${rate}%"></i></div>
          <small>${seen}/${ids.length}</small>
        </div>
      `;
    }).join("");
  }

  function resetData() {
    const confirmed = window.confirm("确定清除本机上的作答记录、错题和收藏吗？此操作不可撤销。");
    if (!confirmed) return;
    state.records = {};
    state.bookmarks = [];
    state.history = [];
    saveState();
    renderProfile();
    showToast("学习数据已清除");
  }

  function quitQuiz() {
    if (!quiz || quiz.answered === 0 || window.confirm("确定退出当前练习吗？已答题目会保留记录。")) {
      navigate("practice");
    }
  }

  // Navigation and main actions.
  document.addEventListener("click", (event) => {
    const goButton = event.target.closest("[data-go]");
    if (goButton) {
      navigate(goButton.dataset.go);
      return;
    }

    const startButton = event.target.closest("[data-start]");
    if (startButton) {
      startPractice(startButton.dataset.start);
      return;
    }

    const topicPractice = event.target.closest("[data-topic-practice]");
    if (topicPractice) {
      startPractice("topic", { topicId: topicPractice.dataset.topicPractice });
      return;
    }

    const topicBookmark = event.target.closest("[data-topic-bookmark]");
    if (topicBookmark) {
      startPractice("topic-bookmarks", { topicId: topicBookmark.dataset.topicBookmark });
      return;
    }

    const optionButton = event.target.closest("[data-option]");
    if (optionButton) {
      answerQuestion(Number(optionButton.dataset.option));
      return;
    }

    const reviewPractice = event.target.closest("[data-review-practice]");
    if (reviewPractice) {
      quiz = {
        items: [questionById.get(reviewPractice.dataset.reviewPractice)],
        index: 0,
        answered: 0,
        correct: 0,
        wrong: 0,
        sessionBookmarks: new Set(),
        locked: false
      };
      lastPractice = { type: "single-review", options: { id: reviewPractice.dataset.reviewPractice } };
      $("#quizResult").hidden = true;
      $("#quizCard").hidden = false;
      navigate("quiz");
      renderQuestion();
      return;
    }

    const removeBookmark = event.target.closest("[data-remove-bookmark]");
    if (removeBookmark) {
      state.bookmarks = state.bookmarks.filter((id) => id !== removeBookmark.dataset.removeBookmark);
      saveState();
      renderReview();
      showToast("已从收藏夹移除");
    }
  });

  $("#topicFilters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-topic-filter]");
    if (!button) return;
    topicFilter = button.dataset.topicFilter;
    $$("[data-topic-filter]", $("#topicFilters")).forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", String(active));
    });
    renderTopics();
  });

  $("#reviewTabs").addEventListener("click", (event) => {
    const button = event.target.closest("[data-review-tab]");
    if (!button) return;
    reviewTab = button.dataset.reviewTab;
    $$("[data-review-tab]", $("#reviewTabs")).forEach((item) => item.classList.toggle("is-active", item === button));
    renderReview();
  });

  $("#domainSelect").addEventListener("change", renderPracticeControls);
  $("#customStartBtn").addEventListener("click", () => {
    startPractice("custom", {
      domain: $("#domainSelect").value,
      topicId: $("#topicSelect").value,
      count: $("#countSelect").value
    });
  });

  $("#nextQuestionBtn").addEventListener("click", nextQuestion);
  $("#bookmarkCurrentBtn").addEventListener("click", toggleBookmark);
  $("#quitQuizBtn").addEventListener("click", quitQuiz);
  $("#restartQuizBtn").addEventListener("click", () => {
    if (lastPractice.type === "single-review") {
      navigate("review");
    } else {
      startPractice(lastPractice.type, lastPractice.options);
    }
  });
  $("#reviewWrongNowBtn").addEventListener("click", () => startPractice("wrong"));
  $("#resetDataBtn").addEventListener("click", resetData);
  $("#themeToggle").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState();
    applyTheme();
  });

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    $("#installBtn").hidden = false;
  });

  $("#installBtn").addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $("#installBtn").hidden = true;
  });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js?v=2").catch(() => {});
    });
  }

  applyTheme();
  renderHome();
  renderTopics();
  renderPracticeControls();
  renderReview();
  renderProfile();
})();
