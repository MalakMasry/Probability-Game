const SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbz0juH-0zdTSYUty9yoAAmna6fNJSbHwcr3ujTxF6j1dBxPGcgNfifMPwdP0bEUO4pq3Q/exec";

// Grid positions (row/col in a 3x3 CSS grid) for each die face
const PIP_LAYOUTS = {
  1: [[2, 2]],
  2: [[1, 3], [3, 1]],
  3: [[1, 3], [2, 2], [3, 1]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]]
};

const FAIR_PAYOUTS = { 0: -1, 1: 1, 2: 3, 3: 5 };

let chosenNumber = null;
let isRolling = false;
let rounds = 0;
let totalGain = 0;

const numButtons = document.querySelectorAll(".num-btn");
const diceEls = [
  document.getElementById("die1"),
  document.getElementById("die2"),
  document.getElementById("die3")
];
const rollBtn = document.getElementById("rollBtn");
const resultBox = document.getElementById("resultBox");
const resultHeadline = document.getElementById("resultHeadline");
const resultDetail = document.getElementById("resultDetail");
const syncStatus = document.getElementById("syncStatus");
const statRounds = document.getElementById("statRounds");
const statTotal = document.getElementById("statTotal");
const statAvg = document.getElementById("statAvg");

function renderDie(el, value, matched = false) {
  el.innerHTML = "";
  el.dataset.value = value;
  el.classList.toggle("matched", matched);

  PIP_LAYOUTS[value].forEach(([row, col]) => {
    const pip = document.createElement("span");
    pip.className = "pip";
    pip.style.gridRow = row;
    pip.style.gridColumn = col;
    el.appendChild(pip);
  });
}

// Initial die faces
diceEls.forEach((el, idx) => renderDie(el, idx + 1));

numButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (isRolling) return;
    numButtons.forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    chosenNumber = Number(btn.dataset.num);
    rollBtn.disabled = false;
    rollBtn.textContent = `Roll 3 Dice (Betting on ${chosenNumber})`;
  });
});

function randomDie() {
  return Math.floor(Math.random() * 6) + 1;
}

async function sendToSheet(payload) {
  // Using text/plain avoids CORS preflight issues with Google Apps Script
  await fetch(SCRIPT_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
}

rollBtn.addEventListener("click", async () => {
  if (!chosenNumber || isRolling) return;

  isRolling = true;
  rollBtn.disabled = true;
  rollBtn.textContent = "Rolling...";
  resultBox.classList.add("hidden");
  diceEls.forEach((el) => {
    el.classList.remove("matched");
    el.classList.add("rolling");
  });

  // Short tumble animation before revealing final dice
  const flickerInterval = setInterval(() => {
    diceEls.forEach((el) => renderDie(el, randomDie()));
  }, 80);

  await new Promise((resolve) => setTimeout(resolve, 550));
  clearInterval(flickerInterval);

  const rolls = [randomDie(), randomDie(), randomDie()];
  const matches = rolls.filter((d) => d === chosenNumber).length;
  const originalGain = matches === 0 ? -1 : matches;
  const fairGain = FAIR_PAYOUTS[matches];

  diceEls.forEach((el, idx) => {
    el.classList.remove("rolling");
    renderDie(el, rolls[idx], rolls[idx] === chosenNumber);
  });

  // Update personal session stats
  rounds += 1;
  totalGain += originalGain;
  statRounds.textContent = rounds;
  statTotal.textContent = totalGain > 0 ? `+${totalGain}` : totalGain;
  statAvg.textContent = (totalGain / rounds).toFixed(2);

  // Show round result
  resultBox.classList.remove("hidden", "win", "loss");
  if (matches === 0) {
    resultBox.classList.add("loss");
    resultHeadline.textContent = "No match (−1 pt)";
  } else {
    resultBox.classList.add("win");
    resultHeadline.textContent = `${matches} match${matches > 1 ? "es" : ""} (+${originalGain} pt${originalGain > 1 ? "s" : ""})`;
  }
  resultDetail.textContent = `You picked ${chosenNumber}. Fair payout (−1, +1, +3, +5): ${
    fairGain > 0 ? "+" + fairGain : fairGain
  } pt.`;
  syncStatus.textContent = "Saving roll...";

  try {
    await sendToSheet({
      chosenNumber,
      die1: rolls[0],
      die2: rolls[1],
      die3: rolls[2]
    });
    syncStatus.textContent = "Saved to live dataset ✓";
  } catch (err) {
    syncStatus.textContent = "Could not send roll — check connection.";
  }

  isRolling = false;
  rollBtn.disabled = false;
  rollBtn.textContent = `Roll Again (Betting on ${chosenNumber})`;
});