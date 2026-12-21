// Initialize Socket.io connection to backend
const socket = io({ auth: { token: localStorage.getItem("token") } });

// Initialize Map
const map = L.map("map").setView([22.5726, 88.3639], 12);
// Add OpenStreetMap tiles
L.tileLayer("https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=Lo9jCpWKuYwMbuzuUYfm", {
    attribution: '&copy; MapTiler &copy; OpenStreetMap contributors',
    maxZoom: 19
}).addTo(map);

// Keep track of active markers to update them dynamically
let disasterMarkers = {};
let sosMarkers = {};
let shelterMarkers = {};
let volunteerMarkers = {};
let userMarker = null;
let currentLocation = null;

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

function getDisasterIcon(type, severity) {
    let color = '#3b82f6';
    let glow = 'rgba(59, 130, 246, 0.4)';
    let faIcon = 'fa-circle-exclamation';

    const normalizedType = (type || '').toLowerCase().trim();

    if (normalizedType.includes('fire')) {
        color = '#ef4444'; // Red
        glow = 'rgba(239, 68, 68, 0.5)';
        faIcon = 'fa-fire';
    } else if (normalizedType.includes('flood') || normalizedType.includes('tsunami')) {
        color = '#3b82f6'; // Blue
        glow = 'rgba(59, 130, 246, 0.5)';
        faIcon = normalizedType.includes('tsunami') ? 'fa-house-tsunami' : 'fa-house-flood-water';
    } else if (normalizedType.includes('earthquake')) {
        color = '#b45309'; // Brown/Amber
        glow = 'rgba(180, 83, 9, 0.5)';
        faIcon = 'fa-burst';
    } else if (normalizedType.includes('cyclone') || normalizedType.includes('storm')) {
        color = '#8b5cf6'; // Purple
        glow = 'rgba(139, 92, 246, 0.5)';
        faIcon = 'fa-tornado';
    } else {
        // Default / Other
        color = '#f59e0b'; // Yellow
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

// Draw User Current Location
navigator.geolocation.getCurrentPosition(
    (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        currentLocation = { latitude: lat, longitude: lng };
        map.setView([lat, lng], 13);

        if (userMarker) {
            userMarker.setLatLng([lat, lng]);
        } else {
            userMarker = L.marker([lat, lng], { icon: getUserLocationIcon() })
                .addTo(map)
                .bindPopup('<div class="popup-container" style="padding:10px; font-weight:600;"><i class="fa-solid fa-street-view" style="color:var(--primary);"></i> You are here</div>');
        }
    },
    (error) => {
        console.warn("Geolocation access denied or failed.", error);
    }
);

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

async function loadLocalWeather(latitude, longitude) {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
        latitude: String(Math.round(latitude * 100) / 100),
        longitude: String(Math.round(longitude * 100) / 100),
        current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
        timezone: "auto"
    }).toString();

    const response = await fetch(url);
    if (!response.ok) throw new Error(`Weather service returned ${response.status}`);
    const data = await response.json();
    if (!data.current || !Number.isFinite(data.current.temperature_2m) ||
        !Number.isFinite(data.current.weather_code) ||
        !Number.isFinite(data.current.wind_speed_10m) ||
        !Number.isFinite(data.current.relative_humidity_2m)) {
        throw new Error("Weather service returned incomplete data.");
    }

    document.getElementById("mapWeatherTemp").textContent = `${Math.round(data.current.temperature_2m)}°C`;
    document.getElementById("mapWeatherDescription").textContent = getWeatherDescription(data.current.weather_code);
    document.getElementById("mapWeatherDetails").textContent =
        `Wind ${data.current.wind_speed_10m} km/h · Humidity ${data.current.relative_humidity_2m}% · Open-Meteo`;
}

document.getElementById("mapWeatherButton").addEventListener("click", async event => {
    const button = event.currentTarget;
    const description = document.getElementById("mapWeatherDescription");
    const details = document.getElementById("mapWeatherDetails");
    button.disabled = true;
    button.textContent = "Loading...";
    description.textContent = "Getting local weather...";
    try {
        if (!currentLocation) {
            const position = await requestCurrentPosition();
            currentLocation = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude
            };
        }
        await loadLocalWeather(currentLocation.latitude, currentLocation.longitude);
    } catch (error) {
        console.error("Weather request failed:", error);
        document.getElementById("mapWeatherTemp").textContent = "--";
        description.textContent = "Weather data unavailable";
        details.textContent = error.code === 1
            ? "Allow location access in your browser to load local weather."
            : error.message || "Check your connection and try again.";
    } finally {
        button.disabled = false;
        button.textContent = "Load local weather";
    }
});

// Load Disasters (Public Endpoint)
async function loadDisasters() {
    try {
        const res = await fetch("/api/disasters");
        if (!res.ok) throw new Error("Failed to fetch disasters");
        const disasters = await res.json();

        // Clear old disaster markers
        Object.values(disasterMarkers).forEach(m => map.removeLayer(m));
        disasterMarkers = {};

        disasters.forEach(disaster => {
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
                icon: getDisasterIcon(disaster.type, disaster.severity)
            })
                .addTo(map)
                .bindPopup(popupContent);

            disasterMarkers[disaster._id] = marker;
        });
    } catch (error) {
        console.error("Error loading disasters:", error);
    }
}

// Load SOS Requests (Restricted, requires Token)
async function loadSOS() {
    const token = localStorage.getItem("token");
    if (!token) return; // Skip if user not logged in (e.g. general map viewer)

    try {
        const res = await fetch("/api/sos", {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        if (!res.ok) throw new Error("Failed to fetch SOS requests");
        const sosRequests = await res.json();

        // Clear old SOS markers
        Object.values(sosMarkers).forEach(m => map.removeLayer(m));
        sosMarkers = {};

        sosRequests.forEach(sos => {
            addSosMarker(sos);
        });
    } catch (error) {
        console.error("Error loading SOS requests:", error);
    }
}

function addSosMarker(sos) {
    const isPending = sos.status === 'Pending';
    const titleText = isPending ? 'Urgent SOS Request' : 'Assigned SOS Help';
    const citizenName = escapeHtml(sos.citizen ? sos.citizen.name : "Citizen");
    const volunteerInfo = sos.volunteer ? `<p class="popup-desc" style="margin-top:-6px;"><i class="fa-solid fa-user-shield"></i> Responder: <strong>${escapeHtml(sos.volunteer.name || "Assigned")}</strong></p>` : '';

    // Add an action button directly in the popup if pending and user has a token
    const token = localStorage.getItem("token");
    let user = null;
    try {
        user = JSON.parse(localStorage.getItem("user") || "null");
    } catch (error) {
        console.warn("Could not read the signed-in user.");
    }
    const actionButton = (isPending && token && user && user.role === "volunteer")
        ? `<button class="btn btn-danger" style="width:100%; margin-top:10px; font-size:0.8rem; padding:8px;" onclick="acceptSOSFromMap('${escapeHtml(sos._id)}')"><i class="fa-solid fa-handshake-angle"></i> Accept Mission</button>`
        : '';

    const popupContent = `
        <div class="popup-container">
            <div class="popup-body">
                <h3 class="popup-title" style="color:var(--danger); display:flex; align-items:center; gap:8px;">
                    <i class="fa-solid fa-circle-exclamation animate-pulse"></i> ${titleText}
                </h3>
                <p class="popup-desc">Reported by: <strong>${citizenName}</strong></p>
                ${volunteerInfo}
                <div class="popup-meta-row">
                    <span class="popup-type">
                        <i class="fa-solid fa-location-crosshairs" style="color: var(--danger)"></i> Critical Alert
                    </span>
                    <span class="popup-status badge-${(sos.status || 'Pending').toLowerCase() === 'pending' ? 'pending' : ((sos.status || 'Pending').toLowerCase() === 'accepted' ? 'accepted' : 'completed')}">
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

// Accept SOS Action from map
async function acceptSOSFromMap(id) {
    const token = localStorage.getItem("token");
    if (!token) return;
    let user;
    try {
        user = JSON.parse(localStorage.getItem("user") || "null");
    } catch (error) {
        user = null;
    }
    if (!user || user.role !== "volunteer") {
        alert("Sign in with an approved volunteer account to accept SOS missions.");
        return;
    }

    try {
        const res = await fetch(`/api/sos/accept/${id}`, {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (res.ok) {
            // Success alert (or simple status message)
            alert("Emergency mission accepted successfully!");
            loadSOS();
        } else {
            const err = await res.json();
            alert("Failed to accept mission: " + (err.message || 'Unknown error'));
        }
    } catch (error) {
        console.error("Error accepting SOS:", error);
    }
}

// Load Shelters (Public Endpoint)
async function loadShelters() {
    try {
        const res = await fetch("/api/shelters");
        if (!res.ok) throw new Error("Failed to fetch shelters");
        const shelters = await res.json();

        // Clear old shelter markers
        Object.values(shelterMarkers).forEach(m => map.removeLayer(m));
        shelterMarkers = {};

        shelters.forEach(shelter => {
            const bedsColor = shelter.availableBeds > 10 ? 'var(--success)' : (shelter.availableBeds > 0 ? 'var(--warning)' : 'var(--danger)');
            const bedsLabel = shelter.availableBeds > 0 ? `${shelter.availableBeds} beds available` : 'Full – No beds';

            const shelterName = escapeHtml(shelter.name);
            const contact = escapeHtml(shelter.contact || "");
            const popupContent = `
                <div class="popup-container">
                    <div class="popup-body">
                        <h3 class="popup-title" style="display:flex; align-items:center; gap:8px;">
                            <i class="fa-solid fa-house-medical" style="color: var(--success);"></i>
                            ${shelterName}
                        </h3>
                        <div class="popup-meta-row" style="margin-bottom: 8px;">
                            <span class="popup-type">
                                <i class="fa-solid fa-bed" style="color: ${bedsColor}"></i>
                                <span style="color: ${bedsColor}; font-weight:700;">${bedsLabel}</span>
                            </span>
                        </div>
                        <p class="popup-desc">Capacity: <strong>${shelter.capacity || 'N/A'}</strong> total beds</p>
                        ${contact ? `<p class="popup-desc"><i class="fa-solid fa-phone" style="color:var(--primary);"></i> Contact: <strong>${contact}</strong></p>` : ''}
                    </div>
                </div>
            `;

            const marker = L.marker([shelter.latitude, shelter.longitude], {
                icon: getShelterIcon()
            })
                .addTo(map)
                .bindPopup(popupContent);

            shelterMarkers[shelter._id] = marker;
        });
    } catch (error) {
        console.error("Error loading shelters:", error);
    }
}

// Socket IO Event Listeners for Live Updates
socket.on("new-sos", (data) => {
    // Reload SOS to fetch complete populated information
    loadSOS();
});

socket.on("sos-accepted", (data) => {
    loadSOS();
});
socket.on("sos-completed", loadSOS);
socket.on("new-disaster", loadDisasters);
socket.on("disaster-verified", loadDisasters);
socket.on("disaster-resolved", loadDisasters);
socket.on("shelters-updated", loadShelters);

socket.on("volunteer-location-updated", updateVolunteerMarker);
socket.on("volunteer-location-removed", ({ volunteerId }) => {
    const marker = volunteerMarkers[volunteerId];
    if (marker) map.removeLayer(marker);
    delete volunteerMarkers[volunteerId];
});

// Initial Load
loadDisasters();
loadSOS();
loadShelters();
