
// ======================================
// SMILECARE DENTAL CLINIC
// MAIN JAVASCRIPT
// ======================================

document.addEventListener("DOMContentLoaded", function () {

    // LOCAL TESTING AND LIVE WEBSITE API
    const API_URL =
        (location.hostname === "localhost" ||
         location.hostname === "127.0.0.1")
        ? "http://localhost:5000"
        : "https://smilecare-dental-clinic-production.up.railway.app";

    // ======================================
    // 1. MOBILE NAVIGATION
    // ======================================

    const menuButton = document.querySelector(".menu-toggle");
    const navbar = document.querySelector(".navbar");

    if (menuButton && navbar) {
        menuButton.addEventListener("click", function () {
            navbar.classList.toggle("active");
            menuButton.textContent =
                navbar.classList.contains("active") ? "✕" : "☰";
        });
    }

    // CLOSE MENU AFTER CLICK
    document.querySelectorAll(".navbar a").forEach(function (link) {
        link.addEventListener("click", function () {
            if (navbar) navbar.classList.remove("active");
            if (menuButton) menuButton.textContent = "☰";
        });
    });

    // ======================================
    // 2. SMOOTH SCROLLING
    // ======================================

    document.querySelectorAll('a[href^="#"]').forEach(function (link) {
        link.addEventListener("click", function (event) {
            const targetId = link.getAttribute("href");

            if (!targetId || targetId === "#") return;

            const target = document.querySelector(targetId);

            if (target) {
                event.preventDefault();
                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    });

    // ======================================
    // 3. PATIENT DETAILS
    // ======================================

    const patientName = document.getElementById("patientName");
    const patientEmail = document.getElementById("patientEmail");
    const patientAge = document.getElementById("patientAge");
    const bookingFor = document.getElementById("bookingFor");

    function fillPatientDetails() {
        const accountName = sessionStorage.getItem("patientName");
        const accountEmail = sessionStorage.getItem("patientEmail");

        const forSelf =
            !bookingFor || bookingFor.value === "self";

        if (patientEmail && accountEmail) {
            patientEmail.value = accountEmail;
            patientEmail.readOnly = true;
        }

        if (patientName) {
            patientName.value =
                (forSelf && accountName) ? accountName : "";

            patientName.placeholder = forSelf
                ? "Enter your full name"
                : "Enter patient's full name";
        }
    }

    if (bookingFor) {
        bookingFor.addEventListener("change", function () {
            fillPatientDetails();

            const phoneField =
                document.getElementById("patientPhone");

            if (patientAge) patientAge.value = "";
            if (phoneField) phoneField.value = "";
        });
    }

    fillPatientDetails();

    // ======================================
    // 4. LOAD DOCTORS
    // ======================================

    const doctorSelect = document.getElementById("doctor");
    const doctorGrid = document.getElementById("doctorGrid");

    function createPhotoPlaceholder(doctorName) {
        const box = document.createElement("div");

        box.className = "doctor-photo-placeholder";

        box.textContent =
            (doctorName.replace(/^dr\.?\s*/i, "").charAt(0) || "D")
            .toUpperCase();

        return box;
    }

    function createDoctorCard(doctor) {
        const card = document.createElement("div");
        card.className = "doctor-card";

        const doctorName = (doctor.name || "").trim();

        if (doctor.image_url) {
            const image = document.createElement("img");

            image.src = doctor.image_url;
            image.alt = doctorName || "SmileCare Doctor";

            image.onerror = function () {
                image.replaceWith(createPhotoPlaceholder(doctorName));
            };

            card.appendChild(image);
        } else {
            card.appendChild(createPhotoPlaceholder(doctorName));
        }

        const info = document.createElement("div");
        info.className = "doctor-info";

        const name = document.createElement("h3");
        name.textContent = doctorName || "Doctor";

        const specialization = document.createElement("p");

        specialization.textContent =
            doctor.specialization || "Dental Specialist";

        const bookLink = document.createElement("a");

        bookLink.href = "#appointment";
        bookLink.textContent = "Book Consultation →";

        info.appendChild(name);
        info.appendChild(specialization);
        info.appendChild(bookLink);

        card.appendChild(info);

        return card;
    }

    let doctorObserver = null;

    if ("IntersectionObserver" in window) {
        doctorObserver = new IntersectionObserver(
            function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("visible");
                        doctorObserver.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.12 }
        );
    }

    let lastDoctorsData = "";

    function showDoctors(doctors) {

        if (doctorSelect) {
            const selected = doctorSelect.value;

            doctorSelect.innerHTML = doctors.length
                ? '<option value="">Choose your doctor</option>'
                : '<option value="">No doctors available</option>';

            doctors.forEach(function (doctor) {
                const option = document.createElement("option");

                option.value = doctor.name;

                option.textContent =
                    doctor.name + " - " +
                    (doctor.specialization || "Dental Specialist");

                doctorSelect.appendChild(option);
            });

            if (selected) {
                doctorSelect.value = selected;
            }
        }

        if (doctorGrid) {
            doctorGrid.innerHTML = "";

            if (doctors.length === 0) {
                doctorGrid.innerHTML =
                    "<p>No doctors are currently available.</p>";
                return;
            }

            doctors.forEach(function (doctor) {
                const card = createDoctorCard(doctor);

                doctorGrid.appendChild(card);
                card.classList.add("reveal");

                if (doctorObserver) {
                    doctorObserver.observe(card);
                } else {
                    card.classList.add("visible");
                }
            });
        }
    }

    async function loadDoctors(silent) {

        if (!silent) {
            if (doctorSelect) {
                doctorSelect.innerHTML =
                    '<option value="">Loading doctors...</option>';
            }

            if (doctorGrid) {
                doctorGrid.innerHTML = "<p>Loading doctors...</p>";
            }
        }

        try {
            const response = await fetch(API_URL + "/doctors");

            if (!response.ok) {
                throw new Error("Unable to load doctors.");
            }

            const doctors = await response.json();

            if (!Array.isArray(doctors)) {
                throw new Error("Invalid doctors data received.");
            }

            const newData = JSON.stringify(doctors);

            if (silent && newData === lastDoctorsData) {
                return;
            }

            lastDoctorsData = newData;
            showDoctors(doctors);

        } catch (error) {
            console.error("Doctors loading error:", error);

            if (silent) return;

            if (doctorSelect) {
                doctorSelect.innerHTML =
                    '<option value="">Doctors could not load. Please refresh.</option>';
            }

            if (doctorGrid) {
                doctorGrid.innerHTML =
                    "<p>Doctors could not load. Please refresh the page.</p>";
            }
        }
    }

    loadDoctors();

    // AUTO REFRESH DOCTORS
    setInterval(function () {
        if (!document.hidden) loadDoctors(true);
    }, 15000);

    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) loadDoctors(true);
    });

    // ======================================
    // 5. CLINIC TIMINGS FROM ADMIN SETTINGS
    // ======================================

    const appointmentTime =
        document.getElementById("appointmentTime");

    const appointmentDate =
        document.getElementById("appointmentDate");

    const formMessage =
        document.getElementById("formMessage");

    let clinicOpeningTime = "09:00";
    let clinicClosingTime = "17:00";
    let clinicSettingsLoaded = false;

    function formatTimeLabel(time) {
        const parts = time.split(":");

        let hour = Number(parts[0]);
        const minute = parts[1];

        const suffix = hour >= 12 ? "PM" : "AM";

        hour = hour % 12 || 12;

        return `${hour}:${minute} ${suffix}`;
    }

    function generateAppointmentTimes() {
        if (!appointmentTime) return;

        appointmentTime.innerHTML =
            '<option value="">Choose appointment time</option>';

        const openingParts = clinicOpeningTime.split(":");
        const closingParts = clinicClosingTime.split(":");

        let currentHour = Number(openingParts[0]);
        const openingMinute = Number(openingParts[1]);

        const closingHour = Number(closingParts[0]);
        const closingMinute = Number(closingParts[1]);

        // Hourly booking slots
        // Only show slots before clinic closing time

        while (
            currentHour * 60 + openingMinute <
            closingHour * 60 + closingMinute
        ) {
            const hourText =
                String(currentHour).padStart(2, "0");

            const minuteText =
                String(openingMinute).padStart(2, "0");

            const time =
                hourText + ":" + minuteText;

            const option = document.createElement("option");

            option.value = time;
            option.textContent = formatTimeLabel(time);

            appointmentTime.appendChild(option);

            currentHour++;
        }

        appointmentTime.disabled = false;
    }

    async function loadClinicSettings() {
        if (appointmentTime) {
            appointmentTime.disabled = true;
            appointmentTime.innerHTML =
                '<option value="">Loading clinic timings...</option>';
        }

        try {
            const response =
                await fetch(API_URL + "/clinic-settings");

            if (!response.ok) {
                throw new Error("Could not load clinic timings.");
            }

            const settings = await response.json();

            clinicOpeningTime =
                settings.opening_time || "09:00";

            clinicClosingTime =
                settings.closing_time || "17:00";

            clinicSettingsLoaded = true;

            generateAppointmentTimes();

            console.log(
                "Clinic timings loaded:",
                clinicOpeningTime,
                clinicClosingTime
            );

        } catch (error) {
            console.error("Clinic settings error:", error);

            // Default timings if settings cannot be loaded
            clinicOpeningTime = "09:00";
            clinicClosingTime = "17:00";

            clinicSettingsLoaded = true;

            generateAppointmentTimes();
        }
    }

    loadClinicSettings();

    // ======================================
    // 6. APPOINTMENT DATE CHECK
    // ======================================

    function getLocalDate() {
        const today = new Date();

        return new Date(
            today.getTime() -
            today.getTimezoneOffset() * 60000
        ).toISOString().split("T")[0];
    }

    if (appointmentDate) {
        appointmentDate.min = getLocalDate();

        appointmentDate.addEventListener("change", function () {

            if (!appointmentDate.value) return;

            const selectedDate =
                new Date(appointmentDate.value + "T00:00:00");

            if (selectedDate.getDay() === 5) {
                alert("Sorry! SmileCare Clinic is closed on Friday.");
                appointmentDate.value = "";
            }
        });
    }

    // ======================================
    // 7. APPOINTMENT BOOKING
    // ======================================

    const appointmentForm =
        document.getElementById("appointmentForm");

    if (appointmentForm) {

        appointmentForm.addEventListener(
            "submit",
            async function (event) {

                event.preventDefault();

                const token =
                    sessionStorage.getItem("patientToken");

                if (!token) {
                    alert("Please login before booking an appointment.");
                    window.location.href = "patient-login.html";
                    return;
                }

                if (!clinicSettingsLoaded) {
                    if (formMessage) {
                        formMessage.textContent =
                            "Please wait. Loading clinic timings...";
                    }
                    return;
                }

                const name =
                    patientName ? patientName.value.trim() : "";

                const email =
                    patientEmail ? patientEmail.value.trim() : "";

                const phoneElement =
                    document.getElementById("patientPhone");

                const serviceElement =
                    document.getElementById("service");

                const messageElement =
                    document.getElementById("message");

                const phone =
                    phoneElement ? phoneElement.value.trim() : "";

                const service =
                    serviceElement ? serviceElement.value : "";

                const doctor =
                    doctorSelect ? doctorSelect.value : "";

                const date =
                    appointmentDate ? appointmentDate.value : "";

                const time =
                    appointmentTime ? appointmentTime.value : "";

                const message =
                    messageElement ? messageElement.value.trim() : "";

                const age =
                    patientAge ? Number(patientAge.value) : 0;

                if (
                    !name || !email || !phone || !age ||
                    !service || !doctor || !date || !time
                ) {
                    if (formMessage) {
                        formMessage.textContent =
                            "Please complete all required fields.";
                    }
                    return;
                }

                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    if (formMessage) {
                        formMessage.textContent =
                            "Please enter a valid email address.";
                    }
                    return;
                }

                if (!Number.isInteger(age) || age < 1 || age > 120) {
                    if (formMessage) {
                        formMessage.textContent =
                            "Please enter a valid patient age (1 to 120).";
                    }
                    return;
                }

                if (!/^[0-9+\-\s]{10,15}$/.test(phone)) {
                    if (formMessage) {
                        formMessage.textContent =
                            "Please enter a valid phone number.";
                    }
                    return;
                }

                const selectedDate =
                    new Date(date + "T00:00:00");

                if (selectedDate.getDay() === 5) {
                    if (formMessage) {
                        formMessage.textContent =
                            "Clinic is closed on Friday.";
                    }
                    return;
                }

                // Check selected time against admin settings
                const validTimes = Array.from(
                    appointmentTime.options
                ).map(option => option.value);

                if (!validTimes.includes(time)) {
                    if (formMessage) {
                        formMessage.textContent =
                            "Please select a valid clinic appointment time.";
                    }
                    return;
                }

                const appointmentData = {
                    patient_name: name,
                    patient_age: age,
                    email: email,
                    phone: phone,
                    service: service,
                    doctor: doctor,
                    appointment_date: date,
                    appointment_time: time,
                    message: message
                };

                if (formMessage) {
                    formMessage.textContent =
                        "Booking your appointment...";
                }

                const submitButton =
                    appointmentForm.querySelector(
                        'button[type="submit"]'
                    );

                if (submitButton) {
                    submitButton.disabled = true;
                    submitButton.textContent = "Please Wait...";
                }

                try {
                    const response = await fetch(
                        API_URL + "/appointments",
                        {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                                "Authorization": "Bearer " + token
                            },
                            body: JSON.stringify(appointmentData)
                        }
                    );

                    const result = await response.text();

                    if (!response.ok) {
                        throw new Error(
                            result || "Appointment booking failed."
                        );
                    }

                    if (formMessage) {
                        formMessage.textContent =
                            "Appointment booked successfully for " +
                            name + "! Check My Dashboard.";
                    }

                    const keepMode =
                        bookingFor ? bookingFor.value : "self";

                    appointmentForm.reset();

                    if (bookingFor) {
                        bookingFor.value = keepMode;
                    }

                    fillPatientDetails();

                    // Restore dynamically generated time options
                    generateAppointmentTimes();

                } catch (error) {
                    console.error("Appointment booking error:", error);

                    if (formMessage) {
                        formMessage.textContent =
                            "Booking failed: " + error.message;
                    }

                } finally {
                    if (submitButton) {
                        submitButton.disabled = false;
                        submitButton.textContent =
                            "Request Appointment →";
                    }
                }
            }
        );
    }

    // ======================================
    // 8. FOOTER CURRENT YEAR
    // ======================================

    const yearElement =
        document.getElementById("currentYear");

    if (yearElement) {
        yearElement.textContent =
            new Date().getFullYear();
    }

    // ======================================
    // 9. SCROLL REVEAL ANIMATION
    // ======================================

    const revealElements = document.querySelectorAll(
        ".service-card, .feature-item, .contact-card"
    );

    if ("IntersectionObserver" in window) {

        const observer = new IntersectionObserver(
            function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("visible");
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.12 }
        );

        revealElements.forEach(function (element) {
            element.classList.add("reveal");
            observer.observe(element);
        });

    } else {
        revealElements.forEach(function (element) {
            element.classList.add("visible");
        });
    }

    console.log("SmileCare Dental Clinic Loaded Successfully!");

});
