
require("dotenv").config();

const express = require("express");
const mysql = require("mysql2");
const bcrypt = require("bcryptjs");
const cors = require("cors");
const jwt = require("jsonwebtoken");

const app = express();

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "smilecare_dev_secret_change_later";

app.use(cors());
app.use(express.json({ limit: "3mb" }));

// ==========================================
// MYSQL DATABASE CONNECTION
// ==========================================

const db = mysql.createPool({
    host: process.env.MYSQLHOST,
    port: Number(process.env.MYSQLPORT || 3306),
    user: process.env.MYSQLUSER,
    password: process.env.MYSQLPASSWORD,
    database: process.env.MYSQL_DATABASE || process.env.MYSQLDATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// ==========================================
// CREATE DATABASE TABLES
// ==========================================

async function initializeDatabase() {

    const connection = db.promise();

    await connection.query(`
        CREATE TABLE IF NOT EXISTS patients (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            email VARCHAR(255) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await connection.query(`
        CREATE TABLE IF NOT EXISTS admins (
            id INT AUTO_INCREMENT PRIMARY KEY,
            email VARCHAR(255) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await connection.query(`
        CREATE TABLE IF NOT EXISTS doctors (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            specialization VARCHAR(150) NOT NULL,
            image_url MEDIUMTEXT NULL,
            is_active BOOLEAN DEFAULT TRUE
        )
    `);

    await connection.query(`
        CREATE TABLE IF NOT EXISTS appointments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            patient_id INT NOT NULL,
            patient_name VARCHAR(150) NOT NULL,
            email VARCHAR(255) NOT NULL,
            phone VARCHAR(30) NOT NULL,
            service VARCHAR(150) NOT NULL,
            doctor VARCHAR(150) NOT NULL,
            appointment_date DATE NOT NULL,
            appointment_time TIME NOT NULL,
            message TEXT,
            status VARCHAR(30) DEFAULT 'Pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_patient_id (patient_id),
            INDEX idx_appointment_date (appointment_date)
        )
    `);

    await connection.query(`
        CREATE TABLE IF NOT EXISTS clinic_settings (
            id INT PRIMARY KEY,
            opening_time TIME NOT NULL,
            closing_time TIME NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP
        )
    `);

    await connection.query(`
        INSERT IGNORE INTO clinic_settings
        (id, opening_time, closing_time)
        VALUES (1, '09:00:00', '17:00:00')
    `);

    console.log("MySQL Connected Successfully!");
    console.log("Patients table ready");
    console.log("Admins table ready");
    console.log("Doctors table ready");
    console.log("Appointments table ready");
    console.log("Clinic settings ready");
}

// ==========================================
// HOME
// ==========================================

app.get("/", (req, res) => {
    res.send("Welcome to SmileCare Dental Clinic Backend!");
});

// ==========================================
// TOKEN FUNCTIONS
// ==========================================

function getToken(req) {
    const authHeader = req.headers.authorization;

    if (!authHeader) return null;

    return authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : authHeader;
}

function verifyPatient(req, res, next) {

    const token = getToken(req);

    if (!token) {
        return res.status(401).send("Please login first");
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);

        if (decoded.role !== "patient") {
            return res.status(403).send("Patient access required");
        }

        req.patient = decoded;
        next();

    } catch (error) {
        return res.status(401).send("Invalid or expired login");
    }
}

function verifyAdmin(req, res, next) {

    const token = getToken(req);

    if (!token) {
        return res.status(401).send("Please login first");
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);

        if (decoded.role !== "admin") {
            return res.status(403).send("Admin access required");
        }

        req.admin = decoded;
        next();

    } catch (error) {
        return res.status(401).send("Invalid or expired token");
    }
}

// ==========================================
// PATIENT REGISTRATION
// ==========================================

app.post("/register", async (req, res) => {

    const { name, email, password } = req.body;

    if (!name || !email || !password) {
        return res.status(400).send("All fields are required");
    }

    if (password.length < 6) {
        return res.status(400).send("Password must be at least 6 characters");
    }

    try {

        const hashedPassword = await bcrypt.hash(password, 10);

        db.query(
            "INSERT INTO patients (name, email, password) VALUES (?, ?, ?)",
            [name.trim(), email.trim().toLowerCase(), hashedPassword],
            (err) => {

                if (err) {

                    if (err.code === "ER_DUP_ENTRY") {
                        return res.status(409).send("Email already registered");
                    }

                    console.log(err);
                    return res.status(500).send("Registration failed");
                }

                res.status(201).send("Patient registered successfully!");
            }
        );

    } catch (error) {

        console.log(error);
        res.status(500).send("Server error");
    }
});

// ==========================================
// PATIENT LOGIN
// ==========================================

app.post("/patient-login", (req, res) => {

    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).send("Email and password are required");
    }

    db.query(
        "SELECT id, name, email, password FROM patients WHERE email = ?",
        [email.trim().toLowerCase()],
        async (err, results) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Server error");
            }

            if (results.length === 0) {
                return res.status(401).send("Invalid email or password");
            }

            const patient = results[0];

            try {

                const validPassword = await bcrypt.compare(
                    password,
                    patient.password
                );

                if (!validPassword) {
                    return res.status(401).send("Invalid email or password");
                }

                const token = jwt.sign(
                    { id: patient.id, role: "patient" },
                    JWT_SECRET,
                    { expiresIn: "2h" }
                );

                res.json({
                    message: "Patient login successful",
                    token,
                    patient: {
                        id: patient.id,
                        name: patient.name,
                        email: patient.email
                    }
                });

            } catch (error) {

                console.log(error);
                res.status(500).send("Login failed");
            }
        }
    );
});

// ==========================================
// IMAGE VALIDATION
// ==========================================

function checkImage(value) {

    if (!value) return null;

    if (typeof value !== "string") {
        return "Invalid image";
    }

    if (value.length > 1500000) {
        return "Image is too large. Please choose a smaller photo.";
    }

    if (
        !/^data:image\/(jpeg|png|webp);base64,/.test(value) &&
        !/^https?:\/\//.test(value)
    ) {
        return "Invalid image format";
    }

    return null;
}

// ==========================================
// GET ACTIVE DOCTORS
// ==========================================

app.get("/doctors", (req, res) => {

    db.query(
        `SELECT id, name, specialization, image_url
         FROM doctors
         WHERE is_active = TRUE
         ORDER BY id ASC`,
        (err, results) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to fetch doctors");
            }

            res.json(results);
        }
    );
});

// ==========================================
// ADMIN ADD DOCTOR
// ==========================================

app.post("/doctors", verifyAdmin, (req, res) => {

    const { name, specialization, image_url } = req.body;

    if (!name || !specialization) {
        return res.status(400).send("Doctor name and specialization are required");
    }

    const imageError = checkImage(image_url);

    if (imageError) {
        return res.status(400).send(imageError);
    }

    db.query(
        `SELECT id FROM doctors
         WHERE LOWER(TRIM(name)) = ?
         AND is_active = TRUE LIMIT 1`,
        [name.trim().toLowerCase()],
        (findErr, found) => {

            if (findErr) {
                console.log(findErr);
                return res.status(500).send("Unable to add doctor");
            }

            if (found.length > 0) {
                return res.status(409).send("This doctor already exists");
            }

            db.query(
                `INSERT INTO doctors
                 (name, specialization, image_url, is_active)
                 VALUES (?, ?, ?, TRUE)`,
                [name.trim(), specialization.trim(), image_url || null],
                (err, result) => {

                    if (err) {
                        console.log(err);
                        return res.status(500).send("Unable to add doctor");
                    }

                    res.status(201).json({
                        message: "Doctor added successfully!",
                        doctorId: result.insertId
                    });
                }
            );
        }
    );
});

// ==========================================
// ADMIN EDIT DOCTOR
// ==========================================

app.put("/doctors/:id", verifyAdmin, (req, res) => {

    const { name, specialization } = req.body;
    const doctorId = Number(req.params.id);

    if (!Number.isInteger(doctorId) || doctorId <= 0) {
        return res.status(400).send("Invalid doctor ID");
    }

    if (!name || !specialization) {
        return res.status(400).send("Doctor name and specialization are required");
    }

    db.query(
        `SELECT id FROM doctors
         WHERE LOWER(TRIM(name)) = ?
         AND is_active = TRUE
         AND id <> ? LIMIT 1`,
        [name.trim().toLowerCase(), doctorId],
        (findErr, found) => {

            if (findErr) {
                console.log(findErr);
                return res.status(500).send("Unable to update doctor");
            }

            if (found.length > 0) {
                return res.status(409).send("Another doctor with this name already exists");
            }

            db.query(
                "UPDATE doctors SET name = ?, specialization = ? WHERE id = ?",
                [name.trim(), specialization.trim(), doctorId],
                (err, result) => {

                    if (err) {
                        console.log(err);
                        return res.status(500).send("Unable to update doctor");
                    }

                    if (result.affectedRows === 0) {
                        return res.status(404).send("Doctor not found");
                    }

                    res.send("Doctor updated successfully!");
                }
            );
        }
    );
});

// ==========================================
// ADMIN UPDATE / REMOVE DOCTOR PHOTO
// ==========================================

app.put("/doctors/:id/image", verifyAdmin, (req, res) => {

    const doctorId = Number(req.params.id);
    const { image_url } = req.body;

    if (!Number.isInteger(doctorId) || doctorId <= 0) {
        return res.status(400).send("Invalid doctor ID");
    }

    const imageError = checkImage(image_url);

    if (imageError) {
        return res.status(400).send(imageError);
    }

    db.query(
        "UPDATE doctors SET image_url = ? WHERE id = ?",
        [image_url || null, doctorId],
        (err, result) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to update photo");
            }

            if (result.affectedRows === 0) {
                return res.status(404).send("Doctor not found");
            }

            res.send(
                image_url
                    ? "Photo updated successfully!"
                    : "Photo removed successfully!"
            );
        }
    );
});

// ==========================================
// ADMIN DELETE DOCTOR (SOFT DELETE)
// ==========================================

app.delete("/doctors/:id", verifyAdmin, (req, res) => {

    const doctorId = Number(req.params.id);

    if (!Number.isInteger(doctorId) || doctorId <= 0) {
        return res.status(400).send("Invalid doctor ID");
    }

    db.query(
        "UPDATE doctors SET is_active = FALSE WHERE id = ?",
        [doctorId],
        (err, result) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to delete doctor");
            }

            if (result.affectedRows === 0) {
                return res.status(404).send("Doctor not found");
            }

            res.send("Doctor removed successfully!");
        }
    );
});

// ==========================================
// TIME FUNCTIONS
// ==========================================

function timeToMinutes(time) {

    const parts = String(time).slice(0, 5).split(":");

    return Number(parts[0]) * 60 + Number(parts[1]);
}

function generateAllowedTimes(openingTime, closingTime) {

    const opening = timeToMinutes(openingTime);
    const closing = timeToMinutes(closingTime);

    const times = [];

    for (let minutes = opening; minutes + 60 <= closing; minutes += 60) {

        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;

        times.push(
            String(hours).padStart(2, "0") + ":" +
            String(mins).padStart(2, "0")
        );
    }

    return times;
}

// ==========================================
// GET CLINIC SETTINGS
// ==========================================

app.get("/clinic-settings", (req, res) => {

    db.query(
        "SELECT opening_time, closing_time FROM clinic_settings WHERE id = 1",
        (err, results) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to fetch clinic timings");
            }

            if (results.length === 0) {
                return res.status(503).send("Clinic timings are not ready yet");
            }

            res.json({
                opening_time: String(results[0].opening_time).slice(0, 5),
                closing_time: String(results[0].closing_time).slice(0, 5)
            });
        }
    );
});

// ==========================================
// ADMIN UPDATE CLINIC SETTINGS
// ==========================================

app.put("/clinic-settings", verifyAdmin, (req, res) => {

    const { opening_time, closing_time } = req.body;

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
        !timePattern.test(opening_time || "") ||
        !timePattern.test(closing_time || "")
    ) {
        return res.status(400).send("Please enter valid opening and closing times");
    }

    if (timeToMinutes(opening_time) >= timeToMinutes(closing_time)) {
        return res.status(400).send("Closing time must be later than opening time");
    }

    db.query(
        `UPDATE clinic_settings
         SET opening_time = ?, closing_time = ?
         WHERE id = 1`,
        [opening_time + ":00", closing_time + ":00"],
        (err, result) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to update clinic timings");
            }

            if (result.affectedRows === 0) {
                return res.status(500).send("Clinic settings are not ready yet");
            }

            res.send("Clinic timings updated successfully!");
        }
    );
});

// ==========================================
// PATIENT BOOK APPOINTMENT
// PATIENT AGE NOT REQUIRED
// ==========================================

app.post("/appointments", verifyPatient, (req, res) => {

    const {
        patient_name,
        email,
        phone,
        service,
        doctor,
        appointment_date,
        appointment_time,
        message
    } = req.body;

    if (
        !patient_name ||
        !email ||
        !phone ||
        !service ||
        !doctor ||
        !appointment_date ||
        !appointment_time
    ) {
        return res.status(400).send("Please fill all appointment fields");
    }

    if (!/^[0-9+\-\s]{10,15}$/.test(String(phone).trim())) {
        return res.status(400).send("Please enter a valid phone number");
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(appointment_date)) {
        return res.status(400).send("Invalid appointment date");
    }

    const selectedDate = new Date(appointment_date + "T00:00:00Z");

    if (
        isNaN(selectedDate.getTime()) ||
        selectedDate.toISOString().slice(0, 10) !== appointment_date
    ) {
        return res.status(400).send("Invalid appointment date");
    }

    // Friday Closed
    if (selectedDate.getUTCDay() === 5) {
        return res.status(400).send("Clinic is closed on Friday");
    }

    db.query(
        "SELECT opening_time, closing_time FROM clinic_settings WHERE id = 1",
        (settingsErr, settings) => {

            if (settingsErr) {
                console.log(settingsErr);
                return res.status(500).send("Unable to check clinic timings");
            }

            if (settings.length === 0) {
                return res.status(503).send("Clinic timings are not ready yet");
            }

            const allowedTimes = generateAllowedTimes(
                settings[0].opening_time,
                settings[0].closing_time
            );

            if (!allowedTimes.includes(appointment_time)) {
                return res.status(400).send(
                    "Please select a time within clinic opening hours"
                );
            }

            db.query(
                "SELECT id FROM doctors WHERE name = ? AND is_active = TRUE LIMIT 1",
                [doctor],
                (err, doctors) => {

                    if (err) {
                        console.log(err);
                        return res.status(500).send("Unable to verify doctor");
                    }

                    if (doctors.length === 0) {
                        return res.status(400).send("Selected doctor is not available");
                    }

                    const checkSql = `
                        SELECT id FROM appointments
                        WHERE doctor = ?
                        AND appointment_date = ?
                        AND appointment_time = ?
                        AND (status IS NULL OR status NOT IN ('Rejected', 'Cancelled'))
                        LIMIT 1
                    `;

                    db.query(
                        checkSql,
                        [doctor, appointment_date, appointment_time],
                        (err, existing) => {

                            if (err) {
                                console.log(err);
                                return res.status(500).send("Unable to check appointment slot");
                            }

                            if (existing.length > 0) {
                                return res.status(409).send(
                                    "This doctor already has an appointment at this time. Please choose another slot."
                                );
                            }

                            const insertSql = `
                                INSERT INTO appointments
                                (patient_id, patient_name, email, phone,
                                 service, doctor, appointment_date, appointment_time,
                                 message, status)
                                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
                            `;

                            db.query(
                                insertSql,
                                [
                                    req.patient.id,
                                    patient_name.trim(),
                                    email.trim().toLowerCase(),
                                    String(phone).trim(),
                                    service,
                                    doctor,
                                    appointment_date,
                                    appointment_time,
                                    message || ""
                                ],
                                (err) => {

                                    if (err) {
                                        console.log(err);
                                        return res.status(500).send("Appointment booking failed");
                                    }

                                    res.status(201).send("Appointment booked successfully!");
                                }
                            );
                        }
                    );
                }
            );
        }
    );
});

// ==========================================
// PATIENT VIEW OWN APPOINTMENTS
// ==========================================

app.get("/my-appointments", verifyPatient, (req, res) => {

    const sql = `
        SELECT id, patient_name, email, phone, service, doctor,
               appointment_date, appointment_time, status, message
        FROM appointments
        WHERE patient_id = ?
        ORDER BY id DESC
    `;

    db.query(sql, [req.patient.id], (err, appointments) => {

        if (err) {
            console.log(err);
            return res.status(500).send("Unable to fetch appointments");
        }

        res.json(appointments);
    });
});

// ==========================================
// PATIENT CANCEL OWN PENDING APPOINTMENT
// ==========================================

app.put("/my-appointments/:id/cancel", verifyPatient, (req, res) => {

    const appointmentId = Number(req.params.id);

    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
        return res.status(400).send("Invalid appointment ID");
    }

    db.query(
        `UPDATE appointments
         SET status = 'Cancelled'
         WHERE id = ?
         AND patient_id = ?
         AND status = 'Pending'`,
        [appointmentId, req.patient.id],
        (err, result) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to cancel appointment");
            }

            if (result.affectedRows === 0) {

                db.query(
                    "SELECT id, status FROM appointments WHERE id = ? AND patient_id = ?",
                    [appointmentId, req.patient.id],
                    (findErr, rows) => {

                        if (findErr) {
                            console.log(findErr);
                            return res.status(500).send("Unable to check appointment");
                        }

                        if (rows.length === 0) {
                            return res.status(404).send("Appointment not found");
                        }

                        return res.status(403).send(
                            "Only Pending appointments can be cancelled"
                        );
                    }
                );

                return;
            }

            res.send("Appointment cancelled successfully!");
        }
    );
});

// ==========================================
// ADMIN LOGIN
// ==========================================

app.post("/admin-login", (req, res) => {

    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).send("Email and password are required");
    }

    db.query(
        "SELECT * FROM admins WHERE email = ?",
        [email.trim().toLowerCase()],
        async (err, results) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Server error");
            }

            if (results.length === 0) {
                return res.status(401).send("Invalid email or password");
            }

            const admin = results[0];

            try {

                const validPassword = await bcrypt.compare(
                    password,
                    admin.password
                );

                if (!validPassword) {
                    return res.status(401).send("Invalid email or password");
                }

                const token = jwt.sign(
                    { id: admin.id, role: "admin" },
                    JWT_SECRET,
                    { expiresIn: "2h" }
                );

                res.json({
                    message: "Admin login successful",
                    token
                });

            } catch (error) {

                console.log(error);
                res.status(500).send("Login failed");
            }
        }
    );
});

// ==========================================
// ADMIN VIEW PATIENTS
// ==========================================

app.get("/patients", verifyAdmin, (req, res) => {

    db.query(
        "SELECT id, name, email, created_at FROM patients",
        (err, results) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to fetch patients");
            }

            res.json(results);
        }
    );
});

// ==========================================
// ADMIN VIEW ALL APPOINTMENTS
// ==========================================

app.get("/appointments", verifyAdmin, (req, res) => {

    db.query(
        "SELECT * FROM appointments ORDER BY id DESC",
        (err, results) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to fetch appointments");
            }

            res.json(results);
        }
    );
});

// ==========================================
// ADMIN APPROVE / REJECT APPOINTMENT
// ==========================================

app.put("/appointments/:id/status", verifyAdmin, (req, res) => {

    const { status } = req.body;
    const appointmentId = Number(req.params.id);

    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
        return res.status(400).send("Invalid appointment ID");
    }

    if (!["Approved", "Rejected"].includes(status)) {
        return res.status(400).send("Invalid appointment status");
    }

    db.query(
        `UPDATE appointments
         SET status = ?
         WHERE id = ?
         AND status = 'Pending'`,
        [status, appointmentId],
        (err, result) => {

            if (err) {
                console.log(err);
                return res.status(500).send("Unable to update appointment");
            }

            if (result.affectedRows === 0) {
                return res.status(404).send(
                    "Appointment not found or it is no longer Pending"
                );
            }

            res.send("Appointment status updated successfully!");
        }
    );
});

// ==========================================
// START SERVER AFTER DATABASE INITIALIZATION
// ==========================================

initializeDatabase()
    .then(() => {

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`SmileCare Server running on port ${PORT}`);
        });

    })
    .catch((error) => {

        console.error("Database initialization failed:", error);
        process.exit(1);
    });
