// Check Auth
const token = localStorage.getItem("token");
let socket = null;
if (!token) {
    window.location.href = "login.html";
}

// Initialize Map
const map = L.map("map").setView([22.5726, 88.3639], 12);

// Add OpenStreetMap tiles
L.tileLayer("https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=Lo9jCpWKuYwMbuzuUYfm", {
    attribution: '&copy; MapTiler &copy; OpenStreetMap contributors',
    maxZoom: 19
}).addTo(map); 
let disasterMarkers = {};
let sosMarkers = {};
let volunteerMarkers = {};
let userMarker = null;
let currentUser = null;
let hasCenteredOnLocation = false;
let latestLocation = null;

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

// Custom Icon Definitions
function getUserLocationIcon() {
    return L.divIcon({
        className: 'user-location-marker',
        html: '<div class="core"></div><div class="pulse-ring"></div>',
        iconSize: [30, 30],
        iconAnchor: [15, 15]
    });
}

function getSosIcon(status) {
    const isPending = (status || '').toLowerCase() === 'pending';
    const markerColor = isPending ? 'var(--danger)' : 'var(--primary)';
    const faIcon = isPending ? 'fa-triangle-exclamation' : 'fa-handshake-angle';
    const beaconHtml = isPending ? '<div class="beacon-ring"></div>' : '';

    return L.divIcon({
        className: 'sos-alert-marker',
        html: `
            <div class="beacon-core" style="background-color: ${markerColor}; box-shadow: 0 0 15px ${markerColor};">
                <i class="fa-solid ${faIcon}"></i>
            </div>
            ${beaconHtml}
        `,
        iconSize: [48, 48],
        iconAnchor: [24, 24],
        popupAnchor: [0, -20]
    });
}

function updateVolunteerMarker(data) {
    if (!data || typeof data.volunteerId !== "string" ||
        !Number.isFinite(data.latitude) || !Number.isFinite(data.longitude)) return;
    let marker = volunteerMarkers[data.volunteerId];
    if (!marker) {
        marker = L.circleMarker([data.latitude, data.longitude], {
            radius: 8,
            color: "#ffffff",
            weight: 2,
            fillColor: "#10b981",
            fillOpacity: 1
        }).addTo(map).bindPopup("Volunteer responder");
        volunteerMarkers[data.volunteerId] = marker;
    } else {
        marker.setLatLng([data.latitude, data.longitude]);
    }
}

function shareCurrentLocation() {
    if (!latestLocation) return;
    const status = document.getElementById("locationStatus");
    if (socket && socket.connected) {
        socket.emit("volunteer-location", latestLocation);
        status.textContent = "Location active — sharing with connected users.";
    } else {
        status.textContent = "Location ready; waiting for the live connection.";
    }
}

function getLocationErrorMessage(error) {
    if (error.code === 1) return "Location permission denied. Allow location access to share your position.";
    if (error.code === 2) return "Your location is currently unavailable.";
    if (error.code === 3) return "Location request timed out. Check your device location settings.";
    return error.message || "Unable to get your location.";
}

function startVolunteerLocationSharing() {
    const status = document.getElementById("locationStatus");
    if (!navigator.geolocation) {
        status.textContent = "Location sharing is not supported by this browser.";
        return;
    }

    status.textContent = "Waiting for location permission...";
    navigator.geolocation.watchPosition(
        position => {
            latestLocation = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude
            };
            if (!hasCenteredOnLocation) {
                map.setView([latestLocation.latitude, latestLocation.longitude], 13);
                hasCenteredOnLocation = true;
            }

            if (userMarker) {
                userMarker.setLatLng([latestLocation.latitude, latestLocation.longitude]);
            } else {
                userMarker = L.marker([latestLocation.latitude, latestLocation.longitude], { icon: getUserLocationIcon() })
                    .addTo(map)
                    .bindPopup('<div class="popup-container" style="padding:10px; font-weight:600;"><i class="fa-solid fa-street-view" style="color:var(--primary);"></i> You are here</div>');
            }
            shareCurrentLocation();
        },
        error => {
            status.textContent = getLocationErrorMessage(error);
            console.warn("Volunteer location unavailable:", error);
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
}

function getDisasterIcon(type) {
    let color = '#3b82f6';
    let glow = 'rgba(59, 130, 246, 0.4)';
    let faIcon = 'fa-circle-exclamation';

    const normalizedType = (type || '').toLowerCase().trim();

    if (normalizedType.includes('fire')) {
        color = '#ef4444';
        glow = 'rgba(239, 68, 68, 0.5)';
        faIcon = 'fa-fire';
    } else if (normalizedType.includes('flood') || normalizedType.includes('tsunami')) {
        color = '#3b82f6';
        glow = 'rgba(59, 130, 246, 0.5)';
        faIcon = normalizedType.includes('tsunami') ? 'fa-house-tsunami' : 'fa-house-flood-water';
    } else if (normalizedType.includes('earthquake')) {
        color = '#b45309';
        glow = 'rgba(180, 83, 9, 0.5)';
        faIcon = 'fa-burst';
    } else if (normalizedType.includes('cyclone') || normalizedType.includes('storm')) {
        color = '#8b5cf6';
        glow = 'rgba(139, 92, 246, 0.5)';
        faIcon = 'fa-tornado';
    } else {
        color = '#f59e0b';
        glow = 'rgba(245, 158, 11, 0.5)';
        faIcon = 'fa-circle-exclamation';
    }

    return L.divIcon({
        className: 'custom-disaster-marker',
        html: `
            <div class="pin-body" style="--marker-color: ${color}; --marker-glow: ${glow};">
                <i class="fa-solid ${faIcon}"></i>
            </div>
            <div class="pin-pulse" style="--marker-color: ${color};"></div>
        `,
        iconSize: [36, 46],
        iconAnchor: [18, 46],
        popupAnchor: [0, -42]
    });
}

// Fetch User Info
async function fetchUserProfile() {
    try {
        const res = await fetch("/api/users/profile", {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        if (!res.ok) throw new Error("Failed to load user profile");
        const data = await res.json();
        currentUser = data.user;
        if (currentUser.role !== "volunteer") {
            window.location.href = currentUser.role === "admin" ? "admin.html" : "dashboard.html";
            return false;
        }

        document.getElementById("userName").textContent = currentUser.name;
        return true;
    } catch (error) {
        console.error("Profile fetch error:", error);
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.href = "login.html";
        return false;
    }
}

// Load Disasters onto volunteer map
async function loadDisasters() {
    try {
        const res = await fetch("/api/disasters");
        if (!res.ok) throw new Error("Failed to load disasters");
        const disasters = await res.json();

        Object.values(disasterMarkers).forEach(m => map.removeLayer(m));
        disasterMarkers = {};

        disasters.forEach(disaster => {
            const severityColor = disaster.severity === 'Critical' || disaster.severity === 'High' ? 'var(--danger)' : (disaster.severity === 'Medium' ? 'var(--warning)' : 'var(--success)');
            const title = escapeHtml(disaster.title);
            const description = escapeHtml(disaster.description);
            const type = escapeHtml(disaster.type);
            const imageUrl = disaster.image && disaster.image.trim() !== "" ? `/uploads/${encodeURIComponent(disaster.image.trim())}` : '';
            const imageHtml = imageUrl ? `<img src="${escapeHtml(imageUrl)}" class="popup-image" alt="${title}" />` : '';

            const popupContent = `
                <div class="popup-container">
                    ${imageHtml}
                    <div class="popup-body">
                        <h3 class="popup-title">${title}</h3>
                        <p class="popup-desc">${description}</p>
                        <div class="popup-meta-row">
                            <span class="popup-type">
                                <i class="fa-solid fa-triangle-exclamation" style="color: ${severityColor}"></i>
                                ${type} (${escapeHtml(disaster.severity || "Low")})
                            </span>
                            <span class="popup-status badge-${(disaster.status || 'Pending').toLowerCase() === 'pending' ? 'pending' : ((disaster.status || 'Pending').toLowerCase() === 'verified' ? 'accepted' : 'completed')}">
                                ${escapeHtml(disaster.status || "Pending")}
                            </span>
                        </div>
                    </div>
                </div>
            `;

            const marker = L.marker([disaster.latitude, disaster.longitude], {
                icon: getDisasterIcon(disaster.type)
            })
                .addTo(map)
                .bindPopup(popupContent);

            disasterMarkers[disaster._id] = marker;
        });
    } catch (error) {
        console.error("Disasters error:", error);
    }
}

// Load and Render SOS Alerts
async function loadSOS() {
    try {
        const res = await fetch("/api/sos", {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        if (!res.ok) throw new Error("Failed to fetch SOS alerts");
        const sosData = await res.json();

        // Stats calculations
        const pendingCount = sosData.filter(s => s.status === 'Pending').length;
        const myAcceptedCount = sosData.filter(s =>
            ["Accepted", "In Progress"].includes(s.status) &&
            s.volunteer && String(s.volunteer._id) === String(currentUser?._id)
        ).length;

        document.getElementById("pendingSosCount").textContent = pendingCount;
        document.getElementById("myAcceptedCount").textContent = myAcceptedCount;

        // Render Sidebar Container
        const container = document.getElementById("sosContainer");
        container.innerHTML = "";

        // Remove old SOS markers from map
        Object.values(sosMarkers).forEach(m => map.removeLayer(m));
        sosMarkers = {};

        if (sosData.length === 0) {
            container.innerHTML = '<p class="sos-empty-state">No SOS alerts right now. New requests will appear here.</p>';
            return;
        }

        sosData.forEach(sos => {
            // Plot on Map
            addSosMarker(sos);

            // Render Sidebar Card
            const isPending = sos.status === 'Pending';
            const isAcceptedByMe = ["Accepted", "In Progress"].includes(sos.status) &&
                sos.volunteer && String(sos.volunteer._id) === String(currentUser?._id);
            const statusClass = sos.status === "Pending" ? "pending" :
                (sos.status === "Completed" ? "completed" : "accepted");

            let actionBtnHtml = '';
            if (isPending) {
                actionBtnHtml = `<button class="btn btn-danger" onclick="acceptSOS('${escapeHtml(sos._id)}')"><i class="fa-solid fa-handshake-angle"></i> Accept Help</button>`;
            } else if (isAcceptedByMe) {
                actionBtnHtml = `<button class="btn btn-success" onclick="completeSOS('${escapeHtml(sos._id)}')"><i class="fa-solid fa-circle-check"></i> Complete Mission</button>`;
            } else {
                actionBtnHtml = `<span class="badge badge-completed" style="text-align: center; width: 100%; padding: 8px;"><i class="fa-solid fa-user-shield"></i> Handled by ${escapeHtml(sos.volunteer ? sos.volunteer.name : "Another")}</span>`;
            }

            const citizenName = escapeHtml(sos.citizen ? sos.citizen.name : "Unknown Citizen");
            const citizenEmail = escapeHtml(sos.citizen ? sos.citizen.email : "");
            const timeAgo = new Date(sos.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            const cardHtml = `
                <div class="sos-card ${isPending ? 'pulse-active' : ''}">
                    <div class="sos-card-header">
                        <div class="citizen-info">
                            <h4>${citizenName}</h4>
                            <p>${citizenEmail}</p>
                        </div>
                        <span class="sos-time">${timeAgo}</span>
                    </div>
                    <div class="sos-card-body">
                        <p>Status: <span class="badge-${statusClass}">${escapeHtml(sos.status)}</span></p>
                        <p>Coordinates: <span>${sos.latitude.toFixed(4)}, ${sos.longitude.toFixed(4)}</span></p>
                    </div>
                    <div class="sos-card-footer">
                        <button class="btn btn-primary" onclick="focusOnMarker('${escapeHtml(sos._id)}')"><i class="fa-solid fa-location-dot"></i> View</button>
                        ${actionBtnHtml}
                    </div>
                </div>
            `;
            container.innerHTML += cardHtml;
        });

    } catch (error) {
        console.error("SOS loading error:", error);
        document.getElementById("sosContainer").innerHTML =
            '<p class="sos-empty-state">Could not load SOS alerts. Check your connection and try again.</p>';
    }
}

function addSosMarker(sos) {
    const isPending = sos.status === 'Pending';
    const isMyMission = ["Accepted", "In Progress"].includes(sos.status) &&
        sos.volunteer && String(sos.volunteer._id) === String(currentUser?._id);
    const titleText = isPending ? 'Urgent SOS Request' : (isMyMission ? 'My Active Mission' : 'Assigned SOS Help');
    const volunteerInfo = sos.volunteer ? `<p class="popup-desc" style="margin-top:-6px;"><i class="fa-solid fa-user-shield"></i> Responder: <strong>${escapeHtml(sos.volunteer.name)}</strong></p>` : '';

    const actionButton = isPending
        ? `<button class="btn btn-danger" style="width:100%; margin-top:10px; font-size:0.8rem; padding:8px;" onclick="acceptSOS('${escapeHtml(sos._id)}')"><i class="fa-solid fa-handshake-angle"></i> Accept Mission</button>`
        : '';

    const popupContent = `
        <div class="popup-container">
            <div class="popup-body">
                <h3 class="popup-title" style="color:${isPending ? 'var(--danger)' : 'var(--primary)'}; display:flex; align-items:center; gap:8px;">
                    <i class="fa-solid fa-circle-exclamation ${isPending ? 'animate-pulse' : ''}"></i> ${titleText}
                </h3>
                <p class="popup-desc">Citizen: <strong>${escapeHtml(sos.citizen ? sos.citizen.name : "Unknown")}</strong></p>
                ${volunteerInfo}
                <div class="popup-meta-row">
                    <span class="popup-type">
                        <i class="fa-solid fa-location-crosshairs" style="color: var(--danger)"></i> Emergency SOS
                    </span>
                    <span class="popup-status badge-${(sos.status || 'Pending').toLowerCase() === 'pending' ? 'pending' : 'accepted'}">
                        ${escapeHtml(sos.status)}
                    </span>
                </div>
                ${actionButton}
            </div>
        </div>
    `;

    const marker = L.marker([sos.latitude, sos.longitude], {
        icon: getSosIcon(sos.status)
    })
        .addTo(map)
        .bindPopup(popupContent);

    sosMarkers[sos._id] = marker;
}

// Accept SOS API invocation
async function acceptSOS(id) {
    try {
        const res = await fetch(`/api/sos/accept/${id}`, {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (res.ok) {
            alert("Mission Accepted successfully!");
            loadSOS();
        } else {
            const err = await res.json();
            alert("Error: " + (err.message || 'Failed to accept'));
        }
    } catch (error) {
        console.error("Accept SOS error:", error);
        alert(error.message || "Could not accept this SOS mission.");
    }
}

async function completeSOS(id) {
    try {
        const res = await fetch(`/api/sos/complete/${id}`, {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.message || "Failed to complete mission");
        await loadSOS();
    } catch (error) {
        console.error("Complete SOS error:", error);
        alert(error.message || "Could not complete the mission.");
    }
}

// Side-bar focus map function
function focusOnMarker(id) {
    const marker = sosMarkers[id];
    if (marker) {
        map.setView(marker.getLatLng(), 15);
        marker.openPopup();
    }
}

// Logout Action
document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "login.html";
});

function setupRealtime() {
    socket = io({ auth: { token } });
    const statusBadge = document.getElementById("liveStatusBadge");

    socket.on("connect", () => {
        statusBadge.textContent = "Live";
        statusBadge.className = "badge badge-completed";
        shareCurrentLocation();
    });
    socket.on("disconnect", () => {
        statusBadge.textContent = "Reconnecting...";
        statusBadge.className = "badge badge-pending";
        document.getElementById("locationStatus").textContent =
            "Live connection lost; your location will resume sharing when reconnected.";
    });
    socket.on("connect_error", error => {
        statusBadge.textContent = "Offline";
        statusBadge.className = "badge badge-pending";
        console.error("Live connection failed:", error.message);
    });

    socket.on("new-sos", loadSOS);
    socket.on("sos-accepted", loadSOS);
    socket.on("sos-completed", loadSOS);
    socket.on("new-disaster", loadDisasters);
    socket.on("disaster-verified", loadDisasters);
    socket.on("disaster-resolved", loadDisasters);
    socket.on("volunteer-location-updated", updateVolunteerMarker);
    socket.on("volunteer-location-removed", ({ volunteerId } = {}) => {
        const marker = volunteerMarkers[volunteerId];
        if (marker) map.removeLayer(marker);
        delete volunteerMarkers[volunteerId];
    });
}

// Init sequence
async function init() {
    if (!token) return;
    if (!await fetchUserProfile()) return;
    setupRealtime();
    startVolunteerLocationSharing();
    await loadDisasters();
    await loadSOS();
}

init();