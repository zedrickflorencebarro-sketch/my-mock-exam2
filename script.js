
import { GoogleGenAI, Type } from "@google/genai";

// --- STATE ---
let questions = [];
let currentIndex = 0;
let answers = [];
let currentTopic = '';

// --- NAVIGATION ---
window.showScreen = (screenId) => {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(`screen-${screenId}`).classList.add('active');
};

window.toggleShareModal = () => {
  const modal = document.getElementById('modal-install');
  modal.classList.toggle('hidden');
  modal.classList.toggle('flex');
};

// --- AI LOGIC ---
async function generateQuestions(payload) {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const model = 'gemini-3-flash-preview';

  const parts = [];
  let prompt = `Act as an elite professor. Create exactly 5 high-quality MCQs for a mock exam. Provide exactly 4 options per question. Include an "explanation" field for the answer.`;
  
  if (payload.image) {
    prompt += ` Base the questions strictly on this image.`;
    parts.push({ inlineData: { data: payload.image.split(',')[1], mimeType: 'image/jpeg' } });
  } else if (payload.pdfText) {
    prompt += ` Base the questions on this text: ${payload.pdfText.substring(0, 5000)}`;
  } else {
    prompt += ` Topic: "${payload.topic}".`;
  }
  
  parts.push({ text: prompt });

  try {
    const response = await ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: 4, maxItems: 4 },
              correctAnswerIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING }
            },
            required: ["id", "question", "options", "correctAnswerIndex", "explanation"]
          }
        }
      }
    });

    return JSON.parse(response.text);
  } catch (e) {
    console.error(e);
    alert("Connection error. Try again.");
    showScreen('home');
  }
}

// --- START EXAM ---
const initExam = async (payload) => {
  showScreen('generating');
  questions = await generateQuestions(payload);
  if (!questions) return;
  
  answers = new Array(questions.length).fill(-1);
  currentIndex = 0;
  renderQuestion();
  showScreen('exam');
};

window.generateFromTopic = () => {
  const topic = document.getElementById('topic-input').value;
  if (!topic) return alert("Enter a topic!");
  currentTopic = topic;
  initExam({ topic });
};

window.handleImage = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => initExam({ image: ev.target.result });
  reader.readAsDataURL(file);
};

window.handlePDF = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  // Simplified for mobile: we just use the name as the topic for now
  // Full PDF extraction requires worker setup which is tricky in pure script.js without Vite
  initExam({ topic: file.name, pdfText: "Analyze study notes" });
};

// --- EXAM UI ---
function renderQuestion() {
  const q = questions[currentIndex];
  document.getElementById('exam-question').innerText = q.question;
  document.getElementById('exam-counter').innerText = `${currentIndex + 1} / ${questions.length}`;
  document.getElementById('exam-progress').style.width = `${((currentIndex + 1) / questions.length) * 100}%`;
  
  const optionsContainer = document.getElementById('exam-options');
  optionsContainer.innerHTML = '';
  
  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = `w-full p-6 text-left rounded-[2rem] border-4 border-white bg-white shadow-sm font-bold text-lg ${answers[currentIndex] === i ? 'option-selected' : ''}`;
    btn.innerText = opt;
    btn.onclick = () => {
      answers[currentIndex] = i;
      renderQuestion();
    };
    optionsContainer.appendChild(btn);
  });

  document.getElementById('exam-back').style.visibility = currentIndex === 0 ? 'hidden' : 'visible';
  document.getElementById('exam-next').innerText = currentIndex === questions.length - 1 ? 'Finish' : 'Next';
  document.getElementById('exam-next').disabled = answers[currentIndex] === -1;
}

window.nextQuestion = () => {
  if (currentIndex < questions.length - 1) {
    currentIndex++;
    renderQuestion();
  } else {
    showResults();
  }
};

window.prevQuestion = () => {
  if (currentIndex > 0) {
    currentIndex--;
    renderQuestion();
  }
};

// --- RESULTS ---
function showResults() {
  const score = answers.reduce((acc, a, i) => a === questions[i].correctAnswerIndex ? acc + 1 : acc, 0);
  document.getElementById('result-score').innerText = `${score} / ${questions.length}`;
  document.getElementById('result-accuracy').innerText = `${Math.round((score / questions.length) * 100)}%`;
  
  const review = document.getElementById('results-review');
  review.innerHTML = '<h3 class="text-2xl font-black">Review</h3>';
  
  questions.forEach((q, i) => {
    const correct = answers[i] === q.correctAnswerIndex;
    const card = document.createElement('div');
    card.className = `p-8 rounded-[2.5rem] border-2 bg-white shadow-sm ${correct ? 'border-emerald-100' : 'border-red-100'}`;
    card.innerHTML = `
      <div class="flex items-start gap-4 mb-4">
        <div class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-1 ${correct ? 'bg-emerald-500' : 'bg-red-500'} text-white">
          ${correct ? '✓' : '✕'}
        </div>
        <h4 class="text-xl font-black text-slate-900 leading-tight">${q.question}</h4>
      </div>
      <div class="pl-10 p-6 bg-slate-50 rounded-3xl border-l-4 border-indigo-500">
        <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Tutor Insight</p>
        <p class="text-slate-600 font-medium italic text-sm">"${q.explanation}"</p>
      </div>
    `;
    review.appendChild(card);
  });
  
  showScreen('results');
}

window.shareLink = async () => {
  const url = window.location.href;
  if (navigator.share) {
    await navigator.share({ title: 'StudyMock AI', url });
  } else {
    await navigator.clipboard.writeText(url);
    alert("App link copied! Send it to your group chats.");
  }
};
