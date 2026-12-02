import { MongoClient } from "mongodb";

let client;
let database;

const validators = {
  users: {
    $jsonSchema: {
      bsonType: "object",
      required: ["email", "full_name", "password_hash", "role", "department", "created_at"],
      properties: {
        email: { bsonType: "string" },
        full_name: { bsonType: "string" },
        password_hash: { bsonType: "string" },
        role: {
          enum: ["Student", "Faculty", "Coordinator", "Department Admin", "Maintenance Staff", "Management"]
        },
        department: {
          bsonType: "object",
          required: ["deptId", "deptName"],
          properties: { deptId: { bsonType: "int" }, deptName: { bsonType: "string" } }
        },
        created_at: { bsonType: "date" }
      }
    }
  },
  resources: {
    $jsonSchema: {
      bsonType: "object",
      required: ["resource_code", "resource_name", "type", "location", "department", "status", "created_at"],
      properties: {
        resource_code: { bsonType: "string" },
        resource_name: { bsonType: "string" },
        status: { enum: ["Available", "Unavailable", "Maintenance"] },
        type: { bsonType: "object", required: ["typeId", "type_name"] },
        location: { bsonType: "object", required: ["locationId", "location_name"] },
        department: {
          bsonType: "object",
          required: ["deptId", "deptName"],
          properties: { deptId: { bsonType: "int" }, deptName: { bsonType: "string" } }
        },
        created_at: { bsonType: "date" }
      }
    }
  },
  bookings: {
    $jsonSchema: {
      bsonType: "object",
      required: ["booking_code", "requester", "resource", "booking_date", "start_time", "end_time", "purpose", "status", "created_at"],
      properties: {
        booking_code: { bsonType: "string" },
        requester: { bsonType: "object", required: ["userId", "full_name", "department"] },
        resource: { bsonType: "object", required: ["resourceId", "resource_name", "department"] },
        booking_date: { bsonType: "string" },
        start_time: { bsonType: "string" },
        end_time: { bsonType: "string" },
        purpose: { bsonType: "string" },
        status: { enum: ["Pending", "Approved", "Rejected", "Cancelled", "Completed"] },
        created_at: { bsonType: "date" }
      }
    }
  },
  maintenance: {
    $jsonSchema: {
      bsonType: "object",
      required: ["ticket_code", "resourceId", "resource_name", "department", "reported_by", "issue_description", "status", "reported_at"],
      properties: {
        ticket_code: { bsonType: "string" },
        resourceId: { bsonType: "objectId" },
        resource_name: { bsonType: "string" },
        department: { bsonType: "object", required: ["deptId", "deptName"] },
        reported_by: { bsonType: "object", required: ["userId", "full_name"] },
        issue_description: { bsonType: "string" },
        status: { enum: ["Open", "In Progress", "Resolved"] },
        reported_at: { bsonType: "date" }
      }
    }
  }
};

async function ensureCollections(db) {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(item => item.name));
  const names = [
    "users", "departments", "locations", "resource_types", "resources",
    "bookings", "maintenance", "audit_logs"
  ];

  for (const name of names) {
    if (!existing.has(name)) {
      await db.createCollection(name, validators[name] ? { validator: validators[name] } : {});
    }
  }

  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("departments").createIndex({ dept_code: 1 }, { unique: true }),
    db.collection("locations").createIndex({ location_code: 1 }, { unique: true }),
    db.collection("resource_types").createIndex({ type_name: 1 }, { unique: true }),
    db.collection("resources").createIndex({ resource_code: 1 }, { unique: true }),
    db.collection("resources").createIndex({ "department.deptId": 1, status: 1 }),
    db.collection("bookings").createIndex({ booking_code: 1 }, { unique: true }),
    db.collection("bookings").createIndex({ "requester.userId": 1, created_at: -1 }),
    db.collection("bookings").createIndex({
      "resource.resourceId": 1,
      booking_date: 1,
      status: 1,
      start_time: 1,
      end_time: 1
    }),
    db.collection("maintenance").createIndex({ ticket_code: 1 }, { unique: true }),
    db.collection("maintenance").createIndex({ "department.deptId": 1, status: 1, reported_at: -1 }),
    db.collection("audit_logs").createIndex({ changed_at: -1 })
  ]);
}

export async function connectToDatabase() {
  if (database) return database;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Set MONGODB_URI in backend/.env to your MongoDB Atlas connection string.");

  client = new MongoClient(uri);
  try {
    await client.connect();
    database = client.db(process.env.MONGODB_DB || "smart_campus");
    await ensureCollections(database);
    return database;
  } catch (error) {
    await client.close();
    client = undefined;
    database = undefined;
    throw error;
  }
}

export function getDb() {
  if (!database) throw new Error("MongoDB has not been connected.");
  return database;
}

export function getMongoClient() {
  if (!client) throw new Error("MongoDB has not been connected.");
  return client;
}

export async function closeDatabase() {
  if (client) await client.close();
  client = undefined;
  database = undefined;
}
