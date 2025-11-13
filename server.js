import express from "express";
import multer from "multer";
import dotenv from "dotenv";
import { v2 as cloudinary } from "cloudinary";
import { Readable } from "stream";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
const app = express();

// --- Paths setup ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Serve frontend files from 'public' folder
app.use(express.static(path.join(__dirname, "public")));

// --- Cloudinary configuration ---
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// --- Multer setup (memory storage) ---
const storage = multer.memoryStorage();
const upload = multer({ storage });

// --- In-memory storage for uploaded images ---
const uploadedImages = []; // { url: '', folder: '' }

// --- Helper: upload buffer to Cloudinary ---
const streamUpload = (buffer, folder = "uploads") =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ folder }, (error, result) => {
      if (result) resolve(result);
      else reject(error);
    });
    const readable = new Readable();
    readable.push(buffer);
    readable.push(null);
    readable.pipe(stream);
  });

// --- Routes ---

// Serve gallery.html as root
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "gallery.html"));
});

// Upload route with optional folder
app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const folder = req.body.folder || "uploads";
    const result = await streamUpload(req.file.buffer, folder);

    // Save image URL + folder in memory
    uploadedImages.push({ url: result.secure_url, folder });

    res.json({
      message: "File uploaded successfully!",
      fileUrl: result.secure_url,
    });
  } catch (error) {
    res.status(500).json({ message: "Upload failed", error });
  }
});

// Endpoint to get all images or images by folder
app.get("/images", (req, res) => {
  const folder = req.query.folder;
  if (folder) {
    return res.json(uploadedImages.filter(img => img.folder === folder));
  }
  res.json(uploadedImages);
});
// Delete an image by URL
app.delete("/delete", express.json(), async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) return res.status(400).json({ message: "Image URL required" });

    // Remove from memory
    const index = uploadedImages.findIndex(img => img.url === url);
    if (index === -1) return res.status(404).json({ message: "Image not found" });

    const publicId = url.split("/").pop().split(".")[0]; // Extract public ID
    await cloudinary.uploader.destroy(`uploads/${publicId}`); // delete from Cloudinary

    uploadedImages.splice(index, 1); // remove from memory
    res.json({ message: "Image deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: "Delete failed", error: err });
  }
});

// Start server
const PORT = 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
