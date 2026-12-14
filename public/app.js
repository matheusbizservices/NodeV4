// Front page for the Task Manager API. All text is added with textContent,
// so task titles and names can never run as HTML.
const $ = (id) => document.getElementById(id);
let page = 1;
let find = "";

function say(message, isError) {
  $("status").textContent = message;
  $("status").classList.toggle("error", Boolean(isError));
}

async function api(path, method = "GET", body, headers = {}) {
  const csrf = sessionStorage.getItem("csrf");
  if (csrf && method !== "GET") headers["X-CSRF-TOKEN"] = csrf;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function problem({ status, data }) {
  if (status === 429)
    return "Too many requests. Wait a few minutes and try again.";
  if (data.details) return data.details.map((d) => d.message).join(". ");
  return data.message || data.error || "Something went wrong.";
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showSignedIn(name) {
  const on = Boolean(name);
  $("signed-out").hidden = on;
  $("signed-in").hidden = !on;
  $("userbar").hidden = !on;
  $("who").textContent = on ? `Logged on as ${name}` : "";
  $("analytics-out").replaceChildren();
}

function startSession(data) {
  sessionStorage.setItem("csrf", data.csrfToken);
  sessionStorage.setItem("name", data.name);
  page = 1;
  find = "";
  $("s-find").value = "";
  showSignedIn(data.name);
  loadTasks();
}

function endSession() {
  sessionStorage.clear();
  showSignedIn(null);
}

async function loadTasks() {
  const query = new URLSearchParams({ page, limit: 8 });
  if (find) query.set("find", find);
  const res = await api(`/api/tasks?${query}`);
  if (res.status === 401) {
    endSession();
    return say("Please log on again.", true);
  }
  // The API answers 404 when there are no tasks to show.
  if (!res.ok && res.status !== 404) return say(problem(res), true);
  const tasks = res.data.tasks || [];
  const info = res.data.pagination;
  if (!tasks.length && page > 1) {
    page -= 1;
    return loadTasks();
  }
  $("tasks").replaceChildren(...tasks.map(taskRow));
  if (!tasks.length) $("tasks").append(el("li", "No tasks to show."));
  $("page-info").textContent = info
    ? `Page ${info.page} of ${info.pages}, ${info.total} tasks`
    : "";
  $("prev").disabled = !info?.hasPrev;
  $("next").disabled = !info?.hasNext;
}

function taskRow(task) {
  const row = el("li", undefined, task.isCompleted ? "done" : "");
  const label = el("label");
  const box = el("input");
  box.type = "checkbox";
  box.value = task.id;
  label.append(box, el("span", task.title, "title"));
  const toggle = el(
    "button",
    task.isCompleted ? "Reopen" : "Done",
    "secondary",
  );
  const edit = el("button", "Edit", "secondary");
  const remove = el("button", "Delete", "danger");
  for (const button of [toggle, edit, remove]) {
    button.type = "button";
    button.setAttribute(
      "aria-label",
      `${button.textContent} task: ${task.title}`,
    );
  }
  toggle.onclick = () =>
    change(
      `/api/tasks/${task.id}`,
      "PATCH",
      { isCompleted: !task.isCompleted },
      "Task updated.",
    );
  edit.onclick = () => {
    const title = prompt("New title (3 to 30 characters)", task.title);
    if (title !== null)
      change(`/api/tasks/${task.id}`, "PATCH", { title }, "Task renamed.");
  };
  remove.onclick = () =>
    change(`/api/tasks/${task.id}`, "DELETE", undefined, "Task deleted.");
  const state = task.isCompleted ? "Completed" : "Open";
  row.append(
    label,
    el("span", `${state}, ${task.priority} priority`, "tag"),
    toggle,
    edit,
    remove,
  );
  return row;
}

async function change(path, method, body, message) {
  const res = await api(path, method, body);
  if (!res.ok) return say(problem(res), true);
  say(message);
  await loadTasks();
  return true;
}

function selectedIds() {
  return [...document.querySelectorAll("#tasks input:checked")].map((box) =>
    Number(box.value),
  );
}

$("logon-form").onsubmit = async (event) => {
  event.preventDefault();
  const form = event.target;
  const res = await api(
    "/api/users/logon",
    "POST",
    Object.fromEntries(new FormData(form)),
  );
  if (!res.ok) return say(problem(res), true);
  form.reset();
  say("You are logged on.");
  startSession(res.data);
};

$("register-form").onsubmit = async (event) => {
  event.preventDefault();
  const form = event.target;
  const { code, ...user } = Object.fromEntries(new FormData(form));
  const res = await api("/api/users/register", "POST", user, {
    "X-Recaptcha-Test": code,
  });
  if (!res.ok) return say(problem(res), true);
  form.reset();
  say("Account created, with three welcome tasks.");
  startSession(res.data);
};

$("logoff").onclick = async () => {
  await api("/api/users/logoff", "POST");
  endSession();
  say("You are logged off.");
};

$("new-form").onsubmit = async (event) => {
  event.preventDefault();
  const form = event.target;
  page = 1;
  const added = await change(
    "/api/tasks",
    "POST",
    Object.fromEntries(new FormData(form)),
    "Task added.",
  );
  if (added) form.reset();
};

$("search-form").onsubmit = (event) => {
  event.preventDefault();
  find = $("s-find").value.trim();
  page = 1;
  say("");
  loadTasks();
};

$("bulk-done").onclick = () => {
  const ids = selectedIds();
  if (!ids.length) return say("Select one or more tasks first.", true);
  change(
    "/api/tasks/bulk",
    "PATCH",
    { ids, isCompleted: true },
    `${ids.length} tasks marked done.`,
  );
};

$("bulk-delete").onclick = () => {
  const ids = selectedIds();
  if (!ids.length) return say("Select one or more tasks first.", true);
  if (!confirm(`Delete ${ids.length} tasks?`)) return;
  change("/api/tasks/bulk", "DELETE", { ids }, `${ids.length} tasks deleted.`);
};

$("prev").onclick = () => {
  page -= 1;
  loadTasks();
};
$("next").onclick = () => {
  page += 1;
  loadTasks();
};

$("analytics").onclick = async () => {
  const res = await api("/api/analytics/users");
  if (!res.ok) {
    $("analytics-out").replaceChildren(el("p", problem(res)));
    return;
  }
  const table = el("table");
  const head = el("tr");
  head.append(el("th", "Name"), el("th", "Email"), el("th", "Tasks"));
  table.append(el("caption", "All users"), head);
  for (const user of res.data.users) {
    const row = el("tr");
    row.append(
      el("td", user.name),
      el("td", user.email),
      el("td", user._count.Task),
    );
    table.append(row);
  }
  $("analytics-out").replaceChildren(table);
};

if (sessionStorage.getItem("name")) {
  showSignedIn(sessionStorage.getItem("name"));
  loadTasks();
}
