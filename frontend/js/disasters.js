const reports = document.getElementById("reports");

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

async function loadReports() {
    reports.textContent = "Loading incident reports…";
    try {
        const response = await fetch("/api/disasters");
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not load incident reports");
        if (!data.length) {
            reports.textContent = "No incident reports have been submitted yet.";
            return;
        }
        reports.innerHTML = data.map(disaster => {
            const image = disaster.image && disaster.image.trim()
                ? `<img src="/uploads/${encodeURIComponent(disaster.image)}" alt="${escapeHtml(disaster.title)}" width="250" loading="lazy">`
                : "";
            return `<article class="glass-panel" style="padding:20px;margin-bottom:16px;">
                <h3>${escapeHtml(disaster.title)}</h3>
                <p>${escapeHtml(disaster.description)}</p>
                <p>${escapeHtml(disaster.type)} · ${escapeHtml(disaster.severity)} · ${escapeHtml(disaster.status)}</p>
                <p>Reported ${escapeHtml(new Date(disaster.createdAt).toLocaleString())}</p>
                ${image}
            </article>`;
        }).join("");
    } catch (error) {
        console.error("Could not load incident reports:", error);
        reports.textContent = error.message || "Could not load incident reports.";
    }
}

loadReports();
