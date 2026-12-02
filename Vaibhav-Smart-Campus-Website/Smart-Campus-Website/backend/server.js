import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "./db.js";

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET.startsWith("replace-")) {
  throw new Error("Set JWT_SECRET to a random value of at least 32 characters in backend/.env.");
}

const app = express();
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

const asyncRoute = handler => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const httpError = (status, message) => Object.assign(new Error(message), { status });

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role_name)) {
      return res.status(403).json({ message: "Your role is not permitted to perform this action." });
    }
    next();
  };
}

const operationalRoles = ["Coordinator", "Department Admin"];
const canReviewBookings = ["Faculty", ...operationalRoles];
const canManageMaintenance = ["Maintenance Staff", ...operationalRoles];
const canManageResources = operationalRoles;

const authenticate = asyncRoute(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    throw httpError(401, "Please sign in to continue.");
  }

  let tokenData;
  try {
    tokenData = jwt.verify(token, JWT_SECRET);
  } catch {
    throw httpError(401, "Your session has expired. Please sign in again.");
  }

  const [users] = await db.query(
    `SELECT u.user_id, u.full_name, u.email, u.dept_id, r.role_name
     FROM campus_user u
     JOIN role r ON r.role_id = u.role_id
     WHERE u.user_id = ?`,
    [tokenData.sub]
  );
  if (!users.length) {
    throw httpError(401, "Account not found. Please sign in again.");
  }
  req.user = users[0];
  next();
});

app.get("/api/health", (req, res) => {
  res.json({ message: "Smart Campus API is running" });
});

app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const [users] = await db.query(
    `SELECT u.user_id, u.full_name, u.email, u.password_hash, u.dept_id, r.role_name
     FROM campus_user u
     JOIN role r ON r.role_id = u.role_id
     WHERE LOWER(u.email) = ?`,
    [email]
  );
  if (!users.length || !(await bcrypt.compare(password, users[0].password_hash))) {
    throw httpError(401, "Email or password is incorrect.");
  }

  const user = users[0];
  const token = jwt.sign({ sub: user.user_id }, JWT_SECRET, { expiresIn: "8h" });
  res.json({
    token,
    user: {
      user_id: user.user_id,
      full_name: user.full_name,
      email: user.email,
      dept_id: user.dept_id,
      role_name: user.role_name
    }
  });
}));

app.use("/api", authenticate);

app.get("/api/auth/me", (req, res) => {
  res.json({ user: req.user });
});

app.get("/api/dashboard", asyncRoute(async (req, res) => {
  const user = req.user;
  const [[resourceCount]] = await db.query("SELECT COUNT(*) AS total FROM resource");
  let pending = 0;
  let approved = 0;
  let users = 0;

  if (user.role_name === "Management") {
    const [[pendingCount]] = await db.query("SELECT COUNT(*) AS total FROM booking WHERE status = 'Pending'");
    const [[approvedCount]] = await db.query("SELECT COUNT(*) AS total FROM booking WHERE status = 'Approved'");
    const [[userCount]] = await db.query("SELECT COUNT(*) AS total FROM campus_user");
    pending = pendingCount.total;
    approved = approvedCount.total;
    users = userCount.total;
  } else if (user.role_name === "Maintenance Staff") {
    const [[ticketCount]] = await db.query(
      `SELECT COUNT(*) AS total FROM maintenance m
       JOIN resource r ON r.resource_id = m.resource_id
       JOIN location l ON l.location_id = r.location_id
       WHERE l.dept_id = ? AND m.status <> 'Resolved'`,
      [user.dept_id]
    );
    pending = ticketCount.total;
  } else if (operationalRoles.includes(user.role_name)) {
    const [[counts]] = await db.query(
      `SELECT
         SUM(b.status = 'Pending') AS pending,
         SUM(b.status = 'Approved') AS approved
       FROM booking b
       JOIN booking_item bi ON bi.booking_id = b.booking_id
       JOIN resource r ON r.resource_id = bi.resource_id
       JOIN location l ON l.location_id = r.location_id
       WHERE l.dept_id = ?`,
      [user.dept_id]
    );
    pending = counts.pending || 0;
    approved = counts.approved || 0;
  } else {
    const [[counts]] = await db.query(
      `SELECT
         SUM(status = 'Pending') AS pending,
         SUM(status = 'Approved') AS approved
       FROM booking WHERE user_id = ?`,
      [user.user_id]
    );
    pending = counts.pending || 0;
    approved = counts.approved || 0;
  }

  res.json({ resources: resourceCount.total, pending, approved, users });
}));

app.get("/api/resources", requireRole(
  "Student", "Faculty", "Coordinator", "Department Admin", "Maintenance Staff"
), asyncRoute(async (req, res) => {
  const params = [];
  let departmentFilter = "";
  if (["Coordinator", "Department Admin", "Maintenance Staff"].includes(req.user.role_name)) {
    departmentFilter = "WHERE l.dept_id = ?";
    params.push(req.user.dept_id);
  }
  const [rows] = await db.query(
    `SELECT r.resource_id, r.resource_name, r.status, r.type_id,
            rt.type_name, r.location_id, l.location_name
     FROM resource r
     JOIN resource_type rt ON r.type_id = rt.type_id
     JOIN location l ON r.location_id = l.location_id
     ${departmentFilter}
     ORDER BY r.resource_id`,
    params
  );
  res.json(rows);
}));

app.get("/api/resource-options", requireRole(...canManageResources), asyncRoute(async (req, res) => {
  const [types] = await db.query("SELECT type_id, type_name FROM resource_type ORDER BY type_name");
  const [locations] = await db.query(
    "SELECT location_id, location_name FROM location WHERE dept_id = ? ORDER BY location_name",
    [req.user.dept_id]
  );
  res.json({ types, locations });
}));

app.post("/api/resources", requireRole(...canManageResources), asyncRoute(async (req, res) => {
  const resourceName = String(req.body.resource_name || "").trim();
  const typeId = Number(req.body.type_id);
  const locationId = Number(req.body.location_id);
  if (!resourceName || !typeId || !locationId) {
    throw httpError(400, "Resource name, type, and location are required.");
  }

  const [locations] = await db.query(
    "SELECT location_id FROM location WHERE location_id = ? AND dept_id = ?",
    [locationId, req.user.dept_id]
  );
  if (!locations.length) throw httpError(403, "You can only add resources to your department.");

  const [result] = await db.query(
    "INSERT INTO resource (resource_name, type_id, location_id, status) VALUES (?, ?, ?, 'Available')",
    [resourceName, typeId, locationId]
  );
  await db.query(
    "INSERT INTO audit_log (changed_by, action_description) VALUES (?, ?)",
    [req.user.user_id, `Added resource #${result.insertId}`]
  );
  res.status(201).json({ message: "Resource added.", resource_id: result.insertId });
}));

app.patch("/api/resources/:id/status", requireRole(...canManageResources), asyncRoute(async (req, res) => {
  const { status } = req.body;
  if (!["Available", "Unavailable"].includes(status)) {
    throw httpError(400, "Resource status must be Available or Unavailable.");
  }
  const [resources] = await db.query(
    `SELECT r.resource_id FROM resource r
     JOIN location l ON l.location_id = r.location_id
     WHERE r.resource_id = ? AND l.dept_id = ?`,
    [req.params.id, req.user.dept_id]
  );
  if (!resources.length) throw httpError(404, "Department resource not found.");
  if (status === "Available") {
    const [[activeTickets]] = await db.query(
      "SELECT COUNT(*) AS total FROM maintenance WHERE resource_id = ? AND status <> 'Resolved'",
      [req.params.id]
    );
    if (activeTickets.total > 0) throw httpError(409, "Resolve all maintenance tickets before making this resource available.");
  }
  await db.query("UPDATE resource SET status = ? WHERE resource_id = ?", [status, req.params.id]);
  await db.query(
    "INSERT INTO audit_log (changed_by, action_description) VALUES (?, ?)",
    [req.user.user_id, `Changed resource #${req.params.id} status to ${status}`]
  );
  res.json({ message: "Resource status updated." });
}));

app.get("/api/bookings", requireRole(
  "Student", "Faculty", "Coordinator", "Department Admin"
), asyncRoute(async (req, res) => {
  const user = req.user;
  let filter;
  let params;
  if (user.role_name === "Student") {
    filter = "WHERE b.user_id = ?";
    params = [user.user_id];
  } else if (user.role_name === "Faculty") {
    filter = "WHERE b.user_id = ? OR (l.dept_id = ? AND b.status = 'Pending')";
    params = [user.user_id, user.dept_id];
  } else {
    filter = "WHERE l.dept_id = ?";
    params = [user.dept_id];
  }
  const [rows] = await db.query(
    `SELECT b.booking_id, b.user_id, u.full_name AS requester_name,
            b.booking_date, b.start_time, b.end_time, b.purpose, b.status,
            r.resource_name, l.location_name
     FROM booking b
     JOIN campus_user u ON u.user_id = b.user_id
     JOIN booking_item bi ON bi.booking_id = b.booking_id
     JOIN resource r ON r.resource_id = bi.resource_id
     JOIN location l ON l.location_id = r.location_id
     ${filter}
     ORDER BY b.booking_id DESC`,
    params
  );
  res.json(rows);
}));

app.post("/api/bookings", requireRole("Student", "Faculty"), asyncRoute(async (req, res) => {
  const { resource_id, booking_date, start_time, end_time, purpose } = req.body;
  if (!resource_id || !booking_date || !start_time || !end_time || !String(purpose || "").trim()) {
    throw httpError(400, "Please fill all booking details.");
  }
  if (start_time >= end_time) {
    throw httpError(400, "End time must be later than start time.");
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [resourceRows] = await connection.query(
      "SELECT status FROM resource WHERE resource_id = ? FOR UPDATE",
      [resource_id]
    );
    if (!resourceRows.length || resourceRows[0].status !== "Available") {
      throw httpError(400, "This resource is not available.");
    }

    const [conflicts] = await connection.query(
      `SELECT b.booking_id
       FROM booking b
       JOIN booking_item bi ON bi.booking_id = b.booking_id
       WHERE bi.resource_id = ? AND b.booking_date = ?
         AND b.status IN ('Pending', 'Approved')
         AND b.start_time < ? AND b.end_time > ?`,
      [resource_id, booking_date, end_time, start_time]
    );
    if (conflicts.length) {
      throw httpError(409, "This time slot is already booked. Choose another time.");
    }

    const [bookingResult] = await connection.query(
      `INSERT INTO booking (user_id, booking_date, start_time, end_time, purpose, status)
       VALUES (?, ?, ?, ?, ?, 'Pending')`,
      [req.user.user_id, booking_date, start_time, end_time, String(purpose).trim()]
    );
    await connection.query(
      "INSERT INTO booking_item (booking_id, resource_id) VALUES (?, ?)",
      [bookingResult.insertId, resource_id]
    );
    await connection.query(
      "INSERT INTO audit_log (changed_by, action_description) VALUES (?, ?)",
      [req.user.user_id, `Created booking request #${bookingResult.insertId}`]
    );
    await connection.commit();
    res.status(201).json({ message: "Booking request created.", booking_id: bookingResult.insertId });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.patch("/api/bookings/:id/status", requireRole(...canReviewBookings), asyncRoute(async (req, res) => {
  const { status } = req.body;
  if (!["Approved", "Rejected"].includes(status)) {
    throw httpError(400, "Status must be Approved or Rejected.");
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [bookings] = await connection.query(
      `SELECT b.booking_id, b.user_id, b.status, l.dept_id
       FROM booking b
       JOIN booking_item bi ON bi.booking_id = b.booking_id
       JOIN resource r ON r.resource_id = bi.resource_id
       JOIN location l ON l.location_id = r.location_id
       WHERE b.booking_id = ? FOR UPDATE`,
      [req.params.id]
    );
    const booking = bookings[0];
    if (!booking || booking.dept_id !== req.user.dept_id) {
      throw httpError(404, "Department booking not found.");
    }
    if (booking.status !== "Pending") throw httpError(409, "Only pending bookings can be reviewed.");
    if (booking.user_id === req.user.user_id) throw httpError(403, "You cannot review your own booking.");

    await connection.query(
      "UPDATE booking SET status = ? WHERE booking_id = ?",
      [status, booking.booking_id]
    );
    await connection.query(
      "INSERT INTO approval (booking_id, approver_id, decision, remarks) VALUES (?, ?, ?, ?)",
      [booking.booking_id, req.user.user_id, status, `${req.user.role_name} ${status.toLowerCase()} this request`]
    );
    await connection.query(
      "INSERT INTO audit_log (changed_by, action_description) VALUES (?, ?)",
      [req.user.user_id, `${status} booking #${booking.booking_id}`]
    );
    await connection.commit();
    res.json({ message: `Booking ${status.toLowerCase()}.` });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.patch("/api/bookings/:id/cancel", requireRole("Student", "Faculty"), asyncRoute(async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [bookings] = await connection.query(
      "SELECT booking_id, status FROM booking WHERE booking_id = ? AND user_id = ? FOR UPDATE",
      [req.params.id, req.user.user_id]
    );
    const booking = bookings[0];
    if (!booking) throw httpError(404, "Your booking was not found.");
    if (!["Pending", "Approved"].includes(booking.status)) {
      throw httpError(409, "Only pending or approved bookings can be cancelled.");
    }
    await connection.query("UPDATE booking SET status = 'Cancelled' WHERE booking_id = ?", [booking.booking_id]);
    await connection.query(
      "INSERT INTO cancellation (booking_id, cancelled_by, reason) VALUES (?, ?, ?)",
      [booking.booking_id, req.user.user_id, String(req.body.reason || "Cancelled by requester").slice(0, 255)]
    );
    await connection.query(
      "INSERT INTO audit_log (changed_by, action_description) VALUES (?, ?)",
      [req.user.user_id, `Cancelled booking #${booking.booking_id}`]
    );
    await connection.commit();
    res.json({ message: "Booking cancelled." });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.get("/api/maintenance", requireRole(...canManageMaintenance), asyncRoute(async (req, res) => {
  const [rows] = await db.query(
    `SELECT m.maintenance_id, m.resource_id, r.resource_name, l.location_name,
            m.issue_description, m.status, m.reported_at, u.full_name AS reported_by
     FROM maintenance m
     JOIN resource r ON r.resource_id = m.resource_id
     JOIN location l ON l.location_id = r.location_id
     JOIN campus_user u ON u.user_id = m.reported_by
     WHERE l.dept_id = ?
     ORDER BY m.reported_at DESC`,
    [req.user.dept_id]
  );
  res.json(rows);
}));

app.post("/api/maintenance", requireRole(...canManageMaintenance), asyncRoute(async (req, res) => {
  const resourceId = Number(req.body.resource_id);
  const issue = String(req.body.issue_description || "").trim();
  if (!resourceId || !issue) throw httpError(400, "Choose a resource and describe the issue.");

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [resources] = await connection.query(
      `SELECT r.resource_id FROM resource r
       JOIN location l ON l.location_id = r.location_id
       WHERE r.resource_id = ? AND l.dept_id = ? FOR UPDATE`,
      [resourceId, req.user.dept_id]
    );
    if (!resources.length) throw httpError(404, "Department resource not found.");
    const [result] = await connection.query(
      `INSERT INTO maintenance (resource_id, reported_by, issue_description, status)
       VALUES (?, ?, ?, 'Open')`,
      [resourceId, req.user.user_id, issue]
    );
    await connection.query("UPDATE resource SET status = 'Maintenance' WHERE resource_id = ?", [resourceId]);
    await connection.query(
      "INSERT INTO audit_log (changed_by, action_description) VALUES (?, ?)",
      [req.user.user_id, `Created maintenance ticket #${result.insertId}`]
    );
    await connection.commit();
    res.status(201).json({ message: "Maintenance ticket created.", maintenance_id: result.insertId });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.patch("/api/maintenance/:id/status", requireRole(...canManageMaintenance), asyncRoute(async (req, res) => {
  const { status } = req.body;
  if (!["Open", "In Progress", "Resolved"].includes(status)) {
    throw httpError(400, "Choose Open, In Progress, or Resolved.");
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [tickets] = await connection.query(
      `SELECT m.maintenance_id, m.resource_id
       FROM maintenance m
       JOIN resource r ON r.resource_id = m.resource_id
       JOIN location l ON l.location_id = r.location_id
       WHERE m.maintenance_id = ? AND l.dept_id = ? FOR UPDATE`,
      [req.params.id, req.user.dept_id]
    );
    const ticket = tickets[0];
    if (!ticket) throw httpError(404, "Department maintenance ticket not found.");
    await connection.query("UPDATE maintenance SET status = ? WHERE maintenance_id = ?", [status, ticket.maintenance_id]);
    if (status === "Resolved") {
      const [[active]] = await connection.query(
        "SELECT COUNT(*) AS total FROM maintenance WHERE resource_id = ? AND status <> 'Resolved'",
        [ticket.resource_id]
      );
      if (active.total === 0) {
        await connection.query("UPDATE resource SET status = 'Available' WHERE resource_id = ?", [ticket.resource_id]);
      }
    } else {
      await connection.query("UPDATE resource SET status = 'Maintenance' WHERE resource_id = ?", [ticket.resource_id]);
    }
    await connection.query(
      "INSERT INTO audit_log (changed_by, action_description) VALUES (?, ?)",
      [req.user.user_id, `Updated maintenance ticket #${ticket.maintenance_id} to ${status}`]
    );
    await connection.commit();
    res.json({ message: "Maintenance status updated." });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

app.get("/api/reports", requireRole("Management"), asyncRoute(async (req, res) => {
  const [[totals]] = await db.query(
    `SELECT COUNT(*) AS bookings,
            SUM(status = 'Pending') AS pending,
            SUM(status = 'Approved') AS approved,
            SUM(status = 'Rejected') AS rejected,
            SUM(status = 'Cancelled') AS cancelled
     FROM booking`
  );
  const [departments] = await db.query(
    `SELECT d.dept_name, COUNT(DISTINCT b.booking_id) AS bookings,
            SUM(b.status = 'Approved') AS approved
     FROM department d
     LEFT JOIN location l ON l.dept_id = d.dept_id
     LEFT JOIN resource r ON r.location_id = l.location_id
     LEFT JOIN booking_item bi ON bi.resource_id = r.resource_id
     LEFT JOIN booking b ON b.booking_id = bi.booking_id
     GROUP BY d.dept_id, d.dept_name
     ORDER BY d.dept_name`
  );
  res.json({ totals, departments });
}));

app.use((req, res) => {
  res.status(404).json({ message: "API route not found." });
});

app.use((error, req, res, next) => {
  if (!error.status || error.status >= 500) console.error(error);
  res.status(error.status || 500).json({
    message: error.status ? error.message : "The request could not be completed."
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Smart Campus backend running on http://localhost:${PORT}`));
