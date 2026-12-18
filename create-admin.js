const mysql = require("mysql2");
const bcrypt = require("bcryptjs");

const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "Click@0912",
    database: "smilecare_db"
});

async function createAdmin() {
    const email = "trendsart6@gmail.com";
    const password = "Click@0912";

    const hashedPassword = await bcrypt.hash(password, 10);

    db.query(
        "INSERT INTO admins (name, email, password) VALUES (?, ?, ?)",
        ["SmileCare Admin", email, hashedPassword],
        (err) => {
            if (err) {
                console.log("Error:", err.message);
            } else {
                console.log("Admin created successfully!");
            }
            db.end();
        }
    );
}

createAdmin();