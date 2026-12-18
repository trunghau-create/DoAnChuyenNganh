document.addEventListener("DOMContentLoaded", function () {
    const API_URL = "http://localhost:3000/api/quiz/generate";

    const setupView = document.getElementById("quizSetupView");
    const playView = document.getElementById("quizPlayView");
    const resultView = document.getElementById("quizResultView");

    const setupForm = document.getElementById("quizSetupForm");
    const sourceSelect = document.getElementById("quizSourceSelect");
    const topicInput = document.getElementById("quizTopicInput");
    const countSelect = document.getElementById("quizCountSelect");
    const difficultySelect = document.getElementById("quizDifficultySelect");
    const generateBtn = document.getElementById("generateQuizBtn");
    const quickDemoBtn = document.getElementById("quickDemoQuizBtn");

    const weakTopicsBox = document.getElementById("weakTopicsBox");
    const weakTopicsList = document.getElementById("weakTopicsList");

    const exitQuizBtn = document.getElementById("exitQuizBtn");
    const playProgressFill = document.getElementById("playProgressFill");
    const playCounter = document.getElementById("playCounter");
    const playTimer = document.getElementById("playTimer");
    const playQuizTitle = document.getElementById("playQuizTitle");
    const playComboTag = document.getElementById("playComboTag");
    const playQuestionText = document.getElementById("playQuestionText");
    const playOptionsGrid = document.getElementById("playOptionsGrid");
    const playFeedbackBar = document.getElementById("playFeedbackBar");
    const feedbackStatusText = document.getElementById("feedbackStatusText");
    const feedbackExplainText = document.getElementById("feedbackExplainText");
    const feedbackCitation = document.getElementById("feedbackCitation");
    const checkAnswerBtn = document.getElementById("checkAnswerBtn");
    const nextQuestionBtn = document.getElementById("nextQuestionBtn");

    const resultEmoji = document.getElementById("resultEmoji");
    const resultHeadline = document.getElementById("resultHeadline");
    const resultSubtitle = document.getElementById("resultSubtitle");
    const resultScoreValue = document.getElementById("resultScoreValue");
    const resultCorrectValue = document.getElementById("resultCorrectValue");
    const resultTimeValue = document.getElementById("resultTimeValue");
    const resultRewardValue = document.getElementById("resultRewardValue");
    const resultReviewList = document.getElementById("resultReviewList");
    const retryQuizBtn = document.getElementById("retryQuizBtn");

    const DEMO_QUIZ = {
        title: "Kiến thức nền tảng về AI & Hệ thống RAG",
        topic: "Nền tảng AI & RAG",
        difficulty: "medium",
        questions: [
            {
                question: "RAG (Retrieval-Augmented Generation) giúp cải thiện câu trả lời AI bằng cách nào?",
                options: [
                    "Truy xuất các đoạn tài liệu liên quan làm căn cứ trước khi sinh câu trả lời",
                    "Tăng kích thước phông chữ trên giao diện người dùng",
                    "Xóa bỏ hoàn toàn cơ sở dữ liệu quan hệ",
                    "Chỉ cho phép trả lời bằng tiếng Anh"
                ],
                correct_index: 0,
                explanation: "RAG tìm các đoạn văn bản liên quan nhất từ nguồn dữ liệu và đưa vào ngữ cảnh để AI trả lời bám sát bằng chứng.",
                chunk_id: "C1",
                quote: "RAG kết hợp bước truy xuất nguồn thực tế với mô hình sinh ngôn ngữ nhằm giảm thiểu ảo giác."
            },
            {
                question: "Vì sao cần chia tài liệu lớn thành nhiều đoạn nhỏ (Chunking) có phần chồng lấn (Overlap)?",
                options: [
                    "Để làm tệp nặng hơn khi lưu trên ổ cứng",
                    "Để tìm kiếm chính xác hơn và tránh bị đứt ngữ cảnh ở ranh giới giữa hai đoạn",
                    "Để ẩn nội dung khỏi người dùng",
                    "Để không cần mã hóa mật khẩu"
                ],
                correct_index: 1,
                explanation: "Overlap giữ lại một phần câu ở đoạn trước giúp ý nghĩa liền mạch không bị cắt ngang.",
                chunk_id: "C2",
                quote: "Nên có phần chồng lấn giữa các chunk để tránh mất ngữ cảnh khi chia đoạn."
            },
            {
                question: "Trong cơ chế kiểm chứng Zero-Trust, ai là bên quyết định nhận định có đủ căn cứ hay không?",
                options: [
                    "Để mô hình AI tự chấm điểm 99% cho câu trả lời của chính nó",
                    "Backend đối chiếu trực tiếp câu trích dẫn với đoạn văn bản gốc đã truy xuất",
                    "Chọn ngẫu nhiên một trạng thái",
                    "Không cần đối chiếu nguồn"
                ],
                correct_index: 1,
                explanation: "Không để AI tự xác nhận chính mình; tầng kiểm chứng ở Backend phải đối chiếu độc lập với dữ liệu gốc.",
                chunk_id: "C3",
                quote: "Việc kiểm chứng phải dựa trên đối chiếu với nguồn dữ liệu thực tế đã truy xuất."
            },
            {
                question: "Thuật toán lặp lại ngắt quãng (Spaced Repetition - SM-2) có mục tiêu chính là gì?",
                options: [
                    "Lập lịch ôn lại các kiến thức yếu đúng thời điểm trước khi người học quên",
                    "Bắt người học đọc lại toàn bộ sách mỗi ngày",
                    "Tự động xóa lịch sử bài làm cũ",
                    "Thay đổi màu nền giao diện"
                ],
                correct_index: 0,
                explanation: "SM-2 điều chỉnh khoảng cách ngày ôn dựa trên mức độ thành thạo của từng chủ đề.",
                chunk_id: "C4",
                quote: "Theo dõi mức độ ghi nhớ và lặp lại kiến thức theo lịch tối ưu."
            },
            {
                question: "Khi không tìm thấy bằng chứng trong tài liệu ở Chế độ Tài liệu, hệ thống chuẩn phải làm gì?",
                options: [
                    "Tự bịa số trang để câu trả lời trông chuyên nghiệp hơn",
                    "Âm thầm lấy thông tin ngoài Internet mà không báo",
                    "Thông báo rõ là thiếu căn cứ / không có trong tài liệu",
                    "Tắt trình duyệt của người dùng"
                ],
                correct_index: 2,
                explanation: "Nguyên tắc Learn with Evidence yêu cầu minh bạch trạng thái thiếu căn cứ và không tạo trích dẫn giả.",
                chunk_id: "C5",
                quote: "Nếu không tìm thấy thông tin, hệ thống phải thông báo thiếu dữ liệu và không tạo trích dẫn giả."
            }
        ]
    };

    let documents = JSON.parse(localStorage.getItem("uploadedDocuments") || "[]");
    let selectedDocument = JSON.parse(localStorage.getItem("selectedDocument") || "null");

    let activeQuiz = null;
    let currentIdx = 0;
    let selectedOptionIdx = null;
    let isChecked = false;
    let correctCount = 0;
    let combo = 0;
    let userRecords = [];
    let startTimestamp = 0;
    let timerInterval = null;

    function formatTime(sec) {
        const m = String(Math.floor(sec / 60)).padStart(2, "0");
        const s = String(sec % 60).padStart(2, "0");
        return `${m}:${s}`;
    }

    function notify(msg) {
        if (window.AILearningStore && window.AILearningStore.showToast) {
            window.AILearningStore.showToast(msg);
        }
    }

    function populateSources() {
        sourceSelect.innerHTML = "";

        const openOpt = document.createElement("option");
        openOpt.value = "topic";
        openOpt.textContent = "🌐 Tạo theo chủ đề tự do";
        sourceSelect.appendChild(openOpt);

        documents.forEach(function (doc, idx) {
            const opt = document.createElement("option");
            opt.value = "doc:" + idx;
            opt.textContent = "📄 " + doc.originalName;
            if (selectedDocument && selectedDocument.originalName === doc.originalName) {
                opt.selected = true;
            }
            sourceSelect.appendChild(opt);
        });
    }

    function renderWeakTopics() {
        const stats = JSON.parse(localStorage.getItem("knowledgeStats") || "{}");
        const weakList = Object.keys(stats)
            .map(function (topic) {
                const item = stats[topic];
                const total = (item.correct || 0) + (item.incorrect || 0);
                const acc = total > 0 ? Math.round((item.correct / total) * 100) : 0;
                return { topic, acc, total };
            })
            .filter(function (x) {
                return x.total > 0 && x.acc < 80;
            })
            .sort(function (a, b) {
                return a.acc - b.acc;
            });

        if (weakList.length === 0) {
            weakTopicsBox.hidden = true;
            return;
        }

        weakTopicsBox.hidden = false;
        weakTopicsList.innerHTML = "";

        weakList.slice(0, 6).forEach(function (item) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "weak-topic-btn";
            btn.textContent = `${item.topic} (${item.acc}%)`;
            btn.addEventListener("click", function () {
                topicInput.value = item.topic;
                topicInput.focus();
            });
            weakTopicsList.appendChild(btn);
        });
    }

    function updateSM2Knowledge(topic, isCorrect) {
        const key = "knowledgeStats";
        const stats = JSON.parse(localStorage.getItem(key) || "{}");
        const name = topic || "Kiến thức chung";

        const cur = stats[name] || {
            correct: 0,
            incorrect: 0,
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0
        };

        const quality = isCorrect ? 5 : 2;
        if (isCorrect) {
            cur.correct += 1;
            cur.repetitions += 1;
            if (cur.repetitions === 1) cur.intervalDays = 1;
            else if (cur.repetitions === 2) cur.intervalDays = 3;
            else cur.intervalDays = Math.round(cur.intervalDays * cur.easeFactor);
        } else {
            cur.incorrect += 1;
            cur.repetitions = 0;
            cur.intervalDays = 1;
        }

        cur.easeFactor = Math.max(
            1.3,
            Number((cur.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2))
        );

        const nextDate = new Date();
        nextDate.setDate(nextDate.getDate() + cur.intervalDays);
        cur.nextReviewAt = nextDate.toISOString();
        cur.lastReviewed = new Date().toISOString();

        stats[name] = cur;
        localStorage.setItem(key, JSON.stringify(stats));
    }

    function showView(viewName) {
        setupView.hidden = viewName !== "setup";
        playView.hidden = viewName !== "play";
        resultView.hidden = viewName !== "result";
    }

    function startQuiz(quizData) {
        activeQuiz = quizData;
        currentIdx = 0;
        correctCount = 0;
        combo = 0;
        userRecords = [];
        startTimestamp = Date.now();

        playQuizTitle.textContent = activeQuiz.title || "Bài kiểm tra";
        playComboTag.hidden = true;

        clearInterval(timerInterval);
        playTimer.textContent = "00:00";
        timerInterval = setInterval(function () {
            const elapsed = Math.floor((Date.now() - startTimestamp) / 1000);
            playTimer.textContent = formatTime(elapsed);
        }, 1000);

        showView("play");
        renderCurrentQuestion();
    }

    function renderCurrentQuestion() {
        const total = activeQuiz.questions.length;
        const q = activeQuiz.questions[currentIdx];

        selectedOptionIdx = null;
        isChecked = false;

        playCounter.textContent = `${currentIdx + 1} / ${total}`;
        playProgressFill.style.width = `${Math.round((currentIdx / total) * 100)}%`;
        playQuestionText.textContent = q.question;

        playFeedbackBar.hidden = true;
        playFeedbackBar.className = "play-feedback-bar";
        checkAnswerBtn.hidden = false;
        checkAnswerBtn.disabled = true;
        nextQuestionBtn.hidden = true;

        playOptionsGrid.innerHTML = "";
        const letters = ["A", "B", "C", "D"];

        q.options.forEach(function (optText, idx) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "play-option-btn";

            const keySpan = document.createElement("span");
            keySpan.className = "option-key";
            keySpan.textContent = letters[idx] || String(idx + 1);

            const textSpan = document.createElement("span");
            textSpan.textContent = optText;

            btn.appendChild(keySpan);
            btn.appendChild(textSpan);

            btn.addEventListener("click", function () {
                if (isChecked) return;
                selectedOptionIdx = idx;
                playOptionsGrid.querySelectorAll(".play-option-btn").forEach(function (b) {
                    b.classList.remove("selected");
                });
                btn.classList.add("selected");
                checkAnswerBtn.disabled = false;
            });

            playOptionsGrid.appendChild(btn);
        });
    }

    function checkCurrentAnswer() {
        if (selectedOptionIdx === null || isChecked) return;
        isChecked = true;

        const q = activeQuiz.questions[currentIdx];
        const correctIdx = Number(q.correct_index);
        const isRight = selectedOptionIdx === correctIdx;

        const buttons = playOptionsGrid.querySelectorAll(".play-option-btn");
        buttons.forEach(function (btn, idx) {
            btn.disabled = true;
            if (idx === correctIdx) btn.classList.add("correct");
            if (idx === selectedOptionIdx && !isRight) btn.classList.add("wrong");
        });

        if (isRight) {
            correctCount += 1;
            combo += 1;
        } else {
            combo = 0;
        }

        if (combo >= 2) {
            playComboTag.hidden = false;
            playComboTag.textContent = `🔥 Combo x${combo}`;
        } else {
            playComboTag.hidden = true;
        }

        updateSM2Knowledge(activeQuiz.topic || activeQuiz.title, isRight);

        userRecords.push({
            question: q.question,
            pickedText: q.options[selectedOptionIdx],
            correctText: q.options[correctIdx],
            explanation: q.explanation || "",
            isRight
        });

        playFeedbackBar.hidden = false;
        playFeedbackBar.className = "play-feedback-bar " + (isRight ? "is-correct" : "is-wrong");
        feedbackStatusText.textContent = isRight ? "✅ Chính xác!" : "❌ Chưa chính xác";
        feedbackExplainText.textContent = q.explanation || "";

        if (q.quote || q.chunk_id) {
            feedbackCitation.hidden = false;
            feedbackCitation.textContent =
                (q.chunk_id ? `📄 Đoạn #${q.chunk_id}: ` : "📄 Căn cứ: ") +
                (q.quote ? `“${q.quote}”` : "");
        } else {
            feedbackCitation.hidden = true;
        }

        checkAnswerBtn.hidden = true;
        nextQuestionBtn.hidden = false;
        nextQuestionBtn.textContent =
            currentIdx + 1 === activeQuiz.questions.length ? "Xem kết quả →" : "Câu tiếp theo →";
    }

    function finishQuiz() {
        clearInterval(timerInterval);
        const total = activeQuiz.questions.length;
        const durationSec = Math.max(1, Math.floor((Date.now() - startTimestamp) / 1000));
        const percent = Math.round((correctCount / total) * 100);
        const score10 = Number(((correctCount / total) * 10).toFixed(1));

        playProgressFill.style.width = "100%";

        let rewardGranted = 0;
        if (percent >= 70 && window.AILearningStore) {
            const reward = window.AILearningStore.addStudyReward(
                30,
                `Hoàn thành Quiz (${percent}%)`
            );
            rewardGranted = reward.granted;
        }

        // Lưu lịch sử kết quả cho trang Thống kê
        const results = JSON.parse(localStorage.getItem("quizResults") || "[]");
        results.unshift({
            id: "quiz-" + Date.now(),
            title: activeQuiz.title || "Bài kiểm tra",
            topic: activeQuiz.topic || activeQuiz.title || "Kiến thức chung",
            score: score10,
            percent,
            correctCount,
            totalCount: total,
            difficulty: activeQuiz.difficulty || "medium",
            durationSec,
            completedAt: new Date().toISOString()
        });
        localStorage.setItem("quizResults", JSON.stringify(results));

        // Hiển thị màn hình kết quả
        resultEmoji.textContent = percent >= 80 ? "🏆" : percent >= 70 ? "🎉" : "📚";
        resultHeadline.textContent =
            percent >= 70 ? "Xuất sắc! Bạn đã vượt qua bài kiểm tra" : "Cần ôn tập thêm một chút!";
        resultSubtitle.textContent =
            percent >= 70
                ? "Chuỗi ngày học hôm nay đã được ghi nhận."
                : "Đạt từ 70% trở lên để nhận +30 EduCoins.";

        resultScoreValue.textContent = `${percent}%`;
        resultCorrectValue.textContent = `${correctCount}/${total}`;
        resultTimeValue.textContent = formatTime(durationSec);
        resultRewardValue.textContent = `+${rewardGranted} 🪙`;

        resultReviewList.innerHTML = "";
        userRecords.forEach(function (rec, idx) {
            const item = document.createElement("div");
            item.className = "review-item" + (rec.isRight ? "" : " wrong");

            const h4 = document.createElement("h4");
            h4.textContent = `Câu ${idx + 1}: ${rec.question}`;

            const p1 = document.createElement("p");
            p1.textContent = rec.isRight
                ? `✅ Bạn chọn: ${rec.pickedText}`
                : `❌ Bạn chọn: ${rec.pickedText} • Đáp án đúng: ${rec.correctText}`;

            item.appendChild(h4);
            item.appendChild(p1);
            resultReviewList.appendChild(item);
        });

        renderWeakTopics();
        showView("result");
    }

    setupForm.addEventListener("submit", async function (e) {
        e.preventDefault();

        const srcVal = sourceSelect.value;
        const topic = topicInput.value.trim();
        const count = Number(countSelect.value) || 5;
        const difficulty = difficultySelect.value || "medium";

        let docPayload = null;
        if (srcVal.startsWith("doc:")) {
            const idx = Number(srcVal.split(":")[1]);
            docPayload = documents[idx] || null;
        }

        generateBtn.disabled = true;
        generateBtn.textContent = "⏳ AI đang sinh câu hỏi...";

        try {
            const response = await fetch(API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    documentName: docPayload ? docPayload.originalName : "",
                    documentText: docPayload ? docPayload.text : "",
                    chunks: docPayload ? docPayload.chunks : [],
                    topic: topic || (docPayload ? docPayload.originalName : "Kiến thức CNTT"),
                    count,
                    difficulty
                })
            });

            const data = await response.json();
            if (!response.ok || !data.quiz || !Array.isArray(data.quiz.questions)) {
                throw new Error(data.error || data.message || "Không thể tạo bài Quiz.");
            }

            startQuiz(data.quiz);
        } catch (error) {
            console.error("Quiz generate error:", error);
            notify(error.message || "Chưa kết nối backend — chuyển sang bộ đề mẫu.");
            startQuiz(DEMO_QUIZ);
        } finally {
            generateBtn.disabled = false;
            generateBtn.textContent = "✨ Tạo bài Quiz bằng AI";
        }
    });

    quickDemoBtn.addEventListener("click", function () {
        startQuiz(DEMO_QUIZ);
    });

    checkAnswerBtn.addEventListener("click", checkCurrentAnswer);

    nextQuestionBtn.addEventListener("click", function () {
        if (currentIdx + 1 < activeQuiz.questions.length) {
            currentIdx += 1;
            renderCurrentQuestion();
        } else {
            finishQuiz();
        }
    });

    exitQuizBtn.addEventListener("click", function () {
        clearInterval(timerInterval);
        showView("setup");
    });

    retryQuizBtn.addEventListener("click", function () {
        showView("setup");
    });

    populateSources();
    renderWeakTopics();
});