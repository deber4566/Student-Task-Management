require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Live Server origins allowed for CORS (update the port if your Live Server uses a different port)
const ALLOWED_ORIGINS = ['http://localhost:5500', 'http://127.0.0.1:5500'];

// 1. CORS middleware: allow the Live Server frontend to talk to this backend and send cookies
app.use(
  cors({
    origin: ALLOWED_ORIGINS,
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

// Add one task or multiple tasks for the logged-in user
app.post('/api/tasks', (req, res) => {
  try {
    // Check whether the user is logged in using the session
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.'
      });
    }

    // Always get task ownership from the logged-in session (never from req.body)
    const userId = req.session.userId;
    const body = req.body || {};

    // Prepare parameterized SQL queries once for reuse
    const insertTask = db.prepare(
      'INSERT INTO Tasks (user_id, title, description) VALUES (?, ?, ?)'
    );
    const selectTaskById = db.prepare(
      'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE id = ?'
    );

    // Case 1: Multiple tasks request ({ tasks: [...] })
    if (body.tasks !== undefined) {
      if (!Array.isArray(body.tasks) || body.tasks.length === 0) {
        return res.status(400).json({
          message: 'Please provide a non-empty array of tasks.'
        });
      }

      // Validate and clean every task before inserting anything
      const cleanedTasks = [];

      for (let i = 0; i < body.tasks.length; i++) {
        const item = body.tasks[i];

        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          return res.status(400).json({
            message: `Task at position ${i + 1} must be an object.`
          });
        }

        if (typeof item.title !== 'string' || !item.title.trim()) {
          return res.status(400).json({
            message: `Task at position ${i + 1} must have a non-empty title.`
          });
        }

        if (
          item.description !== undefined &&
          item.description !== null &&
          typeof item.description !== 'string'
        ) {
          return res.status(400).json({
            message: `Task at position ${i + 1} description must be text.`
          });
        }

        cleanedTasks.push({
          title: item.title.trim(),
          description:
            typeof item.description === 'string' ? item.description.trim() : ''
        });
      }

      // Insert all tasks inside a transaction (all succeed or all roll back)
      const insertMultipleTasks = db.transaction((tasksToInsert) => {
        const savedTasks = [];

        for (const task of tasksToInsert) {
          const result = insertTask.run(userId, task.title, task.description);
          const createdTask = selectTaskById.get(result.lastInsertRowid);
          savedTasks.push(createdTask);
        }

        return savedTasks;
      });

      const createdTasks = insertMultipleTasks(cleanedTasks);

      return res.status(201).json({
        message: 'Tasks created successfully.',
        tasks: createdTasks
      });
    }

    // Case 2: Single task request ({ title, description })
    const { title, description } = body;

    // Validate that title is provided and not empty
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        message: 'Task title is required.'
      });
    }

    // Validate optional description if provided
    if (
      description !== undefined &&
      description !== null &&
      typeof description !== 'string'
    ) {
      return res.status(400).json({
        message: 'Task description must be text.'
      });
    }

    const cleanTitle = title.trim();
    const cleanDescription =
      typeof description === 'string' ? description.trim() : '';

    // Insert the task; SQLite sets default status ('Pending') and created_at automatically
    const result = insertTask.run(userId, cleanTitle, cleanDescription);
    const createdTask = selectTaskById.get(result.lastInsertRowid);

    return res.status(201).json({
      message: 'Task created successfully.',
      task: createdTask
    });
  } catch (error) {
    console.error('Error creating task:', error);
    return res.status(500).json({
      message: 'Internal server error. Please try again later.'
    });
  }
});

// Get all tasks belonging to the logged-in user (newest first)
app.get('/api/tasks', (req, res) => {
  try {
    // Check whether the user is logged in using the session
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.'
      });
    }

    // Retrieve only this user's tasks, sorted by newest first
    const tasks = db
      .prepare(
        'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE user_id = ? ORDER BY created_at DESC, id DESC'
      )
      .all(req.session.userId);

    // Return the tasks array (returns [] if the user has no tasks)
    return res.status(200).json(tasks);
  } catch (error) {
    console.error('Error retrieving tasks:', error);
    return res.status(500).json({
      message: 'Internal server error. Please try again later.'
    });
  }
});

// Update one task belonging to the logged-in user
app.put('/api/tasks/:id', (req, res) => {
  try {
    // Check whether the user is logged in using the session
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.'
      });
    }

    // Read and validate the task ID from the URL parameter
    const rawId = req.params.id;
    const taskId = Number(rawId);

    if (!/^\d+$/.test(rawId) || !Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({
        message: 'Task ID must be a valid positive integer.'
      });
    }

    const { title, description, status } = req.body || {};

    // Validate that title is provided and not empty
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        message: 'Task title is required.'
      });
    }

    // Validate optional description if provided
    if (
      description !== undefined &&
      description !== null &&
      typeof description !== 'string'
    ) {
      return res.status(400).json({
        message: 'Task description must be text.'
      });
    }

    // Validate that status is one of the three allowed values
    const allowedStatuses = ['Pending', 'In Progress', 'Completed'];
    if (typeof status !== 'string' || !allowedStatuses.includes(status.trim())) {
      return res.status(400).json({
        message: 'Status must be Pending, In Progress, or Completed.'
      });
    }

    const cleanTitle = title.trim();
    const cleanDescription =
      typeof description === 'string' ? description.trim() : '';
    const cleanStatus = status.trim();

    // Update the task only if both the task ID and logged-in user ID match
    const updateResult = db
      .prepare(
        'UPDATE Tasks SET title = ?, description = ?, status = ? WHERE id = ? AND user_id = ?'
      )
      .run(
        cleanTitle,
        cleanDescription,
        cleanStatus,
        taskId,
        req.session.userId
      );

    // If no rows were updated, the task does not exist or belongs to another user
    if (updateResult.changes === 0) {
      return res.status(404).json({
        message: 'Task not found.'
      });
    }

    // Fetch and return the updated task
    const updatedTask = db
      .prepare(
        'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE id = ? AND user_id = ?'
      )
      .get(taskId, req.session.userId);

    return res.status(200).json({
      message: 'Task updated successfully.',
      task: updatedTask
    });
  } catch (error) {
    console.error('Error updating task:', error);
    return res.status(500).json({
      message: 'Internal server error. Please try again later.'
    });
  }
});

// Delete one task belonging to the logged-in user
app.delete('/api/tasks/:id', (req, res) => {
  try {
    // Check whether the user is logged in using the session
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.'
      });
    }

    // Read and validate the task ID from the URL parameter
    const rawId = req.params.id;
    const taskId = Number(rawId);

    if (!/^\d+$/.test(rawId) || !Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({
        message: 'Task ID must be a valid positive integer.'
      });
    }

    // Delete the task only if both the task ID and logged-in user ID match
    const deleteResult = db
      .prepare('DELETE FROM Tasks WHERE id = ? AND user_id = ?')
      .run(taskId, req.session.userId);

    // If no rows were deleted, the task does not exist or belongs to another user
    if (deleteResult.changes === 0) {
      return res.status(404).json({
        message: 'Task not found.'
      });
    }

    return res.status(200).json({
      message: 'Task deleted successfully.'
    });
  } catch (error) {
    console.error('Error deleting task:', error);
    return res.status(500).json({
      message: 'Internal server error. Please try again later.'
    });
  }
});

// Start the Express server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
