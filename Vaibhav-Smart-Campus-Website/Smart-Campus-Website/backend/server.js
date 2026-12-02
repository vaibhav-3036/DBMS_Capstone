import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { closeDatabase, connectToDatabase, getDb, getMongoClient } from "./db.js";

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
const reviewerRoles = ["Faculty", "Coordinator", "Department Admin"];
const maintenanceRoles = ["Maintenance Staff", "Coordinator", "Department Admin"];
const resourceManagerRoles = ["Coordinator", "Department Admin"];
const validDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Your role is not permitted to perform this action." });
    }
    next();
  };
}

function parseId(id) {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

function publicUser(user) {
  return {
    user_id: user._id.toString(),
    full_name: user.full_name,
    email: user.email,
    dept_id: user.department.deptId,
    role_name: user.role
  };
}

function bookingForApi(booking) {
  return {
    booking_id: booking._id.toString(),
    user_id: booking.requester.userId.toString(),
    requester_name: booking.requester.full_name,
    booking_date: booking.booking_date,
    start_time: booking.start_time,
    end_time: booking.end_time,
    purpose: booking.purpose,
    status: booking.status,
    resource_name: booking.resource.resource_name,
    location_name: booking.resource.location.location_name
  };
}

function createAudit(user, action, entityType, entityId) {
  return {
    entity_type: entityType,
    entity_id: entityId,
    action,
    actor: { userId: user._id, full_name: user.full_name, role: user.role },
    changed_at: new Date()
  };
}

async function inTransaction(action) {
  const session = getMongoClient().startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await action(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

const authenticate = asyncRoute(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) throw httpError(401, "Please sign in to continue.");

  let tokenData;
  try {
    tokenData = jwt.verify(token, JWT_SECRET);
  } catch {
    throw httpError(401, "Your session has expired. Please sign in again.");
  }
  const userId = parseId(tokenData.sub);
  if (!userId) throw httpError(401, "Your session is invalid. Please sign in again.");

  const user = await getDb().collection("users").findOne({ _id: userId });
  if (!user) throw httpError(401, "Account not found. Please sign in again.");
  req.user = user;
  next();
});

app.get("/api/health", (req, res) => {
  res.json({ message: "Smart Campus API is running" });
});

app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const user = await getDb().collection("users").findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw httpError(401, "Email or password is incorrect.");
  }

  const token = jwt.sign({ sub: user._id.toString() }, JWT_SECRET, { expiresIn: "8h" });
  res.json({ token, user: publicUser(user) });
}));

app.use("/api", authenticate);

app.get("/api/auth/me", (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.get("/api/dashboard", asyncRoute(async (req, res) => {
  const db = getDb();
  const role = req.user.role;
  let resourceQuery = {};
  if (["Coordinator", "Department Admin", "Maintenance Staff"].includes(role)) {
    resourceQuery = { "department.deptId": req.user.department.deptId };
  }
  const resources = await db.collection("resources").countDocuments(resourceQuery);
  let pending = 0;
  let approved = 0;
  let users = 0;

  if (role === "Management") {
    const [pendingCount, approvedCount, userCount] = await Promise.all([
      db.collection("bookings").countDocuments({ status: "Pending" }),
      db.collection("bookings").countDocuments({ status: "Approved" }),
      db.collection("users").countDocuments({})
    ]);
    pending = pendingCount;
    approved = approvedCount;
    users = userCount;
  } else if (role === "Maintenance Staff") {
    pending = await db.collection("maintenance").countDocuments({
      "department.deptId": req.user.department.deptId,
      status: { $ne: "Resolved" }
    });
  } else {
    const bookingScope = reviewerRoles.includes(role)
      ? { "resource.department.deptId": req.user.department.deptId }
      : { "requester.userId": req.user._id };
    const [pendingCount, approvedCount] = await Promise.all([
      db.collection("bookings").countDocuments({ ...bookingScope, status: "Pending" }),
      db.collection("bookings").countDocuments({ ...bookingScope, status: "Approved" })
    ]);
    pending = pendingCount;
    approved = approvedCount;
  }

  res.json({ resources, pending, approved, users });
}));

app.get("/api/resources", requireRole(
  "Student", "Faculty", "Coordinator", "Department Admin", "Maintenance Staff"
), asyncRoute(async (req, res) => {
  const query = ["Coordinator", "Department Admin", "Maintenance Staff"].includes(req.user.role)
    ? { "department.deptId": req.user.department.deptId }
    : {};
  const resources = await getDb().collection("resources")
    .find(query)
    .sort({ resource_name: 1 })
    .toArray();
  res.json(resources.map(resource => ({
    resource_id: resource._id.toString(),
    resource_name: resource.resource_name,
    status: resource.status,
    type_id: resource.type.typeId.toString(),
    type_name: resource.type.type_name,
    location_id: resource.location.locationId.toString(),
    location_name: resource.location.location_name
  })));
}));

app.get("/api/resource-options", requireRole(...resourceManagerRoles), asyncRoute(async (req, res) => {
  const db = getDb();
  const [types, locations] = await Promise.all([
    db.collection("resource_types").find({}).sort({ type_name: 1 }).toArray(),
    db.collection("locations").find({ departmentId: req.user.department.deptId }).sort({ location_name: 1 }).toArray()
  ]);
  res.json({
    types: types.map(type => ({ type_id: type._id.toString(), type_name: type.type_name })),
    locations: locations.map(location => ({ location_id: location._id.toString(), location_name: location.location_name }))
  });
}));

app.post("/api/resources", requireRole(...resourceManagerRoles), asyncRoute(async (req, res) => {
  const resourceName = String(req.body.resource_name || "").trim();
  const typeId = parseId(req.body.type_id);
  const locationId = parseId(req.body.location_id);
  if (!resourceName || !typeId || !locationId) {
    throw httpError(400, "Resource name, type, and location are required.");
  }

  const db = getDb();
  const [type, location] = await Promise.all([
    db.collection("resource_types").findOne({ _id: typeId }),
    db.collection("locations").findOne({
      _id: locationId,
      departmentId: req.user.department.deptId
    })
  ]);
  if (!type) throw httpError(400, "Choose a valid resource type.");
  if (!location) throw httpError(403, "You can only add resources to your department.");

  const resource = {
    resource_code: `RES-${new ObjectId().toString().slice(-8).toUpperCase()}`,
    resource_name: resourceName,
    type: { typeId: type._id, type_name: type.type_name },
    location: {
      locationId: location._id,
      location_name: location.location_name,
      building: location.building,
      floor: location.floor
    },
    department: location.department,
    status: "Available",
    bookingVersion: 0,
    created_at: new Date()
  };
  const result = await db.collection("resources").insertOne(resource);
  await db.collection("audit_logs").insertOne(
    createAudit(req.user, `Added resource ${resource.resource_code}`, "resource", result.insertedId)
  );
  res.status(201).json({ message: "Resource added.", resource_id: result.insertedId.toString() });
}));

app.patch("/api/resources/:id/status", requireRole(...resourceManagerRoles), asyncRoute(async (req, res) => {
  const resourceId = parseId(req.params.id);
  const { status } = req.body;
  if (!resourceId) throw httpError(400, "Invalid resource id.");
  if (!["Available", "Unavailable"].includes(status)) {
    throw httpError(400, "Resource status must be Available or Unavailable.");
  }

  await inTransaction(async session => {
    const db = getDb();
    const resource = await db.collection("resources").findOne({
      _id: resourceId,
      "department.deptId": req.user.department.deptId
    }, { session });
    if (!resource) throw httpError(404, "Department resource not found.");
    await db.collection("resources").updateOne(
      { _id: resourceId },
      { $inc: { bookingVersion: 1 } },
      { session }
    );
    if (status === "Available") {
      const activeTickets = await db.collection("maintenance").countDocuments({
        resourceId,
        status: { $ne: "Resolved" }
      }, { session });
      if (activeTickets > 0) {
        throw httpError(409, "Resolve all maintenance tickets before making this resource available.");
      }
    }
    await db.collection("resources").updateOne(
      { _id: resourceId },
      { $set: { status, updated_at: new Date() } },
      { session }
    );
    await db.collection("audit_logs").insertOne(
      createAudit(req.user, `Changed resource status to ${status}`, "resource", resourceId),
      { session }
    );
  });
  res.json({ message: "Resource status updated." });
}));

app.get("/api/bookings", requireRole(
  "Student", "Faculty", "Coordinator", "Department Admin"
), asyncRoute(async (req, res) => {
  let filter;
  if (req.user.role === "Student") {
    filter = { "requester.userId": req.user._id };
  } else if (req.user.role === "Faculty") {
    filter = {
      $or: [
        { "requester.userId": req.user._id },
        { "resource.department.deptId": req.user.department.deptId, status: "Pending" }
      ]
    };
  } else {
    filter = { "resource.department.deptId": req.user.department.deptId };
  }
  const bookings = await getDb().collection("bookings")
    .find(filter)
    .sort({ created_at: -1 })
    .toArray();
  res.json(bookings.map(bookingForApi));
}));

app.post("/api/bookings", requireRole("Student", "Faculty"), asyncRoute(async (req, res) => {
  const { resource_id: resourceString, booking_date, start_time, end_time } = req.body;
  const purpose = String(req.body.purpose || "").trim();
  const resourceId = parseId(resourceString);
  if (!resourceId || !booking_date || !start_time || !end_time || !purpose) {
    throw httpError(400, "Please fill all booking details.");
  }
  if (!validDate(booking_date)) {
    throw httpError(400, "Enter a valid booking date.");
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start_time) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(end_time) ||
      start_time >= end_time) {
    throw httpError(400, "Enter valid times; the end time must be later than the start time.");
  }

  const db = getDb();
  const bookingId = new ObjectId();
  const bookingCode = `BK-${new ObjectId().toString().slice(-10).toUpperCase()}`;
  await inTransaction(async session => {
    const resource = await db.collection("resources").findOne({ _id: resourceId }, { session });
    if (!resource) throw httpError(404, "Resource not found.");
    if (resource.status !== "Available") throw httpError(400, "This resource is not available.");

    // Updating the resource document serializes concurrent booking transactions for this resource.
    const lock = await db.collection("resources").updateOne(
      { _id: resourceId, status: "Available" },
      { $inc: { bookingVersion: 1 } },
      { session }
    );
    if (!lock.matchedCount) throw httpError(409, "This resource is no longer available.");

    const conflict = await db.collection("bookings").findOne({
      "resource.resourceId": resourceId,
      booking_date,
      status: { $in: ["Pending", "Approved"] },
      start_time: { $lt: end_time },
      end_time: { $gt: start_time }
    }, { session });
    if (conflict) throw httpError(409, "This time slot is already booked. Choose another time.");

    const department = resource.department;
    await db.collection("bookings").insertOne({
      _id: bookingId,
      booking_code: bookingCode,
      requester: {
        userId: req.user._id,
        full_name: req.user.full_name,
        email: req.user.email,
        role: req.user.role,
        department: req.user.department
      },
      resource: {
        resourceId: resource._id,
        resource_code: resource.resource_code,
        resource_name: resource.resource_name,
        location: resource.location,
        department
      },
      booking_date,
      start_time,
      end_time,
      purpose,
      status: "Pending",
      created_at: new Date()
    }, { session });
    await db.collection("audit_logs").insertOne(
      createAudit(req.user, `Created booking ${bookingCode}`, "booking", bookingId),
      { session }
    );
  });
  res.status(201).json({ message: "Booking request created.", booking_id: bookingId.toString() });
}));

app.patch("/api/bookings/:id/status", requireRole(...reviewerRoles), asyncRoute(async (req, res) => {
  const bookingId = parseId(req.params.id);
  const { status } = req.body;
  if (!bookingId) throw httpError(400, "Invalid booking id.");
  if (!["Approved", "Rejected"].includes(status)) {
    throw httpError(400, "Status must be Approved or Rejected.");
  }

  await inTransaction(async session => {
    const db = getDb();
    const booking = await db.collection("bookings").findOne({ _id: bookingId }, { session });
    if (!booking || booking.resource.department.deptId !== req.user.department.deptId) {
      throw httpError(404, "Department booking not found.");
    }
    if (booking.requester.userId.equals(req.user._id)) {
      throw httpError(403, "You cannot review your own booking.");
    }
    if (booking.status !== "Pending") throw httpError(409, "Only pending bookings can be reviewed.");

    await db.collection("bookings").updateOne(
      { _id: bookingId, status: "Pending" },
      {
        $set: {
          status,
          approval: {
            approverId: req.user._id,
            approverName: req.user.full_name,
            decision: status,
            decided_at: new Date()
          },
          updated_at: new Date()
        }
      },
      { session }
    );
    await db.collection("audit_logs").insertOne(
      createAudit(req.user, `${status} booking ${booking.booking_code}`, "booking", bookingId),
      { session }
    );
  });
  res.json({ message: `Booking ${status.toLowerCase()}.` });
}));

app.patch("/api/bookings/:id/cancel", requireRole("Student", "Faculty"), asyncRoute(async (req, res) => {
  const bookingId = parseId(req.params.id);
  if (!bookingId) throw httpError(400, "Invalid booking id.");
  await inTransaction(async session => {
    const db = getDb();
    const booking = await db.collection("bookings").findOne({
      _id: bookingId,
      "requester.userId": req.user._id
    }, { session });
    if (!booking) throw httpError(404, "Your booking was not found.");
    if (!["Pending", "Approved"].includes(booking.status)) {
      throw httpError(409, "Only pending or approved bookings can be cancelled.");
    }

    await db.collection("bookings").updateOne(
      { _id: bookingId, status: booking.status },
      {
        $set: {
          status: "Cancelled",
          cancellation: {
            cancelledBy: req.user._id,
            cancelledByName: req.user.full_name,
            reason: String(req.body.reason || "Cancelled by requester").slice(0, 255),
            cancelled_at: new Date()
          },
          updated_at: new Date()
        }
      },
      { session }
    );
    await db.collection("audit_logs").insertOne(
      createAudit(req.user, `Cancelled booking ${booking.booking_code}`, "booking", bookingId),
      { session }
    );
  });
  res.json({ message: "Booking cancelled." });
}));

app.get("/api/maintenance", requireRole(...maintenanceRoles), asyncRoute(async (req, res) => {
  const tickets = await getDb().collection("maintenance")
    .find({ "department.deptId": req.user.department.deptId })
    .sort({ reported_at: -1 })
    .toArray();
  res.json(tickets.map(ticket => ({
    maintenance_id: ticket._id.toString(),
    resource_id: ticket.resourceId.toString(),
    resource_name: ticket.resource_name,
    location_name: ticket.location.location_name,
    issue_description: ticket.issue_description,
    status: ticket.status,
    reported_at: ticket.reported_at,
    reported_by: ticket.reported_by.full_name
  })));
}));

app.post("/api/maintenance", requireRole(...maintenanceRoles), asyncRoute(async (req, res) => {
  const resourceId = parseId(req.body.resource_id);
  const issue = String(req.body.issue_description || "").trim();
  if (!resourceId || !issue) throw httpError(400, "Choose a resource and describe the issue.");
  const db = getDb();
  const ticketId = new ObjectId();
  const ticketCode = `MNT-${new ObjectId().toString().slice(-10).toUpperCase()}`;

  await inTransaction(async session => {
    const resource = await db.collection("resources").findOne({
      _id: resourceId,
      "department.deptId": req.user.department.deptId
    }, { session });
    if (!resource) throw httpError(404, "Department resource not found.");

    await db.collection("resources").updateOne(
      { _id: resourceId },
      { $set: { status: "Maintenance", updated_at: new Date() }, $inc: { bookingVersion: 1 } },
      { session }
    );
    await db.collection("maintenance").insertOne({
      _id: ticketId,
      ticket_code: ticketCode,
      resourceId,
      resource_name: resource.resource_name,
      location: resource.location,
      department: resource.department,
      reported_by: { userId: req.user._id, full_name: req.user.full_name },
      issue_description: issue,
      status: "Open",
      reported_at: new Date()
    }, { session });
    await db.collection("audit_logs").insertOne(
      createAudit(req.user, `Created maintenance ticket ${ticketCode}`, "maintenance", ticketId),
      { session }
    );
  });
  res.status(201).json({ message: "Maintenance ticket created.", maintenance_id: ticketId.toString() });
}));

app.patch("/api/maintenance/:id/status", requireRole(...maintenanceRoles), asyncRoute(async (req, res) => {
  const ticketId = parseId(req.params.id);
  const { status } = req.body;
  if (!ticketId) throw httpError(400, "Invalid maintenance ticket id.");
  if (!["Open", "In Progress", "Resolved"].includes(status)) {
    throw httpError(400, "Choose Open, In Progress, or Resolved.");
  }
  const db = getDb();

  await inTransaction(async session => {
    const ticket = await db.collection("maintenance").findOne({
      _id: ticketId,
      "department.deptId": req.user.department.deptId
    }, { session });
    if (!ticket) throw httpError(404, "Department maintenance ticket not found.");

    await db.collection("maintenance").updateOne(
      { _id: ticketId },
      { $set: { status, updated_at: new Date() } },
      { session }
    );
    await db.collection("resources").updateOne(
      { _id: ticket.resourceId },
      { $inc: { bookingVersion: 1 } },
      { session }
    );
    const activeTickets = await db.collection("maintenance").countDocuments({
      resourceId: ticket.resourceId,
      status: { $ne: "Resolved" }
    }, { session });
    await db.collection("resources").updateOne(
      { _id: ticket.resourceId },
      { $set: { status: activeTickets === 0 ? "Available" : "Maintenance", updated_at: new Date() } },
      { session }
    );
    await db.collection("audit_logs").insertOne(
      createAudit(req.user, `Updated maintenance ticket ${ticket.ticket_code} to ${status}`, "maintenance", ticketId),
      { session }
    );
  });
  res.json({ message: "Maintenance status updated." });
}));

app.get("/api/reports", requireRole("Management"), asyncRoute(async (req, res) => {
  const bookings = getDb().collection("bookings");
  const [total, pending, approved, rejected, cancelled, departments] = await Promise.all([
    bookings.countDocuments({}),
    bookings.countDocuments({ status: "Pending" }),
    bookings.countDocuments({ status: "Approved" }),
    bookings.countDocuments({ status: "Rejected" }),
    bookings.countDocuments({ status: "Cancelled" }),
    bookings.aggregate([
      {
        $group: {
          _id: "$resource.department.deptName",
          bookings: { $sum: 1 },
          approved: { $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] } }
        }
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, dept_name: "$_id", bookings: 1, approved: 1 } }
    ]).toArray()
  ]);
  res.json({ totals: { bookings: total, pending, approved, rejected, cancelled }, departments });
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

async function start() {
  await connectToDatabase();
  const port = process.env.PORT || 5000;
  const server = app.listen(port, () => {
    console.log(`Smart Campus MongoDB API running on http://localhost:${port}`);
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close(() => closeDatabase().finally(() => process.exit(0)));
    });
  }
}

start().catch(error => {
  console.error("Could not start Smart Campus API:", error.message);
  process.exitCode = 1;
});
