import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import db from "./db.js";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ message: "Smart Campus API is running" });
});

// Dashboard numbers
app.get("/api/dashboard", async (req, res) => {
  try {
    const [[resourceCount]] = await db.query("SELECT COUNT(*) AS total FROM resource");
    const [[pendingCount]] = await db.query("SELECT COUNT(*) AS total FROM booking WHERE status = 'Pending'");
    const [[approvedCount]] = await db.query("SELECT COUNT(*) AS total FROM booking WHERE status = 'Approved'");
    const [[userCount]] = await db.query("SELECT COUNT(*) AS total FROM campus_user");
    res.json({
      resources: resourceCount.total,
      pending: pendingCount.total,
      approved: approvedCount.total,
      users: userCount.total
    });
  } catch (error) {
    res.status(500).json({ message: "Dashboard data could not be loaded." });
  }
});

// List all resources
app.get("/api/resources", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT r.resource_id, r.resource_name, r.status,
             rt.type_name, l.location_name
      FROM resource r
      JOIN resource_type rt ON r.type_id = rt.type_id
      JOIN location l ON r.location_id = l.location_id
      ORDER BY r.resource_id
    `);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: "Resources could not be loaded." });
  }
});

// List booking requests
app.get("/api/bookings", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT b.booking_id, b.booking_date, b.start_time, b.end_time,
             b.purpose, b.status, r.resource_name, l.location_name
      FROM booking b
      JOIN booking_item bi ON b.booking_id = bi.booking_id
      JOIN resource r ON bi.resource_id = r.resource_id
      JOIN location l ON r.location_id = l.location_id
      ORDER BY b.booking_id DESC
    `);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: "Bookings could not be loaded." });
  }
});

// Create a booking request (demo uses sample student user_id = 1)
app.post("/api/bookings", async (req, res) => {
  const { resource_id, booking_date, start_time, end_time, purpose } = req.body;
  if (!resource_id || !booking_date || !start_time || !end_time || !purpose) {
    return res.status(400).json({ message: "Please fill all booking details." });
  }
  if (start_time >= end_time) {
    return res.status(400).json({ message: "End time must be later than start time." });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [resourceRows] = await connection.query(
      "SELECT status FROM resource WHERE resource_id = ? FOR UPDATE",
      [resource_id]
    );
    if (!resourceRows.length || resourceRows[0].status !== "Available") {
      await connection.rollback();
      return res.status(400).json({ message: "This resource is not available." });
    }

    const [conflicts] = await connection.query(`
      SELECT b.booking_id
      FROM booking b
      JOIN booking_item bi ON b.booking_id = bi.booking_id
      WHERE bi.resource_id = ?
        AND b.booking_date = ?
        AND b.status IN ('Pending', 'Approved')
        AND b.start_time < ?
        AND b.end_time > ?
    `, [resource_id, booking_date, end_time, start_time]);

    if (conflicts.length) {
      await connection.rollback();
      return res.status(409).json({ message: "This time slot is already booked. Please choose another time." });
    }

    const [bookingResult] = await connection.query(
      `INSERT INTO booking (user_id, booking_date, start_time, end_time, purpose, status)
       VALUES (1, ?, ?, ?, ?, 'Pending')`,
      [booking_date, start_time, end_time, purpose]
    );

    await connection.query(
      "INSERT INTO booking_item (booking_id, resource_id) VALUES (?, ?)",
      [bookingResult.insertId, resource_id]
    );

    await connection.query(
      "INSERT INTO audit_log (changed_by, action_description) VALUES (1, ?)",
      [`Created booking request #${bookingResult.insertId}`]
    );

    await connection.commit();
    res.status(201).json({ message: "Booking request created.", booking_id: bookingResult.insertId });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ message: "Booking could not be created." });
  } finally {
    connection.release();
  }
});

// Demo coordinator action: approve or reject a pending booking
app.patch("/api/bookings/:id/status", async (req, res) => {
  const { status } = req.body;
  if (!["Approved", "Rejected"].includes(status)) {
    return res.status(400).json({ message: "Status must be Approved or Rejected." });
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.query(
      "UPDATE booking SET status = ? WHERE booking_id = ? AND status = 'Pending'",
      [status, req.params.id]
    );
    if (!result.affectedRows) {
      await connection.rollback();
      return res.status(404).json({ message: "Pending booking not found." });
    }
    await connection.query(
      "INSERT INTO approval (booking_id, approver_id, decision, remarks) VALUES (?, 2, ?, ?)",
      [req.params.id, status, `Demo coordinator ${status.toLowerCase()} this request`]
    );
    await connection.query(
      "INSERT INTO audit_log (changed_by, action_description) VALUES (2, ?)",
      [`${status} booking #${req.params.id}`]
    );
    await connection.commit();
    res.json({ message: `Booking ${status.toLowerCase()}.` });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ message: "Booking status could not be updated." });
  } finally {
    connection.release();
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Smart Campus backend running on http://localhost:${PORT}`));
