const form = document.getElementById("reportForm");
const locationStatus = document.getElementById("locationStatus");
const token = localStorage.getItem("token");

if (!token) window.location.href = "login.html";

function setCurrentLocation() {
    if (!navigator.geolocation) {
        locationStatus.textContent = "Location is unavailable in this browser. Enter coordinates manually.";
        return;
    }
    locationStatus.textContent = "Requesting your location…";
    navigator.geolocation.getCurrentPosition(
        position => {
            document.getElementById("latitude").value = position.coords.latitude;
            document.getElementById("longitude").value = position.coords.longitude;
            locationStatus.textContent = "Location added. You can adjust the coordinates if needed.";
        },
        error => {
            locationStatus.textContent = "Location was not available. Enter coordinates manually to continue.";
            console.warn("Could not obtain report location:", error.message);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
}

document.getElementById("useLocation").addEventListener("click", setCurrentLocation);
setCurrentLocation();

form.addEventListener("submit", async event => {
    event.preventDefault();
    const formData = new FormData();
    formData.append("title", document.getElementById("title").value.trim());
    formData.append("description", document.getElementById("description").value.trim());
    formData.append("type", document.getElementById("type").value);
    formData.append("severity", document.getElementById("severity").value);
    formData.append("latitude", document.getElementById("latitude").value);
    formData.append("longitude", document.getElementById("longitude").value);

    const image = document.getElementById("image").files[0];
    if (image) formData.append("image", image);

    try {
        const response = await fetch("/api/disasters", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            body: formData
        });
        const result = await response.json();
        if (response.status === 401) {
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            window.location.href = "login.html";
            return;
        }
        if (!response.ok) throw new Error(result.message || "Failed to submit report");
        alert("Incident report submitted successfully.");
        form.reset();
        setCurrentLocation();
    } catch (error) {
        console.error("Report submission failed:", error);
        alert(error.message || "Could not connect to the server.");
    }
});
