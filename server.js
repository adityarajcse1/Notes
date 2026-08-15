const express = require("express");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = path.join(__dirname, "uploads");
const DATA_DIR = path.join(__dirname, "data");
const NOTES_DB_FILE = path.join(DATA_DIR, "notes.json");

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(NOTES_DB_FILE)) {
  fs.writeFileSync(NOTES_DB_FILE, "[]", "utf8");
}

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename: (_, file, cb) => {
    const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${crypto.randomUUID()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
});

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api", apiLimiter);

function readNotes() {
  return JSON.parse(fs.readFileSync(NOTES_DB_FILE, "utf8"));
}

function writeNotes(notes) {
  fs.writeFileSync(NOTES_DB_FILE, JSON.stringify(notes, null, 2), "utf8");
}

app.get("/api/notes", (_, res) => {
  const notes = readNotes().sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
  res.json(notes);
});

app.post("/api/notes", upload.single("note"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Please upload a file." });
  }

  const notes = readNotes();
  const note = {
    id: crypto.randomUUID(),
    title: (req.body.title || req.file.originalname).trim(),
    originalName: req.file.originalname,
    storedName: req.file.filename,
    size: req.file.size,
    uploadedAt: new Date().toISOString(),
  };

  notes.push(note);
  writeNotes(notes);

  return res.status(201).json(note);
});

app.get("/api/notes/:id", (req, res) => {
  const notes = readNotes();
  const note = notes.find((item) => item.id === req.params.id);

  if (!note) {
    return res.status(404).json({ error: "Note not found." });
  }

  const filePath = path.join(UPLOAD_DIR, note.storedName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File missing from server." });
  }

  return res.download(filePath, note.originalName);
});

app.listen(PORT, () => {
  console.log(`Notes app running on http://localhost:${PORT}`);
});
