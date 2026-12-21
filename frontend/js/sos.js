const sosButton = document.getElementById("sosBtn");
const sosStatus = document.getElementById("sosStatus");
const token = localStorage.getItem("token");

if (!token) {
    window.location.href = "login.html";
} else {
    sosButton.addEventListener("click", () => {
        if (!navigator.geolocation) {
            sosStatus.textContent = "This browser does not support location access.";
            return;
        }
        sosButton.disabled = true;
        sosStatus.textContent = "Getting your location…";
        navigator.geolocation.getCurrentPosition(async position => {
            try {
                const response = await fetch("/api/sos", {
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
                const result = await response.json();
                if (response.status === 401) {
                    localStorage.removeItem("token");
                    localStorage.removeItem("user");
                    window.location.href = "login.html";
                    return;
                }
                if (!response.ok) throw new Error(result.message || "Could not send SOS");
                sosStatus.textContent = "SOS sent. Responders have been notified.";
            } catch (error) {
                sosStatus.textContent = error.message || "Could not connect to the server.";
            } finally {
                sosButton.disabled = false;
            }
        }, error => {
            sosStatus.textContent = "Location access is required to send your SOS.";
            console.warn("Could not obtain SOS location:", error.message);
            sosButton.disabled = false;
        }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    });
}
