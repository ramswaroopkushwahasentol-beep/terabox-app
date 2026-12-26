require("dotenv").config();

const express = require("express");
const axios = require("axios");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

app.get("/api", (req, res) => {
  res.json({
    status: true,
    name: "TeraBox Telegram Mini App",
    message: "Server is running"
  });
});

app.get("/api/resolve", async (req, res) => {
  const url = req.query.url;

  if (!url) {
    return res.status(400).json({
      status: false,
      message: "TeraBox link is required"
    });
  }

  try {
    const parsed = new URL(url);

    const allowedHosts = [
      "terabox.com",
      "www.terabox.com",
      "1024terabox.com",
      "www.1024terabox.com",
      "teraboxapp.com",
      "www.teraboxapp.com"
    ];

    if (!allowedHosts.includes(parsed.hostname)) {
      return res.status(400).json({
        status: false,
        message: "Invalid TeraBox link"
      });
    }

    if (!process.env.XAPIVERSE_KEY) {
      return res.status(500).json({
        status: false,
        message: "API key is not configured"
      });
    }

    const response = await axios.post(
      "https://xapiverse.com/api/terabox",
      { url },
      {
        headers: {
          "xAPIverse-Key": process.env.XAPIVERSE_KEY,
          "Content-Type": "application/json"
        },
        timeout: 30000
      }
    );

    res.json(response.data);

  } catch (error) {
    res.status(500).json({
      status: false,
      message: "Video resolve failed",
      details: error.response?.data || error.message
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
