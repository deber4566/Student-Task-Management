// Match the current hostname (localhost or 127.0.0.1) so session cookies stay same-site
const API_BASE_URL = `http://${window.location.hostname}:3000`;

// Allowed task status values (must match backend validation)
const VALID_STATUSES = ['Pending', 'In Progress', 'Completed'];

// Grab existing elements from public/dashboard.html
const userNameEl = document.getElementById('userName');
const logoutBtn = document.getElementById('logoutBtn');
const dashboardMessage = document.getElementById('dashboardMessage');

const totalTasksCountEl = document.getElementById('totalTasksCount');
const pendingTasksCountEl = document.getElementById('pendingTasksCount');
const inProgressTasksCountEl = document.getElementById('inProgressTasksCount');
const completedTasksCountEl = document.getElementById('completedTasksCount');

const taskForm = document.getElementById('taskForm');
const taskTitleInput = document.getElementById('taskTitle');
const taskDescriptionInput = document.getElementById('taskDescription');

const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');

const taskListEl = document.getElementById('taskList');
const emptyStateEl = document.getElementById('emptyState');

// Keep tasks in memory for search, status filtering, and summary counts
let allTasks = [];
let editingTaskId = null;

// Show a success or error message in #dashboardMessage
function showMessage(text, type) {
  dashboardMessage.textContent = text;
  dashboardMessage.className = `message ${type}`;
}

// Hide and clear #dashboardMessage
function clearMessage() {
  dashboardMessage.textContent = '';
  dashboardMessage.className = 'message hidden';
}

// Return matching CSS classes for a task's status
function getStatusClasses(status) {
  if (status === 'In Progress') {
    return { cardClass: 'task-in-progress', badgeClass: 'status-in-progress' };
  }
  if (status === 'Completed') {
    return { cardClass: 'task-completed', badgeClass: 'status-completed' };
  }
  return { cardClass: 'task-pending', badgeClass: 'status-pending' };
}

// Format SQLite timestamps (e.g. "2026-12-18 18:30:00") into a readable local date
function formatCreatedDate(dateString) {
  if (!dateString) {
    return 'Unknown date';
  }

  // Convert "YYYY-MM-DD HH:MM:SS" (SQLite UTC) into ISO format for Date parsing
  const isoString = dateString.includes('T')
    ? dateString
    : `${dateString.replace(' ', 'T')}Z`;
  const parsedDate = new Date(isoString);

  if (Number.isNaN(parsedDate.getTime())) {
    return dateString;
  }

  return parsedDate.toLocaleString();
}

// Update the four summary cards using all tasks owned by the user
function updateSummaryCounts() {
  const total = allTasks.length;
  const pending = allTasks.filter((task) => task.status === 'Pending').length;
  const inProgress = allTasks.filter(
    (task) => task.status === 'In Progress'
  ).length;
  const completed = allTasks.filter(
    (task) => task.status === 'Completed'
  ).length;

  totalTasksCountEl.textContent = String(total);
  pendingTasksCountEl.textContent = String(pending);
  inProgressTasksCountEl.textContent = String(inProgress);
  completedTasksCountEl.textContent = String(completed);
}

// Filter tasks using both #searchInput and #statusFilter together
function getFilteredTasks() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const selectedStatus = statusFilter.value;

  return allTasks.filter((task) => {
    const matchesStatus =
      selectedStatus === 'All' || task.status === selectedStatus;

    const titleText = (task.title || '').toLowerCase();
    const descriptionText = (task.description || '').toLowerCase();
    const matchesSearch =
      !searchTerm ||
      titleText.includes(searchTerm) ||
      descriptionText.includes(searchTerm);

    return matchesStatus && matchesSearch;
  });
}

// Build a safe read-only task card using DOM methods and textContent
function createTaskCard(task) {
  const { cardClass, badgeClass } = getStatusClasses(task.status);

  const card = document.createElement('article');
  card.className = `task-card ${cardClass}`;

  // Header: title + status badge
  const header = document.createElement('div');
  header.className = 'task-card-header';

  const titleEl = document.createElement('h3');
  titleEl.className = 'task-title';
  titleEl.textContent = task.title;

  const badgeEl = document.createElement('span');
  badgeEl.className = `status-badge ${badgeClass}`;
  badgeEl.textContent = task.status;

  header.appendChild(titleEl);
  header.appendChild(badgeEl);

  // Description
  const descriptionEl = document.createElement('p');
  descriptionEl.className = 'task-description';
  descriptionEl.textContent =
    task.description && task.description.trim()
      ? task.description
      : 'No description provided.';

  // Footer: created date + Edit/Delete buttons
  const footer = document.createElement('div');
  footer.className = 'task-card-footer';

  const metaEl = document.createElement('span');
  metaEl.className = 'task-meta';
  metaEl.textContent = `Created: ${formatCreatedDate(task.created_at)}`;

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn btn-edit';
  editBtn.textContent = 'Edit';
  editBtn.addEventListener('click', () => {
    editingTaskId = task.id;
    clearMessage();
    renderTasks();
  });

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn btn-delete';
  deleteBtn.textContent = 'Delete';
  deleteBtn.addEventListener('click', () => {
    deleteTask(task.id);
  });

  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);

  footer.appendChild(metaEl);
  footer.appendChild(actions);

  card.appendChild(header);
  card.appendChild(descriptionEl);
  card.appendChild(footer);

  return card;
}

// Build an inline edit form card for updating a task's title, description, and status
function createEditTaskCard(task) {
  const { cardClass } = getStatusClasses(task.status);

  const card = document.createElement('article');
  card.className = `task-card ${cardClass}`;

  const form = document.createElement('form');
  form.noValidate = true;

  // Title field
  const titleGroup = document.createElement('div');
  titleGroup.className = 'form-group';

  const titleLabel = document.createElement('label');
  titleLabel.setAttribute('for', `editTitle-${task.id}`);
  titleLabel.textContent = 'Task Title';

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.id = `editTitle-${task.id}`;
  titleInput.value = task.title || '';
  titleInput.required = true;

  titleGroup.appendChild(titleLabel);
  titleGroup.appendChild(titleInput);

  // Description field
  const descGroup = document.createElement('div');
  descGroup.className = 'form-group';

  const descLabel = document.createElement('label');
  descLabel.setAttribute('for', `editDescription-${task.id}`);
  descLabel.textContent = 'Description';

  const descTextarea = document.createElement('textarea');
  descTextarea.id = `editDescription-${task.id}`;
  descTextarea.rows = 3;
  descTextarea.value = task.description || '';

  descGroup.appendChild(descLabel);
  descGroup.appendChild(descTextarea);

  // Status field
  const statusGroup = document.createElement('div');
  statusGroup.className = 'form-group';

  const statusLabel = document.createElement('label');
  statusLabel.setAttribute('for', `editStatus-${task.id}`);
  statusLabel.textContent = 'Status';

  const statusSelect = document.createElement('select');
  statusSelect.id = `editStatus-${task.id}`;

  VALID_STATUSES.forEach((statusOption) => {
    const option = document.createElement('option');
    option.value = statusOption;
    option.textContent = statusOption;
    if (statusOption === task.status) {
      option.selected = true;
    }
    statusSelect.appendChild(option);
  });

  statusGroup.appendChild(statusLabel);
  statusGroup.appendChild(statusSelect);

  // Save and Cancel buttons
  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'btn btn-primary';
  saveBtn.textContent = 'Save Changes';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-secondary';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => {
    editingTaskId = null;
    clearMessage();
    renderTasks();
  });

  actions.appendChild(saveBtn);
  actions.appendChild(cancelBtn);

  form.appendChild(titleGroup);
  form.appendChild(descGroup);
  form.appendChild(statusGroup);
  form.appendChild(actions);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    await updateTask(
      task.id,
      titleInput.value.trim(),
      descTextarea.value.trim(),
      statusSelect.value
    );
  });

  card.appendChild(form);
  return card;
}

// Render the filtered tasks inside #taskList
function renderTasks() {
  const filteredTasks = getFilteredTasks();

  // Safely clear existing task nodes
  taskListEl.replaceChildren();

  if (filteredTasks.length === 0) {
    emptyStateEl.textContent =
      allTasks.length === 0
        ? 'No tasks found. Add your first task above to get started.'
        : 'No tasks match your current search or filter.';
    emptyStateEl.classList.remove('hidden');
    return;
  }

  emptyStateEl.classList.add('hidden');

  filteredTasks.forEach((task) => {
    const card =
      task.id === editingTaskId
        ? createEditTaskCard(task)
        : createTaskCard(task);
    taskListEl.appendChild(card);
  });
}

// 1. Check Login Session (GET /api/me)
async function checkLoginSession() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/me`, {
      method: 'GET',
      credentials: 'include'
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return false;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.user) {
      window.location.href = 'index.html';
      return false;
    }

    userNameEl.textContent = data.user.name;
    return true;
  } catch (error) {
    console.error('Session check failed:', error);
    showMessage(
      'Unable to connect to the server. Make sure the backend is running.',
      'error'
    );
    return false;
  }
}

// 2. Load Tasks (GET /api/tasks)
async function loadTasks() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks`, {
      method: 'GET',
      credentials: 'include'
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => []);

    if (!response.ok) {
      showMessage(
        data.message || 'Could not load your tasks. Please try again.',
        'error'
      );
      return;
    }

    allTasks = Array.isArray(data) ? data : [];
    updateSummaryCounts();
    renderTasks();
  } catch (error) {
    console.error('Error loading tasks:', error);
    showMessage('Unable to load tasks. Please check your connection.', 'error');
  }
}

// 3. Add a Task (POST /api/tasks)
taskForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const title = taskTitleInput.value.trim();
  const description = taskDescriptionInput.value.trim();

  if (!title) {
    showMessage('Please enter a task title.', 'error');
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify({ title, description })
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(
        data.message || 'Could not add task. Please try again.',
        'error'
      );
      return;
    }

    taskForm.reset();
    showMessage(data.message || 'Task created successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Error adding task:', error);
    showMessage('Unable to add task. Please check your connection.', 'error');
  }
});

// 4. Edit a Task (PUT /api/tasks/:id)
async function updateTask(taskId, title, description, status) {
  clearMessage();

  if (!title) {
    showMessage('Task title cannot be empty.', 'error');
    return;
  }

  if (!VALID_STATUSES.includes(status)) {
    showMessage(
      'Status must be Pending, In Progress, or Completed.',
      'error'
    );
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify({ title, description, status })
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(
        data.message || 'Could not update task. Please try again.',
        'error'
      );
      return;
    }

    editingTaskId = null;
    showMessage(data.message || 'Task updated successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Error updating task:', error);
    showMessage(
      'Unable to update task. Please check your connection.',
      'error'
    );
  }
}

// 5. Delete a Task (DELETE /api/tasks/:id)
async function deleteTask(taskId) {
  const confirmed = window.confirm(
    'Are you sure you want to delete this task?'
  );
  if (!confirmed) {
    return;
  }

  clearMessage();

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
      method: 'DELETE',
      credentials: 'include'
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(
        data.message || 'Could not delete task. Please try again.',
        'error'
      );
      return;
    }

    if (editingTaskId === taskId) {
      editingTaskId = null;
    }

    showMessage(data.message || 'Task deleted successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Error deleting task:', error);
    showMessage(
      'Unable to delete task. Please check your connection.',
      'error'
    );
  }
}

// 6. Search and Filter listeners
searchInput.addEventListener('input', () => {
  renderTasks();
});

statusFilter.addEventListener('change', () => {
  renderTasks();
});

// 8. Logout (POST /api/logout)
logoutBtn.addEventListener('click', async () => {
  clearMessage();

  try {
    const response = await fetch(`${API_BASE_URL}/api/logout`, {
      method: 'POST',
      credentials: 'include'
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(
        data.message || 'Could not log out. Please try again.',
        'error'
      );
      return;
    }

    window.location.href = 'index.html';
  } catch (error) {
    console.error('Logout network error:', error);
    showMessage('Unable to log out. Please check your connection.', 'error');
  }
});

// Initialize dashboard on page load
async function initDashboard() {
  // Clear sample preview cards immediately before loading real user data
  taskListEl.replaceChildren();

  const isAuthenticated = await checkLoginSession();
  if (isAuthenticated) {
    await loadTasks();
  }
}

initDashboard();
