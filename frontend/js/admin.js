const token = localStorage.getItem("token");
const notice = document.getElementById("adminNotice");

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

async function apiRequest(url, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${token}`);
    if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
    }

    const response = await fetch(url, { ...options, headers });
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.href = "login.html";
        throw new Error("Your session has expired. Please sign in again.");
    }
    if (!response.ok) {
        throw new Error(body && body.message ? body.message : `Request failed (${response.status})`);
    }
    return body;
}

function showNotice(message, isError = false) {
    notice.textContent = message;
    notice.style.color = isError ? "var(--danger)" : "var(--success)";
}

function renderCards(container, items, renderItem, emptyMessage) {
    container.innerHTML = items.length
        ? items.map(renderItem).join("")
        : `<p class="admin-empty">${escapeHtml(emptyMessage)}</p>`;
}

function renderStats(data) {
    const stats = [
        ["Users", data.users],
        ["Disaster reports", data.disasters],
        ["Pending SOS", data.sos],
        ["Approved volunteers", `${data.approvedVolunteersCount}/${data.volunteersCount}`],
        ["Active missions", data.activeMissionsCount],
        ["Shelters", data.sheltersCount],
        ["Resource units", data.totalResources]
    ];
    document.getElementById("stats").innerHTML = stats.map(([label, value]) => `
        <article class="glass-panel admin-stat"><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></article>
    `).join("");
}

function renderReports(disasters) {
    renderCards(document.getElementById("reports"), disasters, disaster => {
        const action = disaster.status === "Pending"
            ? `<button class="btn btn-success" data-verify-report="${escapeHtml(disaster._id)}">Verify</button>`
            : disaster.status === "Verified"
                ? `<button class="btn btn-primary" data-resolve-report="${escapeHtml(disaster._id)}">Mark resolved</button>`
                : "";
        return `<article class="glass-panel admin-stat">
            <h3>${escapeHtml(disaster.title)}</h3>
            <p>${escapeHtml(disaster.type)} · ${escapeHtml(disaster.severity)} · ${escapeHtml(disaster.status)}</p>
            <p>${escapeHtml(disaster.description)}</p>
            <p>Reported by ${escapeHtml(disaster.reportedBy && disaster.reportedBy.name || "Unknown")}</p>
            <div class="admin-actions">${action}</div>
        </article>`;
    }, "No incident reports yet.");
}

function renderVolunteers(volunteers) {
    renderCards(document.getElementById("volunteers"), volunteers, volunteer => `
        <article class="glass-panel admin-stat">
            <h3>${escapeHtml(volunteer.name)}</h3>
            <p>${escapeHtml(volunteer.email)}</p>
            <p>Status: ${volunteer.approved ? "Approved" : "Awaiting approval"}</p>
            ${volunteer.approved ? "" : `<button class="btn btn-success" data-approve-volunteer="${escapeHtml(volunteer._id)}">Approve</button>`}
        </article>
    `, "No volunteer accounts found.");
}

function renderMissions(missions) {
    renderCards(document.getElementById("missions"), missions, mission => `
        <article class="glass-panel admin-stat">
            <h3>${escapeHtml(mission.status)} SOS</h3>
            <p>Citizen: ${escapeHtml(mission.citizen && mission.citizen.name || "Unknown")}</p>
            <p>Responder: ${escapeHtml(mission.volunteer && mission.volunteer.name || "Unassigned")}</p>
            <p>${Number(mission.latitude).toFixed(4)}, ${Number(mission.longitude).toFixed(4)}</p>
            <p>${escapeHtml(new Date(mission.createdAt).toLocaleString())}</p>
        </article>
    `, "No SOS missions found.");
}

function renderResources(resources) {
    const container = document.getElementById("resources");
    container.innerHTML = resources.length ? `
        <table class="admin-table">
            <thead><tr><th>Resource</th><th>Quantity</th><th>Unit</th><th>Actions</th></tr></thead>
            <tbody>${resources.map(resource => `<tr>
                <td>${escapeHtml(resource.name)}</td>
                <td>${escapeHtml(resource.quantity)}</td>
                <td>${escapeHtml(resource.unit || "—")}</td>
                <td><div class="admin-actions">
                    <button class="btn btn-primary" data-edit-resource="${escapeHtml(resource._id)}">Edit</button>
                    <button class="btn btn-danger" data-delete-resource="${escapeHtml(resource._id)}">Delete</button>
                </div></td>
            </tr>`).join("")}</tbody>
        </table>` : `<p class="admin-empty">No inventory items yet.</p>`;
}

function renderShelters(shelters) {
    const container = document.getElementById("shelters");
    container.innerHTML = shelters.length ? `
        <table class="admin-table">
            <thead><tr><th>Shelter</th><th>Beds</th><th>Coordinates</th><th>Contact</th><th>Actions</th></tr></thead>
            <tbody>${shelters.map(shelter => `<tr>
                <td>${escapeHtml(shelter.name)}</td>
                <td>${escapeHtml(shelter.availableBeds)} / ${escapeHtml(shelter.capacity)}</td>
                <td>${Number(shelter.latitude).toFixed(4)}, ${Number(shelter.longitude).toFixed(4)}</td>
                <td>${escapeHtml(shelter.contact || "—")}</td>
                <td><div class="admin-actions">
                    <button class="btn btn-primary" data-edit-shelter="${escapeHtml(shelter._id)}">Edit</button>
                    <button class="btn btn-danger" data-delete-shelter="${escapeHtml(shelter._id)}">Delete</button>
                </div></td>
            </tr>`).join("")}</tbody>
        </table>` : `<p class="admin-empty">No shelters registered yet.</p>`;
}

let currentData = { resources: [], shelters: [] };
async function loadAdminData() {
    showNotice("Loading dashboard…");
    try {
        const [stats, disasters, volunteers, missions, resources, shelters] = await Promise.all([
            apiRequest("/api/admin/stats"),
            apiRequest("/api/disasters"),
            apiRequest("/api/admin/volunteers"),
            apiRequest("/api/sos"),
            apiRequest("/api/resources"),
            apiRequest("/api/shelters")
        ]);
        currentData = { resources, shelters };
        renderStats(stats);
        renderReports(disasters);
        renderVolunteers(volunteers);
        renderMissions(missions);
        renderResources(resources);
        renderShelters(shelters);
        showNotice("Dashboard is up to date.");
    } catch (error) {
        showNotice(error.message, true);
    }
}

async function initializeAdmin() {
    if (!token) {
        window.location.href = "login.html";
        return;
    }
    try {
        const profile = await apiRequest("/api/users/profile");
        if (profile.user.role !== "admin") {
            window.location.href = profile.user.role === "volunteer" ? "volunteer.html" : "dashboard.html";
            return;
        }
        document.getElementById("userName").textContent = profile.user.name;
        await loadAdminData();
    } catch (error) {
        showNotice(error.message, true);
    }
}

async function updateReport(id, action) {
    await apiRequest(`/api/disasters/${action}/${encodeURIComponent(id)}`, { method: "PUT" });
    await loadAdminData();
}

document.getElementById("reports").addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    try {
        if (button.dataset.verifyReport) await updateReport(button.dataset.verifyReport, "verify");
        if (button.dataset.resolveReport) await updateReport(button.dataset.resolveReport, "resolve");
    } catch (error) {
        showNotice(error.message, true);
    }
});

document.getElementById("volunteers").addEventListener("click", async event => {
    const button = event.target.closest("[data-approve-volunteer]");
    if (!button) return;
    try {
        await apiRequest(`/api/admin/approve-volunteer/${encodeURIComponent(button.dataset.approveVolunteer)}`, { method: "PUT" });
        await loadAdminData();
    } catch (error) {
        showNotice(error.message, true);
    }
});

function resetResourceForm() {
    document.getElementById("resourceForm").reset();
    document.getElementById("resourceId").value = "";
    document.getElementById("resourceSubmit").textContent = "Add resource";
    document.getElementById("resourceCancel").hidden = true;
}

document.getElementById("resources").addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.editResource) {
        const resource = currentData.resources.find(item => item._id === button.dataset.editResource);
        if (!resource) return;
        document.getElementById("resourceId").value = resource._id;
        document.getElementById("resourceName").value = resource.name;
        document.getElementById("resourceQuantity").value = resource.quantity;
        document.getElementById("resourceUnit").value = resource.unit || "";
        document.getElementById("resourceSubmit").textContent = "Save changes";
        document.getElementById("resourceCancel").hidden = false;
        document.getElementById("resourceName").focus();
        return;
    }
    if (button.dataset.deleteResource && window.confirm("Delete this inventory item?")) {
        try {
            await apiRequest(`/api/resources/${encodeURIComponent(button.dataset.deleteResource)}`, { method: "DELETE" });
            await loadAdminData();
        } catch (error) {
            showNotice(error.message, true);
        }
    }
});

document.getElementById("resourceForm").addEventListener("submit", async event => {
    event.preventDefault();
    const id = document.getElementById("resourceId").value;
    const payload = {
        name: document.getElementById("resourceName").value.trim(),
        quantity: Number(document.getElementById("resourceQuantity").value),
        unit: document.getElementById("resourceUnit").value.trim()
    };
    try {
        await apiRequest(id ? `/api/resources/${encodeURIComponent(id)}` : "/api/resources", {
            method: id ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        resetResourceForm();
        await loadAdminData();
    } catch (error) {
        showNotice(error.message, true);
    }
});

document.getElementById("resourceCancel").addEventListener("click", resetResourceForm);

function resetShelterForm() {
    document.getElementById("shelterForm").reset();
    document.getElementById("shelterId").value = "";
    document.getElementById("shelterSubmit").textContent = "Add shelter";
    document.getElementById("shelterCancel").hidden = true;
}

document.getElementById("shelters").addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.editShelter) {
        const shelter = currentData.shelters.find(item => item._id === button.dataset.editShelter);
        if (!shelter) return;
        document.getElementById("shelterId").value = shelter._id;
        document.getElementById("shelterName").value = shelter.name;
        document.getElementById("shelterCapacity").value = shelter.capacity;
        document.getElementById("shelterBeds").value = shelter.availableBeds;
        document.getElementById("shelterLatitude").value = shelter.latitude;
        document.getElementById("shelterLongitude").value = shelter.longitude;
        document.getElementById("shelterContact").value = shelter.contact || "";
        document.getElementById("shelterSubmit").textContent = "Save changes";
        document.getElementById("shelterCancel").hidden = false;
        document.getElementById("shelterName").focus();
        return;
    }
    if (button.dataset.deleteShelter && window.confirm("Delete this shelter?")) {
        try {
            await apiRequest(`/api/shelters/${encodeURIComponent(button.dataset.deleteShelter)}`, { method: "DELETE" });
            await loadAdminData();
        } catch (error) {
            showNotice(error.message, true);
        }
    }
});

document.getElementById("shelterForm").addEventListener("submit", async event => {
    event.preventDefault();
    const id = document.getElementById("shelterId").value;
    const payload = {
        name: document.getElementById("shelterName").value.trim(),
        capacity: Number(document.getElementById("shelterCapacity").value),
        availableBeds: Number(document.getElementById("shelterBeds").value),
        latitude: Number(document.getElementById("shelterLatitude").value),
        longitude: Number(document.getElementById("shelterLongitude").value),
        contact: document.getElementById("shelterContact").value.trim()
    };
    if (payload.availableBeds > payload.capacity) {
        showNotice("Available beds cannot exceed total capacity.", true);
        return;
    }
    try {
        await apiRequest(id ? `/api/shelters/${encodeURIComponent(id)}` : "/api/shelters", {
            method: id ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        resetShelterForm();
        await loadAdminData();
    } catch (error) {
        showNotice(error.message, true);
    }
});

document.getElementById("shelterCancel").addEventListener("click", resetShelterForm);
document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "login.html";
});

if (typeof io === "function") {
    const socket = io();
    ["new-disaster", "disaster-verified", "disaster-resolved", "new-sos", "sos-accepted", "sos-completed"].forEach(eventName => {
        socket.on(eventName, loadAdminData);
    });
}

initializeAdmin();
