document.addEventListener("DOMContentLoaded", function () {
    const documentCountEl = document.getElementById("documentCount");
    const chunkTotalNoteEl = document.getElementById("chunkTotalNote");
    const chatCountEl = document.getElementById("chatCount");
    const averageScoreEl = document.getElementById("averageScore");
    const quizCountNoteEl = document.getElementById("quizCountNote");
    const streakStatValueEl = document.getElementById("streakStatValue");
    const coinStatNoteEl = document.getElementById("coinStatNote");

    const documentProgressEl = document.getElementById("documentProgress");
    const documentProgressTextEl = document.getElementById("documentProgressText");
    const quizProgressEl = document.getElementById("quizProgress");
    const quizProgressTextEl = document.getElementById("quizProgressText");
    const streakProgressEl = document.getElementById("streakProgress");
    const streakProgressTextEl = document.getElementById("streakProgressText");

    const masteryListEl = document.getElementById("masteryList");
    const recommendationsListEl = document.getElementById("recommendationsList");
    const activityListEl = document.getElementById("activityList");

    const documents = JSON.parse(localStorage.getItem("uploadedDocuments") || "[]");
    const quizResults = JSON.parse(localStorage.getItem("quizResults") || "[]");
    const knowledgeStats = JSON.parse(localStorage.getItem("knowledgeStats") || "{}");
    const chatCount = Number(localStorage.getItem("chatInteractionCount") || 0);
    const gamifyState = window.AILearningStore
        ? window.AILearningStore.getState()
        : { streak: 0, coins: 0, claimedVouchers: [] };

    // 1. CHỈ SỐ TỔNG QUAN (DỮ LIỆU THẬT)
    const totalChunks = documents.reduce(function (sum, doc) {
        return sum + (Array.isArray(doc.chunks) ? doc.chunks.length : 0);
    }, 0);

    documentCountEl.textContent = String(documents.length);
    chunkTotalNoteEl.textContent = `${totalChunks} đoạn văn bản`;
    chatCountEl.textContent = String(chatCount);

    if (quizResults.length > 0) {
        const totalScore = quizResults.reduce(function (sum, r) {
            return sum + Number(r.score || 0);
        }, 0);
        averageScoreEl.textContent = (totalScore / quizResults.length).toFixed(1) + " / 10";
    } else {
        averageScoreEl.textContent = "0.0";
    }
    quizCountNoteEl.textContent = `${quizResults.length} bài hoàn thành`;

    streakStatValueEl.textContent = `${gamifyState.streak || 0} ngày`;
    coinStatNoteEl.textContent = `${gamifyState.coins || 0} EduCoins`;

    // 2. THANH TIẾN ĐỘ MỤC TIÊU
    const docPct = Math.min(100, Math.round((documents.length / 5) * 100));
    const quizPct = Math.min(100, Math.round((quizResults.length / 5) * 100));
    const streakPct = Math.min(100, Math.round(((gamifyState.streak || 0) / 7) * 100));

    documentProgressEl.style.width = docPct + "%";
    documentProgressTextEl.textContent = docPct + "%";

    quizProgressEl.style.width = quizPct + "%";
    quizProgressTextEl.textContent = quizPct + "%";

    streakProgressEl.style.width = streakPct + "%";
    streakProgressTextEl.textContent = streakPct + "%";

    // 3. MỨC ĐỘ NẮM VỮNG & LỊCH ÔN TẬP SM-2
    const topics = Object.keys(knowledgeStats).map(function (name) {
        const item = knowledgeStats[name];
        const correct = Number(item.correct || 0);
        const incorrect = Number(item.incorrect || 0);
        const total = correct + incorrect;
        const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
        return {
            name,
            correct,
            incorrect,
            total,
            pct,
            intervalDays: item.intervalDays || 1,
            nextReviewAt: item.nextReviewAt || null
        };
    }).sort(function (a, b) {
        return a.pct - b.pct;
    });

    masteryListEl.innerHTML = "";

    if (topics.length === 0) {
        masteryListEl.innerHTML = `
            <div class="empty-activity">
                Chưa có dữ liệu phân tích chủ đề. Hoàn thành Micro-Check hoặc Quiz để hệ thống đánh giá năng lực.
            </div>
        `;
    } else {
        topics.forEach(function (t) {
            let levelCls = "weak";
            let badgeCls = "mastery-weak";
            let label = "Cần ôn tập lại";

            if (t.pct >= 80) {
                levelCls = "strong";
                badgeCls = "mastery-strong";
                label = "Tạm thời nắm vững";
            } else if (t.pct >= 50) {
                levelCls = "medium";
                badgeCls = "mastery-medium";
                label = "Cần luyện tập thêm";
            }

            const reviewDate = t.nextReviewAt
                ? new Date(t.nextReviewAt).toLocaleDateString("vi-VN")
                : "Hôm nay";

            const card = document.createElement("div");
            card.className = "mastery-item";
            card.innerHTML = `
                <div class="mastery-top">
                    <span class="mastery-name"></span>
                    <span class="mastery-badge ${badgeCls}">${label} • ${t.pct}%</span>
                </div>
                <div class="mastery-bar">
                    <div class="mastery-bar-fill ${levelCls}" style="width: ${t.pct}%;"></div>
                </div>
                <div class="mastery-meta">
                    <span>Đúng ${t.correct}/${t.total} câu</span>
                    <span>Lịch ôn SM-2: ${reviewDate} (chu kỳ ${t.intervalDays} ngày)</span>
                </div>
            `;
            card.querySelector(".mastery-name").textContent = t.name;
            masteryListEl.appendChild(card);
        });
    }

    // 4. ĐỀ XUẤT HỌC TẬP DỰA TRÊN DỮ LIỆU THẬT
    const recs = [];
    const weakTopics = topics.filter(function (t) { return t.pct < 50; });
    const midTopics = topics.filter(function (t) { return t.pct >= 50 && t.pct < 80; });

    if (weakTopics.length > 0) {
        recs.push({
            text: `Ôn tập gấp chủ đề "${weakTopics[0].name}" (${weakTopics[0].pct}% đúng)`,
            href: "quiz.html",
            cta: "Làm Quiz →"
        });
    } else if (midTopics.length > 0) {
        recs.push({
            text: `Luyện thêm chủ đề "${midTopics[0].name}" để đạt mức ≥ 80%`,
            href: "quiz.html",
            cta: "Luyện thêm →"
        });
    }

    if (documents.length === 0) {
        recs.push({
            text: "Tải lên tài liệu đầu tiên để bắt đầu tra cứu có bằng chứng",
            href: "documents.html",
            cta: "Tải ngay →"
        });
    }

    if ((gamifyState.coins || 0) >= 100) {
        recs.push({
            text: `Bạn đang có ${gamifyState.coins} EduCoins đủ điều kiện đổi mã ưu đãi`,
            href: "rewards.html",
            cta: "Đổi quà →"
        });
    }

    if (recs.length === 0) {
        recs.push({
            text: "Làm 1 bài Quiz hoặc hỏi Trợ lý AI để duy trì chuỗi học tập hôm nay",
            href: "chatbot.html",
            cta: "Học ngay →"
        });
    }

    recommendationsListEl.innerHTML = "";
    recs.slice(0, 3).forEach(function (r) {
        const div = document.createElement("div");
        div.className = "rec-item";

        const span = document.createElement("span");
        span.textContent = r.text;

        const link = document.createElement("a");
        link.href = r.href;
        link.textContent = r.cta;

        div.appendChild(span);
        div.appendChild(link);
        recommendationsListEl.appendChild(div);
    });

    // 5. HOẠT ĐỘNG GẦN ĐÂY
    const activities = [];

    quizResults.slice(0, 5).forEach(function (q) {
        activities.push({
            icon: "📝",
            title: `Hoàn thành Quiz: ${q.title || q.topic}`,
            meta: q.completedAt ? new Date(q.completedAt).toLocaleString("vi-VN") : "Gần đây",
            right: `${q.percent != null ? q.percent + "%" : q.score + "/10"}`
        });
    });

    documents.slice(0, 5).forEach(function (d) {
        activities.push({
            icon: "📄",
            title: `Tải tài liệu: ${d.originalName}`,
            meta: d.uploadedAt || "Đã xử lý",
            right: `${Array.isArray(d.chunks) ? d.chunks.length : 0} đoạn`
        });
    });

    (gamifyState.claimedVouchers || []).slice(0, 3).forEach(function (v) {
        activities.push({
            icon: "🎁",
            title: `Đổi ưu đãi ${v.brandName}: ${v.title}`,
            meta: v.claimedAt || "Đã nhận mã",
            right: v.code
        });
    });

    activityListEl.innerHTML = "";
    if (activities.length === 0) {
        activityListEl.innerHTML = `<div class="empty-activity">Chưa có hoạt động học tập nào được ghi nhận.</div>`;
    } else {
        activities.slice(0, 10).forEach(function (act) {
            const row = document.createElement("div");
            row.className = "activity-item";
            row.innerHTML = `
                <div class="activity-left">
                    <div class="activity-icon">${act.icon}</div>
                    <div class="activity-info">
                        <h3></h3>
                        <p></p>
                    </div>
                </div>
                <div class="activity-right"></div>
            `;
            row.querySelector("h3").textContent = act.title;
            row.querySelector("p").textContent = act.meta;
            row.querySelector(".activity-right").textContent = act.right;
            activityListEl.appendChild(row);
        });
    }
});