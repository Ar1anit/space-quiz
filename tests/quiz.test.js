// Run in the quiz page's browser console:
// await import("./tests/quiz.test.js").then(({ runQuizTests }) => runQuizTests())
export async function runQuizTests() {
  const response = await fetch("./index.html");
  if (!response.ok) throw new Error(`Could not load quiz: ${response.status}`);
  const html = await response.text();
  const frame = document.createElement("iframe");
  frame.hidden = true;
  document.body.append(frame);
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const load = async (random) => {
    const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
    frame.srcdoc = html.replace("<head>", `<head><script>
      window.randomCalls = 0;
      Math.random = () => { window.randomCalls++; return ${random}; };
    </script>`);
    await loaded;
  };

  try {
    await load(0);
    const win = frame.contentWindow;
    const bank = win.eval("JSON.parse(JSON.stringify(questions))");
    const originalBank = JSON.stringify(bank);
    const byQuestion = new Map(bank.map((item) => [item.question, item]));
    const firstQuestions = [];
    const orders = [];
    for (const [attempt, targetScore] of [10, 5, 0].entries()) {
      const doc = frame.contentDocument;
      const get = (selector) => doc.querySelector(selector);
      if (attempt > 0) {
        win.Math.random = () => { win.randomCalls++; return attempt === 1 ? 0.999999 : 0.5; };
        get("#restart").click();
      }
      const order = [];
      assert(!get("#quiz").hidden && get("#result").hidden, "Attempt should show quiz, not results");
      for (let index = 0; index < bank.length; index++) {
        const question = get("#question").textContent;
        const item = byQuestion.get(question);
        assert(item, `Unknown question: ${question}`);
        order.push(question);
        if (index === 0) firstQuestions.push(question);
        const buttons = [...doc.querySelectorAll("#answers button")];
        assert(JSON.stringify(buttons.map((button) => button.lastElementChild.textContent)) ===
          JSON.stringify(item.answers), "Answers must stay matched to their question");
        assert(get("#question-count").textContent === `Question ${index + 1} of ${bank.length}`,
          "Question counter must be accurate");
        assert(get("#score").textContent === `\u2726 ${Math.min(index, targetScore)} correct`,
          "Score must be accurate before answering");
        assert(Number(get(".progress").getAttribute("aria-valuenow")) === index,
          "Progress must match completed questions");
        assert(get(".progress-fill").style.transform === `scaleX(${index / bank.length})`,
          "Progress bar must match completed questions");
        assert(get("#feedback").hidden && get("#next").hidden, "Question should start unanswered");
        const correct = index < targetScore;
        const chosen = correct ? item.correct : (item.correct + 1) % item.answers.length;
        buttons[chosen].click();
        buttons[chosen].click();
        win.selectAnswer(chosen);
        assert(buttons.every((button) => button.disabled), "Answers should lock after selection");
        assert(buttons[item.correct].classList.contains("correct"), "Correct answer must stay matched");
        assert(correct || buttons[chosen].classList.contains("wrong"), "Wrong answer should be marked");
        assert(get("#feedback p").textContent === item.fact, "Explanation must stay matched");
        assert(!get("#feedback").hidden && !get("#next").hidden, "Answer should reveal feedback and next");
        assert(get("#feedback").classList.contains(correct ? "success" : "error"),
          "Feedback should match correctness");
        assert(get("#score").textContent === `\u2726 ${Math.min(index + 1, targetScore)} correct`,
          "Repeated answers must not change the score");
        assert(Number(get(".progress").getAttribute("aria-valuenow")) === index + 1,
          "Answer should advance progress once");
        assert(get(".progress-fill").style.transform === `scaleX(${(index + 1) / bank.length})`,
          "Answer should advance the progress bar");
        assert(get("#next").textContent.includes(index === bank.length - 1 ? "See results" : "Next question"),
          "Next button should match position");
        get("#next").click();
      }
      assert(new Set(order).size === bank.length, "Every question must appear exactly once");
      assert(JSON.stringify([...order].sort()) === JSON.stringify([...byQuestion.keys()].sort()),
        "Attempt must include the complete question bank");
      assert(get("#quiz").hidden && !get("#result").hidden, "Finishing should show results");
      assert(get("#result-score").textContent === `${targetScore} / ${bank.length} correct`,
        "Final score must be accurate");
      assert(get("#result-title").textContent ===
        ["Out of this world!", "Stellar work!", "Your journey is just beginning!"][attempt],
        "Result title must match score");
      assert(win.eval("JSON.stringify(questions)") === originalBank, "Shuffle must not mutate the bank");
      assert(win.randomCalls === (attempt + 1) * (bank.length - 1), "Shuffle only once per attempt");
      orders.push(order);
    }
    assert(orders[0].join() !== bank.map((item) => item.question).join(), "Initial load must shuffle");
    assert(firstQuestions[0] !== firstQuestions[1], "Play again must use a fresh shuffle");
    await load(0.999999);
    assert(frame.contentDocument.querySelector("#question").textContent === bank[0].question,
      "A fresh page load must run a new shuffle");
    return { passed: true, attempts: 3, questionsChecked: bank.length * 3, freshLoadChecked: true };
  } finally {
    frame.remove();
  }
}
