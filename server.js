require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Live Server origin for CORS (update the host or port to match your VS Code Live Server URL)
const FRONTEND_ORIGIN = 'http://127.0.0.1:5500';

// 1. CORS middleware: allow the Live Server frontend to talk to this backend and send cookies
app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: true
  })
);

// 2. JSON middleware: parse incoming JSON request bodies into req.body
app.use(express.json());

// 3. Session middleware: manage user login sessions with cookies
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false // Set to false for local HTTP development
    }
  })
);

// Health-check route to confirm the backend server is running
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Student Task Manager backend server is running.'
  });
});

// Start the Express server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
