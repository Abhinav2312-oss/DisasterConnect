// Check Auth
const token = localStorage.getItem("token");
const socket = io({ auth: { token } });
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
let shelterMarkers = {};
let volunteerMarkers = {};
let userMarker = null;
let currentUser = null;
let userLatitude = null;
let userLongitude = null;

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

// Custom Marker Definition Functions
function getUserLocationIcon() {
    return L.divIcon({
        className: 'user-location-marker',
        html: '<div class="core"></div><div class="pulse-ring"></div>',
        iconSize: [30, 30],
        iconAnchor: [15, 15]
    });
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

function getShelterIcon() {
    return L.divIcon({
        className: 'custom-disaster-marker',
        html: `
            <div class="pin-body" style="--marker-color: #10b981; --marker-glow: rgba(16, 185, 129, 0.5);">
                <i class="fa-solid fa-house-medical"></i>
            </div>
            <div class="pin-pulse" style="--marker-color: #10b981;"></div>
        `,
        iconSize: [36, 46],
        iconAnchor: [18, 46],
        popupAnchor: [0, -42]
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

// Fetch User Profile
async function fetchUserProfile() {
    try {
        const res = await fetch("/api/users/profile", {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        if (!res.ok) throw new Error("Profile check failed");
        const data = await res.json();
        currentUser = data.user;
        if (currentUser.role === "admin") {
            window.location.href = "admin.html";
            return false;
        }
        if (currentUser.role === "volunteer") {
            window.location.href = "volunteer.html";
            return false;
        }
        document.getElementById("userName").textContent = currentUser.name;
        return true;
    } catch (error) {
        console.error("Auth error:", error);
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.href = "login.html";
        return false;
    }
}

// Set up User Location
navigator.geolocation.getCurrentPosition(
    (position) => {
        userLatitude = position.coords.latitude;
        userLongitude = position.coords.longitude;
        map.setView([userLatitude, userLongitude], 13);

        if (userMarker) {
            userMarker.setLatLng([userLatitude, userLongitude]);
        } else {
            userMarker = L.marker([userLatitude, userLongitude], { icon: getUserLocationIcon() })
                .addTo(map)
                .bindPopup('<div class="popup-container" style="padding:10px; font-weight:600;"><i class="fa-solid fa-street-view" style="color:var(--primary);"></i> My Home Location</div>');
        }
    },
    (err) => {
        console.warn("Geolocation unavailable:", err.message);
        document.getElementById("weatherTemp").textContent = "--";
        document.getElementById("weatherDesc").textContent = "Weather feed not loaded";
        document.getElementById("weatherAlert").textContent = "Select Load local weather to share an approximate location.";
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
);

// Load Verified Disasters
async function loadDisasters() {
    try {
        const res = await fetch("/api/disasters");
        if (!res.ok) throw new Error("Failed to fetch disasters");
        const disasters = await res.json();

        // Clear markers
        Object.values(disasterMarkers).forEach(m => map.removeLayer(m));
        disasterMarkers = {};

        disasters.forEach(disaster => {
            // Plot verified disasters
            const severityColor = disaster.severity === 'Critical' || disaster.severity === 'High' ? 'var(--danger)' : (disaster.severity === 'Medium' ? 'var(--warning)' : 'var(--success)');
            const title = escapeHtml(disaster.title);
            const description = escapeHtml(disaster.description);
            const type = escapeHtml(disaster.type);
            const status = escapeHtml(disaster.status || "Pending");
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
                                ${status}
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
        console.error("Load disasters error:", error);
    }
}

// Load Emergency Shelters
async function loadShelters() {
    try {
        const res = await fetch("/api/shelters");
        if (!res.ok) throw new Error("Failed to load shelters");
        const shelters = await res.json();

        // Clear old markers
        Object.values(shelterMarkers).forEach(m => map.removeLayer(m));
        shelterMarkers = {};

        const shelterContainer = document.getElementById("shelterContainer");
        shelterContainer.innerHTML = "";

        if (shelters.length === 0) {
            shelterContainer.innerHTML = '<p style="color: var(--text-secondary); text-align: center;">No shelters registered yet.</p>';
            return;
        }

        shelters.forEach(shelter => {
            // Plot on Map
            const bedsColor = shelter.availableBeds > 10 ? 'var(--success)' : (shelter.availableBeds > 0 ? 'var(--warning)' : 'var(--danger)');
            const bedsLabel = shelter.availableBeds > 0 ? `${shelter.availableBeds} beds` : 'Full';

            const shelterName = escapeHtml(shelter.name);
            const contact = escapeHtml(shelter.contact || "No contact info");
            const popupContent = `
                <div class="popup-container">
                    <div class="popup-body">
                        <h3 class="popup-title" style="display:flex; align-items:center; gap:8px;">
                            <i class="fa-solid fa-house-medical" style="color: var(--success);"></i>
                            ${shelterName}
                        </h3>
                        <p class="popup-desc">Beds available: <strong>${shelter.availableBeds}/${shelter.capacity}</strong></p>
                        ${shelter.contact ? `<p class="popup-desc"><i class="fa-solid fa-phone" style="color:var(--primary);"></i> Contact: <strong>${contact}</strong></p>` : ''}
                    </div>
                </div>
            `;

            const marker = L.marker([shelter.latitude, shelter.longitude], {
                icon: getShelterIcon()
            })
                .addTo(map)
                .bindPopup(popupContent);

            shelterMarkers[shelter._id] = marker;

            // Render in sidebar list
            const itemHtml = `
                <div class="shelter-item">
                    <div class="shelter-details">
                        <h4>${shelterName}</h4>
                        <p><i class="fa-solid fa-phone"></i> ${contact}</p>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span class="shelter-beds" style="background: rgba(16, 185, 129, 0.15); color: ${bedsColor}; border: 1px solid ${bedsColor};">${bedsLabel}</span>
                        <button class="btn btn-primary" style="padding: 6px 12px; font-size: 0.8rem;" onclick="focusOnShelter('${escapeHtml(shelter._id)}')">
                            <i class="fa-solid fa-location-dot"></i>
                        </button>
                    </div>
                </div>
            `;
            shelterContainer.innerHTML += itemHtml;
        });
    } catch (error) {
        console.error("Load shelters error:", error);
    }
}

function focusOnShelter(id) {
    const marker = shelterMarkers[id];
    if (marker) {
        map.setView(marker.getLatLng(), 15);
        marker.openPopup();
    }
}

// Trigger SOS
document.getElementById("sosBtn").addEventListener("click", () => {
    navigator.geolocation.getCurrentPosition(
        async (position) => {
            try {
                const res = await fetch("/api/sos", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude
                    })
                });

                if (res.ok) {
                    alert("🚨 EMERGENCY SOS BROADCASTED! Responders are notified.");
                } else {
                    const err = await res.json();
                    alert("SOS Error: " + err.message);
                }
            } catch (error) {
                console.error("SOS transmission error:", error);
                alert("Could not connect to emergency server.");
            }
        },
        (error) => {
            alert("Location access is required to send your SOS GPS coordinates.");
        }
    );
});

function requestCurrentPosition() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Location is unavailable in this browser."));
            return;
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 30000
        });
    });
}

// Report Form Submission
const reportForm = document.getElementById("reportForm");
reportForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const title = document.getElementById("title").value;
    const description = document.getElementById("description").value;
    const type = document.getElementById("type").value;
    const severity = document.getElementById("severity").value;
    const useAI = document.getElementById("aiAutoDetect").checked;

    try {
        if (!Number.isFinite(userLatitude) || !Number.isFinite(userLongitude)) {
            const position = await requestCurrentPosition();
            userLatitude = position.coords.latitude;
            userLongitude = position.coords.longitude;
        }
        const formdata = new FormData();
        formdata.append("title", title);
        formdata.append("description", description);
        formdata.append("type", type);
        formdata.append("severity", severity);
        formdata.append("latitude", userLatitude);
        formdata.append("longitude", userLongitude);
        formdata.append("aiAutoDetect", useAI ? "true" : "false");

        const imageFile = document.getElementById("image").files[0];
        if (imageFile) formdata.append("image", imageFile);

        const res = await fetch("/api/disasters", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`
            },
            body: formdata
        });

        if (res.ok) {
            const result = await res.json();
            
            if (result.aiClassification) {
                alert(`Report submitted successfully!\n🤖 AI Classified Image as: ${result.aiClassification.type} (Confidence: ${(result.aiClassification.confidence * 100).toFixed(1)}%)`);
            } else {
                alert("Incident report submitted successfully!");
            }
            
            reportForm.reset();
            loadDisasters();
        } else {
            const err = await res.json();
            alert("Error: " + (err.message || "Failed to submit incident"));
        }
    } catch (error) {
        console.error("Report incident error:", error);
        alert("An error occurred during report submission.");
    }
});

// Logout
document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "login.html";
});

// Realtime listeners
socket.on("new-disaster", () => {
    loadDisasters();
});

socket.on("disaster-verified", () => {
    loadDisasters();
});
socket.on("disaster-resolved", loadDisasters);
socket.on("shelters-updated", loadShelters);

socket.on("volunteer-location-updated", updateVolunteerMarker);
socket.on("volunteer-location-removed", ({ volunteerId }) => {
    const marker = volunteerMarkers[volunteerId];
    if (marker) map.removeLayer(marker);
    delete volunteerMarkers[volunteerId];
});

function getWeatherDescription(code) {
    if (code === 0) return "Clear sky";
    if (code <= 3) return "Partly cloudy";
    if (code <= 48) return "Fog";
    if (code <= 57) return "Drizzle";
    if (code <= 67) return "Rain";
    if (code <= 77) return "Snow";
    if (code <= 82) return "Rain showers";
    if (code <= 86) return "Snow showers";
    return "Thunderstorms";
}

async function loadWeather(latitude, longitude) {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
        latitude: String(Math.round(latitude * 100) / 100),
        longitude: String(Math.round(longitude * 100) / 100),
        current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
        timezone: "auto"
    }).toString();
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Weather service returned ${response.status}`);
        const data = await response.json();
        const current = data.current;
        document.getElementById("weatherTemp").textContent = `${Math.round(current.temperature_2m)}°C`;
        document.getElementById("weatherDesc").textContent = getWeatherDescription(current.weather_code);
        document.getElementById("weatherAlert").textContent =
            `Wind ${current.wind_speed_10m} km/h · Humidity ${current.relative_humidity_2m}% · Open-Meteo`;
    } catch (error) {
        console.error("Weather request failed:", error);
        document.getElementById("weatherTemp").textContent = "--";
        document.getElementById("weatherDesc").textContent = "Weather data unavailable";
        document.getElementById("weatherAlert").textContent = "Check official local alerts for emergency guidance.";
    }
}

document.getElementById("weatherBtn").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = "Loading…";
    try {
        if (!Number.isFinite(userLatitude) || !Number.isFinite(userLongitude)) {
            const position = await requestCurrentPosition();
            userLatitude = position.coords.latitude;
            userLongitude = position.coords.longitude;
        }
        await loadWeather(userLatitude, userLongitude);
    } catch (error) {
        document.getElementById("weatherTemp").textContent = "--";
        document.getElementById("weatherDesc").textContent = "Weather data unavailable";
        document.getElementById("weatherAlert").textContent = error.message || "Location is unavailable.";
    } finally {
        button.disabled = false;
        button.textContent = "Load local weather";
    }
});

// Init Function
async function init() {
    if (!await fetchUserProfile()) return;
    await loadDisasters();
    await loadShelters();
}

init();
