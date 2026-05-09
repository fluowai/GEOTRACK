import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import Database from "better-sqlite3";
import * as turf from "@turf/turf";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

// Database Setup
const dbPath = path.join(process.cwd(), "database.sqlite");
const db = new Database(dbPath);

// Initialize DB Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    plan TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL,
    name TEXT,
    FOREIGN KEY(tenant_id) REFERENCES tenants(id)
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    plate TEXT,
    type TEXT,
    driver_id TEXT,
    device_id TEXT,
    FOREIGN KEY(tenant_id) REFERENCES tenants(id)
  );

  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    imei TEXT UNIQUE NOT NULL,
    name TEXT,
    status TEXT DEFAULT 'offline',
    FOREIGN KEY(tenant_id) REFERENCES tenants(id)
  );

  CREATE TABLE IF NOT EXISTS positions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    vehicle_id TEXT,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    speed REAL,
    heading REAL,
    battery REAL,
    ignition BOOLEAN,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(tenant_id) REFERENCES tenants(id)
  );

  CREATE TABLE IF NOT EXISTS geofences (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    geometry TEXT NOT NULL, -- GeoJSON string
    active BOOLEAN DEFAULT 1,
    FOREIGN KEY(tenant_id) REFERENCES tenants(id)
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id TEXT NOT NULL,
    vehicle_id TEXT,
    type TEXT NOT NULL,
    severity TEXT NOT NULL,
    message TEXT,
    latitude REAL,
    longitude REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'open',
    FOREIGN KEY(tenant_id) REFERENCES tenants(id)
  );
`);

// Seed initial data if empty
const tenantCount = db.prepare("SELECT count(*) as count FROM tenants").get() as { count: number };
if (tenantCount.count === 0) {
  const tenantId = "tenant-1";
  db.prepare("INSERT INTO tenants (id, name, plan) VALUES (?, ?, ?)").run(tenantId, "Empresa Demo", "premium");
  
  const hashedPassword = bcrypt.hashSync("admin123", 10);
  db.prepare("INSERT INTO users (id, tenant_id, email, password, role, name) VALUES (?, ?, ?, ?, ?, ?)").run(
    "user-1", tenantId, "admin@demo.com", hashedPassword, "admin", "Admin Demo"
  );

  const deviceId = "device-1";
  db.prepare("INSERT INTO devices (id, tenant_id, imei, name) VALUES (?, ?, ?, ?)").run(
    deviceId, tenantId, "123456789012345", "Rastreador 01"
  );

  db.prepare("INSERT INTO vehicles (id, tenant_id, name, plate, type, device_id) VALUES (?, ?, ?, ?, ?, ?)").run(
    "vehicle-1", tenantId, "Caminhão 01", "ABC-1234", "truck", deviceId
  );

  // Seed Geofence (São Paulo Center)
  const geofenceGeometry = JSON.stringify({
    type: "Polygon",
    coordinates: [[
      [-46.6400, -23.5450],
      [-46.6200, -23.5450],
      [-46.6200, -23.5600],
      [-46.6400, -23.5600],
      [-46.6400, -23.5450]
    ]]
  });
  db.prepare("INSERT INTO geofences (id, tenant_id, name, type, geometry) VALUES (?, ?, ?, ?, ?)").run(
    "gf-1", tenantId, "Area Central SP", "permitida", geofenceGeometry
  );
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;
  const JWT_SECRET = "geotrack-secret-key-123";

  app.use(express.json());

  // Auth Routes
  app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
    
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: "Credenciais inválidas" });
    }

    const token = jwt.sign({ id: user.id, tenant_id: user.tenant_id, role: user.role }, JWT_SECRET, { expiresIn: "1d" });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role, tenant_id: user.tenant_id } });
  });

  // Tracking API
  app.post("/api/tracking/positions", (req, res) => {
    const { 
      deviceId, 
      imei, 
      latitude, 
      longitude, 
      speed, 
      heading, 
      battery, 
      ignition, 
      timestamp 
    } = req.body;
    
    // Find device and tenant - ensure we don't bind undefined
    const device = db.prepare("SELECT * FROM devices WHERE id = ? OR imei = ?")
      .get(deviceId ?? null, imei ?? null) as any;
    
    if (!device) {
      return res.status(404).json({ error: "Dispositivo não encontrado" });
    }

    const vehicle = db.prepare("SELECT * FROM vehicles WHERE device_id = ?").get(device.id) as any;
    
    // Insert position - use null coalescing for all fields
    const stmt = db.prepare(`
      INSERT INTO positions (tenant_id, device_id, vehicle_id, latitude, longitude, speed, heading, battery, ignition, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      device.tenant_id, 
      device.id, 
      vehicle?.id ?? null, 
      latitude ?? 0, 
      longitude ?? 0, 
      speed ?? 0, 
      heading ?? 0, 
      battery ?? 100, 
      ignition === undefined ? null : (ignition ? 1 : 0), 
      timestamp ?? new Date().toISOString()
    );

    // Update device status
    db.prepare("UPDATE devices SET status = 'online' WHERE id = ?").run(device.id);

    // Broadcast to WebSocket
    const payload = {
      deviceId: device.id,
      vehicleId: vehicle?.id,
      latitude,
      longitude,
      speed,
      heading,
      battery,
      ignition,
      timestamp: timestamp || new Date().toISOString()
    };
    
    io.to(`tenant:${device.tenant_id}`).emit("position_update", payload);
    io.to(`device:${device.id}`).emit("position_update", payload);

    // Geofencing Check
    const geofences = db.prepare("SELECT * FROM geofences WHERE tenant_id = ? AND active = 1").all(device.tenant_id) as any[];
    const point = turf.point([longitude, latitude]);

    geofences.forEach(gf => {
      const polygon = JSON.parse(gf.geometry);
      const isInside = turf.booleanPointInPolygon(point, polygon);
      
      // Basic geofence logic (can be expanded with entry/exit events)
      // For now, let's just log or emit an event if needed
    });

    res.json({ status: "ok" });
  });

  // REST API for Frontend (Authenticated)
  const authenticateToken = (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
      if (err) return res.sendStatus(403);
      req.user = user;
      next();
    });
  };

  app.get("/api/vehicles", authenticateToken, (req: any, res) => {
    const vehicles = db.prepare("SELECT * FROM vehicles WHERE tenant_id = ?").all(req.user.tenant_id);
    res.json(vehicles);
  });

  app.get("/api/devices", authenticateToken, (req: any, res) => {
    const devices = db.prepare("SELECT * FROM devices WHERE tenant_id = ?").all(req.user.tenant_id);
    res.json(devices);
  });

  app.get("/api/positions/latest", authenticateToken, (req: any, res) => {
    const positions = db.prepare(`
      SELECT p.* FROM positions p
      JOIN (SELECT device_id, MAX(id) as max_id FROM positions WHERE tenant_id = ? GROUP BY device_id) latest
      ON p.id = latest.max_id
    `).all(req.user.tenant_id);
    res.json(positions);
  });

  // Socket.IO Connection Handling
  io.on("connection", (socket) => {
    socket.on("join_tenant", (tenantId) => {
      socket.join(`tenant:${tenantId}`);
    });
  });

  // Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
