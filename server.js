require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcryptjs');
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

// User registration route
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    // Check that all required fields are provided as strings
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        message: 'Name, email, and password are required.'
      });
    }

    // Remove extra spaces and normalize email to lowercase
    const trimmedName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!trimmedName || !cleanEmail || !password) {
      return res.status(400).json({
        message: 'Name, email, and password are required.'
      });
    }

    // Validate email format
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(cleanEmail)) {
      return res.status(400).json({
        message: 'Please provide a valid email address.'
      });
    }

    // Require a password of at least 8 characters
    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters long.'
      });
    }

    // Check if the email is already registered (better-sqlite3 is synchronous)
    const existingUser = db
      .prepare('SELECT id FROM Users WHERE email = ?')
      .get(cleanEmail);

    if (existingUser) {
      return res.status(409).json({
        message: 'An account with this email already exists.'
      });
    }

    // Hash the password using bcryptjs (async/await)
    const passwordHash = await bcrypt.hash(password, 10);

    // Insert the new user with a parameterized SQL query
    const insertUser = db.prepare(
      'INSERT INTO Users (name, email, password_hash) VALUES (?, ?, ?)'
    );
    const result = insertUser.run(trimmedName, cleanEmail, passwordHash);

    // Return success without exposing the password or password_hash
    return res.status(201).json({
      message: 'User registered successfully.',
      user: {
        id: result.lastInsertRowid,
        name: trimmedName,
        email: cleanEmail
      }
    });
  } catch (error) {
    console.error('Error registering user:', error);
    return res.status(500).json({
      message: 'Internal server error. Please try again later.'
    });
  }
});

// User login route
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};

    // Check that email and password are provided and are strings
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        message: 'Email and password are required.'
      });
    }

    // Remove extra spaces from email and convert to lowercase
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      return res.status(400).json({
        message: 'Email and password are required.'
      });
    }

    // Find the user in the Users table using a parameterized SQL query (synchronous)
    const user = db
      .prepare('SELECT id, name, email, password_hash FROM Users WHERE email = ?')
      .get(cleanEmail);

    if (!user) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    // Compare the entered password with the stored password hash
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    // Regenerate the session before storing the logged-in user's ID
    req.session.regenerate((err) => {
      if (err) {
        console.error('Error regenerating session:', err);
        return res.status(500).json({
          message: 'Could not create session. Please try again later.'
        });
      }

      req.session.userId = user.id;

      // Save the session before sending the login response
      req.session.save((saveErr) => {
        if (saveErr) {
          console.error('Error saving session:', saveErr);
          return res.status(500).json({
            message: 'Could not save session. Please try again later.'
          });
        }

        // Return safe user details only (never password or password_hash)
        return res.status(200).json({
          message: 'Login successful.',
          user: {
            id: user.id,
            name: user.name,
            email: user.email
          }
        });
      });
    });
  } catch (error) {
    console.error('Error logging in user:', error);
    return res.status(500).json({
      message: 'Internal server error. Please try again later.'
    });
  }
});

// Get current logged-in user route
app.get('/api/me', (req, res) => {
  try {
    // Check whether a logged-in user ID exists in the session
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.'
      });
    }

    // Look up the user by ID with a parameterized query (never select password_hash)
    const user = db
      .prepare('SELECT id, name, email FROM Users WHERE id = ?')
      .get(req.session.userId);

    // If the user no longer exists in the database, destroy the invalid session
    if (!user) {
      return req.session.destroy((destroyErr) => {
        if (destroyErr) {
          console.error('Error destroying invalid session:', destroyErr);
        }

        res.clearCookie('connect.sid', {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: false
        });

        return res.status(401).json({
          message: 'Session is no longer valid. Please log in again.'
        });
      });
    }

    // Return the current user's safe details
    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Error fetching current user:', error);
    return res.status(500).json({
      message: 'Internal server error. Please try again later.'
    });
  }
});

// User logout route
app.post('/api/logout', (req, res) => {
  // Destroy the current session on the server
  req.session.destroy((err) => {
    if (err) {
      console.error('Error destroying session:', err);
      return res.status(500).json({
        message: 'Could not log out. Please try again later.'
      });
    }

    // Clear the session cookie using the default cookie name and matching options
    res.clearCookie('connect.sid', {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: false
    });

    return res.status(200).json({
      message: 'Logout successful.'
    });
  });
});

// Start the Express server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
