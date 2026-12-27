require("dotenv").config();

const express = require("express");
const axios = require("axios");
const path = require("path");

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;
const API_URL = "https://xapiverse.com/api/terabox";

// Supported TeraBox domains
const ALLOWED_HOSTS = [
  "terabox.com",
  "1024terabox.com",
  "teraboxapp.com"
];

// Home page
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// API health check
app.get("/api", (req, res) => {
  res.json({
    status: true,
    name: "TeraBox Downloader",
    message: "Server is running",
    api_configured: Boolean(process.env.XAPIVERSE_KEY)
  });
});

// Resolve TeraBox link
app.get("/api/resolve", async (req, res) => {
  const url = String(req.query.url || "").trim();

  // Check URL
  if (!url) {
    return res.status(400).json({
      status: false,
      message: "TeraBox link is required"
    });
  }

  // Validate URL
  let parsed;

  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).json({
      status: false,
      message: "Invalid URL"
    });
  }

  if (
    parsed.protocol !== "https:" ||
    !ALLOWED_HOSTS.some(host =>
      parsed.hostname === host ||
      parsed.hostname.endsWith("." + host)
    )
  ) {
    return res.status(400).json({
      status: false,
      message: "Invalid TeraBox share link"
    });
  }

  // Check API key
  const apiKey = process.env.XAPIVERSE_KEY;

  if (!apiKey || !apiKey.trim()) {
    console.error("XAPIVERSE_KEY is missing");

    return res.status(500).json({
      status: false,
      message: "API key is not configured"
    });
  }

  try {
    console.log("Sending TeraBox resolve request");

    const response = await axios.post(
      API_URL,
      { url },
      {
        headers: {
          "xAPIverse-Key": apiKey.trim(),
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        timeout: 45000,
        maxContentLength: 10 * 1024 * 1024,
        maxBodyLength: 1 * 1024 * 1024
      }
    );

    console.log(
      "TeraBox API response received. HTTP status:",
      response.status
    );

    // Debugging ke liye raw response log karein
    console.log("Raw API Response:", JSON.stringify(response.data, null, 2));

    // xAPIverse response se files nikaalein
    const data = response.data || {};
    const list = data.list || data.files || [];

    if (!list.length) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "API response received, but no files found in list.",
        raw: data
      });
    }

    // Pehli file ko map karein (agar multiple files hain toh frontend adjust karein)
    const file = list[0];

    // Download URL nikaalein
    const downloadUrl =
      file.normal_dlink ||
      file.zip_dlink ||
      file.dlink ||
      file.download_url ||
      null;

    // Streaming URL nikaalein (fast_stream_url object ho sakta hai)
    let streamingUrl = null;

    if (file.fast_stream_url) {
      if (typeof file.fast_stream_url === "string") {
        streamingUrl = file.fast_stream_url;
      } else if (typeof file.fast_stream_url === "object") {
        // 720p ko preference dein, warna pehla available stream lein
        streamingUrl =
          file.fast_stream_url["720p"] ||
          file.fast_stream_url["480p"] ||
          Object.values(file.fast_stream_url)[0] ||
          null;
      }
    }

    // Agar streaming URL nahi mila toh download URL ko stream ke roop mein use karein
    if (!streamingUrl) {
      streamingUrl = downloadUrl;
    }

    // Agar dono hi nahi mile toh error return karein
    if (!downloadUrl && !streamingUrl) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "API response received, but no stream or download URL was found. Backend field mapping is needed.",
        raw: data
      });
    }

    // Frontend ke liye clean response return karein
    return res.status(200).json({
      status: true,
      success: true,
      file_name: file.name || file.file_name || "video.mp4",
      size: file.size_formatted || file.size || "",
      download_url: downloadUrl,
      streaming_url: streamingUrl,
      // Agar frontend ko quality/format chahiye toh add karein
      quality: "720p",
      format: "mp4",
      raw: data
    });

  } catch (error) {
    console.error("TeraBox API Error:", {
      message: error.message,
      status: error.response?.status || null,
      data: error.response?.data || null
    });

    return res.status(502).json({
      status: false,
      success: false,
      message: "Video resolve failed",
      details:
        error.response?.data?.message ||
        error.response?.data ||
        error.message
    });
  }
});

// Unknown API route
app.use("/api", (req, res) => {
  res.status(404).json({
    status: false,
    message: "API endpoint not found"
  });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
