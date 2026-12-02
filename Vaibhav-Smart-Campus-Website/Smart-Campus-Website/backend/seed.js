import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectToDatabase, getDb, closeDatabase } from "./db.js";

const departments = [
  { dept_id: 1, dept_code: "CSE", dept_name: "Computer Science", building: "Block A" },
  { dept_id: 2, dept_code: "ECE", dept_name: "Electronics", building: "Block B" },
  { dept_id: 3, dept_code: "ME", dept_name: "Mechanical", building: "Block C" },
  { dept_id: 4, dept_code: "CIVIL", dept_name: "Civil", building: "Block D" },
  { dept_id: 5, dept_code: "MGMT", dept_name: "Management", building: "Block E" },
  { dept_id: 6, dept_code: "DESIGN", dept_name: "Design", building: "Block F" }
];

const locationData = [
  { location_code: "LAB-305", location_name: "Advanced Computing Lab", building: "Block A", floor: 3, capacity: 40, location_type: "Lab", dept_code: "CSE" },
  { location_code: "LAB-201", location_name: "Programming Lab", building: "Block A", floor: 2, capacity: 60, location_type: "Lab", dept_code: "CSE" },
  { location_code: "SH-101", location_name: "Seminar Hall 1", building: "Block A", floor: 1, capacity: 150, location_type: "Seminar Hall", dept_code: "CSE" },
  { location_code: "SC-401", location_name: "Smart Classroom 401", building: "Block B", floor: 4, capacity: 80, location_type: "Smart Classroom", dept_code: "ECE" },
  { location_code: "LAB-ECE1", location_name: "VLSI Lab", building: "Block B", floor: 2, capacity: 30, location_type: "Lab", dept_code: "ECE" },
  { location_code: "WS-ME1", location_name: "CAD Workshop", building: "Block C", floor: 1, capacity: 25, location_type: "Workshop", dept_code: "ME" },
  { location_code: "LAB-CIVIL1", location_name: "Civil Engineering Lab", building: "Block D", floor: 1, capacity: 35, location_type: "Lab", dept_code: "CIVIL" },
  { location_code: "SH-201", location_name: "Seminar Hall 2", building: "Block A", floor: 2, capacity: 100, location_type: "Seminar Hall", dept_code: "CSE" }
];

const typeNames = [
  "Computer System",
  "Projector",
  "IoT Kit",
  "3D Printer",
  "Network Equipment",
  "Research Equipment",
  "Furniture"
];

const resourceData = [
  { resource_code: "PC-LAB305-01", resource_name: "Dell Workstation 01", type_name: "Computer System", location_code: "LAB-305", status: "Available" },
  { resource_code: "PC-LAB305-02", resource_name: "Dell Workstation 02", type_name: "Computer System", location_code: "LAB-305", status: "Available" },
  { resource_code: "PC-LAB201-01", resource_name: "HP Desktop 01", type_name: "Computer System", location_code: "LAB-201", status: "Available" },
  { resource_code: "PROJ-SH101", resource_name: "Epson Projector SH101", type_name: "Projector", location_code: "SH-101", status: "Available" },
  { resource_code: "IOT-KIT-01", resource_name: "Arduino Starter Kit 01", type_name: "IoT Kit", location_code: "LAB-305", status: "Available" },
  { resource_code: "3DP-01", resource_name: "Ultimaker 3D Printer", type_name: "3D Printer", location_code: "LAB-305", status: "Maintenance" },
  { resource_code: "SW-LAB201-01", resource_name: "Cisco Switch", type_name: "Network Equipment", location_code: "LAB-201", status: "Available" },
  { resource_code: "PC-ECE1-01", resource_name: "Workstation ECE", type_name: "Computer System", location_code: "LAB-ECE1", status: "Available" },
  { resource_code: "PROJ-SC401", resource_name: "BenQ Smart Projector", type_name: "Projector", location_code: "SC-401", status: "Available" },
  { resource_code: "WS-CAD-01", resource_name: "CAD Workstation", type_name: "Computer System", location_code: "WS-ME1", status: "Available" },
  { resource_code: "LAB-CIVIL-EQ1", resource_name: "Survey Equipment Set", type_name: "Research Equipment", location_code: "LAB-CIVIL1", status: "Available" },
  { resource_code: "FURN-SH201-01", resource_name: "Seminar Hall Seating Set", type_name: "Furniture", location_code: "SH-201", status: "Available" }
];

async function upsertAndGet(collection, filter, document) {
  await collection.updateOne(filter, { $set: document }, { upsert: true });
  return collection.findOne(filter);
}

async function seed() {
  await connectToDatabase();
  const db = getDb();
  const now = new Date();
  const departmentMap = new Map();
  const typeMap = new Map();
  const locationMap = new Map();
  const resourceMap = new Map();

  for (const department of departments) {
    const saved = await upsertAndGet(
      db.collection("departments"),
      { dept_code: department.dept_code },
      department
    );
    departmentMap.set(department.dept_code, saved);
  }

  for (const typeName of typeNames) {
    const saved = await upsertAndGet(
      db.collection("resource_types"),
      { type_name: typeName },
      { type_name: typeName }
    );
    typeMap.set(typeName, saved);
  }

  for (const location of locationData) {
    const department = location.dept_code ? departmentMap.get(location.dept_code) : null;
    const saved = await upsertAndGet(
      db.collection("locations"),
      { location_code: location.location_code },
      {
        location_code: location.location_code,
        location_name: location.location_name,
        building: location.building,
        floor: location.floor,
        capacity: location.capacity,
        location_type: location.location_type,
        department: department ? { deptId: department.dept_id, deptName: department.dept_name } : null,
        departmentId: department?.dept_id ?? null
      }
    );
    locationMap.set(location.location_code, saved);
  }

  for (const resource of resourceData) {
    const type = typeMap.get(resource.type_name);
    const location = locationMap.get(resource.location_code);
    const saved = await upsertAndGet(
      db.collection("resources"),
      { resource_code: resource.resource_code },
      {
        resource_code: resource.resource_code,
        resource_name: resource.resource_name,
        type: { typeId: type._id, type_name: type.type_name },
        location: {
          locationId: location._id,
          location_name: location.location_name,
          building: location.building,
          floor: location.floor
        },
        department: location.department,
        status: resource.status,
        bookingVersion: 0,
        created_at: now
      }
    );
    resourceMap.set(resource.resource_code, saved);
  }

  const sharedPasswordHash = await bcrypt.hash("Campus@123", 10);
  const accountData = [
    { full_name: "Vaibhav", email: "vaibhav.student@example.com", role: "Student", dept_code: "CSE" },
    { full_name: "Faculty Demo", email: "faculty@example.com", role: "Faculty", dept_code: "CSE" },
    { full_name: "Demo Coordinator", email: "coordinator@example.com", role: "Coordinator", dept_code: "CSE" },
    { full_name: "Demo Department Admin", email: "admin@example.com", role: "Department Admin", dept_code: "CSE" },
    { full_name: "Maintenance Staff", email: "maintenance@example.com", role: "Maintenance Staff", dept_code: "CSE" },
    { full_name: "Management User", email: "management@example.com", role: "Management", dept_code: "CSE" }
  ];
  const userMap = new Map();
  for (const account of accountData) {
    const department = departmentMap.get(account.dept_code);
    await db.collection("users").updateOne(
      { email: account.email },
      {
        $setOnInsert: {
          full_name: account.full_name,
          email: account.email,
          password_hash: sharedPasswordHash,
          role: account.role,
          department: { deptId: department.dept_id, deptName: department.dept_name },
          created_at: now
        }
      },
      { upsert: true }
    );
    userMap.set(account.role, await db.collection("users").findOne({ email: account.email }));
  }

  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dayAfter = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const student = userMap.get("Student");
  const faculty = userMap.get("Faculty");
  const pendingResource = resourceMap.get("PC-LAB305-01");
  const approvedResource = resourceMap.get("PROJ-SH101");
  const bookingSeeds = [
    {
      booking_code: "BK-DEMO-PENDING",
      requester: student,
      resource: pendingResource,
      booking_date: tomorrow,
      start_time: "10:00",
      end_time: "11:00",
      purpose: "DBMS practical work",
      status: "Pending"
    },
    {
      booking_code: "BK-DEMO-APPROVED",
      requester: student,
      resource: approvedResource,
      booking_date: dayAfter,
      start_time: "12:00",
      end_time: "13:00",
      purpose: "Project discussion",
      status: "Approved",
      approval: {
        approverId: faculty._id,
        approverName: faculty.full_name,
        decision: "Approved",
        decided_at: now,
        comments: "Seeded demo approval"
      }
    }
  ];

  for (const booking of bookingSeeds) {
    await db.collection("bookings").updateOne(
      { booking_code: booking.booking_code },
      {
        $setOnInsert: {
          booking_code: booking.booking_code,
          requester: {
            userId: student._id,
            full_name: student.full_name,
            email: student.email,
            role: student.role,
            department: student.department
          },
          resource: {
            resourceId: booking.resource._id,
            resource_code: booking.resource.resource_code,
            resource_name: booking.resource.resource_name,
            location: booking.resource.location,
            department: booking.resource.department
          },
          booking_date: booking.booking_date,
          start_time: booking.start_time,
          end_time: booking.end_time,
          purpose: booking.purpose,
          status: booking.status,
          ...(booking.approval ? { approval: booking.approval } : {}),
          created_at: now
        }
      },
      { upsert: true }
    );
  }

  const printer = resourceMap.get("3DP-01");
  const maintenanceUser = userMap.get("Maintenance Staff");
  await db.collection("maintenance").updateOne(
    { ticket_code: "MNT-DEMO-001" },
    {
      $setOnInsert: {
        ticket_code: "MNT-DEMO-001",
        resourceId: printer._id,
        resource_name: printer.resource_name,
        location: printer.location,
        department: printer.department,
        reported_by: { userId: maintenanceUser._id, full_name: maintenanceUser.full_name },
        issue_description: "Printer nozzle needs cleaning and calibration.",
        status: "Open",
        reported_at: now
      }
    },
    { upsert: true }
  );

  console.log(`Seeded MongoDB database "${db.databaseName}" with ${accountData.length} role demo accounts.`);
}

seed()
  .catch(error => {
    console.error("MongoDB seed failed:", error);
    process.exitCode = 1;
  })
  .finally(closeDatabase);
